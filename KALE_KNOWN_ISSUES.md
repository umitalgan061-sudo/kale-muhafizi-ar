# Known AR limitations
- Camera fallback requires overlapping textured views; cannot map unseen or disconnected surfaces or guarantee identity of identical tables.
- Geometric outline proposals may identify a book or other rectangle; user approval is required. No semantic model.
- Camera fallback estimates projection and has no verified absolute metric scale. The selected arena is a planar quad in seed coordinates, mapped to normalized game units.
- WebXR hardware/browser support varies. Optional anchors/planes may be absent. A corner-only rectangle is not a fully verified plane polygon.
- Reference-space reset invalidates XR placement. Cross-session persistence and native ARKit/ARCore are not implemented.
- No physical-device validation, depth/occlusion or guaranteed 360° tracking. During low-confidence tracking the game freezes rather than inventing a pose.
