# Performance report
PR #18 browser test (synthetic): wide surface four-corner maximum reprojection error 0.0956035281124037 px, two tiles. Existing printed-map synthetic maximum 2.516787330730797 px. These values are not real device accuracy or physical distance.
Runtime: bounded 640-pixel worker frames, six atlas tiles, bounded descriptor views, one in-flight frame, no remote uploads. Preview interval 500 ms; active frame scheduling and diagnostics reflect actual processing.
Physical FPS, thermal behavior, battery, actual drift and p95 latency remain unmeasured. Target 30 stable FPS on lower hardware and 60 on capable hardware; not an achieved claim.
