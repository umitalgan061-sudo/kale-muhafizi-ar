# Spatial mapping architecture
- Camera mode: OpenCV worker, one in-flight frame plus at most one user action capture, six bounded tiles, up to three descriptor views per tile, immutable seed plane coordinates; each new tile requires observed overlapping verification. After confirmation, further tiles must be inside the chosen polygon.
- Automatic proposal: local Canny/contours before first tap, explicit user approval, re-detection in confirmation frame, textured feature verification. It is not object classification.
- WebXR: local reference space, four metric hit-test corners, gravity-aligned inner rectangle with safety margin, one uniform scale and dynamic Rapier bounds, optional native anchor with fixed offset. Observed plane polygon fit differs from corner-only evidence.
- Map match and render visibility are distinct. Simulation pauses when the castle cannot be safely shown. No invented offscreen image data, no upload or persistent raw frames.
- Limits: planar fallback does not provide 6DoF SLAM or absolute metric scale, and both modes may lose tracking in adverse conditions. A truly disconnected view cannot be joined without evidence.
