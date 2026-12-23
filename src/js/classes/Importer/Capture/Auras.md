# Enemy auras in gi-rotation v3

Irminsul captures scene modifier lifetimes. The site assigns their meaning in
[`Auras.js`](./Auras.js). Add a rule there for a newly understood effect, add a
case to `test/rotationCaptureAuras.test.js`, and reimport the original recording.
Saved team codes contain the conditions computed at import time.

## What the recording carries

* `auraEvents: true` means the recorder could observe these commands. A hit’s
  `targetId` identifies its enemy within this recording.
* `initial.mods` contains active modifiers at the start. Later `mod` events
  with `target: "monster"` and `caster: "elements"` add or remove a modifier
  using the pair `(targetId, instance)`. A new add can reuse an instance.
* `ability` is the parent ability hash. When zero, resolve the one-based
  `sceneInstance` against `HitTable.scene.elements`. The zero-based `mod`
  selects a modifier on that ability. The recorder keeps unknown abilities and
  nonzero local indices so site updates can interpret old files.
* `element` events report numeric `incoming`, optional `existing` and
  `reaction` codes, the `targetId`, and the source entity when available.
  An application may consume a previous aura or leave no persistent effect.
  Apply only the modifier changes when determining which effects are active.

Process events in array order, including events with equal timestamps. A hit
reads the active modifiers for its own target at that point. A modifier added
later in the same frame can only affect later hits.

## Site rules

Match the names and modifier indices from `ConfigAbility_Element.json` against
the scene list in `ConfigGlobalCombat.json`. Check the particular modifier
that persists on the enemy. Some abilities also have purely visual modifiers.

Each hit receives its own enemy conditions. Simultaneous elements share
`common.enemy_status` through the calculator’s multiple-selection format.
Single elements retain their original serialized IDs. Frozen also counts as
Cryo for resonance, and Burning also counts as Pyro.

Older v3 recordings with `cryoAura` and `frozenAura` use the legacy path.
Recordings that lack aura telemetry leave manual enemy settings intact.
New packet layouts can still require an Irminsul traffic profile update.
