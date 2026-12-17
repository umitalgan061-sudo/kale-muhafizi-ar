# Physical device validation
All rows are pending physical execution; synthetic Chromium/Node and mocked XR are separate.
| Scenario | iPhone Safari camera | iPhone native ARKit | Android camera | Android WebXR | Android native ARCore |
|---|---|---|---|---|---|
| Four corners in different views, larger than frame | Pending | Not implemented | Pending | Pending if supported | Not implemented |
| Portrait/landscape while selecting | Pending | Not implemented | Pending | Pending | Not implemented |
| Walk around table, partial view, return from loss | Pending | Not implemented | Pending | Pending | Not implemented |
| Similar surface, low light, glare, blank or glass table | Pending | Not implemented | Pending | Pending | Not implemented |
| Pause/menu, permission denied, local data cleanup | Pending | Not implemented | Pending | Pending | Not implemented |
Use a measured reference grid and record model, OS, browser, lighting, table dimensions, angle, frame rate, p95 tracking latency, position/orientation error and reacquisition duration. Initial goals: 2 cm / 2° / under 2 s only where supported. Do not infer centimeters from synthetic image pixels.
