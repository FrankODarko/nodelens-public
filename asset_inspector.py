import unreal
import os
import re
import sys
import warnings
warnings.filterwarnings('ignore', category=DeprecationWarning)

# ╔══════════════════════════════════════════════════════════════╗
# ║  CHANGE MODE TO EXTRACT ONLY WHAT YOU NEED                  ║
# ║                                                              ║
# ║  "all"        — components + variables + graphs + details    ║
# ║  "components" — components tree only                         ║
# ║  "variables"  — variables list with values                   ║
# ║  "details"    — detailed properties of each component        ║
# ║  "graphs"     — list of graphs and functions                 ║
# ║  "asset"      — for non-BP assets (anim seq, skeleton, etc) ║
# ╚══════════════════════════════════════════════════════════════╝
MODE = "all"
DEBUG = False    # Set True to print diagnostic info on errors
VERSION = "1.5"  # Format version — NodeLens parser checks this

# Set to False to skip the AssetRegistry scan for compatible animations.
# Heavy projects (e.g. skeletons with 2000+ linked anims) take a while to scan
# and produce massive outputs that can bog down the NodeLens viewer. Flip this
# off when you only need the lightweight panels (Hierarchy / Solvers / Chains).
INCLUDE_ASSET_BROWSER = True

# CLI override: `py script.py --no-browser` disables the Asset Browser scan
# regardless of the INCLUDE_ASSET_BROWSER default. NodeLens uses this to give
# the user an in-UI toggle that just swaps which command string gets copied.
_ARGS = [a.lower() for a in sys.argv[1:]] if len(sys.argv) > 1 else []
if '--no-browser' in _ARGS or '--skip-browser' in _ARGS:
    INCLUDE_ASSET_BROWSER = False
if '--debug' in _ARGS:
    DEBUG = True

try:
    SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
except NameError:
    # __file__ is undefined when pasted into UE5 interactive Python console
    SCRIPT_DIR = os.getcwd()
OUTPUT_FILE = os.path.join(SCRIPT_DIR, "inspector_output.txt")
_lines = []


def out(text=""):
    _lines.append(text)
    print(text)


def flush():
    with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
        f.write("\n".join(_lines))
    out(f"\n>>> Saved to: {OUTPUT_FILE}")
    out(">>> Open that file, select all, copy, paste to AI.")


def safe_get(obj, prop):
    try:
        return obj.get_editor_property(prop)
    except Exception:
        return None


def struct_get(obj, prop):
    """Struct fields (USTRUCT) often aren't exposed via get_editor_property.
    Try editor_property first, then a plain attribute lookup."""
    val = safe_get(obj, prop)
    if val is not None:
        return val
    try:
        return getattr(obj, prop, None)
    except Exception:
        return None


def safe_str(val, max_depth=2, _depth=0):
    """Safely convert a value to string, guarding against deep structs and circular refs."""
    if _depth > max_depth:
        return "<...>"
    try:
        s = str(val)
        if len(s) > 200:
            s = s[:200] + "..."
        return s
    except Exception:
        return "<unreadable>"


def _cmp_str(val):
    """String for value comparison, with memory addresses stripped."""
    s = str(val)
    return re.sub(r'\(0x[0-9a-fA-F]+\)', '', s)


def find_first(obj, prop_names):
    for prop in prop_names:
        val = safe_get(obj, prop)
        if val is not None:
            return val, prop
    return None, None


def get_cdo(bp):
    try:
        gc = bp.generated_class()
        return unreal.get_default_object(gc)
    except Exception:
        return None


def parse_subobject_export(export_str):
    """Parse the export_text() of a SubobjectData to get component name and class."""
    # Extract WeakObjectPtr value
    match = re.search(r'WeakObjectPtr="([^"]+)"', export_str)
    if not match:
        return None, None, None

    weak_ptr = match.group(1)

    # Format: ClassPath'ObjectPath'
    parts = weak_ptr.split("'")
    if len(parts) < 2:
        return None, None, None

    class_path = parts[0]    # e.g. /Script/Engine.StaticMeshComponent
    object_path = parts[1]   # e.g. /Game/.../ALS_AnimMan_CharacterBP_C:HeldObjectStatic_GEN_VARIABLE

    # Skip the root actor CDO itself — it has Default__ but NO colon (no subobject name)
    # Inherited components live UNDER the CDO, e.g. Default__BP_C:CapsuleComponent0
    # Those have a colon and should NOT be skipped
    if 'Default__' in object_path and ':' not in object_path:
        return None, None, None

    # Class name: after last dot
    class_name = class_path.rsplit('.', 1)[-1] if '.' in class_path else class_path
    # Strip trailing _C from generated class names
    if class_name.endswith('_C') and '/' in class_path:
        class_name = class_name[:-2]

    # Component name: after last colon, strip _GEN_VARIABLE
    if ':' in object_path:
        comp_name = object_path.rsplit(':', 1)[-1]
    else:
        comp_name = object_path.rsplit('.', 1)[-1]
    comp_name = comp_name.replace('_GEN_VARIABLE', '')

    return comp_name, class_name, object_path


# ════════════════════════════════════════════════════════════════
#  MAIN
# ════════════════════════════════════════════════════════════════

def run():
    selected = unreal.EditorUtilityLibrary.get_selected_assets()
    if not selected:
        out("=== NO ASSET SELECTED ===")
        out("Select an asset in the Content Browser first.")
        return

    for asset in selected:
        out("=" * 60)
        out(f"ASSET: {asset.get_name()}")
        out(f"CLASS: {asset.get_class().get_name()}")
        out(f"PATH:  {unreal.SystemLibrary.get_path_name(asset)}")
        out(f"FORMAT: v{VERSION}")
        out("=" * 60)

        if isinstance(asset, unreal.Blueprint):
            inspect_blueprint(asset)
        elif MODE == "asset" or MODE == "all":
            inspect_asset(asset)
        else:
            out(f"\nThis is not a Blueprint. Set MODE = \"asset\" or \"all\" to inspect it.")

    flush()


# ════════════════════════════════════════════════════════════════
#  BLUEPRINT INSPECTOR
# ════════════════════════════════════════════════════════════════

def inspect_blueprint(bp):
    cdo = get_cdo(bp)
    if not cdo:
        out("\n  ERROR: Could not get Class Default Object.")
        return

    # Parent class
    parent_type = type(cdo)
    parent_name = parent_type.__name__ if parent_type else "?"
    out(f"\n  Parent Class (C++): {parent_name}")

    # Inheritance chain — walk via Python MRO on the CDO's type. UE5's
    # BlueprintGeneratedClass doesn't expose get_super_class() in this env,
    # so we rely on Python's standard __mro__ which always works.
    try:
        chain = []
        for cls in type(cdo).__mro__[1:]:  # skip child class itself
            cname = getattr(cls, '__name__', '') or ''
            if not cname or cname in ('object', '_ObjectBase', '_WrapperBase'):
                continue
            kind = 'BP' if cname.endswith('_C') else 'C++'
            display = cname[:-2] if kind == 'BP' and cname.endswith('_C') else cname
            chain.append((display, kind))
        if chain:
            out("  Inheritance chain     : " + " ← ".join(f"{n} ({k})" for n, k in chain))
    except Exception:
        pass

    # Detect BP subtype early — affects section routing
    is_anim_bp   = isinstance(bp, unreal.AnimBlueprint)
    is_widget_bp = isinstance(bp, unreal.WidgetBlueprint)
    if is_anim_bp:
        out(f"  Kind               : AnimBlueprint")
    elif is_widget_bp:
        out(f"  Kind               : WidgetBlueprint")

    # For AnimBlueprints, emit preview/skeleton/asset-browser sections BEFORE
    # components (a regular BP has components, an AnimBP has anim-specific state).
    if is_anim_bp and MODE in ("all", "components", "variables", "graphs"):
        extract_animbp_preview(bp)
        extract_animbp_preview_settings(bp)
        extract_animbp_asset_browser(bp)

    # Widget BPs: UE5's Python binding doesn't expose widget_tree. Auto-extraction
    # of the widget hierarchy isn't possible from here — paste copied UMG T3D
    # into NodeLens (Widget Hierarchy mode) instead.

    if MODE in ("all", "components") and not is_anim_bp and not is_widget_bp:
        extract_components(bp, cdo)

    if MODE in ("all", "variables") and not is_widget_bp:
        extract_variables(bp, cdo)

    if MODE in ("all", "details") and not is_anim_bp and not is_widget_bp:
        extract_component_details(bp, cdo)

    if MODE in ("all", "graphs") and not is_widget_bp:
        extract_graphs(bp)

    if MODE in ("all", "variables", "graphs") and not is_widget_bp:
        extract_variable_refs(bp)


# ── ANIM BLUEPRINT — Preview & Skeleton ─────────────────────────

def extract_animbp_preview(bp):
    """Emit AnimPreviewEditor-style info: target skeleton, preview mesh, preview anim."""
    out("\n── ANIM PREVIEW / SKELETON ────────────────────────────")

    # Target skeleton — property name has varied across UE versions
    skel, _ = find_first(bp, ["target_skeleton", "skeleton"])
    if skel:
        try:
            out(f"  Target Skeleton    : {skel.get_name()}")
            out(f"  Skeleton Path      : {unreal.SystemLibrary.get_path_name(skel)}")
        except Exception:
            out(f"  Target Skeleton    : {safe_str(skel)}")
    else:
        out(f"  Target Skeleton    : (not found)")

    # Preview mesh — could live on the BP or on the target skeleton
    mesh, _ = find_first(bp, ["preview_skeletal_mesh", "preview_mesh"])
    if not mesh and skel:
        mesh, _ = find_first(skel, ["preview_skeletal_mesh", "preview_mesh"])
    if mesh:
        try:
            out(f"  Preview Mesh       : {mesh.get_name()}")
        except Exception:
            out(f"  Preview Mesh       : {safe_str(mesh)}")
    else:
        out(f"  Preview Mesh       : (not set)")

    # Preview anim asset (plays in the viewport while authoring)
    preview_anim, _ = find_first(bp, ["preview_anim_blueprint", "preview_animation_blueprint", "preview_animation"])
    if preview_anim:
        try:
            out(f"  Preview Animation  : {preview_anim.get_name()}")
        except Exception:
            pass

    # Parent AnimBP — common for linked-layer setups
    parent_abp, _ = find_first(bp, ["parent_class", "parent_blueprint"])
    if parent_abp and hasattr(parent_abp, 'get_name'):
        try:
            pn = parent_abp.get_name()
            if pn and pn not in ("None", ""):
                out(f"  Parent             : {pn}")
        except Exception:
            pass


# ── ANIM BLUEPRINT — Preview Settings ───────────────────────────

# Known "default" values for preview-settings-style properties. If the current
# value matches one of these, we treat the property as untouched and skip it.
_ANIMBP_DEFAULTS = {
    'preview_animation_blueprint': (None, 'None', ''),
    'preview_anim_blueprint': (None, 'None', ''),
    'preview_animation_blueprint_application_method':
        ('LinkedAnimGraph', 'AnimBlueprintApplicationMethod.LINKED_ANIM_GRAPH'),
    'preview_animation_blueprint_tag': (None, 'None', 'NAME_None', ''),
    # Additional Meshes / skeleton compatibility
    'preview_additional_meshes': (None, 'None', ''),
    'allow_different_skeletons': (False,),
    'allow_custom_anim_bp_override': (False,),
    'additional_meshes_skeletal_meshes': (None, '[]', ''),
    # Preview scene
    'preview_controller': (None, 'None'),
    'profile_name': (None, 'None', ''),
    # Post-process
    'post_process_anim_blueprint': (None, 'None', ''),
}

# Friendly labels so the output matches the UE5 Preview Settings panel
_ANIMBP_LABELS = {
    'preview_animation_blueprint': 'Preview Animation Blueprint',
    'preview_anim_blueprint': 'Preview Animation Blueprint',
    'preview_animation_blueprint_application_method': 'Application Method',
    'preview_animation_blueprint_tag': 'Tag',
    'preview_additional_meshes': 'Additional Meshes',
    'allow_different_skeletons': 'Allow Different Skeletons',
    'allow_custom_anim_bp_override': 'Allow Custom Anim BP Override',
    'additional_meshes_skeletal_meshes': 'Skeletal Meshes',
    'preview_controller': 'Preview Controller',
    'profile_name': 'Profile Name',
    'post_process_anim_blueprint': 'Post Process Anim BP',
}

def _display_val(val):
    """Compact display for a preview-settings value."""
    if val is None:
        return 'None'
    if isinstance(val, bool):
        return 'True' if val else 'False'
    if hasattr(val, 'get_name'):
        try:
            n = val.get_name()
            if n and n != 'None':
                return n
        except Exception:
            pass
    s = safe_str(val)
    if len(s) > 120:
        s = s[:120] + '...'
    return s


def _is_default(prop, val):
    defaults = _ANIMBP_DEFAULTS.get(prop, ())
    if val is None:
        return True
    for d in defaults:
        if val == d:
            return True
    # Enum values often stringify like "EnumName.VALUE"
    s = str(val)
    for d in defaults:
        if isinstance(d, str) and (s == d or s.endswith('.' + d) or d in s):
            return True
    # Empty arrays / empty strings
    if hasattr(val, '__len__'):
        try:
            if len(val) == 0:
                return True
        except Exception:
            pass
    return False


def extract_animbp_preview_settings(bp):
    """
    Mirror UE5's AnimBP Preview Settings panel. Only non-default fields are
    listed. If every field is default, print a single "(all default values)" line.
    """
    out("\n── PREVIEW SETTINGS ───────────────────────────────────")
    out("  (only non-default values shown)")

    skel, _ = find_first(bp, ["target_skeleton", "skeleton"])

    # Probe a broad set of property names — UE versions differ on exact casing.
    candidates = [
        # Animation / Preview Animation Blueprint
        'preview_animation_blueprint', 'preview_anim_blueprint',
        'preview_animation_blueprint_application_method',
        'preview_animation_blueprint_tag',
        # Additional Meshes
        'preview_additional_meshes', 'additional_meshes_skeletal_meshes',
        'allow_different_skeletons', 'allow_custom_anim_bp_override',
        # Preview controller / profile
        'preview_controller', 'profile_name',
        # Post-process anim BP (uncommon override)
        'post_process_anim_blueprint',
    ]

    printed = 0
    seen_labels = set()
    for prop in candidates:
        val = safe_get(bp, prop)
        if val is None and skel:
            # A few of these live on the skeleton, not the AnimBP
            val = safe_get(skel, prop)
        if val is None:
            continue
        if _is_default(prop, val):
            continue
        label = _ANIMBP_LABELS.get(prop, prop)
        if label in seen_labels:
            continue
        seen_labels.add(label)
        out(f"  {label:<32}: {_display_val(val)}")
        printed += 1

    if printed == 0:
        out("  (all default values)")


# ── ANIM BLUEPRINT — Asset Browser (skeleton-compatible anims) ──

def _scan_skeleton_compatible_anims(skel):
    """Shared: scan AssetRegistry for anim assets tagged with this skeleton.
    Emits the ASSET BROWSER section body. Returns after printing."""
    try:
        skel_path = unreal.SystemLibrary.get_path_name(skel).split('.')[0]
        skel_full = unreal.SystemLibrary.get_path_name(skel)
        skel_name = skel.get_name()
    except Exception:
        out("  (could not resolve skeleton path)")
        return

    try:
        reg = unreal.AssetRegistryHelpers.get_asset_registry()
    except Exception as e:
        out(f"  (AssetRegistry unavailable: {e})")
        return

    anim_classes = [
        'AnimSequence', 'AnimMontage', 'BlendSpace', 'BlendSpace1D',
        'AimOffsetBlendSpace', 'AimOffsetBlendSpace1D',
        'AnimComposite', 'PoseAsset',
    ]

    rows = []
    scanned = 0
    for cls_name in anim_classes:
        assets = None
        try:
            flt = unreal.ARFilter(
                class_paths=[unreal.TopLevelAssetPath('/Script/Engine', cls_name)],
                recursive_classes=False,
            )
            assets = reg.get_assets(flt)
        except Exception:
            assets = None
        if not assets:
            try:
                flt = unreal.ARFilter(
                    class_names=[unreal.Name(cls_name)],
                    recursive_classes=False,
                )
                assets = reg.get_assets(flt)
            except Exception:
                assets = []
        if not assets:
            continue
        for ad in assets:
            scanned += 1
            try:
                tag = ad.get_tag_value('Skeleton')
            except Exception:
                tag = None
            tag_s = str(tag) if tag else ''
            if skel_full not in tag_s and skel_path not in tag_s and skel_name not in tag_s:
                continue
            try:
                rows.append((str(ad.asset_name), cls_name, str(ad.package_name)))
            except Exception:
                continue

    if not rows:
        out(f"  Skeleton: {skel_name}")
        out(f"  (scanned {scanned} animation assets — none matched skeleton '{skel_name}')")
        return

    seen = set()
    unique = []
    for r in rows:
        key = (r[0], r[1])
        if key in seen:
            continue
        seen.add(key)
        unique.append(r)
    unique.sort(key=lambda r: (r[1], r[0].lower()))

    by_type = {}
    for name, cls, _pkg in unique:
        by_type.setdefault(cls, []).append(name)

    out(f"  Skeleton: {skel_name}")
    out(f"  Found {len(unique)} compatible animation assets (scanned {scanned}):\n")
    for cls in sorted(by_type):
        entries = by_type[cls]
        out(f"  [{cls}] ({len(entries)})")
        for name in entries:
            out(f"    {name}")


def extract_animbp_asset_browser(bp):
    """
    Match what UE5 shows in the AnimBP editor's Asset Browser tab:
    every animation asset in the project whose target skeleton matches this
    AnimBP's skeleton (not just direct dependencies).
    """
    out("\n── ASSET BROWSER (COMPATIBLE ANIMATIONS) ──────────────")

    if not INCLUDE_ASSET_BROWSER:
        out("  (skipped — set INCLUDE_ASSET_BROWSER = True at the top of the script to include)")
        return

    skel, _ = find_first(bp, ["target_skeleton", "skeleton"])
    if not skel:
        out("  (no target skeleton — cannot list compatible animations)")
        return

    _scan_skeleton_compatible_anims(skel)


# ── COMPONENTS ──────────────────────────────────────────────────

def extract_components(bp, cdo):
    """
    Flat component listing under Self, in the order UE returns handles from
    k2_gather_subobject_data_for_blueprint(). The UE5 SubobjectData Python API
    only exposes export_text/set_editor_property (no parent_handle or category
    methods), so we don't try to reconstruct the scene tree — just list every
    component once.
    """
    out("\n── COMPONENTS ─────────────────────────────────────────")

    subsystem = None
    try:
        subsystem = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    except Exception:
        pass

    rows = []  # (name, class_name, origin)

    if subsystem:
        try:
            handles = subsystem.k2_gather_subobject_data_for_blueprint(bp)
        except Exception as e:
            handles = None
            if DEBUG: out(f"  [DEBUG] gather handles failed: {e}")

        if handles:
            for handle in handles:
                try:
                    data = subsystem.k2_find_subobject_data_from_handle(handle)
                    if isinstance(data, tuple):
                        data = data[-1]
                    if data is None:
                        continue

                    export = str(data.export_text())
                    comp_name, class_name, obj_path = parse_subobject_export(export)
                    if not comp_name:
                        continue

                    origin = "Inherited" if "Default__" in obj_path else "Blueprint"
                    rows.append((comp_name, class_name, origin))
                except Exception as e:
                    if DEBUG: out(f"  [DEBUG] Component handle error: {e}")
                    continue

    # Fallback: enumerate native components on the CDO
    if not rows:
        out("  (SubobjectData unavailable, showing native components only)\n")
        try:
            for c in cdo.get_components_by_class(unreal.ActorComponent):
                rows.append((c.get_name(), c.get_class().get_name(), "Inherited"))
        except Exception:
            pass

    if not rows:
        out("  (no components found)")
        return

    # Deduplicate by name, preserving first-seen order
    seen = set()
    unique = []
    for r in rows:
        if r[0] in seen:
            continue
        seen.add(r[0])
        unique.append(r)
    rows = unique

    out(f"  Found {len(rows)} components:\n")
    actor_name = bp.get_name()
    parent_class = type(cdo).__name__
    out(f"    {actor_name}  ({parent_class})  [Self]")
    for comp_name, class_name, origin in rows:
        out(f"        {comp_name}  ({class_name})  [{origin}]")

    # Stash the component names so extract_variables can filter them out of
    # its class-diff output (BP CDOs expose each component as an attribute
    # under its snake_cased name, which would otherwise look like a variable).
    global _last_component_names
    _last_component_names = {r[0] for r in rows}


# ── VARIABLES ───────────────────────────────────────────────────

def _bp_pin_type_str(pin):
    """Render an FEdGraphPinType as a short human-readable type string."""
    if pin is None:
        return "?"
    cat = str(safe_get(pin, 'pin_category') or '')
    sub = str(safe_get(pin, 'pin_sub_category') or '')
    sub_obj = safe_get(pin, 'pin_sub_category_object')
    container = safe_get(pin, 'container_type')
    ref = safe_get(pin, 'pin_value_type')  # Map value type

    if sub_obj is not None:
        try:
            base = sub_obj.get_name()
        except Exception:
            base = str(sub_obj)
    elif sub:
        base = sub
    else:
        base = cat or '?'

    # Container decoration (Array/Set/Map)
    try:
        ctype = str(container).lower() if container is not None else 'none'
    except Exception:
        ctype = 'none'
    if 'array' in ctype:
        return f"{base}[]"
    if 'set' in ctype:
        return f"Set<{base}>"
    if 'map' in ctype:
        vbase = '?'
        if ref is not None:
            vsub_obj = safe_get(ref, 'terminal_sub_category_object')
            vsub = safe_get(ref, 'terminal_sub_category')
            if vsub_obj is not None:
                try: vbase = vsub_obj.get_name()
                except Exception: vbase = str(vsub_obj)
            elif vsub:
                vbase = str(vsub)
        return f"Map<{base}, {vbase}>"
    return base


def _try_get(obj, *attrs):
    """Try several attribute/property names; return first non-None."""
    for a in attrs:
        try:
            v = obj.get_editor_property(a)
            if v is not None:
                return v
        except Exception:
            pass
        try:
            v = getattr(obj, a, None)
            if v is not None:
                return v
        except Exception:
            pass
    return None


# Module-level cache of component names from the most recent extract_components
# run. Currently unused after the variable-extraction revert, but harmless to
# keep populated — future introspection might want it.
_last_component_names = set()


def _collect_inherited_attrs(child_cdo):
    """Union of attribute names from the child CDO's Python type (including
    ancestors via Python MRO). Used by the Method 6 function class-diff.
    This UE build doesn't expose cls.get_super_class(), so Python-level
    reflection is the reliable path. See memory/project_ue_python_reflection_limits.md."""
    attrs = set()
    try:
        for a in dir(type(child_cdo)):
            if not a.startswith('_'):
                attrs.add(a)
    except Exception:
        pass
    return attrs


# Cached base-class properties — computed once on first call.
# This hardcoded Actor/Pawn/Character approach has worked reliably across
# UE builds for years. Don't replace it with a clever MRO walk — I tried,
# and in some builds it filters out real BP user vars because the C++
# Python type reports more attrs than the CDO of the ancestor class does.
_base_props_cache = None


def _get_base_class_props():
    """Collect property names from Actor/Pawn/Character base classes."""
    global _base_props_cache
    if _base_props_cache is not None:
        return _base_props_cache
    base_props = set()
    for cls in [unreal.Actor, unreal.Pawn, unreal.Character]:
        try:
            cdo = unreal.get_default_object(cls.static_class())
            if cdo:
                for prop in dir(cdo):
                    if not prop.startswith("_"):
                        try:
                            cdo.get_editor_property(prop)
                            base_props.add(prop)
                        except Exception:
                            pass
        except Exception:
            pass
    _base_props_cache = base_props
    return base_props


def extract_variables(bp, cdo):
    out("\n── VARIABLES ──────────────────────────────────────────")

    # Filter out standard Actor/Pawn/Character inherited properties.
    base_props = _get_base_class_props()

    # Also skip component references and delegates
    skip_suffixes = ('_delegate', '_event')

    user_vars = []
    for prop in sorted(dir(cdo)):
        if prop.startswith("_"):
            continue
        if prop in base_props:
            continue
        if any(prop.endswith(s) for s in skip_suffixes):
            continue
        try:
            val = cdo.get_editor_property(prop)
            if val is None:
                continue

            val_str = safe_str(val)
            # Skip delegates/events
            if 'delegate' in val_str.lower() or 'Unbound' in val_str:
                continue
            # Skip component object references (Default__ paths)
            if 'Default__' in val_str and "Class '" in val_str:
                continue

            # Type name
            type_name = type(val).__name__
            if hasattr(val, 'get_class'):
                type_name = val.get_class().get_name()
            elif hasattr(val, '__class__'):
                cn = val.__class__.__name__
                if cn not in ('int', 'float', 'bool', 'str', 'NoneType'):
                    type_name = cn

            if len(val_str) > 120:
                val_str = val_str[:120] + "..."

            user_vars.append((prop, type_name, val_str))
        except Exception:
            pass

    if user_vars:
        out(f"  Found {len(user_vars)} variables (from C++ parent + BP):\n")
        for name, vtype, val in user_vars:
            out(f"    {name} : {vtype} = {val}")
    else:
        out("  (no user-defined variables found)")


# ── COMPONENT DETAILS ──────────────────────────────────────────

def extract_component_details(bp, cdo):
    out("\n── COMPONENT DETAILS ──────────────────────────────────")
    out("  (only non-default values are shown)")

    # Try to load component templates via find_object from subobject data
    subsystem = None
    try:
        subsystem = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    except Exception:
        pass

    templates_found = False
    seen_names = set()
    if subsystem:
        try:
            handles = subsystem.k2_gather_subobject_data_for_blueprint(bp)
            if handles:
                for handle in handles:
                    try:
                        data = subsystem.k2_find_subobject_data_from_handle(handle)
                        if isinstance(data, tuple):
                            data = data[-1]
                        if not data:
                            continue

                        export = str(data.export_text())
                        comp_name, class_name, obj_path = parse_subobject_export(export)
                        if not comp_name:
                            continue
                        if comp_name in seen_names:
                            continue
                        seen_names.add(comp_name)

                        # Try to load the actual template object
                        template = None
                        try:
                            template = unreal.find_object(None, obj_path)
                        except Exception:
                            pass
                        if not template:
                            try:
                                template = unreal.load_object(None, obj_path)
                            except Exception:
                                pass
                        # Fallback: find on CDO by component name
                        if not template and cdo:
                            try:
                                for c in cdo.get_components_by_class(unreal.ActorComponent):
                                    if c.get_name() == comp_name:
                                        template = c
                                        break
                            except Exception:
                                pass

                        if template:
                            templates_found = True
                            out(f"\n  [{comp_name}] ({class_name})")
                            _print_component_props(template)
                        else:
                            out(f"\n  [{comp_name}] ({class_name}) — could not load template")
                    except Exception as e:
                        if DEBUG: out(f"  [DEBUG] Detail load error for {comp_name}: {e}")
                        continue
        except Exception:
            pass

    # Fallback: CDO native components
    if not templates_found:
        try:
            comps = cdo.get_components_by_class(unreal.ActorComponent)
            if comps:
                for c in comps:
                    out(f"\n  [{c.get_name()}] ({c.get_class().get_name()})")
                    _print_component_props(c)
        except Exception:
            out("  (could not read component details)")


def _print_component_props(comp):
    """Dump all non-default properties by comparing against a fresh default of the same class."""
    comp_class_obj = comp.get_class()
    comp_class_name = comp_class_obj.get_name()

    # Create a default instance of this component class to compare against
    default_comp = None
    try:
        default_comp = unreal.get_default_object(comp_class_obj)
    except Exception:
        pass

    # Skip truly internal / engine-plumbing properties
    skip_props = {
        'component_guid', 'creation_method',
        'asset_user_data', 'asset_user_data_editor_only',
        'net_addressable', 'primary_component_tick',
    }

    printed = 0
    for prop in sorted(dir(comp)):
        if prop.startswith("_"):
            continue
        if prop in skip_props:
            continue
        try:
            val = comp.get_editor_property(prop)
        except Exception:
            continue

        if val is None:
            continue

        val_str = safe_str(val)

        # Skip multicast delegate objects ("Unbound" means no bindings)
        if 'Unbound' in val_str and 'MulticastDelegate' in val_str:
            continue
        # Skip delegate properties by checking the type, not the value string
        val_type = type(val).__name__
        if 'delegate' in val_type.lower() or 'MulticastDelegate' in val_type:
            continue

        # Compare against default — only output if different
        if default_comp:
            try:
                default_val = default_comp.get_editor_property(prop)
                if _cmp_str(val) == _cmp_str(default_val):
                    continue
            except Exception:
                pass

        # Truncate very long values
        if len(val_str) > 150:
            val_str = val_str[:150] + "..."

        out(f"    {prop} = {val_str}")
        printed += 1

    if printed == 0:
        out(f"    (all default values)")


# ── GRAPHS ──────────────────────────────────────────────────────

def extract_graphs(bp):
    out("\n── GRAPHS & FUNCTIONS ─────────────────────────────────")

    found_graphs = []   # (name, class, source)
    found_functions = []
    debug_trace = []

    def _add(target, name, cls, source):
        for existing_name, existing_cls, _ in target:
            if existing_name == name and existing_cls == cls:
                return
        target.append((name, cls, source))
        debug_trace.append(f"  + {source}: {name} ({cls})")

    def _classify(g, prefer='graph'):
        gname = g.get_name() if hasattr(g, 'get_name') else str(g)
        gclass = g.get_class().get_name() if hasattr(g, 'get_class') else '?'
        return gname, gclass

    lib = getattr(unreal, 'BlueprintEditorLibrary', None)

    # Method 1: BlueprintEditorLibrary.find_event_graph
    if lib:
        try:
            eg = lib.find_event_graph(bp)
            if eg:
                gname, gclass = _classify(eg)
                _add(found_graphs, gname or "EventGraph", gclass, "find_event_graph")
        except Exception as e:
            debug_trace.append(f"  ! find_event_graph: {e}")

    # Method 2: property enumeration (multiple candidate attr names)
    page_attrs = [
        ('ubergraph_pages',       'graphs',    'prop:ubergraph_pages'),
        ('event_graphs',          'graphs',    'prop:event_graphs'),
        ('function_graphs',       'functions', 'prop:function_graphs'),
        ('macro_graphs',          'functions', 'prop:macro_graphs'),
        ('delegate_signature_graphs', 'functions', 'prop:delegate_signature_graphs'),
        ('interface_graphs',      'functions', 'prop:interface_graphs'),
        ('intermediate_generated_graphs', 'graphs', 'prop:intermediate_generated_graphs'),
    ]
    for attr, bucket, src in page_attrs:
        target = found_graphs if bucket == 'graphs' else found_functions
        # Try get_editor_property
        try:
            graphs = bp.get_editor_property(attr)
            if graphs:
                for g in graphs:
                    gname, gclass = _classify(g)
                    _add(target, gname, gclass, src)
        except Exception:
            pass
        # Try getattr (in case property is blocked for editor)
        try:
            graphs = getattr(bp, attr, None)
            if graphs and hasattr(graphs, '__iter__'):
                for g in graphs:
                    gname, gclass = _classify(g)
                    _add(target, gname, gclass, src + ':getattr')
        except Exception:
            pass

    # Method 3: dir() scan — catch any graph-ish attr we missed.
    # UE sometimes exposes these under unusual names; scoop up anything that
    # returns a list of objects with a get_name().
    for attr in sorted(dir(bp)):
        if attr.startswith('_'):
            continue
        lname = attr.lower()
        if 'graph' not in lname and 'page' not in lname:
            continue
        # Skip ones we already probed
        if attr in [a[0] for a in page_attrs]:
            continue
        try:
            val = getattr(bp, attr, None)
            if not val or not hasattr(val, '__iter__') or isinstance(val, (str, bytes)):
                continue
            for g in val:
                if not hasattr(g, 'get_name'):
                    continue
                gname, gclass = _classify(g)
                target = found_functions if ('function' in lname or 'macro' in lname) else found_graphs
                _add(target, gname, gclass, f"scan:{attr}")
        except Exception:
            pass

    # Method 4: KismetEditorUtilities / BlueprintEditorLibrary.find_graph with known names.
    # Many BPs use non-standard graph names; this is a broad list. Unknown names are silently skipped.
    if lib:
        known = [
            # Common event graphs / pages
            "EventGraph", "TickGraph", "PlayerInputGraph", "InputGraph", "InputActionGraph",
            # Construction
            "ConstructionScript", "Construction Script", "UserConstructionScript",
            # AI/Animation
            "AnimGraph", "StateMachineGraph",
            # Common input actions
            "InpActEvt_MoveForward_K2Node_InputAxisEvent_0",
        ]
        for gname in known:
            try:
                g = lib.find_graph(bp, gname)
                if g:
                    gclass = g.get_class().get_name()
                    # Classify heuristically: "Graph" in name → graph; else function
                    target = found_graphs if ('graph' in gname.lower()) else found_functions
                    _add(target, gname, gclass, f"find_graph:{gname}")
            except Exception:
                pass

    # Method 5: unreal.KismetEditorUtilities.get_all_graphs / .get_function_graphs (if exposed)
    kis = getattr(unreal, 'KismetEditorUtilities', None)
    if kis:
        for method in ['get_all_graphs', 'get_function_graphs', 'get_ubergraph_pages']:
            fn = getattr(kis, method, None)
            if not fn:
                continue
            try:
                result = fn(bp)
                if result and hasattr(result, '__iter__'):
                    for g in result:
                        gname, gclass = _classify(g)
                        target = found_functions if 'function' in method else found_graphs
                        _add(target, gname, gclass, f"kismet:{method}")
            except Exception:
                pass

    # Method 6: Generated-class callable diff (reliable fallback).
    # UBlueprint.function_graphs is an editor-only TArray and often returns
    # empty when the BP isn't open in the editor — that's why we were only
    # catching UserConstructionScript (from the known-names list). The
    # compiled UFunctions are always present on the generated class though,
    # so diffing child_cdo callable attrs against the ancestor chain is a
    # bulletproof way to recover user-authored functions.
    # Uses Python MRO for the ancestor walk — this env's BlueprintGeneratedClass
    # doesn't expose get_super_class().
    gen_cls = None
    gc_attr = getattr(bp, 'generated_class', None)
    if callable(gc_attr):
        try: gen_cls = gc_attr()
        except Exception: gen_cls = None
    if gen_cls is None:
        try: gen_cls = bp.get_editor_property('generated_class')
        except Exception: gen_cls = None
    if gen_cls is not None:
        try:
            child_cdo = unreal.get_default_object(gen_cls)
            if child_cdo:
                inherited = _collect_inherited_attrs(child_cdo)
                for attr in sorted(dir(child_cdo)):
                    if attr.startswith('_'):
                        continue
                    if attr in inherited:
                        continue
                    try:
                        val = getattr(child_cdo, attr, None)
                    except Exception:
                        continue
                    if not callable(val):
                        continue
                    # Skip anything the child also exposes as a UPROPERTY —
                    # those were already reported as variables.
                    try:
                        child_cdo.get_editor_property(attr)
                        continue  # it's a property, not a function
                    except Exception:
                        pass
                    _add(found_functions, attr, 'UFunction', 'gen_class_diff')
        except Exception as e:
            debug_trace.append(f"  ! gen_class_diff: {e}")

    # Output
    if found_graphs:
        out(f"\n  Graphs ({len(found_graphs)}):")
        for gname, gclass, src in found_graphs:
            tag = f"  [via {src}]" if DEBUG else ""
            out(f"    {gname}  ({gclass}){tag}")

    if found_functions:
        out(f"\n  Functions ({len(found_functions)}):")
        for gname, gclass, src in found_functions:
            tag = f"  [via {src}]" if DEBUG else ""
            out(f"    {gname}  ({gclass}){tag}")

    if not found_graphs and not found_functions:
        out("\n  (no graphs enumerated)")

    if DEBUG:
        out("\n  [DEBUG] Graph enumeration trace:")
        for line in debug_trace:
            out(line)
        out("\n  [DEBUG] graph-like attrs on BP object:")
        for attr in sorted(dir(bp)):
            lname = attr.lower()
            if 'graph' in lname or 'page' in lname or 'func' in lname:
                try:
                    val = getattr(bp, attr, "N/A")
                    out(f"    bp.{attr} = {safe_str(val)}")
                except Exception:
                    out(f"    bp.{attr} = (error reading)")


# ── VARIABLE CROSS-REFERENCES ──────────────────────────────────

def _iter_bp_graphs(bp):
    """Yield every UEdGraph we can reach on a UBlueprint."""
    seen_ids = set()
    for attr in ['ubergraph_pages', 'event_graphs', 'function_graphs',
                 'macro_graphs', 'delegate_signature_graphs', 'interface_graphs',
                 'intermediate_generated_graphs']:
        for accessor in ('get_editor_property', 'getattr'):
            try:
                g_list = bp.get_editor_property(attr) if accessor == 'get_editor_property' else getattr(bp, attr, None)
            except Exception:
                g_list = None
            if not g_list or not hasattr(g_list, '__iter__'):
                continue
            for g in g_list:
                gid = id(g)
                if gid in seen_ids:
                    continue
                seen_ids.add(gid)
                yield g


def _iter_graph_nodes(graph):
    """Yield nodes inside a graph, trying several accessor shapes."""
    for accessor in ('nodes', 'get_nodes'):
        try:
            v = getattr(graph, accessor, None)
            if callable(v):
                v = v()
            if v and hasattr(v, '__iter__'):
                for n in v:
                    yield n
                return
        except Exception:
            continue
    # Last-ditch: get_editor_property('nodes')
    try:
        v = graph.get_editor_property('nodes')
        if v and hasattr(v, '__iter__'):
            for n in v:
                yield n
    except Exception:
        pass


def extract_variable_refs(bp):
    """Walk every graph and report, per variable, which graphs read/write it.
    Big value for AI payloads: instead of asking the model to scan every node
    to find 'where is is_crouched used', we hand it the answer directly.

    Degrades gracefully: if the BP isn't loaded in the editor, graph.nodes
    tends to return empty and we simply skip the section rather than emit
    a misleading 'no references' output."""
    refs = {}  # var_name -> {'reads': set[str], 'writes': set[str]}
    walked_any_nodes = False

    for graph in _iter_bp_graphs(bp):
        try:
            gname = graph.get_name()
        except Exception:
            gname = '?'
        for node in _iter_graph_nodes(graph):
            walked_any_nodes = True
            try:
                ncls = node.get_class().get_name()
            except Exception:
                continue
            is_get = ncls == 'K2Node_VariableGet'
            is_set = ncls == 'K2Node_VariableSet'
            if not (is_get or is_set):
                continue
            # Pull the variable name off the FMemberReference.
            try:
                vref = node.get_editor_property('variable_reference')
                mname = vref.get_editor_property('member_name') if vref else None
            except Exception:
                mname = None
            if not mname:
                continue
            var_name = str(mname)
            bucket = 'reads' if is_get else 'writes'
            refs.setdefault(var_name, {'reads': set(), 'writes': set()})[bucket].add(gname)

    if not walked_any_nodes:
        # Nothing to report — editor graphs weren't loaded. Stay silent.
        return
    if not refs:
        out("\n── VARIABLE REFERENCES ────────────────────────────────")
        out("  (no variable get/set nodes found across graphs)")
        return

    out("\n── VARIABLE REFERENCES ────────────────────────────────")
    out("  (cross-refs from graph node walk — reads = Get, writes = Set)\n")
    for var_name in sorted(refs.keys()):
        entry = refs[var_name]
        reads = sorted(entry['reads'])
        writes = sorted(entry['writes'])
        out(f"    {var_name}:")
        if reads:
            out(f"      reads : {', '.join(reads)}")
        if writes:
            out(f"      writes: {', '.join(writes)}")


# ════════════════════════════════════════════════════════════════
#  ASSET INSPECTORS (non-Blueprint)
# ════════════════════════════════════════════════════════════════

def inspect_asset(asset):
    if isinstance(asset, unreal.AnimSequence):
        inspect_anim_sequence(asset)
    elif isinstance(asset, unreal.SkeletalMesh):
        inspect_skeletal_mesh(asset)
    elif isinstance(asset, unreal.Skeleton):
        inspect_skeleton(asset)
    elif isinstance(asset, unreal.IKRetargeter):
        inspect_ik_retargeter(asset)
    elif isinstance(asset, unreal.IKRigDefinition):
        inspect_ik_rig(asset)
    else:
        out(f"\n[Generic Property Dump for {asset.get_class().get_name()}]")
        for prop in sorted(dir(asset)):
            if prop.startswith("_"):
                continue
            try:
                val = asset.get_editor_property(prop)
                val_str = safe_str(val)
                out(f"  {prop} = {val_str}")
            except Exception:
                pass


def inspect_anim_sequence(anim):
    out(f"\n[Animation Sequence]")
    skeleton = safe_get(anim, "skeleton")
    out(f"  Skeleton    : {skeleton.get_name() if skeleton else 'None'}")

    val, _ = find_first(anim, ["target_frame_rate", "frame_rate", "sampling_frame_rate"])
    if val is not None:
        out(f"  Frame Rate  : {val}")

    val, _ = find_first(anim, ["sequence_length", "play_length", "duration"])
    if val is not None:
        out(f"  Length      : {val:.3f} sec")

    notifies = safe_get(anim, "notifies")
    if notifies:
        out(f"\n  Notifies ({len(notifies)}):")
        for n in notifies:
            time = safe_get(n, "link_value") or safe_get(n, "trigger_time") or "?"
            notify = safe_get(n, "notify")
            name = notify.get_class().get_name() if notify else safe_get(n, "notify_name") or "None"
            out(f"    [{time}s] {name}")
    else:
        out(f"\n  Notifies: none")

    try:
        dmi = safe_get(anim, "data_model_interface")
        if dmi and hasattr(dmi, 'get_bone_track_names'):
            tracks = dmi.get_bone_track_names()
            out(f"\n  Bone Tracks ({len(tracks)}):")
            for b in tracks:
                out(f"    {b}")
    except Exception:
        pass


def inspect_skeletal_mesh(mesh):
    out(f"\n[Skeletal Mesh]")
    skeleton = safe_get(mesh, "skeleton")
    out(f"  Skeleton  : {skeleton.get_name() if skeleton else 'None'}")

    materials = safe_get(mesh, "materials")
    if materials:
        out(f"\n  Materials ({len(materials)}):")
        for i, mat in enumerate(materials):
            slot = safe_get(mat, "material_slot_name")
            iface = safe_get(mat, "material_interface")
            out(f"    [{i}] {slot} -> {iface.get_name() if iface else 'None'}")

    sockets = safe_get(mesh, "sockets")
    if sockets:
        out(f"\n  Sockets ({len(sockets)}):")
        for s in sockets:
            out(f"    {safe_get(s, 'socket_name')}  (bone: {safe_get(s, 'bone_name')})")


def inspect_skeleton(skeleton):
    out(f"\n[Skeleton]")
    sockets = safe_get(skeleton, "sockets")
    if sockets:
        out(f"\n  Sockets ({len(sockets)}):")
        for s in sockets:
            out(f"    {safe_get(s, 'socket_name')}  (bone: {safe_get(s, 'bone_name')})")

    vbones = safe_get(skeleton, "virtual_bones")
    if vbones:
        out(f"\n  Virtual Bones ({len(vbones)}):")
        for vb in vbones:
            out(f"    {safe_get(vb, 'virtual_bone_name')}  ({safe_get(vb, 'source_bone_name')} -> {safe_get(vb, 'target_bone_name')})")


# ── IK RIG — shared helpers ──────────────────────────────────────

_IKRIG_BONE_SOURCE = {}


def _ikrig_controller(ikrig):
    """Best-effort: return an IKRigController for this asset, or None."""
    if not hasattr(unreal, 'IKRigController'):
        return None
    # UE versions expose this under different names
    for attr in ('get_controller', 'get_ik_rig_controller', 'get_controller_by_ik_rig',
                 'get_controller_for_rig'):
        fn = getattr(unreal.IKRigController, attr, None)
        if not fn:
            continue
        try:
            ctrl = fn(ikrig)
            if ctrl:
                return ctrl
        except Exception:
            continue
    # Some versions let you construct / fetch via a static helper on the asset
    try:
        ctrl = ikrig.get_editor_property('controller')
        if ctrl:
            return ctrl
    except Exception:
        pass
    return None


def _collect_ikrig_state(ikrig):
    """Resolve chains, solvers, bones and retarget_root via the controller first,
    then fall back to asset properties. Returns (chains, solvers, bones, root).
    `bones` is a list of (name, parent_name_or_None)."""
    chains, solvers, bones = [], [], []
    retarget_root = None

    ctrl = _ikrig_controller(ikrig)

    # ── Chains ──
    if ctrl:
        for attr in ('get_retarget_chains', 'get_all_retarget_chains',
                     'get_all_chains', 'get_chains'):
            fn = getattr(ctrl, attr, None)
            if not fn:
                continue
            try:
                result = fn()
                if result is not None:
                    chains = list(result)
                    if chains:
                        break
            except Exception:
                continue

    if not chains:
        # Asset-level fallback
        for prop in ('retarget_chains', 'chains'):
            val = safe_get(ikrig, prop)
            if val:
                chains = list(val)
                break
        if not chains:
            rd = safe_get(ikrig, 'retarget_definition')
            if rd:
                val = safe_get(rd, 'bone_chains') or safe_get(rd, 'chains')
                if val:
                    chains = list(val)

    # ── Retarget root ──
    if ctrl:
        for attr in ('get_retarget_root', 'get_retarget_root_bone'):
            fn = getattr(ctrl, attr, None)
            if not fn:
                continue
            try:
                v = fn()
                if v and str(v) not in ('None', ''):
                    retarget_root = str(v)
                    break
            except Exception:
                continue
    if not retarget_root:
        rd = safe_get(ikrig, 'retarget_definition')
        if rd:
            v = safe_get(rd, 'root_bone')
            if v and str(v) not in ('None', ''):
                retarget_root = str(v)

    # ── Solvers ──
    if ctrl:
        # List-style accessors first (simplest contract)
        for attr in ('get_all_solvers', 'get_solvers', 'get_solver_array', 'get_solver_stack'):
            fn = getattr(ctrl, attr, None)
            if not fn:
                continue
            try:
                r = fn()
                if r:
                    solvers = list(r)
                    break
            except Exception:
                continue
        # Count + index accessors
        if not solvers:
            count_fn = None
            for cn in ('get_num_solvers', 'get_solver_count', 'get_num_solver_stack',
                       'get_num_solver', 'get_solver_stack_size'):
                count_fn = getattr(ctrl, cn, None)
                if count_fn:
                    break
            get_fn = None
            for gn in ('get_solver_at_index', 'get_solver_at', 'get_solver',
                       'get_solver_by_index'):
                get_fn = getattr(ctrl, gn, None)
                if get_fn:
                    break
            if count_fn and get_fn:
                try:
                    n = int(count_fn())
                    for i in range(n):
                        try:
                            s = get_fn(i)
                            if s:
                                solvers.append(s)
                        except Exception:
                            continue
                except Exception:
                    pass

    if not solvers:
        for prop in ('solver_stack', 'solvers'):
            v = struct_get(ikrig, prop)
            if v:
                try:
                    solvers = list(v)
                    break
                except Exception:
                    continue

    # ── Bones — go through the FIKRigSkeleton struct the controller exposes ──
    bone_source = None

    # First try direct controller methods that return bone names/parents arrays.
    if ctrl:
        direct_name_fns = ('get_bone_names', 'get_all_bone_names', 'get_skeleton_bone_names')
        direct_parent_fns = ('get_parent_indices', 'get_bone_parent_indices', 'get_skeleton_parent_indices')
        got_names, got_parents, used_nm = None, None, None
        for nm in direct_name_fns:
            fn = getattr(ctrl, nm, None)
            if fn:
                try:
                    v = fn()
                    if v:
                        got_names = [str(x) for x in list(v)]
                        used_nm = nm
                        break
                except Exception:
                    continue
        if got_names:
            for nm in direct_parent_fns:
                fn = getattr(ctrl, nm, None)
                if fn:
                    try:
                        v = fn()
                        if v is not None:
                            got_parents = list(v)
                            break
                    except Exception:
                        continue
            if got_parents is None:
                got_parents = [-1] * len(got_names)
            for i, nm in enumerate(got_names):
                pi = got_parents[i] if i < len(got_parents) else -1
                try: pi = int(pi)
                except Exception: pi = -1
                parent = got_names[pi] if 0 <= pi < len(got_names) else None
                bones.append((nm, parent))
            if bones:
                bone_source = f"IKRigController.{used_nm}()"

    if not bones and ctrl:
        for attr in ('get_skeleton', 'get_ik_rig_skeleton', 'get_asset_skeleton',
                     'get_current_skeleton'):
            fn = getattr(ctrl, attr, None)
            if not fn:
                continue
            try:
                skel_struct = fn()
            except Exception:
                continue
            if not skel_struct:
                continue
            # Struct fields aren't always editor properties; use struct_get
            names = struct_get(skel_struct, 'bone_names') or []
            parents = struct_get(skel_struct, 'parent_indices') or []
            try:
                names = [str(n) for n in names]
                parents = list(parents)
                if names:
                    for i, nm in enumerate(names):
                        pi = parents[i] if i < len(parents) else -1
                        try:
                            pi = int(pi)
                        except Exception:
                            pi = -1
                        parent = names[pi] if 0 <= pi < len(names) else None
                        bones.append((nm, parent))
                    if bones:
                        bone_source = f"IKRigController.{attr}()"
                        break
            except Exception:
                bones = []
                continue

    # ── Bone fallback: the asset itself stores a `skeleton` FIKRigSkeleton ──
    if not bones:
        for prop in ('skeleton', 'ik_rig_skeleton', 'rig_skeleton'):
            skel_struct = struct_get(ikrig, prop)
            if not skel_struct:
                continue
            names = struct_get(skel_struct, 'bone_names') or []
            parents = struct_get(skel_struct, 'parent_indices') or []
            try:
                names = [str(n) for n in names]
                parents = list(parents)
                if names:
                    for i, nm in enumerate(names):
                        pi = parents[i] if i < len(parents) else -1
                        try:
                            pi = int(pi)
                        except Exception:
                            pi = -1
                        parent = names[pi] if 0 <= pi < len(names) else None
                        bones.append((nm, parent))
                    if bones:
                        bone_source = f"asset.{prop}.bone_names"
                        break
            except Exception:
                bones = []
                continue

    # ── Bone fallback: external editor libraries / subsystems ──
    # (SkeletalMesh/Skeleton classes expose almost nothing in this UE version,
    #  so bone enumeration has to come from helper classes.)
    if not bones:
        mesh = safe_get(ikrig, 'preview_skeletal_mesh')
        if not mesh and ctrl:
            try: mesh = ctrl.get_skeletal_mesh()
            except Exception: mesh = None
        skel_asset = safe_get(mesh, 'skeleton') if mesh else None

        def _try(label, fn):
            try:
                v = fn()
                if v: return list(v), label
            except Exception:
                pass
            return None, None

        # AnimationLibrary — hoisted here so the SkeletonModifier probe below
        # can reference it for the AnimSequence-based parent fallback.
        al = getattr(unreal, 'AnimationLibrary', None)

        probes = []

        # SkeletonModifier — UE 5.3+ canonical API for bone queries.
        # Note: takes the SkeletalMesh (not the Skeleton asset).
        sm_cls = getattr(unreal, 'SkeletonModifier', None)
        if sm_cls and mesh:
            def _via_skel_modifier():
                try:
                    mod = sm_cls()
                    mod.set_skeletal_mesh(mesh)
                except Exception:
                    return None
                try:
                    raw = mod.get_all_bone_names()
                except Exception:
                    return None
                if not raw:
                    return None
                names = [str(n) for n in list(raw)]
                name_set = set(names)

                # Parent-resolution strategy chain:
                # 1) SkeletonModifier's own parent/index methods (preferred).
                # 2) AssetRegistry → find an AnimSequence on this skeleton →
                #    AnimationLibrary.find_bone_path_to_root(anim, bone).
                parent_getter = None  # fn(name) -> parent_name or None

                # --- (1) SkeletonModifier parent methods ---
                for mname in ('get_parent_name', 'get_bone_parent_name',
                              'get_parent_bone_name', 'get_bone_parent'):
                    fn = getattr(mod, mname, None)
                    if not fn:
                        continue
                    try:
                        probe = fn(names[0])
                        if probe is not None:
                            def _pg(nm, _fn=fn):
                                try:
                                    v = _fn(nm)
                                    s = str(v) if v is not None else ''
                                    return s if s and s in name_set and s != 'None' else None
                                except Exception:
                                    return None
                            parent_getter = _pg
                            break
                    except Exception:
                        continue
                # Index-based: get_bone_index(name) + get_parent_index(index)
                if parent_getter is None:
                    idx_fn = getattr(mod, 'get_bone_index', None)
                    pidx_fn = None
                    for mname in ('get_parent_index', 'get_bone_parent_index'):
                        pidx_fn = getattr(mod, mname, None)
                        if pidx_fn:
                            break
                    if idx_fn and pidx_fn:
                        def _pg_idx(nm, _i=idx_fn, _p=pidx_fn, _ns=names):
                            try:
                                idx = int(_i(nm))
                                pidx = int(_p(idx))
                                if 0 <= pidx < len(_ns):
                                    return _ns[pidx]
                            except Exception:
                                return None
                            return None
                        parent_getter = _pg_idx

                # --- (2) AnimSequence + find_bone_path_to_root ---
                if parent_getter is None:
                    find_path = getattr(al, 'find_bone_path_to_root', None) if al else None
                    anim_seq = None
                    if find_path and skel_asset:
                        try:
                            ar = unreal.AssetRegistryHelpers.get_asset_registry()
                            f = unreal.ARFilter(class_names=['AnimSequence'],
                                                recursive_classes=True,
                                                include_only_on_disk_assets=True)
                            skel_path = skel_asset.get_path_name()
                            for ad in ar.get_assets(f):
                                tag = ad.get_tag_value('Skeleton')
                                if not tag or skel_path not in str(tag):
                                    continue
                                try:
                                    anim_seq = ad.get_asset()
                                except Exception:
                                    anim_seq = None
                                if anim_seq:
                                    break
                        except Exception:
                            anim_seq = None
                    if find_path and anim_seq:
                        def _pg_anim(nm, _fp=find_path, _a=anim_seq, _ns=name_set):
                            for arg in (nm, unreal.Name(nm) if hasattr(unreal, 'Name') else nm):
                                try:
                                    path = list(_fp(_a, arg))
                                except Exception:
                                    continue
                                if len(path) >= 2:
                                    cand = str(path[1])
                                    if cand in _ns:
                                        return cand
                                return None
                            return None
                        parent_getter = _pg_anim

                pairs = [(nm, parent_getter(nm) if parent_getter else None) for nm in names]
                return pairs
            probes.append(("SkeletonModifier+parents", _via_skel_modifier))

        esml = getattr(unreal, 'EditorSkeletalMeshLibrary', None)
        if esml and mesh:
            for nm in ('get_bones', 'get_bone_names', 'get_all_bones'):
                fn = getattr(esml, nm, None)
                if fn: probes.append((f"EditorSkeletalMeshLibrary.{nm}", lambda fn=fn, m=mesh: fn(m)))

        sms_cls = getattr(unreal, 'SkeletalMeshEditorSubsystem', None)
        if sms_cls and mesh:
            try:
                sms = unreal.get_editor_subsystem(sms_cls)
            except Exception:
                sms = None
            if sms:
                for nm in ('get_bones_for_skeletal_mesh', 'get_bones', 'get_bone_names'):
                    fn = getattr(sms, nm, None)
                    if fn: probes.append((f"SkeletalMeshEditorSubsystem.{nm}", lambda fn=fn, m=mesh: fn(m)))

        if al and skel_asset:
            for nm in ('get_bone_names_from_skeleton', 'get_bone_names'):
                fn = getattr(al, nm, None)
                if fn: probes.append((f"AnimationLibrary.{nm}(skeleton)", lambda fn=fn, s=skel_asset: fn(s)))

        for label, fn in probes:
            result, used = _try(label, fn)
            if result:
                for item in result:
                    if isinstance(item, (tuple, list)) and len(item) >= 2:
                        bones.append((str(item[0]), str(item[1]) if item[1] else None))
                    else:
                        bones.append((str(item), None))
                bone_source = used
                break

    # ── Bone fallback: walk the preview mesh's Skeleton asset directly ──
    if not bones:
        mesh = safe_get(ikrig, 'preview_skeletal_mesh')
        skel_asset = safe_get(mesh, 'skeleton') if mesh else None
        if skel_asset:
            # Skeleton.bone_tree is Array<FBoneNode> with .name + .parent_index.
            tree = struct_get(skel_asset, 'bone_tree')
            if tree:
                try:
                    node_list = list(tree)
                    tmp_names, tmp_parents = [], []
                    for node in node_list:
                        nm = struct_get(node, 'name')
                        pi = struct_get(node, 'parent_index')
                        if nm is None:
                            continue
                        try: pi = int(pi) if pi is not None else -1
                        except Exception: pi = -1
                        tmp_names.append(str(nm))
                        tmp_parents.append(pi)
                    if tmp_names:
                        for i, nm in enumerate(tmp_names):
                            pi = tmp_parents[i] if i < len(tmp_parents) else -1
                            parent = tmp_names[pi] if 0 <= pi < len(tmp_names) else None
                            bones.append((nm, parent))
                        if bones:
                            bone_source = "Skeleton.bone_tree"
                except Exception:
                    bones = []

    # Stash source for diagnostics (UE Python wrappers reject attribute assignment,
    # so use a module-level dict keyed by the asset's path).
    try:
        _IKRIG_BONE_SOURCE[ikrig.get_path_name()] = bone_source or ''
    except Exception:
        pass

    # Also trigger the dump if bones loaded but no parents resolved — that means
    # the chain-fill walk has nothing to traverse and intermediate bones go unlabeled.
    parents_missing = bool(bones) and not any(p for _, p in bones)

    # When extraction misses bones, solvers, or bone parents, always print a discovery
    # dump so we can see what's actually available in this UE version.
    if ctrl and (not solvers or not bones or parents_missing):
        if parents_missing:
            out("\n  [diag] bones loaded but no parents resolved — chain-fill will fail")
            sm_cls = getattr(unreal, 'SkeletonModifier', None)
            mesh = safe_get(ikrig, 'preview_skeletal_mesh')
            if sm_cls and mesh:
                try:
                    _mod = sm_cls()
                    _mod.set_skeletal_mesh(mesh)
                    inst_members = [m for m in sorted(dir(_mod))
                                    if not m.startswith('_') and any(
                                        tok in m.lower() for tok in
                                        ('parent', 'index', 'bone', 'hierarchy'))]
                    out(f"    SkeletonModifier instance: {', '.join(inst_members)}")
                except Exception as e:
                    out(f"    (SkeletonModifier instance probe failed: {e})")
        out("\n  [diag] IKRigController bone/solver-related members:")
        for nm in sorted(dir(ctrl)):
            if nm.startswith('_'):
                continue
            low = nm.lower()
            if any(tok in low for tok in ('solver', 'bone', 'skel', 'rig')):
                out(f"    ctrl.{nm}")
        mesh = safe_get(ikrig, 'preview_skeletal_mesh')
        skel_asset = safe_get(mesh, 'skeleton') if mesh else None
        if mesh:
            mesh_members = [nm for nm in sorted(dir(mesh)) if not nm.startswith('_')]
            out(f"  [diag] Preview mesh: {mesh.get_name()} ({len(mesh_members)} members)")
            out(f"    all mesh members: {', '.join(mesh_members)}")
        if skel_asset:
            skel_members = [nm for nm in sorted(dir(skel_asset)) if not nm.startswith('_')]
            out(f"  [diag] Skeleton asset: {skel_asset.get_name()} ({len(skel_members)} members)")
            out(f"    all skel members: {', '.join(skel_members)}")
        out("  [diag] unreal module — Skeletal/Skeleton/Anim-related classes:")
        picks = [nm for nm in sorted(dir(unreal))
                 if any(tok in nm for tok in ('Skeletal', 'Skeleton', 'AnimationLibrary', 'IKRig'))]
        out(f"    {', '.join(picks)}")
        for cls_name in ('SkeletonModifier', 'SkeletalMeshUtilitiesLibrary',
                         'EditorSkeletalMeshLibrary', 'AnimationLibrary',
                         'SkeletalMeshEditorSubsystem', 'SkeletalMeshDescription'):
            cls = getattr(unreal, cls_name, None)
            if cls:
                members = [nm for nm in sorted(dir(cls))
                           if not nm.startswith('_') and any(
                               tok in nm.lower() for tok in ('bone', 'skel', 'ref', 'get_all', 'parent', 'index'))]
                if members:
                    out(f"    {cls_name}: {', '.join(members)}")

    return chains, solvers, bones, retarget_root


def _bone_ref_name(obj):
    """Pull a bone name out of an FBoneReference / FName / str."""
    if obj is None:
        return None
    try:
        bn = safe_get(obj, 'bone_name')
        if bn is not None and str(bn) not in ('None', ''):
            return str(bn)
    except Exception:
        pass
    s = str(obj)
    return s if s and s != 'None' else None


def _ikrig_chain_map(chains, bones=None, retarget_root=None):
    """Map bone_name -> chain_name. Uses start + end; when `bones` is provided
    (list of (name, parent) tuples), walks parent pointers from end_bone up to
    start_bone so intermediate bones inherit the chain (e.g. spine_02 → Spine).
    If `retarget_root` is given, labels that bone with its capitalized name."""
    mapping = {}
    parent_of = dict(bones) if bones else {}
    for c in chains or []:
        cname = str(safe_get(c, 'chain_name') or '')
        start = _bone_ref_name(safe_get(c, 'start_bone'))
        end = _bone_ref_name(safe_get(c, 'end_bone'))
        if start: mapping.setdefault(start, cname)
        if end: mapping.setdefault(end, cname)
        # Walk end → parent → ... → start, tagging intermediates.
        if start and end and parent_of and start != end:
            cur = parent_of.get(end)
            safety = 1000
            while cur and cur != start and safety > 0:
                mapping.setdefault(cur, cname)
                cur = parent_of.get(cur)
                safety -= 1
    if retarget_root:
        mapping.setdefault(retarget_root, retarget_root[:1].upper() + retarget_root[1:])
    return mapping


def _print_hierarchy_tree(bones, chain_map, indent="    "):
    """Render bones as an indented tree, pairing each with its retarget chain."""
    if not bones:
        out(f"  (bone hierarchy unavailable — skeleton API did not expose bones)")
        return

    children = {}
    all_names = set()
    for name, parent in bones:
        all_names.add(name)
        children.setdefault(parent, []).append(name)

    # Roots: entries whose parent is None or not present in all_names
    roots = [n for n, p in bones if p is None or p not in all_names]
    # Preserve order from original list
    seen_roots = []
    for n in [b[0] for b in bones]:
        if n in roots and n not in seen_roots:
            seen_roots.append(n)

    col_width = max(24, max((len(n) for n in all_names), default=24) + 4)

    def walk(name, depth):
        chain = chain_map.get(name, '')
        label = f"{indent}{'  ' * depth}{name}"
        pad = col_width + len(indent) + 2 * depth - len(label)
        if pad < 2:
            pad = 2
        out(f"{label}{' ' * pad}{chain}")
        for child in children.get(name, []):
            walk(child, depth + 1)

    for root in seen_roots:
        walk(root, 0)


# ── IK RIG inspector ────────────────────────────────────────────

def inspect_ik_rig(ikrig):
    out(f"\n  Kind               : IK Rig")

    mesh = safe_get(ikrig, "preview_skeletal_mesh")
    skel = safe_get(mesh, 'skeleton') if mesh else None
    chains, solvers, bones, retarget_root = _collect_ikrig_state(ikrig)

    out(f"  Preview Mesh       : {mesh.get_name() if mesh else 'None'}")
    out(f"  Skeleton           : {skel.get_name() if skel else 'None'}")
    if retarget_root:
        out(f"  Retarget Root      : {retarget_root}")

    # ── HIERARCHY ──
    out("\n── HIERARCHY ──────────────────────────────────────────")
    try:
        bone_source = _IKRIG_BONE_SOURCE.get(ikrig.get_path_name(), '') or 'unknown'
    except Exception:
        bone_source = 'unknown'
    out(f"  Total bones        : {len(bones)} (source: {bone_source})")
    out(f"  Total solvers      : {len(solvers)}")
    out(f"  Total chains       : {len(chains)}")
    out("")
    out(f"  {'Rig Element':<28}    Retarget Chain")
    out(f"  {'-' * 28}    {'-' * 20}")
    chain_map = _ikrig_chain_map(chains, bones, retarget_root)
    if bones:
        _print_hierarchy_tree(bones, chain_map)
    else:
        out("  (bone tree unavailable — listing chain endpoints instead)")
        for c in chains:
            cname = safe_get(c, 'chain_name') or ''
            start = _bone_ref_name(safe_get(c, 'start_bone'))
            end = _bone_ref_name(safe_get(c, 'end_bone'))
            if start: out(f"    {start:<28}    {cname}")
            if end and end != start: out(f"    {end:<28}    {cname}")

    # ── SOLVER STACK ──
    out("\n── SOLVER STACK ───────────────────────────────────────")
    if solvers:
        out(f"  Found {len(solvers)} solver(s):")
        for i, s in enumerate(solvers, 1):
            try:
                cls = s.get_class().get_name()
            except Exception:
                cls = type(s).__name__
            label = _solver_friendly_name(cls)
            out(f"    {i} - {label}  ({cls})")
    else:
        out("  (no solvers configured)")

    # ── IK RETARGETING ──
    out("\n── IK RETARGETING ─────────────────────────────────────")
    if chains:
        out(f"  Found {len(chains)} chain(s):")
        out(f"    {'Chain Name':<20} {'Start Bone':<20} {'End Bone':<20} {'IK Goal':<20}")
        out(f"    {'-'*20} {'-'*20} {'-'*20} {'-'*20}")
        for c in chains:
            cname = str(safe_get(c, 'chain_name') or '')
            start = _bone_ref_name(safe_get(c, 'start_bone')) or '—'
            end = _bone_ref_name(safe_get(c, 'end_bone')) or '—'
            goal = str(safe_get(c, 'ik_goal_name') or 'None')
            out(f"    {cname:<20} {start:<20} {end:<20} {goal:<20}")
    else:
        out("  (no retarget chains defined)")

    # ── ASSET BROWSER ── (reuses AnimBP logic)
    out("\n── ASSET BROWSER (COMPATIBLE ANIMATIONS) ──────────────")
    if not INCLUDE_ASSET_BROWSER:
        out("  (skipped — set INCLUDE_ASSET_BROWSER = True at the top of the script to include)")
    elif skel:
        _scan_skeleton_compatible_anims(skel)
    else:
        out("  (no skeleton on preview mesh — cannot list compatible animations)")

    # ── PREVIEW SETTINGS ── (reuses AnimBP default-diff extractor)
    extract_animbp_preview_settings(ikrig)

    # ── IK DETAILS ──
    _extract_ik_rig_details(solvers, bones, chain_map, _ikrig_controller(ikrig), retarget_root)


def _solver_friendly_name(class_name):
    table = {
        'IKRigFBIKSolver': 'Full Body IK',
        'IKRig_FBIKSolver': 'Full Body IK',
        'IKRigPBIKSolver': 'Full Body IK',
        'IKRig_PBIKSolver': 'Full Body IK',
        'IKRig_LimbSolver': 'Limb IK',
        'IKRigLimbSolver': 'Limb IK',
        'IKRig_BodyMover': 'Body Mover',
        'IKRig_SetTransform': 'Set Transform',
        'IKRig_CCDIK': 'CCD IK',
        'IKRig_FABRIKSolver': 'FABRIK',
    }
    return table.get(class_name, class_name.replace('IKRig_', '').replace('IKRig', ''))


def _emit_bone_detail_blocks(bones, chain_map=None, ctrl=None, retarget_root=None, prefix=''):
    """Emit `[Bone — name]` blocks with parent, chain, excluded, goal, bone_settings.
    `prefix` is prepended to the bone-block label (e.g. 'Target · ' or 'Source · ')."""
    if not bones:
        return
    chain_map = chain_map or {}
    for name, parent in bones:
        lines = []
        if parent:
            lines.append(f"parent = {parent}")
        ch = chain_map.get(name)
        if ch:
            lines.append(f"retarget_chain = {ch}")
        if name == retarget_root:
            lines.append("is_retarget_root = True")
        if ctrl:
            try:
                if ctrl.get_bone_excluded(name):
                    lines.append("excluded = True")
            except Exception:
                pass
            try:
                goal = ctrl.get_goal_name_for_bone(name)
                goal_s = str(goal) if goal else ''
                if goal_s and goal_s.lower() not in ('none', ''):
                    lines.append(f"goal = {goal_s}")
            except Exception:
                pass
            try:
                bs = ctrl.get_bone_settings(name)
            except Exception:
                bs = None
            if bs:
                lines.append(f"bone_settings = {type(bs).__name__}")
        out(f"\n  [Bone — {prefix}{name}]")
        if lines:
            for ln in lines:
                out(f"    {ln}")
        else:
            out("    (no overrides)")


def _extract_ik_rig_details(solvers, bones=None, chain_map=None, ctrl=None, retarget_root=None):
    """Dump per-solver and per-bone non-default properties."""
    out("\n── IK RIG DETAILS ─────────────────────────────────────")
    out("  (only non-default values are shown)")

    # Solver details
    if solvers:
        for i, s in enumerate(solvers, 1):
            try:
                cls_obj = s.get_class()
                cls = cls_obj.get_name()
            except Exception:
                out(f"\n  [Solver {i}] (unreadable)")
                continue
            label = _solver_friendly_name(cls)
            out(f"\n  [Solver {i} — {label}] ({cls})")
            _print_component_props(s)

    _emit_bone_detail_blocks(bones, chain_map, ctrl, retarget_root)


# ── IK RETARGETER inspector ─────────────────────────────────────

def inspect_ik_retargeter(retargeter):
    out(f"\n  Kind               : IK Retargeter")

    source_ik = safe_get(retargeter, "source_ik_rig_asset") or safe_get(retargeter, "source_ik_rig")
    target_ik = safe_get(retargeter, "target_ik_rig_asset") or safe_get(retargeter, "target_ik_rig")
    src_mesh = safe_get(retargeter, "source_preview_mesh")
    tgt_mesh = safe_get(retargeter, "target_preview_mesh")
    out(f"  Source IK Rig      : {source_ik.get_name() if source_ik else 'None'}")
    out(f"  Target IK Rig      : {target_ik.get_name() if target_ik else 'None'}")
    if src_mesh: out(f"  Source Mesh        : {src_mesh.get_name()}")
    if tgt_mesh: out(f"  Target Mesh        : {tgt_mesh.get_name()}")

    # Collect rig state up-front so hierarchy + details share it (and we only
    # pay the SkeletonModifier cost once per rig).
    src_chains, _, src_bones, src_rr = (
        _collect_ikrig_state(source_ik) if source_ik else ([], [], [], None))
    tgt_chains, _, tgt_bones, tgt_rr = (
        _collect_ikrig_state(target_ik) if target_ik else ([], [], [], None))
    src_chain_map = _ikrig_chain_map(src_chains, src_bones, src_rr)
    tgt_chain_map = _ikrig_chain_map(tgt_chains, tgt_bones, tgt_rr)

    # ── OP STACK ──
    out("\n── OP STACK ───────────────────────────────────────────")
    ops = (safe_get(retargeter, 'op_stack') or safe_get(retargeter, 'retargeter_op_stack')
           or safe_get(retargeter, 'ops') or [])
    if ops:
        out(f"  Found {len(ops)} op(s):")
        for i, op in enumerate(ops, 1):
            try:
                cls = op.get_class().get_name()
            except Exception:
                cls = type(op).__name__
            out(f"    {i} - {cls}")
    else:
        out("  (no ops configured or op stack API not exposed)")

    # ── HIERARCHY ──
    tgt_skel = safe_get(tgt_mesh, 'skeleton') if tgt_mesh else None
    src_skel = safe_get(src_mesh, 'skeleton') if src_mesh else None
    out("\n── HIERARCHY ──────────────────────────────────────────")
    if src_bones:
        out("  [Source Rig]")
        out(f"  {'Rig Element':<28}    Retarget Chain")
        out(f"  {'-' * 28}    {'-' * 20}")
        _print_hierarchy_tree(src_bones, src_chain_map)
    elif source_ik:
        out("  [Source Rig] (hierarchy unavailable)")
    if tgt_bones:
        out("\n  [Target Rig]")
        out(f"  {'Rig Element':<28}    Retarget Chain")
        out(f"  {'-' * 28}    {'-' * 20}")
        _print_hierarchy_tree(tgt_bones, tgt_chain_map)
    elif target_ik:
        out("\n  [Target Rig] (hierarchy unavailable)")
    if not source_ik and not target_ik:
        out("  (no IK rigs set)")

    # ── IK RETARGETING (paired chains) ──
    out("\n── IK RETARGETING ─────────────────────────────────────")
    try:
        controller = unreal.IKRetargeterController.get_controller(retargeter)
    except Exception:
        controller = None
    mapped = False
    if controller:
        for method in ('get_all_chain_mappings', 'get_chain_mappings', 'get_all_chain_settings'):
            fn = getattr(controller, method, None)
            if not fn:
                continue
            try:
                result = fn()
            except Exception:
                continue
            if result and hasattr(result, '__len__') and len(result) > 0:
                out(f"  Found {len(result)} chain mapping(s):")
                out(f"    {'Source Chain':<24}    {'Target Chain':<24}")
                out(f"    {'-'*24}    {'-'*24}")
                for item in result:
                    src = safe_get(item, 'source_chain') or safe_get(item, 'source_chain_name')
                    tgt = safe_get(item, 'target_chain') or safe_get(item, 'target_chain_name')
                    out(f"    {str(src or '—'):<24} →  {str(tgt or '—'):<24}")
                mapped = True
                break
    if not mapped:
        out("  (chain mappings unavailable — controller API varies by UE version)")

    # ── ASSET BROWSER ── (use target skeleton)
    out("\n── ASSET BROWSER (COMPATIBLE ANIMATIONS) ──────────────")
    if not INCLUDE_ASSET_BROWSER:
        out("  (skipped — set INCLUDE_ASSET_BROWSER = True at the top of the script to include)")
    elif tgt_skel:
        _scan_skeleton_compatible_anims(tgt_skel)
    elif src_skel:
        _scan_skeleton_compatible_anims(src_skel)
    else:
        out("  (no skeleton available — cannot list compatible animations)")

    # ── PREVIEW SETTINGS ──
    extract_animbp_preview_settings(retargeter)

    # ── DETAILS ──
    out("\n── IK RETARGETER DETAILS ──────────────────────────────")
    out("  (asset-level fields — mirrors the UE5 Details panel)")

    # Asset-level fields (what the user sees in the Details panel when the
    # retargeter asset itself is selected). Listed in the order UE5 shows them.
    asset_fields = [
        ('source_ik_rig_asset',       'Source IK Rig Asset'),
        ('source_preview_mesh',       'Source Preview Mesh'),
        ('target_ik_rig_asset',       'Target IK Rig Asset'),
        ('target_preview_mesh',       'Target Preview Mesh'),
        ('target_mesh_offset',        'Target Mesh Offset'),
        ('target_mesh_scale',         'Target Mesh Scale'),
        ('source_mesh_offset',        'Source Mesh Offset'),
        ('preview_visibility',        'Preview Visibility'),
        ('skeleton_preview',          'Skeleton Preview'),
        ('source_skeleton_override',  'Source Skeleton Override'),
        ('target_skeleton_override',  'Target Skeleton Override'),
        ('root_settings',             'Root Lock Settings'),
        ('global_settings',           'Global Settings'),
        ('debug_settings',            'Debug Settings'),
        ('controller_class',          'Controller Class'),
        ('retarget_phases',           'Retarget Phases'),
    ]
    printed = 0
    for prop, label in asset_fields:
        val = safe_get(retargeter, prop)
        if val is None:
            continue
        vs = _display_val(val)
        if vs in ('None', ''):
            continue
        out(f"  {label:<30}: {vs}")
        printed += 1
    if printed == 0:
        out("  (all default values)")

    # Op details — per-op non-default properties
    if ops:
        for i, op in enumerate(ops, 1):
            try:
                cls = op.get_class().get_name()
            except Exception:
                cls = type(op).__name__
            out(f"\n  [Op {i}] ({cls})")
            _print_component_props(op)

    # Per-bone detail blocks — NodeLens renders these with opt-in checkboxes.
    # Prefixed so source/target bones with identical names stay distinct.
    src_ctrl = _ikrig_controller(source_ik) if source_ik else None
    tgt_ctrl = _ikrig_controller(target_ik) if target_ik else None
    _emit_bone_detail_blocks(src_bones, src_chain_map, src_ctrl, src_rr, prefix='Source · ')
    _emit_bone_detail_blocks(tgt_bones, tgt_chain_map, tgt_ctrl, tgt_rr, prefix='Target · ')


# ════════════════════════════════════════════════════════════════
run()