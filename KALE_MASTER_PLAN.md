# Production master plan — 2026-12-18

| Area | Evidence/status | Next gate |
|---|---|---|
| Native AR anchor | R30 merged; software evidence tests | Measure drift and recovery on Android/iPhone |
| Wave preparation | R31 merged; 15 s default, adjustable, early start, lifecycle freeze | Physical AR playtest |
| WebXR | R32 merged; rigid transform/evidence checks, incomplete-plane rejection | Supported-device 360° and reacquisition |
| Graphics compatibility | R33 candidate: low-power retry and unsupported GPU handling | Full combined CI; test devices |
| Build security | R34 merged; Vite 6.4.6, loopback, audit gate | Post-merge CI and deploy verification |
| Persistent spatial memory | iOS ARWorldMap experimental; Android/web cross-session recovery unverified | Physical iOS tests; local provider-specific approach |
| Surface mapping | Planar atlas and metric corners present; semantic table recognition not established | Real multi-view/low-texture table tests |
| Assets & animation | 44 local GLBs; measured inventory; procedural motions | License validation and measured new art candidates |
| Combat, physics & boss | Existing tactical and elemental systems, Rapier, bosses; extended modes and progression incomplete | Regression-safe gameplay additions |
| Performance & privacy | Existing local-camera architecture, bounded assets; no real FPS/drift guarantees | Long device runs, bridge fuzzing and source-license review |

Use KALE_DEVICE_TEST_MATRIX.md for hardware scenarios. Never treat simulated tests as real hardware evidence. Preserve free hosting, source provenance, local-only camera, existing gameplay and release gates.
