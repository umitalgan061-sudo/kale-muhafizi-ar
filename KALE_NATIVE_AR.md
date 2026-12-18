# Native AR status
Android ARCore and iOS ARKit prototypes implemented in #22/#23; APK and unsigned simulator builds succeeded. Native camera and pose bridge drives existing web game. Physical device validation, actual compositor alignment and runtime accuracy pending. No native depth/occlusion, hand tracking or persistent maps yet.
Current candidate adds versioned timestamped camera frames, rigid/perspective validation, 150 ms arrival age limit and viewport aspect guard, native plane polygons and bounded diagnostics. Native builds must pass before merge.

Candidate: iOS local ARWorldMap profiles and verified anchor restore; device test pending. Android persistence remains absent.

Candidate adds opt-in native raw/scene depth samples and experimental depth comparison in compatible Three.js shaders. Actual hardware/compositor validation pending.
