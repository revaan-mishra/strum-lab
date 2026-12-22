[Strum Lab](../README.md) / Hand motion

# Fretting-hand audit

Run the following command from the repository root. The [published comparison](../TASK_STATE.md) uses 40 steps.

```sh
node scripts/rig-audit.cjs > rig-audit.json
```

The report covers all 58 supported chords, all 144 fretted single positions, and the 20 directed changes among G, D, Em, C, and F. Compare two checkouts at the same phase sampling:

```sh
node scripts/rig-audit.cjs /path/to/baseline 40 > baseline-audit.json
node scripts/rig-audit.cjs . 40 > candidate-audit.json
```

- String gaps measure the intended digit surface against the centerline segment inside each fret. A gap at or below the rendered string radius indicates geometric contact. The audit does not simulate pressure or string deflection.
- Neck clearance tests skin vertices against the cross-section of the neck and fingerboard without bevels. Skin near fret wires and the nut is outside this test.
- Finger intersections count transverse triangle crossings between different digits. Each tested triangle is strongly weighted to one digit, excluding the shared web. Counts depend on mesh tessellation. Coplanar contact and complete containment are outside this test.
- Joint steps measure displacement in scene units. Joint-step changes measure second differences over equally spaced samples of animation phase. Use the same number of samples when comparing runs. These are animation measurements independent of playback tempo.
