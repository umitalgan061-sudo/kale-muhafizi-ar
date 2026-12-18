# Physical device validation
All rows are pending physical execution; synthetic Chromium/Node and mocked XR are separate.
| Scenario | iPhone Safari camera | iPhone native ARKit | Android camera | Android WebXR | Android native ARCore |
|---|---|---|---|---|---|
| Four corners in different views, larger than frame | Pending | Built; device pending | Pending | Pending if supported | Built; device pending |
| Portrait/landscape while selecting | Pending | Built; device pending | Pending | Pending | Built; device pending |
| Walk around table, partial view, return from loss | Pending | Built; device pending | Pending | Pending | Built; device pending |
| Similar surface, low light, glare, blank or glass table | Pending | Built; device pending | Pending | Pending | Built; device pending |
| Pause/menu, permission denied, local data cleanup | Pending | Built; device pending | Pending | Pending | Built; device pending |
Use a measured reference grid and record model, OS, browser, lighting, table dimensions, angle, frame rate, p95 tracking latency, position/orientation error and reacquisition duration. Initial goals: 2 cm / 2° / under 2 s only where supported. Do not infer centimeters from synthetic image pixels.
