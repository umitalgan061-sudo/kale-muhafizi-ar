# Security audit — R34 candidate (2026-12-18)

- Existing R30/R31 static Render deployment publishes only dist rather than exposing a Vite development server.
- The full npm audit on Vite 5.4.21 reported two vulnerable packages (Vite critical, esbuild moderate); production-only audit reported zero.
- Candidate pins Vite 6.4.6 and regenerated package-lock. Local full audit then reported **zero** vulnerabilities at all severities. Default dev server now binds loopback; do not expose the development server to public networks.
- No camera upload endpoints, new third-party assets or credentials added by R30–R34. Existing asset inventory has 44 GLB files with declared licensing; independent upstream license verification is still open.
- Audit is a point-in-time dependency check, not a penetration test. Native bridge fuzzing, physical device security/permission testing and dependency provenance audits remain necessary.
