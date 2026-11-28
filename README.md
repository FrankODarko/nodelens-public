# NodeLens — Unreal Engine AI Toolkit

A toolkit for extracting and visualizing Unreal Engine 5 data with AI-assisted analysis.

- **`nodelens.html`** — Main HTML shell (links the CSS/JS files below + a small inline fusion-shell helper script)
- **CSS** (loaded in order): `nl-shell.css` (vars + shell layout), `nl-parser.css` (chips, output, graph view, pins), `nl-modals.css` (settings/AI/debug/history/diff), `nl-inspector.css` (inspector page)
- **JS** (loaded in order — all functions are global): `nl-core.js` (state, debug log, JSON extract), `nl-ai.js` (AI providers + settings + tabs), `nl-parsers.js` (all parse modes + connections + plain text + card render), `nl-graph.js` (graph view, parse flow, nav, copy/save), `nl-history.js` (history, diff, search, splitter, pages), `nl-inspector.js` (asset inspector + init)
- **`asset_inspector.py`** — UE5 Python script that extracts Blueprint panel data (Components, Variables, Details, Graphs) as structured text
- **`nl-cli.js`** — Command-line front end for AI agents and scripts: `node nl-cli.js --clipboard` prints the same Plain Text as the app, with no browser. Loads the `nl-*.js` parsers unchanged.

---

## Asset Inspector (`asset_inspector.py`)

A Python script that runs inside UE5's Python environment to extract Blueprint and asset data as AI-readable text.

### Setup

1. Enable the **Python Editor Script Plugin** in UE5 (Edit → Plugins)
2. Select an asset in the Content Browser
3. Run via Output Log (set to Cmd mode): `py "C:\path\to\asset_inspector.py"`
4. Output prints to the log and saves to `inspector_output.txt`

### Modes & Flags

Set the `MODE` variable at the top of the script. Flip `INCLUDE_ASSET_BROWSER = False` to skip the heavy AssetRegistry scan (useful for skeletons with thousands of compatible animations).

| Mode | Output |
|------|--------|
| `"all"` | Components + Variables + Graphs + Details |
| `"components"` | Component tree with hierarchy and origin tags |
| `"variables"` | Variables list with current values (smart-diffed against base class) |
| `"details"` | Full non-default properties for each component |
| `"graphs"` | List of event graphs and functions |
| `"asset"` | Non-Blueprint assets (AnimSequence, SkeletalMesh, Skeleton, IK Retargeter, IK Rig) |

### Features

- **Component hierarchy tree** — walks the `SubobjectDataHandle` parent graph for accurate attachment (falls back to `get_attach_parent()` on CDO templates). Scene components render under the root; non-scene `ActorComponent`s render below a divider, matching the UE5 Components panel
- **Origin tagging** — marks each component as `[Inherited]` (from C++ parent class) or `[Blueprint]` (added in Blueprint editor)
- **Aggressive graph enumeration** — finds `EventGraph`, `TickGraph`, `PlayerInputGraph`, `UserConstructionScript`, `AnimGraph`, `StateMachineGraph`, etc. via a 5-method chain (property probe → `getattr` → `dir()` scan → `BlueprintEditorLibrary.find_graph` with known names → `KismetEditorUtilities`). Set `DEBUG = True` to see which method caught each graph
- **Smart-diff properties** — compares against the Class Default Object so only modified properties are shown
- **Soft delegate filter** — filters out delegate/event noise by type name rather than value string
- **CDO fallback** — finds inherited component templates via the Class Default Object when `find_object` fails
- **Safe string conversion** — guards against deeply nested structs and circular references with depth-limited `safe_str()`
- **Non-Blueprint asset inspectors** — specialized output for AnimSequence, SkeletalMesh, Skeleton, IK Retargeter, IK Rig; generic property dump for unknown types
- **Animation Blueprint mode** — detects `unreal.AnimBlueprint` and emits AnimBP-specific sections (skipping Components/Details):
  - **Anim Preview / Skeleton** — target skeleton, preview mesh, parent AnimBP
  - **Preview Settings** — default-diffed (shows only fields overridden from the UE5 default: Preview Animation Blueprint, Application Method, Tag, Allow Different Skeletons, Allow Custom Anim BP Override, Profile Name). Prints `(all default values)` when nothing is overridden
  - **Asset Browser — Compatible Animations** — AssetRegistry scan of all AnimSequence / AnimMontage / BlendSpace / AimOffsetBlendSpace / PoseAsset / AnimComposite assets whose `Skeleton` tag matches the AnimBP's target skeleton (mirrors the UE5 Asset Browser tab instead of just hard/soft dependencies). Toggle with `INCLUDE_ASSET_BROWSER`
- **IK Rig mode** — detects `unreal.IKRigDefinition` and emits six panel-matched sections:
  - **Hierarchy** — Rig Element tree (bones walked via `SkeletonModifier` with a three-strategy parent-resolution chain — instance parent-name methods → index-pair methods → AnimSequence + `AnimationLibrary.find_bone_path_to_root`) paired with each bone's Retarget Chain. Intermediate bones like `spine_02` / `index_02_l` inherit the chain label from their endpoints (`Spine`, `LeftIndex`). Retarget-root bones are labeled with their capitalized name (`pelvis → Pelvis`)
  - **Solver Stack** — numbered solver list with friendly labels (`Full Body IK`, `Limb IK`, etc.)
  - **IK Retargeting** — Chain Name / Start Bone / End Bone / IK Goal table
  - **Asset Browser** — reuses the AnimBP skeleton-compatible scanner (same `INCLUDE_ASSET_BROWSER` toggle)
  - **Preview Settings** — reuses the AnimBP default-diff extractor
  - **IK Rig Details** — per-solver blocks plus `[Bone — name]` blocks (parent, retarget_chain, excluded, goal, bone_settings). NodeLens renders bone blocks with opt-in checkboxes defaulting to off so they don't clutter output or AI copy
- **IK Retargeter mode** — detects `unreal.IKRetargeter` and emits Op Stack, Hierarchy (now renders **both** `[Source Rig]` and `[Target Rig]` trees with Rig Element / Retarget Chain columns), IK Retargeting with `Source Chain | Target Chain` headers (chain mappings via `IKRetargeterController`), Asset Browser (target skeleton), Preview Settings, and Details. Per-bone blocks are emitted for both rigs, prefixed `Source ·` / `Target ·` so matching bone names stay distinct

---

## Blueprint Parser (NodeLens Page 1)

Converts Unreal Engine 5 Blueprint clipboard text into clean, AI-readable plain text.

### How It Works

1. **Copy** nodes from the UE5 Blueprint editor (Ctrl+C)
2. **Paste** into the left panel of NodeLens
3. Pick the input format in the **Blueprint / AnimBP / PCG Graph / Material / Control Rig / Widget** dropdown — AnimBP mode uses a depth-counting block extractor that preserves `AnimGraphNodeBinding` and sub-graph containers so PoseLink wires render correctly; PCG mode drills past the `PCGEditorGraphNode` wrapper to pull the real node title (e.g. "Surface Sampler", "Difference") from the nested `PCG*Settings` class; Control Rig mode reads raw `RigVMUnitNode` / `RigVMLink` dumps and reconstructs solve/data flow from `SourcePinPath` / `TargetPinPath`; Widget mode renders copied UMG hierarchies as an indented tree
4. **Output** appears in two modes:
   - **Visual** — styled node cards with color-coded connections, exec flow tree, and legend
   - **Plain Text** — structured text for pasting into AI chat

## Output Format (Plain Text)

```
=== BLUEPRINT GRAPH ===

--- COMMENTS ---
[Comment] "Begin Play - Set Tracking Origin to floor"

--- NODES ---
[EVENT] Event ReceiveBeginPlay
[FUNCTION] IsHeadMountedDisplayEnabled
[BRANCH] Branch
[FUNCTION] SetTrackingOrigin
  default: Origin = LocalFloor
[SEQUENCE] Sequence
[FUNCTION] HideLoadingScreen
  note: "See WidgetMenu for loading screen logic"
[VARGET] Get Camera (Type: CameraComponent)
[VARGET] Get MotionControllerLeftAim (Type: MotionControllerComponent)

--- CONNECTIONS ---
(read as: OutputNode.OutputPin → InputNode.InputPin)
[EXEC] Event ReceiveBeginPlay.then → Branch.execute
[BOOL] IsHeadMountedDisplayEnabled.ReturnValue → Branch.Condition

--- EXEC FLOW ---
Event ReceiveBeginPlay
  → Branch
    → Sequence
      ├─ [then_0] SetTrackingOrigin
      └─ [then_1] HideLoadingScreen
```

## Supported Node Types

| Type | UE5 Class | Display |
|------|-----------|---------|
| EVENT | K2Node_Event | `[EVENT]` |
| CUSTOMEVENT | K2Node_CustomEvent | `[CUSTOMEVENT]` |
| BRANCH | K2Node_IfThenElse | `[BRANCH]` |
| FUNCTION | K2Node_CallFunction | `[FUNCTION]` |
| SEQUENCE | K2Node_ExecutionSequence | `[SEQUENCE]` |
| MAKEARRAY | K2Node_MakeArray | `[MAKEARRAY]` |
| VARGET | K2Node_VariableGet | `[VARGET]` + data type |
| VARSET | K2Node_VariableSet | `[VARSET]` + data type |
| CAST | K2Node_DynamicCast | `[CAST]` |
| MACRO | K2Node_MacroInstance | `[MACRO]` |
| MAKESTRUCT | K2Node_MakeStruct | `[MAKESTRUCT]` |
| BREAKSTRUCT | K2Node_BreakStruct | `[BREAKSTRUCT]` |
| SELECT | K2Node_Select | `[SELECT]` |
| SWITCH | K2Node_Switch | `[SWITCH]` |
| SPAWN | K2Node_SpawnActor | `[SPAWN]` |
| SETFIELDS | K2Node_SetFieldsInStruct | `[SETFIELDS]` |
| REROUTE | K2Node_Knot | Invisible — resolved transparently |
| COMMENT | EdGraphNode_Comment | Shown in comments section |
| PromotableOperator | K2Node_PromotableOperator | Treated as `[FUNCTION]` |

## Key Features

### Blueprint Parser
- **Balanced-paren pin parser** — handles UE5's deeply nested parentheses in pin data
- **Composite PinId keys** — keys on `nodeId + pinId` so duplicate nodes wire correctly
- **Duplicate node disambiguation** — `_0`, `_1`, `_2` suffixes sorted by graph position
- **Variable data types** — VARGET/VARSET display pin type (e.g. `Array of Vector_NetQuantize`)
- **Reroute resolution** — traces through K2Node_Knot chains to show real connections
- **Tree-style exec flow** — branching paths with `├─` / `└─` notation
- **Auto-parse on paste** — output updates immediately
- **Graph View** — interactive node graph with draggable nodes, zoom/pan, and connection lines
- **Control Rig mode** — parses `RigVMUnitNode` blocks, visible `NodeTitle` names, nested `RigVMPin` defaults/types, and separate `RigVMLink` wiring so Control Rig graphs get visual cards, graph view, and AI plain text like Blueprint/PCG/Material
- **Node details toggle** — strip per-node `note:`/`default:` lines from the Plain Text output for a leaner AI payload. Live token-count estimate sits next to the toggle.
- **Unparsed-block diagnostics** — blocks the regex parser can't handle are flagged with a ⚠ chip; click it to inspect the raw T3D plus an all-time parse-failure tally by node class. Unparsed blocks are still appended raw to the AI payload so nothing is silently dropped
- **Debug Log** — collapsible debug panel (bottom-right) with tagged, color-coded entries; tracks API calls, timings, parse results via `dlog()`
- **History Tab** — stores previous parses for quick recall
- **Multi-model support** — choose from Gemini 2.5 Flash, 2.5 Flash Lite, 2.5 Pro, or 3.0 Flash Preview

### Asset Inspector Viewer (IK Rig / IK Retargeter)
- **Hierarchy grid** — Rig Element column (bone names, tree-indented) alongside a Retarget Chain column, matching the UE5 IK Rig Hierarchy panel. Intermediate bones inherit their chain label via parent-walk, so long chains like `Spine` / `LeftIndex` don't leave `spine_02` / `index_02_l` blank
- **Source + Target hierarchy (IK Retargeter)** — both rigs are rendered as separate trees so you can see the full bone-to-chain mapping for each
- **Solver Stack & Op Stack** — numbered list renderers with class names
- **IK Retargeting chains table** — four-column grid (Chain · Start · End · Goal) with hover highlight; IK Retargeter variant has `Source Chain | Target Chain` headers
- **IK Details** — collapsible per-solver blocks plus `[Bone — name]` blocks with opt-in checkboxes (default off). Retargeter bone blocks are prefixed `Source ·` / `Target ·` to disambiguate. Unchecked bone blocks are excluded from the AI copy
- **Section max-height raised** — fixes the 5000px scroll clip so Asset Browser output with thousands of rows scrolls all the way through

### Asset Inspector Viewer
- **File loading** — load `inspector_output.txt` via file picker (no paste needed); uses the File System Access API where available so the Refresh button keeps working even after the UE script overwrites the file on disk
- **Refresh button** — reload the last loaded file; auto-reopens the picker if the file reference is invalidated
- **Collapsible sections** — Components, Variables, Details, Graphs each collapse independently
- **Section checkboxes** — select which sections to include in AI copy
- **Expandable component rows** — click a component to see its properties inline
- **Per-component checkboxes** — select which component details go into AI copy
- **Per-variable checkboxes** — individually include/exclude each variable from the AI copy
- **Component hierarchy** — indented tree built from the `SubobjectDataHandle` parent graph; scene components above, non-scene `ActorComponent`s below a visual divider (mirrors UE5's Components panel layout)
- **Origin badges** — `[Inherited]` (muted) and `[Blueprint]` (orange) tags on each component
- **Sort dropdown** — Default, A→Z, Z→A, By Type
- **Search with debounce** — 200ms delay, highlights matches, hides non-matching items
- **Back-to-top button** — appears on scroll
- **Copy for AI** — one-click copies selected sections/components/variables to clipboard
- **AI Explain tab** — dedicated tab with 5 prompt presets (Explain / Optimize for performance / Critique variable naming / Find redundant properties / Explain for a beginner). Response is cached and persists across tab switches

### Feedback
- **✎ Send Feedback button** (next to the ⚙ settings gear) — opens a modal with Type / Title / Description fields and an optional **Attach current context** toggle that bundles the parsed Blueprint and/or loaded inspector output into collapsible `<details>` blocks inside the report
- **Send →** builds a structured markdown body and opens a pre-filled GitHub issue at [`FrankODarko/nodelens-public`](https://github.com/FrankODarko/nodelens-public) in a new tab. Nothing is actually posted until you hit Submit on GitHub — a GitHub account is the anti-spam wall, so no backend or form service is needed
- **Copy report** — alternative that copies the same markdown to clipboard for pasting into email / Discord / etc.
- **Anti-spam guardrails** — off-screen honeypot field (silently rejects bot submissions that fill it), localStorage rate limits (3 reports / 10 min, 10 / day), and a URL-size guard that strips oversized attachments with a message instead of silently truncating

### Graph View Interaction
- **Left-drag** — box-select nodes (dashed amber rectangle; selection highlights live as you sweep)
- **Right-drag** — pan the viewport
- **Drag a node** — moves it (and any other selected nodes together)
- **Scroll wheel** — zoom to cursor

### Keyboard Shortcuts
- **Ctrl/Cmd+Enter** (in the raw BP input textarea) — parse

## Tech

- `nodelens.html` + the `nl-*.css` / `nl-*.js` files — **No build step, no dependencies, no server.** Open `nodelens.html` in any browser. The JS is plain ordered `<script>` tags (not ES modules) so it still works over `file://`; all functions share global scope. Uses Google Fonts (Share Tech Mono, Barlow) via CDN. AI features require a Gemini API key (entered in Settings).
- `asset_inspector.py` — Runs inside UE5's embedded Python (3.x). No external dependencies.

## License

MIT. See [LICENSE](LICENSE).
