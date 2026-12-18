# Known AR limitations
- Camera fallback requires overlapping textured views; cannot map unseen or disconnected surfaces or guarantee identity of identical tables.
- Geometric outline proposals may identify a book or other rectangle; user approval is required. No semantic model.
- Camera fallback estimates projection and has no verified absolute metric scale. The selected arena is a planar quad in seed coordinates, mapped to normalized game units.
- WebXR hardware/browser support varies. Optional anchors/planes may be absent. A corner-only rectangle is not a fully verified plane polygon.
- Unknown or invalid reference-space reset invalidates XR placement; rigid gravity-aligned reported deltas can rebase the current session, pending device validation. Cross-session persistence is not implemented. Native ARKit/ARCore prototypes are built but not device-verified.
- No physical-device validation, depth/occlusion or guaranteed 360° tracking. During low-confidence tracking the game freezes rather than inventing a pose.

Android candidate uses native camera/pose with a separate transparent WebView compositor; device alignment/latency not validated. No native depth occlusion, hand tracking or persistence. iOS prototype is built for simulator only.

iOS world-map candidate requires physical same-room and wrong-room verification; Android/web do not restore world coordinates across sessions.

Depth/occlusion candidate is coarse, opt-in and hardware-dependent; no physical verification. Semantic segmentation, hand tracking and Android persistent relocalization remain open.
