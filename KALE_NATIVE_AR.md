# Native AR status and implementation gates
No native iOS or Android app is implemented or built in this release. Do not claim Safari has native ARKit access.
iOS design target: ARWorldTrackingConfiguration, horizontal ARPlaneAnchor, raycast at selected corners, ARWorldMap opt-in local persistence, Vision rectangle proposals, capability-gated scene depth/reconstruction. Official references: https://developer.apple.com/documentation/arkit/arworldtrackingconfiguration and https://developer.apple.com/documentation/arkit/arworldmap.
Android design target: ARCore Session and Frame hit-tests, plane polygon, anchor, tracking state and optional Depth API. Official: https://developers.google.com/ar/develop/hit-test and https://developers.google.com/ar/develop/java/depth/developer-guide.
A native renderer or verified native/WebView pose bridge must share the game coordinate contract; a wrapper alone is not native AR integration. No paid service or signing expense. Require build and physical-device verification before claiming availability.

## Android ARCore candidate
Native Java GLSurfaceView camera + local transparent game WebView, native ARCore hit tests/anchor and camera matrices connected to NativeWorldTracker, explicit permission and session lifecycle. Debug APK workflow added; verify actual build/artifact before claiming availability. No phone test, depth, hand tracking or persistent map. iOS not yet implemented.

## iOS ARKit candidate
Native RealityKit camera, ARKit horizontal raycasts, camera matrices and local ARAnchor bridge to existing game. Read-only bundled asset server bound to loopback. Unsigned simulator build workflow. No device signing or runtime verification, world-map persistence/depth/occlusion not yet implemented.
