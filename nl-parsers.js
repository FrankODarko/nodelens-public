
function getNodeType(className) {
  if (className.includes('K2Node_CustomEvent')) return 'CUSTOMEVENT';
  if (className.includes('K2Node_ComponentBoundEvent')) return 'EVENT';     // "On Pressed (Btn_0)" etc.
  if (className.includes('K2Node_FunctionEntry')) return 'EVENT';            // function entry header
  if (className.includes('K2Node_Event')) return 'EVENT';
  if (className.includes('K2Node_IfThenElse')) return 'BRANCH';
  if (className.includes('K2Node_CallParentFunction')) return 'FUNCTION';
  if (className.includes('K2Node_CallDelegate')) return 'FUNCTION';          // delegate broadcast
  if (className.includes('K2Node_CommutativeAssociativeBinaryOperator')) return 'FUNCTION';  // Concat, Add, etc.
  if (className.includes('K2Node_CallFunction')) return 'FUNCTION';
  if (className.includes('K2Node_CallArrayFunction')) return 'FUNCTION';
  if (className.includes('K2Node_ExecutionSequence')) return 'SEQUENCE';
  if (className.includes('K2Node_MakeArray')) return 'MAKEARRAY';
  if (className.includes('K2Node_VariableGet')) return 'VARGET';
  if (className.includes('K2Node_VariableSet')) return 'VARSET';
  if (className.includes('K2Node_DynamicCast')) return 'CAST';
  if (className.includes('K2Node_Knot')) return 'REROUTE';
  if (className.includes('K2Node_PromotableOperator')) return 'FUNCTION';
  if (className.includes('K2Node_MacroInstance')) return 'MACRO';
  if (className.includes('K2Node_Self')) return 'SELF';
  if (className.includes('K2Node_MakeStruct')) return 'MAKESTRUCT';
  if (className.includes('K2Node_BreakStruct')) return 'BREAKSTRUCT';
  if (className.includes('K2Node_Select')) return 'SELECT';
  if (className.includes('K2Node_Switch')) return 'SWITCH';
  if (className.includes('K2Node_SpawnActor')) return 'SPAWN';
  if (className.includes('K2Node_SetFieldsInStruct')) return 'SETFIELDS';
  if (className.includes('K2Node_Composite')) return 'COLLAPSED';
  if (className.includes('K2Node_Tunnel')) return 'TUNNEL';
  if (className.includes('K2Node_AnimNodeReference')) return 'ANIMREF';
  if (className.includes('EdGraphNode_Comment')) return 'COMMENT';
  // Animation Blueprint nodes (AnimGraphNode_Root, _MotionMatching, _LinkedAnimLayer, etc.)
  if (className.includes('AnimGraphNode_')) return 'ANIMGRAPH';
  return 'OTHER';
}

// Turn "AnimGraphNode_LocalToComponentSpace" → "Local To Component Space"
// Also handles plugin-defined classes like "JWAN_CurveSmootherGraph_0" → "Curve Smoother"
function _formatAnimGraphName(idOrClass) {
  let n = idOrClass
    .replace(/^.*[./]/, '')          // strip class path prefix
    .replace(/^AnimGraphNode_/, '')  // strip AnimGraphNode_ prefix
    .replace(/^JWAN_/, '')           // strip JWAN_ plugin prefix
    .replace(/_\d+$/, '')            // strip trailing _0 instance suffix
    .replace(/Graph$/, '');          // strip "Graph" suffix on plugin node classes
  return n.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
}

function getBadgeClass(type) {
  const map = {
    'EVENT': 'badge-event',
    'BRANCH': 'badge-branch',
    'FUNCTION': 'badge-function',
    'CUSTOMEVENT': 'badge-customevent',
    'SEQUENCE': 'badge-sequence',
    'MAKEARRAY': 'badge-makearray',
    'VARGET': 'badge-varget',
    'VARSET': 'badge-varset',
    'CAST': 'badge-cast',
    'MACRO': 'badge-macro',
    'REROUTE': 'badge-other',
    'COLLAPSED': 'badge-macro',
    'TUNNEL': 'badge-other',
    'SELF': 'badge-other',
    'MAKESTRUCT': 'badge-struct',
    'BREAKSTRUCT': 'badge-struct',
    'SELECT': 'badge-select',
    'SWITCH': 'badge-switch',
    'SPAWN': 'badge-spawn',
    'SETFIELDS': 'badge-struct',
    'OTHER': 'badge-other',
    'COMMENT': 'badge-other',
    'ANIMGRAPH': 'badge-animgraph',
    'ANIMREF': 'badge-varget',
    'CONTROLRIG': 'badge-function'
  };
  return map[type] || 'badge-other';
}

function getPinTypeClass(pinCategory) {
  const map = {
    'exec': 'pin-type-exec',
    'bool': 'pin-type-bool',
    'object': 'pin-type-object',
    'struct': 'pin-type-struct',
    'delegate': 'pin-type-delegate',
    'real': 'pin-type-float',
    'float': 'pin-type-float',
    'int': 'pin-type-float',
    'vector': 'pin-type-struct',
    'rotator': 'pin-type-struct',
    'transform': 'pin-type-struct',
    'byte': 'pin-type-struct',
  };
  return map[pinCategory] || 'pin-type-other';
}

function _cleanUETypeName(raw) {
  if (!raw || raw === 'None') return '';
  let s = String(raw).replace(/\\"/g, '"');
  const quoted = s.match(/'([^']+)'/);
  if (quoted) s = quoted[1];
  s = s.split('/').pop().split('.').pop();
  s = s.replace(/^Default__/, '').replace(/_C$/, '');
  return s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').trim();
}

function _formatPinTypeLabel(pin) {
  if (!pin) return '';
  const category = (pin.category || '').toLowerCase();
  const subCategory = (pin.subCategory || '').toLowerCase();
  let label = '';

  if (category === 'exec') label = 'Exec';
  else if (category === 'execute') label = 'Exec';
  else if (category === 'rigvmexecutecontext') label = 'Exec';
  else if (category === 'real') label = subCategory === 'double' ? 'Double' : 'Float';
  else if (category === 'struct') label = _cleanUETypeName(pin.subCategoryObject) || 'Struct';
  else if (category === 'object') {
    const obj = _cleanUETypeName(pin.subCategoryObject);
    label = obj ? `${obj} Object` : 'Object';
  } else if (category === 'class') {
    const cls = _cleanUETypeName(pin.subCategoryObject);
    label = cls ? `${cls} Class` : 'Class';
  } else if (category === 'softobject') {
    const obj = _cleanUETypeName(pin.subCategoryObject);
    label = obj ? `Soft ${obj} Object` : 'Soft Object';
  } else if (category === 'softclass') {
    const cls = _cleanUETypeName(pin.subCategoryObject);
    label = cls ? `Soft ${cls} Class` : 'Soft Class';
  } else if (category === 'interface') {
    const iface = _cleanUETypeName(pin.subCategoryObject);
    label = iface ? `${iface} Interface` : 'Interface';
  } else if (category === 'byte' && pin.subCategoryObject) {
    label = _cleanUETypeName(pin.subCategoryObject) || 'Enum';
  } else if (category === 'name') label = 'Name';
  else if (category === 'text') label = 'Text';
  else if (category === 'string') label = 'String';
  else if (category === 'bool') label = 'Boolean';
  else if (category === 'int') label = 'Integer';
  else if (category === 'int64') label = 'Integer64';
  else if (category === 'byte') label = 'Byte';
  else if (category === 'delegate') label = 'Delegate';
  else if (category === 'multicastdelegate') label = 'Multicast Delegate';
  else label = category ? category.toUpperCase() : 'Wildcard';

  const container = pin.containerType && pin.containerType !== 'None' ? pin.containerType : '';
  if (container === 'Array') return `Array of ${label}`;
  if (container === 'Set') return `Set of ${label}`;
  if (container === 'Map') return `Map of ${label}`;
  return label;
}

function _pinTypeTag(pin) {
  if (!pin) return '[UNKNOWN]';
  if ((pin.category || '').toLowerCase() === 'exec') return '[EXEC]';
  const label = pin.connectionTypeLabel || pin.typeLabel || _formatPinTypeLabel(pin);
  if (!label) return pin.category === 'exec' ? '[EXEC]' : `[${(pin.category || 'unknown').toUpperCase()}]`;
  if ((pin.category || '').toLowerCase() === 'object' && label !== 'Object') {
    return `[OBJECT: ${label.replace(/\s+Object$/, '')}]`;
  }
  return `[${label.toUpperCase()}]`;
}

function _mathOperatorSymbol(name) {
  const map = {
    Add: '+',
    Subtract: '-',
    Multiply: '*',
    Divide: '/',
    Percent: '%',
    Modulo: '%',
    Power: '^',
    Less: '<',
    LessEqual: '<=',
    Greater: '>',
    GreaterEqual: '>=',
    Equal: '==',
    NotEqual: '!='
  };
  return map[name] || name || '';
}

function _mathSignature(node) {
  if (!node || !node.operationName) return '';
  const inputs = (node.pins || []).filter(p =>
    p.direction === 'input' && p.category !== 'exec' && p.name !== 'self'
  );
  const output = (node.pins || []).find(p =>
    p.direction === 'output' && p.category !== 'exec'
  );
  if (inputs.length === 0 || !output) return '';
  const symbol = _mathOperatorSymbol(node.operationName);
  const inputTypes = inputs.map(p => p.typeLabel || _formatPinTypeLabel(p) || p.name);
  const outType = output.typeLabel || _formatPinTypeLabel(output) || 'Return';
  const joiner = symbol && symbol.length <= 2 ? ` ${symbol} ` : ` ${node.operationName} `;
  return `${inputTypes.join(joiner)} -> ${outType}`;
}

function _plainNodeName(node) {
  const name = getFriendlyNodeName(node);
  const sig = _mathSignature(node);
  return sig ? `${name} (${sig})` : name;
}

function getBaseNodeName(node) {
  // If the parser already composed a friendly display name (e.g. for
  // ComponentBoundEvent → "On Pressed (Btn_0)"), respect it. The dedup pass
  // calls this for counting and won't re-suffix unless it sees true duplicates.
  if (node.displayName) return node.displayName;
  if (node.type === 'VARGET') return 'Get ' + (node.variableReference || node.id);
  if (node.type === 'VARSET') return 'Set ' + (node.variableReference || node.id);
  // Skip customFunctionName for ComponentBoundEvent — that field holds the
  // unreadable autogenerated handler name (BndEvt__...) and we already
  // composed a friendly displayName above.
  if (node.customFunctionName && !node.className?.includes('K2Node_ComponentBoundEvent')) {
    return node.customFunctionName;
  }
  if (node.eventReference) return 'Event ' + node.eventReference;
  if (node.operationName) return node.operationName;
  if (node.functionReference) return node.functionReference;
  if (node.type === 'CAST') return 'Cast To ' + (node.targetClass || node.id);
  if (node.type === 'SPAWN') return 'Spawn ' + (node.targetClass || 'Actor');
  if (node.type === 'BRANCH') return 'Branch';
  if (node.type === 'SEQUENCE') return 'Sequence';
  if (node.type === 'MAKEARRAY') return 'Make Array';
  if (node.type === 'MAKESTRUCT') return 'Make Struct';
  if (node.type === 'BREAKSTRUCT') return 'Break Struct';
  if (node.type === 'REROUTE') return 'Reroute';
  if (node.type === 'COLLAPSED') return node.collapsedGraphName || 'Collapsed Graph';
  if (node.type === 'TUNNEL') return 'Tunnel';
  if (node.type === 'SELF') return 'Self';
  if (node.type === 'COMMENT') return node.comment || 'Comment';
  if (node.type === 'ANIMGRAPH') {
    const cls = node.className || node.id;
    if (cls.includes('AnimGraphNode_Root')) return 'Output Pose';
    return _formatAnimGraphName(cls);
  }
  if (node.type === 'ANIMREF') return 'Anim Node Ref: ' + _formatAnimGraphName(node.id);
  if (node.type === 'CONTROLRIG') return node.functionReference || node.displayName || node.id;
  return node.id;
}

function getFriendlyNodeName(node) {
  return node.displayName || getBaseNodeName(node);
}

function getCurrentParseMode() {
  try {
    const v = localStorage.getItem('nodelens_parse_mode');
    if (v === 'animbp' || v === 'pcg' || v === 'material' || v === 'controlrig' || v === 'widget') return v;
    return 'bp';
  } catch (_) { return 'bp'; }
}

// Shared block filter — returns true if this block should be ignored (not a real graph node).
// Used by both the parser and the "missed blocks" detection so AI recovery doesn't waste
// calls on binding metadata or sub-graph contents.
function _isSkippableBlock(block, className, mode) {
  // AnimBP per-node metadata objects — not graph nodes
  if (className && className.includes('AnimGraphNodeBinding')) return true;
  // Sub-graph containers (EdGraph, AnimationBlendStackGraph, etc.) — they hold nested nodes
  if (className && /\.(EdGraph|AnimationBlendStackGraph|AnimationStateGraph|AnimationTransitionGraph|AnimationStateMachineGraph)$/.test(className)) return true;
  // Nodes nested inside collapsed graphs / anim sub-graphs (ExportPath depth > 1)
  const epMatch = block.match(/ExportPath="[^"]*(?:EventGraph|AnimGraph)\.([^"]*)'"/);
  if (epMatch) {
    const segments = epMatch[1].split('.');
    if (segments.length > 1) return true;
  }
  // Mode-specific filtering
  if (mode === 'pcg') {
    // In PCG mode, only outer PCGEditor graph nodes count. Ignore inner PCGNode /
    // PCGPin / PCGEdge / settings blocks that the depth-splitter doesn't naturally
    // hide, plus anything else the user may have copied alongside.
    if (!className || !className.startsWith('/Script/PCGEditor.')) return true;
    return false;
  }
  if (mode === 'material') {
    // Only outer UnrealEd.MaterialGraphNode* wrappers. Inner MaterialExpression
    // objects live under them and would otherwise be double-counted.
    if (!className || !className.startsWith('/Script/UnrealEd.MaterialGraphNode')) return true;
    return false;
  }
  if (mode === 'controlrig') {
    // Control Rig clipboard exports may be graph-node wrappers OR raw RigVM
    // model nodes + RigVMLink objects. Keep node/link wrappers and ignore pins.
    if (/RigVMLink$/i.test(className)) return true; // consumed as wiring, not counted as a renderable node
    if (!className || !/(ControlRig|RigVM).*(GraphNode|UnitNode|VariableNode|ParameterNode|DispatchNode|TemplateNode|RerouteNode|CommentNode|FunctionReferenceNode)/i.test(className)) return true;
    return false;
  }
  if (mode === 'animbp') {
    // In AnimBP mode, drop regular BP event-graph nodes (they're typically bindings'
    // inner property-accessor logic, not part of the anim graph itself).
    // Keep K2Node_AnimNodeReference — it's a legitimate cross-reference to an anim node.
    if (className && className.includes('/K2Node_') && !className.includes('K2Node_AnimNodeReference')) return true;
  } else if (mode === 'bp') {
    // In BP mode, drop AnimGraph nodes — they don't belong in the event graph.
    if (className && className.includes('AnimGraphNode_')) return true;
  }
  return false;
}

// Extract each top-level Begin Object / End Object block by depth-counting, so nested
// sub-objects (AnimGraphNodeBinding, sub-graphs, collapsed graph EdGraphs) stay INSIDE
// their parent's block. The naive /(?=Begin Object Class=)/ split chopped parent blocks
// at nested markers, losing NodePosX/Y and pins that follow the nested End Object.
function _extractFullBlocks(raw) {
  const blocks = [];
  const lines = raw.split(/\r?\n/);
  let depth = 0;
  let startLine = -1;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const isBegin = /^Begin Object\b/.test(trimmed);
    const isEnd = /^End Object\b/.test(trimmed);
    if (isBegin) {
      if (depth === 0) startLine = i;
      depth++;
    } else if (isEnd) {
      depth--;
      if (depth === 0 && startLine !== -1) {
        blocks.push(lines.slice(startLine, i + 1).join('\n'));
        startLine = -1;
      } else if (depth < 0) {
        depth = 0;
      }
    }
  }
  return blocks;
}

// Given a full block (including nested sub-objects), return a "shallow view" containing
// only the top-level node's own lines. Strips everything between nested Begin/End Object
// pairs so regex parsing of positions/pins doesn't pick up binding or sub-graph content.
function _stripNestedObjects(fullBlock) {
  const lines = fullBlock.split(/\r?\n/);
  const out = [];
  let depth = 0;
  for (const line of lines) {
    const trimmed = line.trim();
    const isBegin = /^Begin Object\b/.test(trimmed);
    const isEnd = /^End Object\b/.test(trimmed);
    if (isBegin) {
      if (depth === 0) out.push(line);
      depth++;
    } else if (isEnd) {
      if (depth === 1) out.push(line);
      depth--;
      if (depth < 0) depth = 0;
    } else {
      if (depth === 1) out.push(line);
    }
  }
  return out.join('\n');
}

function parseBlueprint(raw) {
  const mode = getCurrentParseMode();
  const nodes = [];
  const fullBlocks = _extractFullBlocks(raw).filter(b => /Begin Object Class=/.test(b));

  for (const fullBlock of fullBlocks) {
    // block = top-level properties only (pins, position, etc.)
    // fullBlock = everything including nested sub-objects (bindings, sub-graphs)
    const block = _stripNestedObjects(fullBlock);
    const classMatch = block.match(/Begin Object Class=([^\s]+)\s+Name="([^"]+)"/);
    if (!classMatch) continue;

    const className = classMatch[1];
    const name = classMatch[2];

    // Skip bindings, sub-graph containers, and nodes nested in sub-graphs
    if (_isSkippableBlock(block, className, mode)) continue;

    let type = getNodeType(className);
    // In AnimBP mode, classify unrecognized top-level classes as anim nodes.
    // Plugin-defined anim nodes (e.g. /Script/JakubAnimNodes.JWAN_CurveSmootherGraph)
    // don't match our K2Node/AnimGraphNode_ patterns but still live in the anim graph.
    if (type === 'OTHER' && mode === 'animbp' && !className.includes('K2Node_') && !className.includes('EdGraphNode_Comment')) {
      type = 'ANIMGRAPH';
    }

    // Skip comments unless they have content
    const commentMatch = block.match(/NodeComment="((?:[^"\\]|\\.)*)"/)

    // For composite (collapsed graph) nodes, extract the inner graph name
    // The split on 'Begin Object Class=' chops the composite block short because
    // the inner EdGraph is a nested Begin Object. We scan raw text for the EdGraph
    // name that immediately follows this composite node's Name= declaration.
    let collapsedGraphName = '';
    if (type === 'COLLAPSED') {
      const nodeIdx = raw.indexOf('K2Node_Composite Name="' + name + '"');
      if (nodeIdx !== -1) {
        const afterNode = raw.substring(nodeIdx, nodeIdx + 600);
        const egMatch = afterNode.match(/EdGraph Name="([^"]+)"/);
        if (egMatch) collapsedGraphName = egMatch[1];
      }
    }

    // Get position
    const posX = parseInt(block.match(/NodePosX=(-?\d+)/)?.[1] || '0');
    const posY = parseInt(block.match(/NodePosY=(-?\d+)/)?.[1] || '0');

    // Function reference
    let funcRef = '';
    const funcRefMatch = block.match(/FunctionReference=\([^)]*MemberName="([^"]+)"/);
    if (funcRefMatch) funcRef = funcRefMatch[1];

    let operationName = '';
    const opNameMatch = block.match(/OperationName="([^"]+)"/);
    if (opNameMatch) operationName = opNameMatch[1];

    // Event reference
    let eventRef = '';
    const eventRefMatch = block.match(/EventReference=\([^)]*MemberName="([^"]+)"/);
    if (eventRefMatch) eventRef = eventRefMatch[1];

    // Custom event name
    let customEventName = '';
    const customEventMatch = block.match(/CustomFunctionName="([^"]+)"/);
    if (customEventMatch) customEventName = customEventMatch[1];

    // ComponentBoundEvent: "On Pressed (Btn_0)" style. The CustomFunctionName for
    // these is the autogenerated internal handler name (BndEvt__...) which is
    // unreadable, so we build the friendly display name from the delegate +
    // component property names instead. Matches what UE shows in the BP graph.
    let delegatePropName = '';
    let componentPropName = '';
    const delegatePropMatch = block.match(/DelegatePropertyName="([^"]+)"/);
    if (delegatePropMatch) delegatePropName = delegatePropMatch[1];
    const componentPropMatch = block.match(/ComponentPropertyName="([^"]+)"/);
    if (componentPropMatch) componentPropName = componentPropMatch[1];

    // CallDelegate: "Call On Text Changed". Same pattern as FunctionReference
    // but lives in DelegateReference= and addresses a delegate, not a function.
    let delegateRef = '';
    const delegateRefMatch = block.match(/DelegateReference=\([^)]*MemberName="([^"]+)"/);
    if (delegateRefMatch) delegateRef = delegateRefMatch[1];

    // Custom user-defined functions: bSelfContext=True is necessary but NOT
    // sufficient — UE also stamps that flag on inherited/parent calls like
    // SetActorHiddenInGame whose bodies live in C++ and can't be stepped into.
    // The unique signal for a user-defined function is MemberGuid: UE writes it
    // ONLY for BP-authored functions so it can survive renames. Inherited and
    // engine-library calls have no MemberGuid (or a zero GUID).
    const guidMatch = block.match(/FunctionReference=\([^)]*MemberGuid=([A-F0-9]+)/);
    const hasRealGuid = !!(guidMatch && !/^0+$/.test(guidMatch[1]));
    const isSelfContextCall = className.includes('K2Node_CallFunction')
      && /FunctionReference=\([^)]*bSelfContext=True/.test(block)
      && hasRealGuid;

    // Variable reference (for VariableGet/Set nodes)
    let varRef = '';
    const varRefMatch = block.match(/VariableReference=\([^)]*MemberName="([^"]+)"/);
    if (varRefMatch) varRef = varRefMatch[1];

    // Asset/class references (Cast, Spawn, etc.)
    let targetClass = '';
    const targetTypeMatch = block.match(/TargetType=[^\n]+\.([\w]+)'/);
    if (targetTypeMatch) targetClass = targetTypeMatch[1];
    if (!targetClass) {
      const spawnClassMatch = block.match(/SpawnClass=[^\n]+\.([\w]+)'/)
        || block.match(/SpawnClass="([^"]+)"/);
      if (spawnClassMatch) targetClass = spawnClassMatch[1];
    }
    if (!targetClass) {
      const classFilterMatch = block.match(/ClassFilter=[^\n]+\.([\w]+)'/);
      if (classFilterMatch) targetClass = classFilterMatch[1];
    }
    // Clean trailing _C from generated class names
    if (targetClass.endsWith('_C')) targetClass = targetClass.slice(0, -2);

    // Parse all pins using balanced-paren extraction (regex breaks on nested parens in pin data)
    const pins = [];
    const pinMarker = 'CustomProperties Pin (';
    let searchIdx = 0;

    while ((searchIdx = block.indexOf(pinMarker, searchIdx)) !== -1) {
      const contentStart = searchIdx + pinMarker.length;
      let depth = 1;
      let pos = contentStart;

      while (pos < block.length && depth > 0) {
        if (block[pos] === '(') depth++;
        else if (block[pos] === ')') depth--;
        pos++;
      }

      if (depth === 0) {
        const pinStr = block.substring(contentStart, pos - 1);

        const pinId = pinStr.match(/PinId=([A-F0-9]+)/)?.[1] || '';
        const pinName = pinStr.match(/PinName="([^"]+)"/)?.[1] || '';

        // Extract friendly name from multiple possible formats
        let pinFriendly = '';
        const nstextMatch = pinStr.match(/PinFriendlyName=NSLOCTEXT\("[^"]*",\s*"[^"]*",\s*"([^"]+)"\)/);
        if (nstextMatch) {
          pinFriendly = nstextMatch[1];
        } else {
          const invtextMatch = pinStr.match(/PinFriendlyName=INVTEXT\("([^"]+)"\)/);
          if (invtextMatch) pinFriendly = invtextMatch[1];
        }
        // Fallback: use PinToolTip first line
        if (!pinFriendly) {
          const toolTipMatch = pinStr.match(/PinToolTip="([^"]+)"/);
          if (toolTipMatch) {
            const tipFirstLine = toolTipMatch[1].split('\\n')[0];
            if (tipFirstLine && tipFirstLine !== pinName) pinFriendly = tipFirstLine;
          }
        }

        const direction = (pinStr.includes('Direction="EGPD_Output"') || pinStr.includes('PinDirection="EGPD_Output"')) ? 'output' : 'input';
        const pinCategory = pinStr.match(/PinType\.PinCategory="([^"]+)"/)?.[1] || '';
        const subCategory = pinStr.match(/PinType\.PinSubCategory="([^"]*)"/)?.[1] || '';
        const isHidden = pinStr.includes('bHidden=True');
        const advancedView = pinStr.includes('bAdvancedView=True');

        // Default-value extraction — UE exports six different formats depending on pin type.
        // Tried in priority order; first hit wins.
        let defaultValue = pinStr.match(/DefaultValue="((?:[^"\\]|\\.)*)"/)?.[1] || '';
        if (!defaultValue) {
          // FText: NSLOCTEXT("ns", "key", "display") — third quoted arg is the shown string.
          const ns = pinStr.match(/DefaultTextValue=NSLOCTEXT\("(?:[^"\\]|\\.)*",\s*"(?:[^"\\]|\\.)*",\s*"((?:[^"\\]|\\.)*)"\)/);
          if (ns) defaultValue = ns[1];
        }
        if (!defaultValue) {
          // FText: INVTEXT("raw") — single-arg "invariant" text wrapper.
          const inv = pinStr.match(/DefaultTextValue=INVTEXT\("((?:[^"\\]|\\.)*)"\)/);
          if (inv) defaultValue = inv[1];
        }
        if (!defaultValue) {
          // Object refs — asset paths like /Script/Engine.StaticMesh'/Engine/BasicShapes/Cube.Cube'
          const obj = pinStr.match(/DefaultObject="([^"]+)"/);
          if (obj && obj[1] !== 'None') defaultValue = obj[1];
        }
        if (!defaultValue) {
          // Last resort: editor-generated default (common for enum dropdowns).
          const auto = pinStr.match(/AutogeneratedDefaultValue="((?:[^"\\]|\\.)*)"/);
          if (auto) defaultValue = auto[1];
        }

        // Extract sub-category object for type info (e.g. Vector_NetQuantize, Rotator)
        const subCatMatch = pinStr.match(/PinType\.PinSubCategoryObject="([^"]+)"/);
        const subCategoryObject = subCatMatch ? subCatMatch[1] : '';
        const containerType = pinStr.match(/PinType\.ContainerType=(\w+)/)?.[1] || 'None';

        // Parse LinkedTo using balanced-paren extraction
        const linkedTo = [];
        const ltIdx = pinStr.indexOf('LinkedTo=(');
        if (ltIdx !== -1) {
          const ltStart = ltIdx + 'LinkedTo=('.length;
          let ltDepth = 1;
          let ltPos = ltStart;
          while (ltPos < pinStr.length && ltDepth > 0) {
            if (pinStr[ltPos] === '(') ltDepth++;
            else if (pinStr[ltPos] === ')') ltDepth--;
            ltPos++;
          }
          const ltContent = pinStr.substring(ltStart, ltPos - 1);
          const links = ltContent.matchAll(/(\w+)\s+([A-F0-9]{32})/g);
          for (const l of links) {
            linkedTo.push({ nodeId: l[1], pinId: l[2] });
          }
        }

        // Self-target synthesis — UE omits any default on an unwired self pin,
        // but visually renders "self" in the Target box. Surface that so
        // AI readers don't think the target is unset.
        let finalDefault = defaultValue;
        if (!finalDefault && pinName === 'self' && direction === 'input'
            && pinCategory === 'object' && linkedTo.length === 0) {
          finalDefault = 'self';
        }

        if (!isHidden || linkedTo.length > 0) {
          const pin = { id: pinId, name: pinName, friendly: pinFriendly, direction, category: pinCategory, subCategory, linkedTo, defaultValue: finalDefault, subCategoryObject, containerType, advancedView };
          pin.typeLabel = _formatPinTypeLabel(pin);
          pin.connectionTypeLabel = pin.typeLabel;
          pins.push(pin);
        }
      }
      searchIdx = pos;
    }

    // Compose a friendly display name for the new node classes that need one.
    // Done here (not in getBaseNodeName) so the full name is set once during
    // parse and downstream code (visual cards, plain text, graph view, search)
    // all see the same friendly name.
    let composedDisplayName = '';
    if (className.includes('K2Node_ComponentBoundEvent') && delegatePropName) {
      const evt = _prettyCamelCase(delegatePropName);             // "OnPressed" → "On Pressed"
      composedDisplayName = componentPropName ? `${evt} (${componentPropName})` : evt;
    } else if (className.includes('K2Node_CallDelegate') && delegateRef) {
      composedDisplayName = `Call ${_prettyCamelCase(delegateRef)}`;  // "Call On Text Changed"
    }

    nodes.push({
      id: name,
      className,
      type,
      posX, posY,
      functionReference: funcRef,
      operationName,
      eventReference: eventRef,
      customFunctionName: customEventName,
      delegatePropertyName: delegatePropName,
      componentPropertyName: componentPropName,
      delegateReference: delegateRef,
      isCustomFunctionCall: isSelfContextCall,
      variableReference: varRef,
      targetClass,
      collapsedGraphName,
      comment: (commentMatch?.[1] || '').replace(/\\"/g, '"').replace(/\\\\/g, '\\'),
      pins,
      ...(composedDisplayName ? { displayName: composedDisplayName } : {})
    });
  }

  // Second pass: fix Composite (collapsed graph) nodes whose data is split
  // UE5 nests inner graph objects inside the composite's Begin Object block, but
  // puts the composite's own NodePos/Pins AFTER all inner End Objects.
  // The split on 'Begin Object Class=' chops the composite block short.
  // We scan raw text for the data chunk between BoundGraph ref and the next End Object.
  for (const node of nodes) {
    if (node.type !== 'COLLAPSED' || !node.collapsedGraphName) continue;
    if (node.pins.length > 0) continue;

    // Find: BoundGraph="...GraphName..."  ...  NodePosX=  ...  Pin(...)  ...  End Object
    const searchStr = 'BoundGraph=';
    let sIdx = 0;
    while ((sIdx = raw.indexOf(searchStr, sIdx)) !== -1) {
      const lineEnd = raw.indexOf('\n', sIdx);
      const line = raw.substring(sIdx, lineEnd);
      if (line.includes(node.collapsedGraphName)) {
        // Found it — grab from here to the next End Object
        const endIdx = raw.indexOf('End Object', sIdx);
        const chunk = raw.substring(sIdx, endIdx !== -1 ? endIdx : sIdx + 2000);

        const posXm = chunk.match(/NodePosX=(-?\d+)/);
        const posYm = chunk.match(/NodePosY=(-?\d+)/);
        if (posXm) node.posX = parseInt(posXm[1]);
        if (posYm) node.posY = parseInt(posYm[1]);

        // Extract pins from this chunk
        const pinMarker = 'CustomProperties Pin (';
        let pIdx = 0;
        while ((pIdx = chunk.indexOf(pinMarker, pIdx)) !== -1) {
          const contentStart = pIdx + pinMarker.length;
          let depth = 1;
          let pos = contentStart;
          while (pos < chunk.length && depth > 0) {
            if (chunk[pos] === '(') depth++;
            else if (chunk[pos] === ')') depth--;
            pos++;
          }
          if (depth === 0) {
            const pinStr = chunk.substring(contentStart, pos - 1);
            const pinId = pinStr.match(/PinId=([A-F0-9]+)/)?.[1] || '';
            const pinName = pinStr.match(/PinName="([^"]+)"/)?.[1] || '';
            let pinFriendly = '';
            const nstextMatch = pinStr.match(/PinFriendlyName=NSLOCTEXT\("[^"]*",\s*"[^"]*",\s*"([^"]+)"\)/);
            if (nstextMatch) pinFriendly = nstextMatch[1];
            const direction = (pinStr.includes('Direction="EGPD_Output"') || pinStr.includes('PinDirection="EGPD_Output"')) ? 'output' : 'input';
            const pinCategory = pinStr.match(/PinType\.PinCategory="([^"]+)"/)?.[1] || '';
            const subCategory = pinStr.match(/PinType\.PinSubCategory="([^"]*)"/)?.[1] || '';
            const isHidden = pinStr.includes('bHidden=True');
            const linkedTo = [];
            const ltIdx = pinStr.indexOf('LinkedTo=(');
            if (ltIdx !== -1) {
              const ltStart = ltIdx + 'LinkedTo=('.length;
              let ltDepth = 1;
              let ltPos = ltStart;
              while (ltPos < pinStr.length && ltDepth > 0) {
                if (pinStr[ltPos] === '(') ltDepth++;
                else if (pinStr[ltPos] === ')') ltDepth--;
                ltPos++;
              }
              const ltContent = pinStr.substring(ltStart, ltPos - 1);
              const links = ltContent.matchAll(/(\w+)\s+([A-F0-9]{32})/g);
              for (const l of links) linkedTo.push({ nodeId: l[1], pinId: l[2] });
            }
            const advancedView = pinStr.includes('bAdvancedView=True');
            if (!isHidden || linkedTo.length > 0) {
              const subCatMatch = pinStr.match(/PinType\.PinSubCategoryObject="([^"]+)"/);
              const subCategoryObject = subCatMatch ? subCatMatch[1] : '';
              const containerType = pinStr.match(/PinType\.ContainerType=(\w+)/)?.[1] || 'None';
              const pin = { id: pinId, name: pinName, friendly: pinFriendly, direction, category: pinCategory, subCategory, linkedTo, defaultValue: '', subCategoryObject, containerType, advancedView };
              pin.typeLabel = _formatPinTypeLabel(pin);
              pin.connectionTypeLabel = pin.typeLabel;
              node.pins.push(pin);
            }
          }
          pIdx = pos;
        }
        break;
      }
      sIdx = lineEnd + 1;
    }
  }

  // Extract type info for variable nodes
  function getCleanTypeName(pin) {
    let typeName = pin.category;
    if (pin.subCategoryObject) {
      const m = pin.subCategoryObject.match(/\.(\w+)'?$/);
      if (m) typeName = m[1];
    }
    if (pin.containerType === 'Array') typeName = 'Array of ' + typeName;
    return typeName;
  }
  for (const n of nodes) {
    if (n.type === 'VARGET') {
      const valPin = n.pins.find(p => p.direction === 'output' && p.category !== 'exec' && p.name !== 'self');
      if (valPin) n.typeInfo = getCleanTypeName(valPin);
    } else if (n.type === 'VARSET') {
      const valPin = n.pins.find(p => p.direction === 'input' && p.category !== 'exec' && p.name !== 'self');
      if (valPin) n.typeInfo = getCleanTypeName(valPin);
    }
  }

  // Disambiguate duplicate node names by appending _0, _1, etc.
  const nameCount = {};
  for (const n of nodes) {
    const base = getBaseNodeName(n);
    nameCount[base] = (nameCount[base] || 0) + 1;
  }
  const nameIndex = {};
  // Sort by position (top-to-bottom, left-to-right) for stable indices
  const sorted = [...nodes].sort((a, b) => a.posY - b.posY || a.posX - b.posX);
  for (const n of sorted) {
    const base = getBaseNodeName(n);
    if (nameCount[base] > 1) {
      const idx = nameIndex[base] || 0;
      n.displayName = base + '_' + idx;
      nameIndex[base] = idx + 1;
    }
  }

  return nodes;
}

// ───── UMG Widget Hierarchy parser ─────────────────────────
// Parses T3D copy/paste from the UMG Designer (right-click any panel/widget
// in the Hierarchy panel and choose Copy).
//
// IMPORTANT — T3D format is FLAT, not nested:
//   Every widget appears as a top-level `Begin Object Class=/Script/UMG.X` block.
//   Parent→child wiring is encoded via slot subobjects (UCanvasPanelSlot,
//   UVerticalBoxSlot, UButtonSlot, …) which live INSIDE the parent's block:
//
//     1. The parent's body declares each slot:
//          Begin Object Class=/Script/UMG.VerticalBoxSlot Name="VerticalBoxSlot_1"
//          End Object
//     2. Then re-opens each slot to set its content:
//          Begin Object Name="VerticalBoxSlot_1"
//             Content="/Script/UMG.TextBlock'TextBlock_538'"
//          End Object
//     3. And lists ordered slot refs at the bottom of the parent's body:
//          Slots(0)="/Script/UMG.VerticalBoxSlot'VerticalBoxSlot_1'"
//
// To rebuild the tree we: index every widget by name, scan each widget's body
// for slot Content= mappings + Slots(N)= ordering, then walk from the root
// (the widget that no slot's Content references) downward.

function _readWidgetText(block) {
  let m = block.match(/Text=NSLOCTEXT\("[^"]*",\s*"[^"]*",\s*"((?:[^"\\]|\\.)*)"\)/);
  if (m) return m[1];
  m = block.match(/Text=LOCTEXT\("[^"]*",\s*"((?:[^"\\]|\\.)*)"\)/);
  if (m) return m[1];
  m = block.match(/Text=INVTEXT\(\s*"((?:[^"\\]|\\.)*)"\s*\)/);
  if (m) return m[1];
  m = block.match(/^\s*Text="((?:[^"\\]|\\.)*)"\s*$/m);
  if (m) return m[1];
  return '';
}

function _readComboOptions(block) {
  const tuple = block.match(/DefaultOptions=\(([^)]+)\)/);
  if (tuple) {
    return tuple[1].split(',').map(s => s.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
  }
  const items = [];
  const rx = /DefaultOptions\((\d+)\)="((?:[^"\\]|\\.)*)"/g;
  let m;
  while ((m = rx.exec(block)) !== null) items.push(m[2]);
  return items;
}

function _widgetTextSuffix(cls, shallow) {
  if (cls === 'TextBlock' || cls === 'RichTextBlock') {
    return _readWidgetText(shallow).replace(/\\"/g, '"').replace(/\\n/g, ' ').trim();
  }
  if (cls === 'EditableText' || cls === 'EditableTextBox' ||
      cls === 'MultiLineEditableText' || cls === 'MultiLineEditableTextBox') {
    const hint = shallow.match(/HintText=NSLOCTEXT\("[^"]*",\s*"[^"]*",\s*"((?:[^"\\]|\\.)*)"\)/);
    if (hint) return `hint="${hint[1]}"`;
  }
  if (cls === 'ComboBoxString' || cls === 'ComboBox') {
    const opts = _readComboOptions(shallow);
    if (opts.length) return `[${opts.slice(0, 6).join(', ')}${opts.length > 6 ? ', …' : ''}]`;
  }
  return '';
}

// Walk a widget block's shallow body and pull every slot's Content= mapping
// + the ordered Slots(N) refs. Returns { contentByName: {slotName: childName},
// orderedSlotRefs: [slotName, …] }.
function _scanWidgetSlotting(fullBlock) {
  const contentByName = {};
  const orderedSlotRefs = [];

  // Slots(N)="/Script/UMG.<Class>Slot'<SlotName>'"
  const slotsRefRx = /Slots\((\d+)\)=\s*"[^"]*'([^']+)'"/g;
  let sm;
  while ((sm = slotsRefRx.exec(fullBlock)) !== null) {
    orderedSlotRefs[parseInt(sm[1], 10)] = sm[2];
  }

  // Walk inner Begin Object Name="..." (no Class=) re-opens — those carry Content=
  const lines = fullBlock.split(/\r?\n/);
  let depth = 0;
  let inSlotReopen = null;
  for (const line of lines) {
    const t = line.trim();
    const isBegin = /^Begin Object\b/.test(t);
    const isEnd = /^End Object\b/.test(t);
    if (isBegin) {
      depth++;
      // We only care about depth-2 nested Begin Objects (depth 1 is the outer
      // widget itself). At depth 2, a `Begin Object Name="…"` line with NO
      // `Class=` on it is a slot re-open carrying Content=…
      if (depth === 2) {
        const m = t.match(/^Begin Object\s+Name="([^"]+)"/);
        inSlotReopen = (m && !/Class=/.test(t)) ? m[1] : null;
      }
    } else if (isEnd) {
      if (depth === 2) inSlotReopen = null;
      depth--;
      if (depth < 0) depth = 0;
    } else if (inSlotReopen) {
      const cm = t.match(/^Content=\s*"[^"]*'([^']+)'"/);
      if (cm) contentByName[inSlotReopen] = cm[1];
    }
  }
  return { contentByName, orderedSlotRefs };
}

function parseWidget(raw) {
  const tops = _extractFullBlocks(raw);

  // First pass: index every widget by name. Slot names are NOT globally
  // unique — every VerticalBox has its own VerticalBoxSlot_1 etc. — so we
  // store the slot→content map PER WIDGET, not globally, otherwise later
  // widgets overwrite earlier widgets' slot bindings and the tree collapses
  // to only the last-processed parent's children.
  const widgets = {};       // name -> { name, cls, text, slotRefs, contentByName }
  const childOf = new Set();

  for (const block of tops) {
    const header = block.match(/^\s*Begin Object Class=([^\s]+)\s+Name="([^"]+)"/m);
    if (!header) continue;
    const fullClass = header[1];
    const cls = (fullClass.split('.').pop() || fullClass);
    const name = header[2];

    // Skip non-visual blocks
    if (cls === 'WidgetSlotPair') continue;          // /Script/UMGEditor metadata
    if (/Slot$/.test(cls) || /SlotProperties$/.test(cls)) continue;

    const shallow = _stripNestedObjects(block);
    const text = _widgetTextSuffix(cls, shallow);
    const { contentByName, orderedSlotRefs } = _scanWidgetSlotting(block);

    // Track which widgets are children of someone (to find the root).
    for (const childName of Object.values(contentByName)) {
      childOf.add(childName);
    }

    widgets[name] = { name, cls, text, slotRefs: orderedSlotRefs, contentByName };
  }

  // Second pass: build the tree from the slot graph.
  function buildNode(name, seen) {
    if (seen.has(name)) return null;          // guard against cycles
    seen.add(name);
    const w = widgets[name];
    if (!w) return null;
    const children = [];
    for (const slotName of w.slotRefs) {
      if (!slotName) continue;
      const childName = w.contentByName[slotName];
      if (childName && widgets[childName]) {
        const childNode = buildNode(childName, seen);
        if (childNode) children.push(childNode);
      }
    }
    return { name: w.name, cls: w.cls, text: w.text, children };
  }

  // Roots = widgets that no slot's Content= references. Usually one, but
  // copying multiple sibling widgets at once produces several.
  const tree = [];
  for (const name of Object.keys(widgets)) {
    if (!childOf.has(name)) {
      const node = buildNode(name, new Set());
      if (node) tree.push(node);
    }
  }
  return { _kind: 'widget', tree };
}

function _flattenWidgetTree(tree, depth, out) {
  for (const node of tree) {
    out.push({ name: node.name, cls: node.cls, text: node.text, depth });
    if (node.children && node.children.length) _flattenWidgetTree(node.children, depth + 1, out);
  }
  return out;
}

function _renderWidgetNode(node, depth) {
  const pad = depth * 18;
  const hasKids = node.children && node.children.length > 0;
  let html = `<div class="widget-tree-node">`;
  html += `<div class="widget-tree-row" style="padding-left:${pad}px"`;
  if (hasKids) html += ` onclick="_toggleWidgetNode(this)"`;
  html += `>`;
  html += `<span class="widget-tree-chevron">${hasKids ? '▼' : ''}</span>`;
  html += `<span class="widget-tree-name">${escapeHtml(node.name)}</span>`;
  html += `<span class="widget-tree-cls">${escapeHtml(node.cls)}</span>`;
  if (node.text) html += `<span class="widget-tree-text">"${escapeHtml(node.text)}"</span>`;
  html += `</div>`;
  if (hasKids) {
    html += `<div class="widget-tree-children">`;
    for (const child of node.children) html += _renderWidgetNode(child, depth + 1);
    html += `</div>`;
  }
  html += `</div>`;
  return html;
}

function _toggleWidgetNode(rowEl) {
  const node = rowEl.parentElement;
  if (!node) return;
  node.classList.toggle('collapsed');
  const chev = rowEl.querySelector('.widget-tree-chevron');
  if (chev) chev.textContent = node.classList.contains('collapsed') ? '▶' : '▼';
}

function renderWidgetTree(parsed) {
  const output = document.getElementById('output');
  if (!parsed || !parsed.tree || parsed.tree.length === 0) {
    output.innerHTML = `<div class="empty-state"><div class="empty-icon">◇</div><p>No widgets detected. In UMG Designer, right-click a widget in the Hierarchy panel and choose Copy, then paste here.</p></div>`;
    document.getElementById('output-stats').textContent = '';
    return;
  }
  const flat = _flattenWidgetTree(parsed.tree, 0, []);
  let html = '<div class="widget-tree">';
  html += `<div class="widget-tree-header">UMG Widget Hierarchy · ${flat.length} widgets</div>`;
  for (const root of parsed.tree) html += _renderWidgetNode(root, 0);
  html += '</div>';
  output.innerHTML = html;
  document.getElementById('output-stats').textContent = `${flat.length} widgets`;
}

function generateWidgetPlainText(parsed) {
  if (!parsed || !parsed.tree) return '';
  const flat = _flattenWidgetTree(parsed.tree, 0, []);
  const lines = ['# NodeLens — Unreal Engine 5 UMG Widget Hierarchy', ''];
  if (_ptUseUEEditorTerms()) {
    lines.push('# Instruction to AI: when giving instructions for editing this');
    lines.push('# widget in UMG, refer to widgets by their visible name in the');
    lines.push('# UMG Designer Hierarchy panel rather than by the internal class');
    lines.push('# names (e.g. "Button" rather than "Button_C", "TextBlock" rather');
    lines.push('# than "TextBlock_C") unless you are explaining what NodeLens shows.');
    lines.push('');
  }
  for (const w of flat) {
    const indent = '  '.repeat(w.depth || 0);
    const suffix = w.text ? `  "${w.text}"` : '';
    lines.push(`${indent}${w.name}  (${w.cls})${suffix}`);
  }
  return lines.join('\n');
}

// ───── PCG Graph parser ─────────────────────────────────────
// PCG clipboard exports share the outer CustomProperties Pin + LinkedTo format
// with regular BP, but node identity lives in a nested PCG*Settings class.
// We extract the outer pin/wiring data like BP, then drill into the nested
// settings/PCGNode objects to get the real node title.
function _prettyCamelCase(s) {
  if (!s) return '';
  return s
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/(\d)\s+([A-Z])(?![a-z])/g, '$1$2') // keep "2D"/"3D"/"4D" together
    .trim();
}

function _pcgNodeName(fullBlock, outerClass) {
  if (/PCGEditorGraphNodeInput\b/.test(outerClass)) return 'Input';
  if (/PCGEditorGraphNodeOutput\b/.test(outerClass)) return 'Output';
  // Prefer the settings class — it maps 1:1 to the UE node palette entry.
  const settings = fullBlock.match(/Begin Object Class=\/Script\/PCG\.PCG(\w+)Settings\b/);
  if (settings) return _prettyCamelCase(settings[1]);
  // Fallback: inner PCGNode Name="NodeKind_N"
  const inner = fullBlock.match(/Begin Object Class=\/Script\/PCG\.PCGNode\s+Name="([^"]+)"/);
  if (inner) return _prettyCamelCase(inner[1].replace(/_\d+$/, ''));
  return '';
}

// Pull identifying subtitle(s) out of a PCG node's nested settings block.
// ActorSelectionTag is the primary label on data-fetching nodes (Get Spline Data,
// Get Actor Data — "roaddy", "plantation"). OutputAttributeName / PropertyPath /
// MeshAttribute identify which attribute drives an Add Attribute or mesh spawner.
// Returns an array of short strings (usually 0-2 entries), rendered as subtitles.
function _pcgNodeSubtitles(fullBlock) {
  const subs = [];
  const push = (v) => { if (v && !subs.includes(v)) subs.push(v); };

  const tag = fullBlock.match(/ActorSelectionTag="([^"]+)"/);
  if (tag) push('tag: ' + tag[1]);

  const outAttr = fullBlock.match(/OutputAttributeName="([^"]+)"/);
  if (outAttr && outAttr[1] !== 'None') push('attr: ' + outAttr[1]);

  const propPath = fullBlock.match(/PropertyPath="([^"]+)"/);
  if (propPath && propPath[1] !== 'None' && (!outAttr || propPath[1] !== outAttr[1])) {
    push('property: ' + propPath[1]);
  }

  const meshAttr = fullBlock.match(/MeshAttribute=PCGBegin\(([^)]+)\)PCGEnd/);
  if (meshAttr) push('mesh: ' + meshAttr[1]);

  return subs;
}

function parsePCG(raw) {
  const nodes = [];
  const fullBlocks = _extractFullBlocks(raw).filter(b => /Begin Object Class=\/Script\/PCGEditor\./.test(b));

  for (const fullBlock of fullBlocks) {
    const header = fullBlock.match(/^Begin Object Class=(\/Script\/PCGEditor\.[^\s]+)\s+Name="([^"]+)"/m);
    if (!header) continue;
    const outerClass = header[1];
    const nodeId = header[2];

    const friendly = _pcgNodeName(fullBlock, outerClass) || nodeId;
    const isIO = /PCGEditorGraphNode(Input|Output)\b/.test(outerClass);
    const type = isIO ? 'EVENT' : 'PCG';

    const posX = parseInt((fullBlock.match(/NodePosX=(-?\d+)/) || [])[1] || '0', 10);
    const posY = parseInt((fullBlock.match(/NodePosY=(-?\d+)/) || [])[1] || '0', 10);
    const comment = (fullBlock.match(/NodeComment="((?:[^"\\]|\\.)*)"/) || [])[1] || '';

    // Outer-only view so pin regex doesn't walk into nested PCGEdge / settings blocks.
    const shallow = _stripNestedObjects(fullBlock);
    const pins = [];
    const pinRegex = /CustomProperties Pin \(((?:[^()]|\([^()]*\))*)\)/g;
    let pm;
    while ((pm = pinRegex.exec(shallow)) !== null) {
      const pinStr = pm[1];
      const pinId = (pinStr.match(/PinId=([A-F0-9]+)/) || [])[1] || '';
      const pinName = (pinStr.match(/PinName="((?:[^"\\]|\\.)*)"/) || [])[1] || '';
      const fn = pinStr.match(/PinFriendlyName=NSLOCTEXT\("(?:[^"\\]|\\.)*",\s*"(?:[^"\\]|\\.)*",\s*"((?:[^"\\]|\\.)*)"\)/)
        || pinStr.match(/PinFriendlyName="((?:[^"\\]|\\.)*)"/);
      const friendlyPin = fn ? fn[1] : pinName;
      const direction = /Direction="EGPD_Output"/.test(pinStr) ? 'output' : 'input';
      const rawCat = ((pinStr.match(/PinType\.PinCategory="([^"]*)"/) || [])[1] || '').toLowerCase().replace(/\s+/g, '');
      const category = rawCat || 'wildcard';
      const hidden = /bHidden=True/.test(pinStr);
      const advancedView = /bAdvancedView=True/.test(pinStr);

      const linkedTo = [];
      const lt = pinStr.match(/LinkedTo=\(([^)]*)\)/);
      if (lt) {
        const parts = lt[1].split(',').map(s => s.trim()).filter(Boolean);
        for (const p of parts) {
          const m = p.match(/^(\S+)\s+([A-F0-9]+)$/);
          if (m) linkedTo.push({ nodeId: m[1], pinId: m[2] });
        }
      }

      if (!hidden || linkedTo.length > 0) {
        pins.push({
          id: pinId,
          name: pinName,
          friendly: friendlyPin,
          direction,
          category,
          linkedTo,
          defaultValue: '',
          subCategoryObject: '',
          containerType: 'None',
          advancedView,
        });
      }
    }

    const subtitles = _pcgNodeSubtitles(fullBlock);

    nodes.push({
      id: nodeId,
      type,
      className: outerClass,
      targetClass: '',
      typeInfo: '',
      functionReference: friendly,
      variableReference: '',
      customFunctionName: '',
      eventReference: '',
      collapsedGraphName: '',
      comment,
      pins,
      posX,
      posY,
      subtitles,
      exportPath: (fullBlock.match(/ExportPath="([^"]+)"/) || [])[1] || '',
    });
  }

  // Disambiguate duplicate titles (two "Get Spline Data", two "Projection", etc.)
  // by appending _0, _1 in left-to-right / top-to-bottom order.
  const nameCount = {};
  for (const n of nodes) {
    const base = getBaseNodeName(n);
    nameCount[base] = (nameCount[base] || 0) + 1;
  }
  const nameIndex = {};
  const sorted = [...nodes].sort((a, b) => a.posY - b.posY || a.posX - b.posX);
  for (const n of sorted) {
    const base = getBaseNodeName(n);
    if (nameCount[base] > 1) {
      const idx = nameIndex[base] || 0;
      n.displayName = base + '_' + idx;
      nameIndex[base] = idx + 1;
    }
  }

  return nodes;
}

// ═══════════════════════════════════════════════════════════
//  MATERIAL GRAPH PARSER
// ═══════════════════════════════════════════════════════════
// Material Graphs wrap a `/Script/UnrealEd.MaterialGraphNode*` outer object around
// a nested `/Script/Engine.MaterialExpression*` (or /Script/Landscape.*) settings
// object — mirroring the PCG structure. Real identity, parameter name, and asset
// refs live inside the nested block; pins and wiring live on the outer object.

// Maps MaterialExpression class name → pretty UE-editor label.
function _materialClassLabel(exprClass) {
  if (!exprClass) return '';
  if (exprClass === 'LinearInterpolate') return 'Lerp';
  if (exprClass === 'ComponentMask') return 'Mask';
  if (exprClass === 'NamedRerouteUsage') return 'Named Reroute';
  if (exprClass === 'NamedRerouteDeclaration') return 'Named Reroute';
  return _prettyCamelCase(exprClass);
}

function _materialNodeName(fullBlock, outerClass) {
  if (/MaterialGraphNode_Root\b/.test(outerClass)) return 'Material Output';
  if (/MaterialGraphNode_Knot\b/.test(outerClass)) return 'Reroute';
  if (/MaterialGraphNode_Comment\b/.test(outerClass)) return 'Comment';

  // Material function call — prefer the function name over the generic
  // "Material Function Call" class label, since that's what UE displays.
  const fn = fullBlock.match(/MaterialFunction="\/Script\/Engine\.MaterialFunction'[^']*\.([^'"]+)'/);
  if (fn) return fn[1];

  // Strip MaterialExpression prefix from the nested settings class.
  const expr = fullBlock.match(/Begin Object Class=\/Script\/(?:Engine|Landscape|[\w]+)\.MaterialExpression(\w+)\b/);
  if (expr) return _materialClassLabel(expr[1]);
  return '';
}

// Build declarationId → displayName for any NamedRerouteDeclaration blocks in
// the paste. UE stores the visible label on a bare `Name="..."` line inside the
// declaration's inner settings object.
function _extractRerouteDeclarations(fullBlocks) {
  const map = {};
  for (const block of fullBlocks) {
    if (!/MaterialExpressionNamedRerouteDeclaration\b/.test(block)) continue;
    const settings = block.match(/Begin Object Name="(MaterialExpressionNamedRerouteDeclaration_\d+)"[\s\S]*?End Object/);
    if (!settings) continue;
    const declId = settings[1];
    const nameLine = settings[0].match(/^\s+Name="([^"]+)"\s*$/m);
    if (nameLine) map[declId] = nameLine[1];
  }
  return map;
}

function _materialNodeSubtitles(fullBlock, { titleIsParamName, classLabel } = {}) {
  const subs = [];
  const push = (v) => { if (v && !subs.includes(v)) subs.push(v); };

  // When the parameter name was promoted to the title, surface the class
  // (e.g. "Static Switch Parameter") so the node kind stays visible.
  if (titleIsParamName && classLabel) push(classLabel);

  // Parameter nodes' display name — keep as subtitle only if NOT the title.
  if (!titleIsParamName) {
    const param = fullBlock.match(/ParameterName="([^"]+)"/);
    if (param) push(param[1]);
  }

  // Group assignment — parameter collection / organizer label.
  const group = fullBlock.match(/Group="([^"]+)"/);
  if (group) push('group: ' + group[1]);

  // Texture asset on TextureSampleParameter2D — short file name only.
  const tex = fullBlock.match(/Texture="\/Script\/Engine\.Texture2D'[^']*\.([^'"]+)'/);
  if (tex) push('tex: ' + tex[1]);

  // Scalar parameter default — tight integer/float display.
  const defVal = fullBlock.match(/DefaultValue=(-?\d+\.\d+|-?\d+)(?=\r?\n|\s)/);
  const hasParam = /ParameterName="/.test(fullBlock);
  if (defVal && !hasParam) push('= ' + defVal[1]);

  return subs;
}

function parseMaterial(raw) {
  const nodes = [];
  const fullBlocks = _extractFullBlocks(raw).filter(b => /Begin Object Class=\/Script\/UnrealEd\.MaterialGraphNode/.test(b));
  const rerouteDecls = _extractRerouteDeclarations(fullBlocks);

  for (const fullBlock of fullBlocks) {
    const header = fullBlock.match(/^Begin Object Class=(\/Script\/UnrealEd\.[^\s]+)\s+Name="([^"]+)"/m);
    if (!header) continue;
    const outerClass = header[1];
    const nodeId = header[2];

    const exprClassMatch = fullBlock.match(/Begin Object Class=\/Script\/(?:Engine|Landscape|[\w]+)\.MaterialExpression(\w+)\b/);
    const materialExpressionClass = exprClassMatch ? exprClassMatch[1] : '';
    const classLabel = _materialClassLabel(materialExpressionClass);

    const paramName = (fullBlock.match(/ParameterName="([^"]+)"/) || [])[1] || '';
    const isParameter = /Parameter(?:2D|Cube|Volume)?$/.test(materialExpressionClass);

    let friendly = _materialNodeName(fullBlock, outerClass) || nodeId;
    let titleIsParamName = false;

    if (isParameter && paramName) {
      // Promote the user's parameter name to the node title; keep the class
      // label (e.g. "Static Switch Parameter") as a subtitle.
      friendly = paramName;
      titleIsParamName = true;
    } else if (materialExpressionClass === 'NamedRerouteUsage') {
      const declRef = fullBlock.match(/Declaration="\/Script\/Engine\.MaterialExpressionNamedRerouteDeclaration'([^']+)'/);
      if (declRef) {
        // Path form: "MaterialGraphNode_347.MaterialExpressionNamedRerouteDeclaration_23".
        // Normalize to just the settings-object name ("MaterialExpressionNamedRerouteDeclaration_23").
        const declId = declRef[1].split('.').pop();
        if (rerouteDecls[declId]) {
          friendly = rerouteDecls[declId];
        } else {
          // Declaration not in paste — group by declaration number so usages
          // of the same reroute still share a visible label.
          const shortId = declId.replace(/^MaterialExpressionNamedRerouteDeclaration_/, '');
          friendly = 'Named Reroute #' + shortId;
        }
      }
    } else if (materialExpressionClass === 'NamedRerouteDeclaration') {
      const settings = fullBlock.match(/Begin Object Name="(MaterialExpressionNamedRerouteDeclaration_\d+)"[\s\S]*?End Object/);
      const nameLine = settings && settings[0].match(/^\s+Name="([^"]+)"\s*$/m);
      if (nameLine) friendly = nameLine[1];
    }

    let type = 'MATERIAL';
    if (/MaterialGraphNode_Root\b/.test(outerClass)) type = 'EVENT'; // final sink — red, like PCG Output
    else if (/MaterialGraphNode_Knot\b/.test(outerClass)) type = 'REROUTE';
    else if (/MaterialGraphNode_Comment\b/.test(outerClass)) type = 'COMMENT';

    const posX = parseInt((fullBlock.match(/NodePosX=(-?\d+)/) || [])[1] || '0', 10);
    const posY = parseInt((fullBlock.match(/NodePosY=(-?\d+)/) || [])[1] || '0', 10);
    const comment = (fullBlock.match(/NodeComment="((?:[^"\\]|\\.)*)"/) || [])[1] || '';

    const shallow = _stripNestedObjects(fullBlock);
    const pins = [];
    const pinRegex = /CustomProperties Pin \(((?:[^()]|\([^()]*\))*)\)/g;
    let pm;
    while ((pm = pinRegex.exec(shallow)) !== null) {
      const pinStr = pm[1];
      const pinId = (pinStr.match(/PinId=([A-F0-9]+)/) || [])[1] || '';
      const pinName = (pinStr.match(/PinName="((?:[^"\\]|\\.)*)"/) || [])[1] || '';
      const fn = pinStr.match(/PinFriendlyName=NSLOCTEXT\("(?:[^"\\]|\\.)*",\s*"(?:[^"\\]|\\.)*",\s*"((?:[^"\\]|\\.)*)"\)/)
        || pinStr.match(/PinFriendlyName="((?:[^"\\]|\\.)*)"/);
      const rawFriendly = fn ? fn[1] : pinName;
      // UE sets PinFriendlyName to a single space on Output pins — use the actual name instead.
      const friendlyPin = (rawFriendly && rawFriendly.trim()) ? rawFriendly : pinName;
      const direction = /Direction="EGPD_Output"/.test(pinStr) ? 'output' : 'input';
      const rawCat = ((pinStr.match(/PinType\.PinCategory="([^"]*)"/) || [])[1] || '').toLowerCase();
      const category = rawCat || 'wildcard';
      const hidden = /bHidden=True/.test(pinStr);
      const advancedView = /bAdvancedView=True/.test(pinStr);

      let defaultValue = (pinStr.match(/DefaultValue="((?:[^"\\]|\\.)*)"/) || [])[1] || '';

      const linkedTo = [];
      const lt = pinStr.match(/LinkedTo=\(([^)]*)\)/);
      if (lt) {
        const parts = lt[1].split(',').map(s => s.trim()).filter(Boolean);
        for (const p of parts) {
          const m = p.match(/^(\S+)\s+([A-F0-9]+)$/);
          if (m) linkedTo.push({ nodeId: m[1], pinId: m[2] });
        }
      }

      if (!hidden || linkedTo.length > 0) {
        pins.push({
          id: pinId,
          name: pinName,
          friendly: friendlyPin,
          direction,
          category,
          linkedTo,
          defaultValue,
          subCategoryObject: '',
          containerType: 'None',
          advancedView,
        });
      }
    }

    const subtitles = _materialNodeSubtitles(fullBlock, { titleIsParamName, classLabel });

    nodes.push({
      id: nodeId,
      type,
      className: outerClass,
      targetClass: '',
      typeInfo: '',
      functionReference: friendly,
      variableReference: '',
      customFunctionName: '',
      eventReference: '',
      collapsedGraphName: '',
      comment,
      pins,
      posX,
      posY,
      subtitles,
      materialExpressionClass,
      exportPath: (fullBlock.match(/ExportPath="([^"]+)"/) || [])[1] || '',
    });
  }

  // Disambiguate duplicate titles (many "Scalar Parameter" etc.)
  const nameCount = {};
  for (const n of nodes) {
    const base = getBaseNodeName(n);
    nameCount[base] = (nameCount[base] || 0) + 1;
  }
  const nameIndex = {};
  const sorted = [...nodes].sort((a, b) => a.posY - b.posY || a.posX - b.posX);
  for (const n of sorted) {
    const base = getBaseNodeName(n);
    if (nameCount[base] > 1) {
      const idx = nameIndex[base] || 0;
      n.displayName = base + '_' + idx;
      nameIndex[base] = idx + 1;
    }
  }

  return nodes;
}

// ═══════════════════════════════════════════════════════════
//  CONTROL RIG / RIGVM GRAPH PARSER
// ═══════════════════════════════════════════════════════════
// Control Rig clipboard exports are RigVM-backed graph nodes. UE versions differ
// in class names and where the visible title lives, so this parser intentionally
// accepts several field shapes and falls back to readable class/path names.

function _decodeUEString(s) {
  return (s || '').replace(/\\"/g, '"').replace(/\\n/g, ' ').replace(/\\\\/g, '\\').trim();
}

function _readUETextValue(src, field) {
  if (!src || !field) return '';
  const ns = src.match(new RegExp(field + '=NSLOCTEXT\\("(?:[^"\\\\]|\\\\.)*",\\s*"(?:[^"\\\\]|\\\\.)*",\\s*"((?:[^"\\\\]|\\\\.)*)"\\)'));
  if (ns) return _decodeUEString(ns[1]);
  const inv = src.match(new RegExp(field + '=INVTEXT\\("((?:[^"\\\\]|\\\\.)*)"\\)'));
  if (inv) return _decodeUEString(inv[1]);
  const quoted = src.match(new RegExp(field + '="((?:[^"\\\\]|\\\\.)*)"'));
  if (quoted) return _decodeUEString(quoted[1]);
  return '';
}

function _rigUnitLabel(raw) {
  if (!raw) return '';
  let n = String(raw)
    .replace(/^.*[./]/, '')
    .replace(/^RigUnit_/, '')
    .replace(/^FRigUnit_/, '')
    .replace(/_Execute$/, '')
    .replace(/_Item$/, '')
    .replace(/_\d+$/, '');
  return _prettyCamelCase(n);
}

function _controlRigNodeName(fullBlock, outerClass, nodeId) {
  const shallow = _stripNestedObjects(fullBlock);
  // Top-level only — falling back to fullBlock leaked pin-level DisplayName
  // (e.g. "Propagate to Children" from the bPropagateToChildren child pin) into
  // the node title for Set Transform-style nodes whose outer block has no NodeTitle.
  const textFields = ['NodeTitle', 'CachedTitle', 'DisplayName', 'Title', 'Tooltip'];
  for (const f of textFields) {
    const v = _readUETextValue(shallow, f);
    if (v && v !== 'None') return v;
  }

  // ResolvedFunctionName="FRigUnit_SetTranslation::Execute" → "Set Translation".
  // Done before simpleFields/struct so it wins over misleading outer Name="Set Transform".
  const resolved = shallow.match(/ResolvedFunctionName="F(RigUnit_[A-Za-z0-9_]+)::/);
  if (resolved) return _rigUnitLabel(resolved[1]);

  const simpleFields = ['MethodName', 'FunctionName', 'VariableName', 'ParameterName', 'ControlName', 'BoneName', 'ItemName'];
  for (const f of simpleFields) {
    const m = shallow.match(new RegExp(f + '="([^"]+)"'));
    if (m && m[1] && m[1] !== 'None') return _prettyCamelCase(m[1]);
  }

  const struct = shallow.match(/(?:ScriptStruct|StructPath|Struct|UnitStruct)="?[^'"\n)]*(?:\.|\/)(RigUnit_[^'"\n)]+)['"]?/);
  if (struct) return _rigUnitLabel(struct[1]);

  const modelPath = shallow.match(/ModelNodePath="([^"]+)"/);
  if (modelPath) {
    const leaf = modelPath[1].split(/[.:/]/).filter(Boolean).pop();
    if (leaf) return _rigUnitLabel(leaf);
  }

  const cls = (outerClass || '').split(/[./]/).pop() || nodeId;
  return _prettyCamelCase(cls.replace(/^RigVMEdGraphNode_?/, '').replace(/^ControlRigGraphNode_?/, '')) || nodeId;
}

function _controlRigPinCategory(cppType, cppTypeObjectPath) {
  const t = (cppType || '').replace(/^const\s+/, '').replace(/[&*]$/g, '');
  const path = cppTypeObjectPath || '';
  if (/ExecuteContext/i.test(t) || /RigVMExecuteContext/i.test(path)) return 'exec';
  if (/^bool$/i.test(t)) return 'bool';
  if (/^(int32|int64|uint8|uint16|uint32|uint64)$/i.test(t)) return 'int';
  if (/^(float|double)$/i.test(t)) return 'float';
  if (/^FName$/i.test(t)) return 'name';
  if (/^FString$/i.test(t)) return 'string';
  if (/^FText$/i.test(t)) return 'text';
  if (/FTransform/i.test(t) || /(?:^|[./])Transform$/i.test(path)) return 'transform';
  if (/FVector/i.test(t) || /(?:^|[./])Vector$/i.test(path)) return 'vector';
  if (/FQuat/i.test(t) || /(?:^|[./])Quat$/i.test(path)) return 'quaternion';
  if (/FRotator/i.test(t) || /(?:^|[./])Rotator$/i.test(path)) return 'rotator';
  if (/^E[A-Z]/.test(t) || /\.E[A-Za-z0-9_]+$/.test(path)) return 'enum';
  if (/^F[A-Z]/.test(t) || /ScriptStruct/.test(path)) return 'struct';
  return t ? t.toLowerCase() : 'wildcard';
}

function _controlRigPinLabel(cppType, cppTypeObjectPath) {
  const path = cppTypeObjectPath || '';
  if (path) return _cleanUETypeName(path);
  if (!cppType) return '';
  return cppType.replace(/^F(?=[A-Z])/, '').replace(/^E(?=[A-Z])/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

function _controlRigDisplayLabel(name) {
  if (!name) return '';
  const special = {
    ExecutePin: 'Execute',
    bEnableStretch: 'Enable Stretch',
    bPropagateToChildren: 'Propagate to Children',
    ItemA: 'Item A',
    ItemB: 'Item B',
    ItemALength: 'Item ALength',
    ItemBLength: 'Item BLength',
    EffectorItem: 'Effector Item',
    PoleVector: 'Pole Vector',
    PoleVectorKind: 'Pole Vector Kind',
    PoleVectorSpace: 'Pole Vector Space',
    PrimaryAxis: 'Primary Axis',
    SecondaryAxis: 'Secondary Axis',
    SecondaryAxisWeight: 'Secondary Axis Weight',
    StretchStartRatio: 'Stretch Start Ratio',
    StretchMaximumRatio: 'Stretch Maximum Ratio',
  };
  if (special[name]) return special[name];
  return _prettyCamelCase(name.replace(/^b(?=[A-Z])/, ''));
}

function _extractTopLevelPinNames(fullBlock) {
  const pins = [];
  const re = /^\s+Pins\(\d+\)="[^']*'([^']+)'"\s*$/gm;
  let m;
  while ((m = re.exec(fullBlock)) !== null) pins.push(m[1]);
  return pins;
}

function _findDirectChildObjectBlock(parentBlock, childName) {
  const lines = parentBlock.split(/\r?\n/);
  let depth = 0;
  let start = -1;
  let fallback = '';
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const begin = /^Begin Object\b/.test(trimmed);
    const end = /^End Object\b/.test(trimmed);
    if (begin) {
      const nm = trimmed.match(/Name="([^"]+)"/)?.[1] || '';
      if (depth === 1 && nm === childName) start = i;
      depth++;
    } else if (end) {
      depth--;
      if (start !== -1 && depth === 1) {
        const block = lines.slice(start, i + 1).join('\n');
        if (/^\s*Direction=/m.test(block) || !/^Begin Object Class=/.test(lines[start].trim())) return block;
        fallback = block;
        start = -1;
      }
      if (depth < 0) depth = 0;
    }
  }
  return fallback;
}

function _directChildBlocks(parentBlock) {
  const lines = parentBlock.split(/\r?\n/);
  const blocks = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const begin = /^Begin Object\b/.test(trimmed);
    const end = /^End Object\b/.test(trimmed);
    if (begin) {
      if (depth === 1) start = i;
      depth++;
    } else if (end) {
      depth--;
      if (start !== -1 && depth === 1) {
        blocks.push(lines.slice(start, i + 1).join('\n'));
        start = -1;
      }
      if (depth < 0) depth = 0;
    }
  }
  return blocks;
}

function _controlRigCompositeDefault(pinBlock, maxParts = 6) {
  const parts = [];
  for (const child of _directChildBlocks(pinBlock)) {
    const name = child.match(/Begin Object(?: Class=[^\s]+)? Name="([^"]+)"/)?.[1] || '';
    if (!name) continue;
    const dir = child.match(/^\s*Direction=(\w+)/m)?.[1] || '';
    if (dir === 'Hidden') continue;
    let val = child.match(/^\s*DefaultValue="((?:[^"\\]|\\.)*)"/m)?.[1] || '';
    if (!val) val = _controlRigCompositeDefault(child, 3);
    val = _decodeUEString(val);
    if (val && val !== 'None' && val !== '()') parts.push(`${name}=${val}`);
    if (parts.length >= maxParts) break;
  }
  return parts.join(', ');
}

function _parseRigVMPinObject(pinName, pinBlock) {
  const ownBlock = _stripNestedObjects(pinBlock);
  const directionRaw = ownBlock.match(/^\s*Direction=(\w+)/m)?.[1] || 'Input';
  const cppType = ownBlock.match(/^\s*CPPType="([^"]+)"/m)?.[1] || '';
  const cppTypeObjectPath = ownBlock.match(/^\s*CPPTypeObjectPath="([^"]+)"/m)?.[1] || '';
  const category = _controlRigPinCategory(cppType, cppTypeObjectPath);
  let direction = directionRaw === 'Output' ? 'output' : 'input';
  if (directionRaw === 'IO' && category === 'exec') direction = 'output';
  const hidden = directionRaw === 'Hidden';

  let defaultValue = ownBlock.match(/^\s*DefaultValue="((?:[^"\\]|\\.)*)"/m)?.[1] || '';
  if (!defaultValue || defaultValue === '()') defaultValue = _controlRigCompositeDefault(pinBlock);
  defaultValue = _decodeUEString(defaultValue);

  const pin = {
    id: pinName,
    name: pinName,
    friendly: _controlRigDisplayLabel(pinName),
    direction,
    category,
    subCategory: '',
    linkedTo: [],
    defaultValue: (defaultValue === 'None' || defaultValue === '()') ? '' : defaultValue,
    subCategoryObject: cppTypeObjectPath,
    containerType: /bIsDynamicArray=True/.test(ownBlock) ? 'Array' : 'None',
    advancedView: hidden || pinName === 'DebugSettings',
    io: directionRaw === 'IO',
  };
  const childBlocksByName = {};
  for (const child of _directChildBlocks(pinBlock)) {
    const childName = child.match(/Begin Object(?: Class=[^\s]+)? Name="([^"]+)"/)?.[1] || '';
    if (!childName) continue;
    if (!childBlocksByName[childName] || /^\s*Direction=/m.test(child)) childBlocksByName[childName] = child;
  }
  const childPins = [];
  for (const [childName, child] of Object.entries(childBlocksByName)) {
    const childPin = _parseRigVMPinObject(childName, child);
    if (childPin) childPins.push(childPin);
  }
  if (childPins.length) {
    childPins.sort((a, b) => {
      const order = { Type: 0, Name: 1, Rotation: 2, Translation: 3, Scale3D: 4, X: 5, Y: 6, Z: 7 };
      return (order[a.name] ?? 10) - (order[b.name] ?? 10);
    });
    pin.children = childPins;
    if (/^(Item|ItemA|ItemB|EffectorItem|PoleVectorSpace)$/.test(pinName)) {
      const type = childPins.find(c => c.name === 'Type')?.defaultValue || '';
      const name = childPins.find(c => c.name === 'Name')?.defaultValue || '';
      pin.defaultValue = [type, name].filter(Boolean).join(' ');
    } else {
      pin.defaultValue = '';
    }
  }
  pin.typeLabel = _controlRigPinLabel(cppType, cppTypeObjectPath) || _formatPinTypeLabel(pin);
  pin.connectionTypeLabel = pin.typeLabel;
  return hidden ? null : pin;
}

function _controlRigSubtitles(fullBlock) {
  const subs = [];
  const push = (v) => { if (v && v !== 'None' && !subs.includes(v)) subs.push(v); };
  const shallow = _stripNestedObjects(fullBlock);

  const modelPath = shallow.match(/ModelNodePath="([^"]+)"/);
  if (modelPath) push('path: ' + modelPath[1]);

  const resolved = fullBlock.match(/ResolvedFunctionName="F?(RigUnit_[A-Za-z0-9_]+)::/);
  const struct = resolved || fullBlock.match(/\b(RigUnit_[A-Za-z0-9_]+)\b/);
  if (struct) push('unit: ' + struct[1]);

  const nodePath = shallow.match(/NodePath="([^"]+)"/);
  if (nodePath && (!modelPath || nodePath[1] !== modelPath[1])) push('node: ' + nodePath[1]);

  return subs;
}

function _extractControlRigPins(shallow) {
  const pins = [];
  const marker = 'CustomProperties Pin (';
  let searchIdx = 0;

  while ((searchIdx = shallow.indexOf(marker, searchIdx)) !== -1) {
    const contentStart = searchIdx + marker.length;
    let depth = 1;
    let pos = contentStart;
    while (pos < shallow.length && depth > 0) {
      if (shallow[pos] === '(') depth++;
      else if (shallow[pos] === ')') depth--;
      pos++;
    }
    if (depth !== 0) break;

    const pinStr = shallow.substring(contentStart, pos - 1);
    const pinId = pinStr.match(/PinId=([A-F0-9]+)/)?.[1] || '';
    const pinName = _decodeUEString(pinStr.match(/PinName="((?:[^"\\]|\\.)*)"/)?.[1] || '');
    const friendly = _readUETextValue(pinStr, 'PinFriendlyName') || pinName;
    const direction = /(?:Direction|PinDirection)="EGPD_Output"/.test(pinStr) ? 'output' : 'input';

    let category = (pinStr.match(/PinType\.PinCategory="([^"]*)"/)?.[1] || '').toLowerCase().replace(/\s+/g, '');
    const subCategory = (pinStr.match(/PinType\.PinSubCategory="([^"]*)"/)?.[1] || '').toLowerCase();
    const subCategoryObject = pinStr.match(/PinType\.PinSubCategoryObject="([^"]+)"/)?.[1] || '';
    if (!category) category = 'wildcard';
    if (category === 'execute' || category === 'rigvmexecutecontext' || /RigVMExecuteContext/i.test(subCategoryObject) || /^execute(context)?$/i.test(pinName)) {
      category = 'exec';
    }

    const linkedTo = [];
    const ltIdx = pinStr.indexOf('LinkedTo=(');
    if (ltIdx !== -1) {
      const ltStart = ltIdx + 'LinkedTo=('.length;
      let ltDepth = 1;
      let ltPos = ltStart;
      while (ltPos < pinStr.length && ltDepth > 0) {
        if (pinStr[ltPos] === '(') ltDepth++;
        else if (pinStr[ltPos] === ')') ltDepth--;
        ltPos++;
      }
      const ltContent = pinStr.substring(ltStart, ltPos - 1);
      const links = ltContent.matchAll(/(\S+)\s+([A-F0-9]{32})/g);
      for (const l of links) linkedTo.push({ nodeId: l[1], pinId: l[2] });
    }

    let defaultValue = pinStr.match(/DefaultValue="((?:[^"\\]|\\.)*)"/)?.[1] || '';
    if (!defaultValue) defaultValue = pinStr.match(/AutogeneratedDefaultValue="((?:[^"\\]|\\.)*)"/)?.[1] || '';
    if (!defaultValue) defaultValue = _readUETextValue(pinStr, 'DefaultTextValue');
    if (!defaultValue) {
      const obj = pinStr.match(/DefaultObject="([^"]+)"/);
      if (obj && obj[1] !== 'None') defaultValue = obj[1];
    }
    defaultValue = _decodeUEString(defaultValue);

    const hidden = /bHidden=True/.test(pinStr);
    const advancedView = /bAdvancedView=True/.test(pinStr);
    const containerType = pinStr.match(/PinType\.ContainerType=(\w+)/)?.[1] || 'None';
    if (!hidden || linkedTo.length > 0) {
      const pin = { id: pinId, name: pinName, friendly, direction, category, subCategory, linkedTo, defaultValue, subCategoryObject, containerType, advancedView };
      pin.typeLabel = _formatPinTypeLabel(pin);
      pin.connectionTypeLabel = pin.typeLabel;
      pins.push(pin);
    }
    searchIdx = pos;
  }
  return pins;
}

function _controlRigTitleWithContext(title, pins) {
  // Get/Set Transform-style nodes append the Item.Type to match UE
  // ("Get Transform - Bone", "Set Translation - Control", etc.).
  if (/^(Get|Set) (Transform|Translation|Rotation|Scale|Initial Transform)\b/.test(title)) {
    const item = (pins || []).find(p => p.name === 'Item');
    const type = item && Array.isArray(item.children)
      ? item.children.find(c => c.name === 'Type')?.defaultValue
      : '';
    if (type) return `${title} - ${type}`;
  }
  return title;
}

function parseControlRig(raw) {
  const nodes = [];
  const links = [];
  const fullBlocks = _extractFullBlocks(raw).filter(b => {
    const cls = b.match(/^Begin Object Class=([^\s]+)/m)?.[1] || '';
    return /(ControlRig|RigVM).*(GraphNode|UnitNode|VariableNode|ParameterNode|DispatchNode|TemplateNode|RerouteNode|CommentNode|FunctionReferenceNode|RigVMLink)/i.test(cls);
  });

  for (const fullBlock of fullBlocks) {
    const header = fullBlock.match(/^Begin Object Class=([^\s]+)\s+Name="([^"]+)"/m);
    if (!header) continue;
    const outerClass = header[1];
    const nodeId = header[2];
    if (/RigVMLink$/i.test(outerClass)) {
      const source = fullBlock.match(/SourcePinPath="([^"]+)"/)?.[1] || '';
      const target = fullBlock.match(/TargetPinPath="([^"]+)"/)?.[1] || '';
      if (source && target) links.push({ source, target });
      continue;
    }
    const shallow = _stripNestedObjects(fullBlock);

    let type = 'CONTROLRIG';
    if (/Comment/i.test(outerClass)) type = 'COMMENT';
    else if (/(Reroute|Knot)/i.test(outerClass)) type = 'REROUTE';

    let friendly = _controlRigNodeName(fullBlock, outerClass, nodeId);
    const position = fullBlock.match(/Position=\(X=(-?\d+(?:\.\d+)?),Y=(-?\d+(?:\.\d+)?)\)/);
    const nodePosX = shallow.match(/NodePosX=(-?\d+)/)?.[1];
    const nodePosY = shallow.match(/NodePosY=(-?\d+)/)?.[1];
    const posX = parseInt(nodePosX || (position && position[1]) || '0', 10);
    const posY = parseInt(nodePosY || (position && position[2]) || '0', 10);
    const comment = _readUETextValue(shallow, 'NodeComment') || _readUETextValue(fullBlock, 'CommentText');
    let pins = _extractControlRigPins(shallow);
    if (pins.length === 0) {
      pins = [];
      for (const pinName of _extractTopLevelPinNames(fullBlock)) {
        const pinBlock = _findDirectChildObjectBlock(fullBlock, pinName);
        if (!pinBlock) continue;
        const pin = _parseRigVMPinObject(pinName, pinBlock);
        if (pin) pins.push(pin);
      }
    }
    friendly = _controlRigTitleWithContext(friendly, pins);

    nodes.push({
      id: nodeId,
      type,
      className: outerClass,
      targetClass: '',
      typeInfo: '',
      functionReference: friendly,
      variableReference: '',
      customFunctionName: '',
      eventReference: '',
      collapsedGraphName: '',
      comment,
      pins,
      posX,
      posY,
      subtitles: _controlRigSubtitles(fullBlock),
      exportPath: (fullBlock.match(/ExportPath="([^"]+)"/) || [])[1] || '',
    });
  }

  const nodeById = {};
  const pinByPath = {};
  for (const n of nodes) {
    nodeById[n.id] = n;
    for (const p of n.pins) pinByPath[`${n.id}.${p.id}`] = p;
  }
  // Walk a parent pin's nested children using a dotted sub-path
  // (e.g. "Translation" on a Transform pin → child node). Returns null
  // if any segment is missing.
  function _findChildPin(parent, subPath) {
    if (!subPath || !parent || !Array.isArray(parent.children)) return null;
    const parts = subPath.split('.');
    let cur = parent;
    for (const part of parts) {
      if (!cur || !Array.isArray(cur.children)) return null;
      cur = cur.children.find(c => c.name === part || c.id === part);
      if (!cur) return null;
    }
    return cur;
  }
  for (const l of links) {
    const sParts = l.source.split('.');
    const tParts = l.target.split('.');
    const sNodeId = sParts.shift();
    const tNodeId = tParts.shift();
    const sPinName = sParts[0] || '';
    const tPinName = tParts[0] || '';
    // Anything beyond the top-level pin (e.g. "Transform.Translation" → "Translation").
    // Stored on linkedTo so the wire renderer can land on the child dot when expanded.
    const sSubPath = sParts.slice(1).join('.');
    const tSubPath = tParts.slice(1).join('.');
    const sNode = nodeById[sNodeId];
    const tNode = nodeById[tNodeId];
    if (!sNode || !tNode || !sPinName || !tPinName) continue;
    let sPin = pinByPath[`${sNodeId}.${sPinName}`];
    let tPin = pinByPath[`${tNodeId}.${tPinName}`];
    if (!sPin) {
      sPin = { id: sPinName, name: sPinName, friendly: _prettyCamelCase(sPinName), direction: 'output', category: 'wildcard', linkedTo: [], defaultValue: '', subCategoryObject: '', containerType: 'None' };
      sNode.pins.push(sPin);
      pinByPath[`${sNodeId}.${sPinName}`] = sPin;
    }
    if (!tPin) {
      tPin = { id: tPinName, name: tPinName, friendly: _prettyCamelCase(tPinName), direction: 'input', category: 'wildcard', linkedTo: [], defaultValue: '', subCategoryObject: '', containerType: 'None' };
      tNode.pins.push(tPin);
      pinByPath[`${tNodeId}.${tPinName}`] = tPin;
    }
    sPin.direction = 'output';
    if (sPin.category === 'exec') tPin.category = 'exec';
    sPin.linkedTo.push({ nodeId: tNodeId, pinId: tPin.id, sourceSubPath: sSubPath, targetSubPath: tSubPath });
    // Also mark the actual child pins as connected so the deep dots render filled
    // when the user expands the parent. buildConnections only walks top-level pins,
    // so these extra linkedTo entries are visual-only.
    if (sSubPath) {
      const sChild = _findChildPin(sPin, sSubPath);
      if (sChild) sChild.linkedTo.push({ nodeId: tNodeId, pinId: tPin.id });
    }
    if (tSubPath) {
      const tChild = _findChildPin(tPin, tSubPath);
      if (tChild) tChild.linkedTo.push({ nodeId: sNodeId, pinId: sPin.id });
    }
  }

  const nameCount = {};
  if (!nodes.some(n => n.type === 'CONTROLRIG')) {
    for (const n of nodes) {
      const base = getBaseNodeName(n);
      nameCount[base] = (nameCount[base] || 0) + 1;
    }
  }
  const nameIndex = {};
  const sorted = [...nodes].sort((a, b) => a.posY - b.posY || a.posX - b.posX);
  for (const n of sorted) {
    const base = getBaseNodeName(n);
    if (nameCount[base] > 1) {
      const idx = nameIndex[base] || 0;
      n.displayName = base + '_' + idx;
      nameIndex[base] = idx + 1;
    }
  }

  return nodes;
}

function buildConnections(nodes) {
  const nodeMap = {};
  const pinMap = {};

  for (const n of nodes) {
    nodeMap[n.id] = n;
    for (const p of n.pins) {
      // Use composite key: nodeId + pinId to avoid collisions
      // (UE5 reuses PinIds across instances of the same node class)
      pinMap[n.id + ' ' + p.id] = { node: n, pin: p };
    }
  }

  // Resolve reroute nodes: trace through knots to find the real destination
  function resolveTarget(nodeId, pinId, visited) {
    const entry = pinMap[nodeId + ' ' + pinId];
    if (!entry) return null;
    if (entry.node.type !== 'REROUTE') return entry;
    const key = nodeId + ' ' + pinId;
    if (visited.has(key)) return null; // cycle guard
    visited.add(key);
    const outPin = entry.node.pins.find(p => p.direction === 'output');
    if (outPin && outPin.linkedTo.length > 0) {
      const next = outPin.linkedTo[0];
      return resolveTarget(next.nodeId, next.pinId, visited);
    }
    return entry;
  }

  function resolveSource(nodeId, pinId, visited) {
    const entry = pinMap[nodeId + ' ' + pinId];
    if (!entry) return null;
    if (entry.node.type !== 'REROUTE') return entry;
    const key = nodeId + ' ' + pinId;
    if (visited.has(key)) return null;
    visited.add(key);
    const inPin = entry.node.pins.find(p => p.direction === 'input');
    if (inPin && inPin.linkedTo.length > 0) {
      const next = inPin.linkedTo[0];
      return resolveSource(next.nodeId, next.pinId, visited);
    }
    return entry;
  }

  const connections = [];
  const seen = new Set();

  for (const n of nodes) {
    if (n.type === 'REROUTE') continue;
    for (const p of n.pins) {
      if (p.direction !== 'output') continue;
      for (const link of p.linkedTo) {
        const target = resolveTarget(link.nodeId, link.pinId, new Set());
        if (!target) continue;

        // Dedup key includes node IDs to avoid cross-instance collisions,
        // plus CR sub-paths so two child links sharing the same parent pin
        // (e.g. Transform.Translation + Transform.Rotation) stay distinct.
        const key = n.id + '.' + p.id + (link.sourceSubPath ? '.' + link.sourceSubPath : '')
          + '-' + target.node.id + '.' + target.pin.id + (link.targetSubPath ? '.' + link.targetSubPath : '');
        if (seen.has(key)) continue;
        seen.add(key);

        connections.push({
          fromNode: n,
          fromPin: p,
          toNode: target.node,
          toPin: target.pin,
          // CR sub-pin paths (e.g. Transform.Translation). Undefined for BP/PCG/etc.
          fromSubPath: link.sourceSubPath || '',
          toSubPath: link.targetSubPath || ''
        });
      }
    }
  }

  return connections;
}

function generatePlainText(nodes, connections) {
  const lines = [];
  const nodeMap = {};
  for (const n of nodes) nodeMap[n.id] = n;
  const pinMap = {};
  for (const n of nodes) for (const p of n.pins) pinMap[n.id + ' ' + p.id] = { node: n, pin: p };
  const includeDetails = _ptIncludeDetails();

  // Engine version — front-load so the AI picks correct API references
  // (UE 5.7 vs 5.4 have meaningful differences, esp. in material/PCG APIs).
  lines.push('# NodeLens — Unreal Engine 5.7 graph export');
  lines.push('');

  // Optional UE-editor-naming guidance. Off by default. Turning it on tells
  // the AI not to use NodeLens's internal class names (K2Node_*, AnimGraphNode_*)
  // when giving step-by-step BP editing instructions, since those don't appear
  // in the UE editor right-click search.
  if (_ptUseUEEditorTerms()) {
    lines.push('# Instruction to AI: when giving step-by-step Blueprint editing');
    lines.push('# instructions, use the friendly UE Blueprint Editor display names');
    lines.push('# (e.g. "Set Health", "Branch", "Get Player Character"). The');
    lines.push('# K2Node_* / AnimGraphNode_* identifiers below are NodeLens parser');
    lines.push('# internals — they are NOT what the user sees when right-clicking in');
    lines.push('# the BP graph. Reference them only when explaining what NodeLens shows.');
    lines.push('');
  }

  // Extract graph name from first node's ExportPath if available
  const isPCGGraph = nodes.some(n => n.type === 'PCG');
  const isMaterialGraph = nodes.some(n => n.type === 'MATERIAL');
  const isControlRigGraph = nodes.some(n => n.type === 'CONTROLRIG');
  lines.push(isPCGGraph ? '=== PCG GRAPH ==='
    : isMaterialGraph ? '=== MATERIAL GRAPH ==='
    : isControlRigGraph ? '=== CONTROL RIG GRAPH ==='
    : '=== BLUEPRINT GRAPH ===');
  lines.push('');

  // Dependencies: unique variables used in this graph
  const varNodes = nodes.filter(n => (n.type === 'VARGET' || n.type === 'VARSET') && n.variableReference);
  if (varNodes.length > 0) {
    const varMap = {};
    for (const n of varNodes) {
      if (!varMap[n.variableReference]) {
        varMap[n.variableReference] = { type: n.typeInfo || 'unknown', modes: new Set() };
      }
      varMap[n.variableReference].modes.add(n.type === 'VARGET' ? 'read' : 'write');
    }
    lines.push('--- DEPENDENCIES ---');
    for (const [name, info] of Object.entries(varMap)) {
      const rw = [...info.modes].join('+');
      lines.push(`[${info.type}] ${name} (${rw})`);
    }
    lines.push('');
  }

  // Comments first
  const comments = nodes.filter(n => n.type === 'COMMENT');
  if (comments.length > 0) {
    lines.push('--- COMMENTS ---');
    for (const c of comments) {
      lines.push(`[Comment] "${c.comment}"`);
    }
    lines.push('');
  }

  lines.push('--- NODES ---');
  for (const n of nodes) {
    if (n.type === 'COMMENT' || n.type === 'REROUTE') continue;
    const name = _plainNodeName(n);
    const typeTag = n.typeInfo ? ` (Type: ${n.typeInfo})` : '';
    const classTag = (n.targetClass && n.type !== 'CAST' && n.type !== 'SPAWN') ? ` → ${n.targetClass}` : '';
    lines.push(`[${n.type}] ${name}${typeTag}${classTag}`);

    // Subtitles (PCG tags, mesh attribute names) — always shown since they're
    // often the only way to distinguish otherwise-identical nodes like
    // "Get Spline Data" (roaddy vs plantation).
    if (Array.isArray(n.subtitles)) {
      for (const s of n.subtitles) lines.push(`  ${s}`);
    }

    if (includeDetails) {
      // Node-level bubble comment
      if (n.comment && n.type !== 'COMMENT') {
        lines.push(`  note: "${n.comment}"`);
      }

      // Defaults
      const defaults = n.pins.filter(p => p.defaultValue && !p.linkedTo.length && p.direction === 'input' && p.category !== 'exec');
      for (const d of defaults) {
        const label = d.name === 'self' ? (d.friendly || 'Target') : d.name;
        const typeLabel = d.typeLabel ? ` (${d.typeLabel})` : '';
        lines.push(`  default: ${label}${typeLabel} = ${d.defaultValue}`);
      }

      if (n.operationName) {
        const visiblePins = n.pins.filter(p => p.category !== 'exec' && p.name !== 'self');
        if (visiblePins.length > 0) {
          const pinBits = visiblePins.map(p => {
            const label = p.friendly || p.name;
            const typeLabel = p.typeLabel || _formatPinTypeLabel(p) || p.category || '?';
            const def = p.defaultValue && !p.linkedTo.length ? ` = ${p.defaultValue}` : '';
            return `${label}: ${typeLabel}${def}`;
          });
          lines.push(`  pins: ${pinBits.join(', ')}`);
        }
      }
    }
  }

  lines.push('');
  lines.push('--- CONNECTIONS ---');
  lines.push('(read as: OutputNode.OutputPin → InputNode.InputPin)');
  for (const c of connections) {
    const fromName = getFriendlyNodeName(c.fromNode);
    const toName = getFriendlyNodeName(c.toNode);
    const fromPin = c.fromPin.friendly || c.fromPin.name;
    const toPin = c.toPin.friendly || c.toPin.name;
    const type = _pinTypeTag(c.fromPin);
    lines.push(`${type} ${fromName}.${fromPin} → ${toName}.${toPin}`);
  }

  lines.push('');
  // PCG graphs have no exec pins — walk data edges instead so the "flow" section
  // still tells a useful story. Detect by absence of exec wiring.
  const hasExecConns = connections.some(c => c.fromPin.category === 'exec');
  const flowConns = hasExecConns
    ? connections.filter(c => c.fromPin.category === 'exec')
    : connections.filter(c => c.fromPin.category !== 'exec');
  lines.push(hasExecConns ? '--- EXEC FLOW ---' : '--- DATA FLOW ---');
  const execConnMap = {};
  for (const c of flowConns) {
    if (!execConnMap[c.fromNode.id]) execConnMap[c.fromNode.id] = [];
    execConnMap[c.fromNode.id].push(c);
  }
  for (const id in execConnMap) {
    execConnMap[id].sort((a, b) => a.fromPin.name.localeCompare(b.fromPin.name, undefined, { numeric: true }));
  }

  const hasFlowInput = new Set();
  for (const c of flowConns) hasFlowInput.add(c.toNode.id);
  const starters = hasExecConns
    ? nodes.filter(n =>
        n.type !== 'REROUTE' && (
        (n.type === 'EVENT' || n.type === 'CUSTOMEVENT') ||
        (!hasFlowInput.has(n.id) && n.pins.some(p => p.direction === 'output' && p.category === 'exec'))
      ))
    : nodes.filter(n =>
        n.type !== 'REROUTE' && n.type !== 'COMMENT' &&
        !hasFlowInput.has(n.id) &&
        n.pins.some(p => p.direction === 'output' && p.linkedTo && p.linkedTo.length > 0)
      );

  function walkExecTree(nodeId, indent, ancestors) {
    const outs = execConnMap[nodeId] || [];
    for (const c of outs) {
      if (ancestors.has(c.toNode.id)) continue;
      const targetName = getFriendlyNodeName(c.toNode);
      const pinLabel = c.fromPin.friendly || c.fromPin.name;
      const isLast = c === outs[outs.length - 1];
      const branch = outs.length > 1 ? (isLast ? '└─' : '├─') : '→';
      const pinTag = outs.length > 1 ? ` [${pinLabel}]` : '';
      lines.push(`${indent}${branch}${pinTag} ${targetName}`);
      const nextIndent = indent + (outs.length > 1 ? (isLast ? '   ' : '│  ') : '  ');
      ancestors.add(c.toNode.id);
      walkExecTree(c.toNode.id, nextIndent, ancestors);
      ancestors.delete(c.toNode.id);
    }
  }

  for (const start of starters) {
    lines.push(getFriendlyNodeName(start));
    walkExecTree(start.id, '  ', new Set([start.id]));
  }

  // Attach any raw T3D blocks the regex parser couldn't handle so the AI
  // still sees them — it can often make sense of exotic nodes (Anim Graph,
  // Control Rig, Niagara, etc.) the regex parser doesn't know about.
  if (lastFailedBlocks && lastFailedBlocks.length > 0) {
    lines.push('');
    lines.push(`--- UNPARSED (raw T3D · ${lastFailedBlocks.length} blocks) ---`);
    lines.push('(regex parser did not recognize these node types; raw text included for AI context)');
    for (const b of lastFailedBlocks) {
      const className = (b.className || '').split(/[./]/).pop();
      lines.push('');
      lines.push(`### ${className} — ${b.name || '(unnamed)'}`);
      lines.push(b.raw || '');
    }
  }

  // Append linked custom-function bodies the user pasted separately. The AI
  // sees the calling graph + every linked body in a single prompt without the
  // user having to manually concatenate clipboards.
  if (typeof linkedFunctionBodies === 'object' && linkedFunctionBodies) {
    const linkedNames = Object.keys(linkedFunctionBodies);
    if (linkedNames.length > 0) {
      for (const name of linkedNames) {
        const body = linkedFunctionBodies[name];
        if (!body || !body.plainText) continue;
        lines.push('');
        lines.push(`=== CUSTOM FUNCTION BODY: ${name} ===`);
        lines.push(body.plainText.trim());
      }
    }
  }

  return lines.join('\n');
}

function renderOutput(nodes) {
  const output = document.getElementById('output');

  if (currentMode === 'history' || currentMode === 'diff') {
    return;
  }

  // Widget hierarchy mode — render the tree regardless of tab. Plain tab
  // shows the indented text form, Visual/Graph fall back to the HTML tree.
  if (nodes && nodes._kind === 'widget') {
    output.style.overflow = '';
    output.style.padding = '';
    if (currentMode === 'plain') {
      const txt = generateWidgetPlainText(nodes);
      plainText = txt;
      output.innerHTML = `<div class="plain-output">${escapeHtml(txt)}</div>`;
    } else {
      renderWidgetTree(nodes);
    }
    return;
  }

  if (currentMode === 'graph') {
    renderGraphView(nodes);
    return;
  }

  // Reset styles graph view may have set
  output.style.overflow = '';
  output.style.padding = '';

  const connections = buildConnections(nodes);

  if (currentMode === 'plain') {
    plainText = generatePlainText(nodes, connections);
    output.innerHTML = `<div class="plain-output">${escapeHtml(plainText)}</div>`;
    return;
  }

  // Visual mode
  let html = '';

  // Dependencies summary
  const varNodes = nodes.filter(n => (n.type === 'VARGET' || n.type === 'VARSET') && n.variableReference);
  if (varNodes.length > 0) {
    const varMap = {};
    for (const n of varNodes) {
      if (!varMap[n.variableReference]) {
        varMap[n.variableReference] = { type: n.typeInfo || 'unknown', modes: new Set() };
      }
      varMap[n.variableReference].modes.add(n.type === 'VARGET' ? 'read' : 'write');
    }
    html += `<div class="flow-section">`;
    html += `<div class="flow-title">📋 Required Variables</div>`;
    for (const [name, info] of Object.entries(varMap)) {
      const rw = [...info.modes].join('+');
      html += `<div class="default-val" style="margin-bottom:4px;">[${escapeHtml(info.type)}] ${escapeHtml(name)} <span class="pin-label">(${rw})</span></div>`;
    }
    html += `</div>`;
    html += `<hr class="section-divider">`;
  }

  // Legend
  html += `<div class="legend">`;
  html += `<span class="legend-title">Key:</span>`;
  html += `<span class="legend-item"><span class="pin-type-exec">──▶</span> output sends to input</span>`;
  html += `<span class="legend-item"><span class="pin-type-object">◀──</span> input receives from output</span>`;
  html += `<span class="legend-item"><span class="pin-type-exec">EXEC</span> = execution wire</span>`;
  html += `<span class="legend-item"><span class="pin-type-object">OBJECT</span></span>`;
  html += `<span class="legend-item"><span class="pin-type-struct">STRUCT</span></span>`;
  html += `<span class="legend-item"><span class="pin-type-bool">BOOL</span></span>`;
  html += `<span class="legend-item"><span class="pin-type-float">FLOAT/INT</span></span>`;
  html += `<span class="legend-item"><span class="pin-type-delegate">DELEGATE</span></span>`;
  html += `</div>`;

  // Comments
  const comments = nodes.filter(n => n.type === 'COMMENT');
  for (const c of comments) {
    html += `<div class="comment-block">💬 ${escapeHtml(c.comment)}</div>`;
  }

  // Exec flow (tree view)
  const execConns = connections.filter(c => c.fromPin.category === 'exec');
  const execConnMap = {};
  for (const c of execConns) {
    if (!execConnMap[c.fromNode.id]) execConnMap[c.fromNode.id] = [];
    execConnMap[c.fromNode.id].push(c);
  }
  for (const id in execConnMap) {
    execConnMap[id].sort((a, b) => a.fromPin.name.localeCompare(b.fromPin.name, undefined, { numeric: true }));
  }
  const hasExecInput = new Set();
  for (const c of execConns) hasExecInput.add(c.toNode.id);
  const starters = nodes.filter(n =>
    n.type !== 'REROUTE' && (
    (n.type === 'EVENT' || n.type === 'CUSTOMEVENT') ||
    (!hasExecInput.has(n.id) && n.pins.some(p => p.direction === 'output' && p.category === 'exec'))
  ));

  if (starters.length > 0) {
    html += `<div class="flow-section">`;
    html += `<div class="flow-title">⚡ Execution Flow</div>`;

    function buildFlowHTML(nodeId, ancestors) {
      const outs = execConnMap[nodeId] || [];
      if (outs.length === 0) return '';
      let h = '';
      if (outs.length === 1) {
        const c = outs[0];
        if (ancestors.has(c.toNode.id)) return '';
        ancestors.add(c.toNode.id);
        const tgt = getFriendlyNodeName(c.toNode);
        h += `<span class="flow-arrow"> ──▶ </span><span class="flow-node">${escapeHtml(tgt)}</span>`;
        h += buildFlowHTML(c.toNode.id, ancestors);
        ancestors.delete(c.toNode.id);
      } else {
        h += `<div style="margin-left:18px;border-left:2px solid var(--border);padding-left:10px;margin-top:4px;margin-bottom:4px;">`;
        outs.forEach((c, i) => {
          if (ancestors.has(c.toNode.id)) return;
          ancestors.add(c.toNode.id);
          const tgt = getFriendlyNodeName(c.toNode);
          const pinLabel = c.fromPin.friendly || c.fromPin.name;
          const prefix = i === outs.length - 1 ? '└─' : '├─';
          h += `<div class="flow-chain" style="margin-bottom:3px;padding:6px 10px;">`;
          h += `<span class="flow-condition">${prefix} [${escapeHtml(pinLabel)}]</span>`;
          h += `<span class="flow-arrow"> ▶ </span><span class="flow-node">${escapeHtml(tgt)}</span>`;
          h += buildFlowHTML(c.toNode.id, ancestors);
          ancestors.delete(c.toNode.id);
          h += `</div>`;
        });
        h += `</div>`;
      }
      return h;
    }

    for (const start of starters) {
      html += `<div class="flow-chain">`;
      html += `<span class="flow-node">${escapeHtml(getFriendlyNodeName(start))}</span>`;
      html += buildFlowHTML(start.id, new Set([start.id]));
      html += `</div>`;
    }
    html += `</div>`;
    html += `<hr class="section-divider">`;
  }

  // Nodes
  const pinMap = {};
  for (const n of nodes) for (const p of n.pins) pinMap[n.id + ' ' + p.id] = { node: n, pin: p };

  for (const n of nodes) {
    if (n.type === 'COMMENT' || n.type === 'REROUTE') continue;

    const name = getFriendlyNodeName(n);
    const badge = getBadgeClass(n.type);

    html += `<div class="node-block">`;
    const typeTag = n.typeInfo ? ` (${n.typeInfo})` : '';
    const classTag = (n.targetClass && n.type !== 'CAST' && n.type !== 'SPAWN') ? ` → ${escapeHtml(n.targetClass)}` : '';
    html += `<div class="node-name">
      <span>${escapeHtml(name + typeTag)}${classTag}</span>
      <span class="node-type-badge ${badge}">${n.type}</span>
    </div>`;

    // Connections
    const connectedPins = n.pins.filter(p => p.linkedTo.length > 0);
    if (connectedPins.length > 0) {
      html += `<div class="connections">`;
      for (const p of connectedPins) {
        const pinLabel = p.friendly || p.name;
        const typeClass = getPinTypeClass(p.category);

        for (const link of p.linkedTo) {
          const target = pinMap[link.nodeId + ' ' + link.pinId];
          if (!target) continue;
          const targetNodeName = getFriendlyNodeName(target.node);
          const targetPinLabel = target.pin.friendly || target.pin.name;

          if (p.direction === 'output') {
            html += `<div class="conn-line">
              <span class="pin-label">${escapeHtml(pinLabel)}</span>
              <span class="arrow ${typeClass}"> ──▶ </span>
              <span class="${typeClass}">${escapeHtml(targetNodeName)}</span>
              <span class="pin-label">.${escapeHtml(targetPinLabel)}</span>
            </div>`;
          }
        }
      }

      // Incoming
      for (const p of connectedPins.filter(p => p.direction === 'input')) {
        const pinLabel = p.friendly || p.name;
        const typeClass = getPinTypeClass(p.category);
        for (const link of p.linkedTo) {
          const src = pinMap[link.nodeId + ' ' + link.pinId];
          if (!src) continue;
          const srcName = getFriendlyNodeName(src.node);
          html += `<div class="conn-line">
            <span class="${typeClass}">◀── ${escapeHtml(srcName)}</span>
            <span class="pin-label"> feeds ${escapeHtml(pinLabel)}</span>
          </div>`;
        }
      }
      html += `</div>`;
    }

    // Node-level bubble comment
    if (n.comment && n.type !== 'COMMENT') {
      html += `<div class="comment-block" style="margin-top:6px;margin-bottom:4px;font-size:10px;padding:5px 10px;">💬 ${escapeHtml(n.comment)}</div>`;
    }

    // Default values
    const defaults = n.pins.filter(p => p.defaultValue && !p.linkedTo.length && p.direction === 'input' && p.category !== 'exec');
    for (const d of defaults) {
      const label = d.name === 'self' ? (d.friendly || 'Target') : d.name;
      html += `<div class="default-val">${escapeHtml(label)}: ${escapeHtml(d.defaultValue)}</div>`;
    }

    html += `</div>`;
  }

  output.innerHTML = html;
  plainText = generatePlainText(nodes, connections);

  const nodeCount = nodes.filter(n => n.type !== 'COMMENT' && n.type !== 'REROUTE').length;
  const connCount = connections.length;
  const ptLines = plainText ? plainText.split('\n').length : 0;
  const ptChars = plainText ? plainText.length : 0;
  document.getElementById('output-stats').textContent =
    `${nodeCount} nodes · ${connCount} connections · ${ptLines.toLocaleString()} lines · ${ptChars.toLocaleString()} chars`;
}

/* ========== Graph View (UE5-style node rendering) ========== */
