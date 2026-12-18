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

## Phase 1–3: diagnostics and first ranged combat increment
- Opt-in local AR diagnostics report measured worker support, residual, frame and turnaround timing, loss and stable reacquisition. WebXR capability detection is informational only; no WebXR session implemented.
- All 44 roster entries resolve a combat profile. Ten existing archers/casters use table-space projectiles with distinct ranges, visible flight and castle impact. Remaining melee variants retain current mechanics.
- Bounded projectile pool, pause/loss freeze, wave completion waits for active shots, menu/reset cleanup. No claim of Rapier projectile collision or hand deflection: these remain pending.
- Real-device testing, multi-keyframe localization, native AR, 7 distinct boss encounters, full character-specific tactics and remaining program not complete.

## World anchoring/combat increment after PR #9
- Bounded, verified multi-view descriptor keyframes (max 3 additional); each hypothesis must still pass original pixel verification. Learned views are not raw stored images and never learned during tracking loss. This is not SLAM or persistent world anchoring.
- AR diagnostics adds measured recent latency average/max, geometric support, learned reference count and active physics/actors.
- Swept table-space projectile collision against conservative castle/shield bounds; fast open-hand swipe reflection can hit enemy sphere. Reflection is based on table-plane projection, not measured hand depth. Existing damage reduction, projectile budget and pause/reset semantics preserved.
- All 44 roster entries now have distinct stat signatures connected to health, movement, damage, armor, reach and impact resistance. This does not implement 44 unique special abilities or full Rapier body mass tuning.
- Remaining: real WebXR/anchors, native AR and device tests; tactical group behaviors, elemental effects, bosses, castle destruction, upgrades, modes and performance measurements.

## Tactical warfare increment after PR #10
- Local tactical director samples at roughly 5.6 Hz: flank steering, separation, guard armor, commander buffs and cooldown-limited healing. Existing wave counts retained. Not 44 distinct abilities or obstacle pathfinding.
- Seven boss patterns rotate three actions and enter a damage-bonus phase at half health. Existing attack windows, warning toasts, bounded guard/healing and projectiles retained. Pulse is a castle hit with distinct effect, not an independent expanding shockwave; rally buffs existing allies, not summons. Burn is currently a fire projectile, not a persistent zone. Full boss animations and unique effects remain pending.
- New archery upgrade displays a pair of small procedural towers and launches allied arrows; no automatic victory. Rapier collider density linked to per-model mass coefficient.
- No new paid assets/services or camera uploads. Actual WebXR/native, real phone tests, elemental status effects, regional destruction, photorealistic assets, full abilities and progression remain pending.

## Regional castle increment after PR #11
- PR #11 was squash merged at b98b74c after all required checks passed; Render deployment dep-dchr8mflk1mc738u6svg live.
- Original procedural castle art now uses ten independently baked sections, masonry courses, muted stone/slate colors, timber gate details, iron braces and animated flag. This is enhanced procedural art, not externally sourced photorealism.
- Ten sections sum to 100 HP; localized attack/impact damage, bounded overflow, weak reachable section selection, visual ruin stumps and repair. Legacy general health, shield and wave mechanics retained. No physical rubble or per-section Rapier collision yet.
- Optional AR board hiding with practice board preserved; geometry/material cleanup added. Existing 44 GLBs retained. No external asset or paid service added.
- Still outstanding: actual WebXR/native AR and physical phone verification, high-fidelity licensed models, real debris, full elemental effects/abilities, more defenses, progression and measured mobile performance.

## Experimental WebXR session increment after PR #12
- PR #12 / 761c044 merged, 55 tests and production workflow passed, Render live.
- Adds opt-in real immersive-ar request, local/viewer spaces, horizontal hit-test, explicit stable placement, optional native anchor, fixed metric scale, XR render loop, touch ray-plane mapping, pose/visibility freeze and lifecycle cleanup. Existing camera mode remains available. No native phone validation or cross-session anchors; no claim of table identity/extent, plane polygons, lighting/depth.
- Adds renderer counters to diagnostics. Real PBR files, realistic characters, physical debris, elemental/progression/native work still outstanding.

## Original material atlas and bounded physical debris
- Three locally hosted, original 128x128 PNG material atlases (albedo, tangent normal, roughness) distinguish stone, timber, metal and slate. Procedural, not photographic or externally sourced. Existing vertex tint and baked section geometry retained.
- A destroyed region spawns bounded Rapier dynamic rubble (max 24, four simulation seconds); repair, menu, restart and cleanup remove it. Shared geometry/material, local table coordinates, no new camera access. This does not add intact-wall colliders, pathfinding or externally sourced models.
- Added tests for atlas UV separation, deterministic debris plan and real Rapier lifecycle. CI and device tests must be checked separately.

## XR observed footprint and displacement guard candidate
Optional plane polygons, bounded footprint sampling and truthful unknown fallback; placement rectangle, stale confirmation guard, native-anchor displacement freeze and local diagnostics. Added three geometric tests; actual Android/iOS verification remains required.

## Elemental combat and tower candidate
Fire and poison have bounded localized damage over simulation time; ice slows and repeated cold freezes, heat/cold counter each other, dark weakens attack/recharge, lightning drains energy or chains to two nearby enemies, wind/rock may knock back reflected targets. Fire and ice tower upgrades launch real allied projectiles. Existing 44 roster and 10 ranged count remain; no claim of 44 individual abilities, holy system or persistent area zones. Five new tests. CI and device verification separately required.

## Live multi-view planar calibration candidate
Default camera flow uses live per-frame taps, bounded verified planar atlas, immutable seed-coordinate corners, projected marks, undo and explicit legacy fallback. Added transform tests and real browser synthetic moving-camera calibration. No physical device validation or metric SLAM claim.

## Automatic geometric scanning and wide crop regression candidate
Background local boundary detection before manual selection; confirmed outline is revalidated in the acceptance frame. Added synthetic larger-than-view surface test. Native/metric accuracy not claimed.

## Metric WebXR four-corner candidate
Independent world-space hit selections, conservative rectangular arena fit, dynamic metric scale and Rapier bounds, anchor offset and offscreen world tracking separation. Three unit tests and extended simulated XR lifecycle. Native phone validation outstanding.

## Continuous mapping and lifecycle candidate
Continued bounded tile learning during active gameplay, immutable selected boundary, separate map and projection status, rotation-safe selection, automatic proposal confirmation/loss/reacquisition browser regressions and three unit tests. Verify CI and production. Device tests still required.

## Spatial recovery and lifecycle candidate
Adds validated reference-space rebasing, explicit common tracking state, dynamic minimap clipping, projectile cleanup on restart/menu and four automated regressions. Hardware verification still required.

## Native Android ARCore candidate
Real native ARCore provider, bundled existing game, validated pose packet and metric corner placement, local-only camera, APK build workflow and three unit tests. Physical device and compositor validation pending.

## Native iOS ARKit candidate
Adds native ARKit/RealityKit provider and shared platform-labelled game bridge, Xcode project and simulator CI. Android duplicate-resume guard. Verify CI; physical phones and persistence remain pending.

## R30/R31 candidates — 2026-12-18
- R30 requires five rendered, distinct accepted native frames spanning at least 120ms of receipt evidence; reset on malformed frames, stale evidence, anchor/tracking loss, session release and backgrounding. Sender timestamp and receipt/render clocks remain separate. Software thresholds are not physical measurements.
- R31 introduces a 15-second default active-play preparation phase before the first and subsequent waves, selectable 5–60 seconds for future waves, and an early-start button. Preparation freezes while simulation is paused or tracking is lost; existing 2.5-second reward delay and upgrades remain separate.
- Local unit checks: R30 105, combined candidate 108 passed. Local Vite build successful. Browser smoke requires working Chromium; system Chromium executable unavailable here. Remote CI and actual deployment must be checked independently.
- Hardware drift, 360° relocalization, real depth, native camera and long-duration FPS still require physical-device evidence.
