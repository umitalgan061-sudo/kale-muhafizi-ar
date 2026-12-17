# Kale Muhafızı AR — Tracking lifecycle and development program

Baseline: main ff242d0 (PR #7), 44 GLB files, existing quality workflow successful. Render deployment dep-dchn2unlk1mc738ou22g reported live.

## Phase 1–2: first implementation increment
- Keep the actual worker in-flight slot across epoch invalidation; discard stale responses without releasing newer requests.
- Defer registration while an old frame is being drained; keep timeout based on actual frame submission time.
- Reject malformed pose point arrays; guard missing projected center.
- Regression tests cover repeated reacquisition, registration/reset ordering, timeout clock and stale errors.
- Existing reference verification, frame visibility gating, 2.5-second upgrade break, five-wave mode, assets and storage remain unchanged.

## Release gates
Run existing build, Node tests and browser smoke checks before merging. Device-level tracking accuracy, rotation, lighting, iPhone Safari and sustained frame rate remain unverified; synthetic tests are not phone tests. No WebXR/ARKit/ARCore support is claimed by this change.

## Remaining program
1. Measure tracking latency, confidence, drift and loss; evaluate WebXR hit-test and anchors with capability checks and native alternatives.
2. Review PR #2 against current architecture; port useful behavior independently, without merging conflicting code.
3. Improve licensed castle assets, character profiles/animations, tactics, hands, physics, projectiles and bosses.
4. Add castle defense upgrades, modes and versioned persistence, audio and adaptive rendering.
5. Record asset licenses, real-device measurements, test matrix and release status. Camera data stays local; no paid services.
