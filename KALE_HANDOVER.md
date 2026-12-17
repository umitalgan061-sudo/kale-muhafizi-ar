# Kale Muhafızı AR — continuation
Verified baseline PR #12 / 761c044, 55 tests and Render live. This increment adds experimental real WebXR session and opt-in placement; verify CI and deploy. Device testing is required before declaring XR tracking reliable. No identity/extent verification of physical tables, no plane detection/light/depth, no cross-session anchors; OpenCV original reference verification unchanged.

Next mandatory: verified local PBR textures, compatible realistic character assets, physical debris and colliders, full elemental effects, boss and 44 abilities, defense, campaign/progression, native AR and measured mobile performance. Preserve all 44 GLBs, 5-wave classic/endless, 2.5s reward delay, free resources, local-only camera. Keep PR #2 separate.

New candidate: original PNG albedo/normal/roughness maps and bounded Rapier rubble. Still needed: licensed photographic PBR and improved character assets, intact-wall colliders/pathfinding, AR/native device validation, elemental/defense/campaign systems. Verify CI and Render before marking release.

Next candidate adds optional plane-detection footprint and anchor displacement guard. No device validation, persistent anchors or native AR claim. Continue physical colliders, actual external assets and game depth after quality gates.

Elemental/tower candidate: verify CI, preserve existing gameplay. Remaining: full unique roster abilities and seven boss encounter effects, physical wall colliders, externally verified assets, campaign/persistence, ARCore/ARKit and phone performance. No paid services.

Live planar scan candidate: verify CI and deployment. Continue WebXR multi-corner metric placement, native AR, automatic boundary proposals, tested wider-than-frame coverage and hardware testing. Keep legacy single-frame mode available.

Automatic surface proposal candidate: geometric Canny contour, user confirmation and verification. Verify wide-crop browser test and CI. No semantic classification, hardware depth or real phone proof.

Metric WebXR corner candidate: verify CI/Render; test on physical supported Android devices. Native ARKit/ARCore, depth and persistent spatial maps remain unimplemented. See official WebXR hit-test spec https://www.w3.org/TR/webxr-hit-test/ and Apple/Google SDK documentation.

Continuous planar refinement candidate: verify CI/Render. Native builds, cross-session relocalization, depth/occlusion and real hardware measurements remain outstanding. New design, device test and release documents track exact limits.

PR #20 d7d964e verified live and post-merge CI successful. Next candidate supports rigid XR reset transforms, not unknown resets. Native apps and physical tests remain open.

PR #21 912f7b0 verified Render live; Android ARCore candidate requires web CI and native APK workflow. Verify actual device before declaring native gameplay reliable; iOS and depth remain pending.

PR #22 595c392 merged, 86 tests, Android debug artifact 17124391942 from PR run 50068238893; Render live dep-dchui1gae00c73aj2mig. iOS candidate needs simulator and web CI; physical testing remains pending.
