# NodeLens AI Proposal — DSL spec (v0)

The format an external AI (GPT/Claude/Gemini) appends to its normal answer so
NodeLens can deterministically build a **proposed graph** (an edited copy of the
current graph). The AI writes prose as usual; the machine-readable part lives in a
single fenced block. Everything outside the block is ignored.

## The block

    ```nodelens
    <ops, one per line>
    ```

- If present → NodeLens parses it deterministically (no AI call, no hallucination risk in the build step).
- If absent → NodeLens falls back to an AI pass that coerces the prose into this format (later milestone).
- Blank lines and `# comments` inside the block are ignored.

## Ops (one per line)

| Op | Grammar | Meaning |
|----|---------|---------|
| ADD | `ADD [TYPE] Name (k=v, k=v)` | create a node. TYPE ∈ EVENT/CUSTOMEVENT/FUNCTION/BRANCH/SEQUENCE/VARGET/VARSET/CAST/MACRO/… . `(params)` optional. |
| REMOVE | `REMOVE <nodeRef>` | delete an existing node |
| CONNECT | `CONNECT <node>.<pin> -> <node>.<pin>` | wire output pin → input pin |
| DISCONNECT | `DISCONNECT <node>.<pin> -> <node>.<pin>` | remove a wire |
| SET | `SET <node>.<pin> = <value>` | set a pin default/literal |

### Multiple options
An AI may propose alternatives, separated by headers:

    OPTION A: timer-based
    ADD [FUNCTION] SetTimerByEvent (Time=0.5)
    ...
    OPTION B: tick-based
    ADD [BRANCH] Branch
    ...

Ops before the first `OPTION` header belong to a default (unlabeled) option.

## Node references (critical — this is the anti-hallucination anchor)

- Existing nodes are referenced by their **NodeLens friendly name** exactly as shown
  in the current graph's Plain Text / node cards (e.g. `Set Health`, `Branch`,
  `Get Player Character`), including the `_0`/`_1` dedup suffix when NodeLens shows one.
- New nodes are referenced by the `Name` given in their `ADD` op; later ops in the
  same option may reference that name.
- NodeLens **owns all fragile data** — GUIDs, pin IDs, wiring internals, layout. The
  AI never emits any of it. A `CONNECT` naming a node/pin that doesn't resolve is
  reported as a warning, not applied — so a hallucinated reference degrades to a
  visible "couldn't resolve X", never a broken graph.

## Example

    ```nodelens
    # add a stamina drain on sprint
    ADD [VARGET] Get Stamina
    ADD [FUNCTION] Subtract (B=5.0)
    ADD [VARSET] Set Stamina
    CONNECT Get Stamina.Value -> Subtract.A
    CONNECT Subtract.ReturnValue -> Set Stamina.Value
    CONNECT Branch.True -> Set Stamina.exec
    SET Subtract.B = 5.0
    ```

## Parse output shape (what `parseProposal` returns)

```js
{
  hadBlock: true,          // was a ```nodelens block present?
  options: [               // one entry per OPTION (or a single default option)
    { label: 'A: timer-based',
      ops: [ { op:'ADD', nodeType:'FUNCTION', name:'SetTimerByEvent', params:{Time:'0.5'} },
              { op:'CONNECT', from:{node:'Branch', pin:'True'}, to:{node:'SetTimerByEvent', pin:'exec'} },
              ... ] }
  ],
  warnings: []             // unrecognized lines inside the block
}
```

`applyProposal(baseNodes, ops)` then clones `baseNodes` and applies the ops to the
copy (original untouched), returning `{ proposed, unresolved }`. The side-by-side
diff reuses `_diffGraphs(baseNodes, proposed)`.
