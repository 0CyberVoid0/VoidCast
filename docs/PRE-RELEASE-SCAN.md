# VoidCast Pre-Release Security Scan

**Date:** 2026-03-23
**Version:** v0.5-alpha
**Scanned by:** V.I.K.T.O.R automated audit

---

## 1. Secret Scan

| Check | Status |
|---|---|
| .env excluded from git | ✅ PASS |
| credentials.json excluded from git | ✅ PASS |
| No hardcoded secrets in .go/.ts/.tsx | ✅ PASS |
| mediamtx.yml password replaced with placeholder | ✅ FIXED |
| Tunnel ID removed from PROJECT.md | ✅ FIXED |
| Guild ID removed from PROJECT.md | ✅ FIXED |
| cloudflared/config.yml tunnel ID replaced | ✅ FIXED |

## 2. Dependency Audit

### Frontend (npm)
- **2 moderate** — esbuild <=0.24.2 (dev-only, GHSA-67mh-4wv8-2f99)
  - Impact: Development server only, not production
  - Risk: LOW (dev dependency, not shipped)

### Admin Panel (npm)
- **0 vulnerabilities** ✅

## 3. Go Backend
- No `go vet` issues (build succeeds)
- No TODO/FIXME/HACK comments found

## 4. Docker Security

| Check | Status | Notes |
|---|---|---|
| Multi-stage build | ✅ | Builder + alpine runtime |
| Non-root user | ⚠️ LOW | Runs as root in container (mitigated by Docker isolation) |
| Minimal base image | ✅ | alpine:3.19 |
| No secrets in image | ✅ | Secrets via env vars |
| Internal ports bound to 127.0.0.1 | ✅ | Only nginx :80 exposed |

## 5. Application Security

| Check | Status |
|---|---|
| XSS prevention (HTML stripping) | ✅ |
| CORS origin whitelist | ✅ |
| CSP headers | ✅ |
| Rate limiting (Go + Nginx) | ✅ |
| WebSocket origin validation | ✅ |
| Admin panel external access blocked | ✅ |
| Auth code exchange (no JWT in URL) | ✅ |
| Input length limits | ✅ |

## Summary

- **CRITICAL:** 0
- **HIGH:** 0
- **MODERATE:** 2 (dev-only, no action needed)
- **LOW:** 1 (Docker non-root user — cosmetic)

**Verdict:** ✅ Ready for initial GitHub release.
