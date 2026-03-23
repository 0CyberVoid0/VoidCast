# VoidCast â€” Interdimensional Live Streaming Platform

## Overview
Self-hosted cyberpunk live streaming platform with real-time chat, engagement features, VOD archive, scheduling, multi-room support, and Discord authentication. Deep purple void aesthetic.

**Version:** v1.0.0-alpha
**Domain:** live.voidsecurity.tech
**Status:** Phase 7/7 Complete (100%)

## Domain & Hosting
- **URL:** https://live.voidsecurity.tech
- **Hosting:** Self-hosted via Cloudflare Tunnel (Tunnel ID: your-tunnel-id)
- **Parent domain:** voidsecurity.tech (portfolio site)
- **TLS:** Cloudflare edge termination

## Tech Stack

| Layer | Tech |
|---|---|
| **Frontend** | SolidJS + Vite + Tailwind v3 |
| **Admin Panel** | SolidJS + Vite + Tailwind v4 |
| **Backend** | Go (single binary) + gorilla/websocket |
| **Chat** | WebSockets (Go hub pattern) |
| **Stream Ingest** | MediaMTX v1.17 (RTMP â†’ HLS/WebRTC) |
| **Stream Output** | WebRTC WHEP (low-latency) + HLS (fallback) |
| **Auth** | Discord OAuth2 + Custom JWT (HMAC-SHA256) + Auth Code Exchange |
| **Broadcast** | OBS Studio (RTMP push) |
| **Deploy** | Docker Compose (mediamtx + voidcast-api + nginx) |
| **VOD Storage** | Docker named volume (`voidcast_recordings`) |

## Architecture

```
[OBS Studio] --RTMP:1935--> [MediaMTX] --WebRTC:8889/HLS:8888--> [Nginx :80] --> [Browser]
                                  |                                     |
                            API:9997 (path polling)                     |
                                  |                                     |
[Go Backend :8080] <---- polls every 3s                                 |
   |                                                                    |
   â”œâ”€â”€ /api/status        (GET)  â€” mode, listeners, title               |
   â”œâ”€â”€ /api/rooms         (GET)  â€” multi-room status                    |
   â”œâ”€â”€ /api/vods          (GET)  â€” VOD archive listing                  |
   â”œâ”€â”€ /api/schedule      (GET)  â€” upcoming streams                     |
   â”œâ”€â”€ /api/admin/*       (POST) â€” admin endpoints (X-Admin-Key)        |
   â”œâ”€â”€ /api/auth/discord  (GET)  â€” Discord OAuth2 redirect              |
   â”œâ”€â”€ /api/auth/callback (GET)  â€” OAuth2 callback â†’ auth_code          |
   â”œâ”€â”€ /api/auth/exchange (POST) â€” Exchange auth_code for JWT           |
   â”œâ”€â”€ /api/auth/me       (GET)  â€” Validate token, get user             |
   â”œâ”€â”€ /api/auth/logout   (POST) â€” Revoke token                        |
   â”œâ”€â”€ /api/auth/status   (GET)  â€” Auth provider status                 |
   â””â”€â”€ /ws                (WS)   â€” chat + status + reactions + polls    |
                                                                        |
[SolidJS Frontend] <-- served by Nginx :80 -------------------------<â”€â”€â”€â”˜
   â”œâ”€â”€ NicknameGate â€” callsign entry (mobile responsive)
   â”œâ”€â”€ MainView â€” stream + chat + reactions + polls + schedule
   â”œâ”€â”€ StreamPlayer â€” WHEPâ†’HLS fallback, 3 visual modes
   â”œâ”€â”€ ChatPanel â€” real-time chat with commands, avatar + badge display
   â”œâ”€â”€ AuthProfile â€” authenticated user dropdown (profile, logout)
   â”œâ”€â”€ ReactionOverlay â€” floating emoji reactions
   â”œâ”€â”€ AlertOverlay â€” milestone + custom alerts
   â”œâ”€â”€ PollWidget â€” live polls with voting
   â”œâ”€â”€ VODArchive â€” replay browser
   â”œâ”€â”€ Schedule â€” upcoming streams with countdown
   â”œâ”€â”€ RoomSelector â€” multi-room switcher
   â”œâ”€â”€ OBSChat â€” OBS browser source chat overlay (#obs-chat)
   â”œâ”€â”€ OBSAlerts â€” OBS browser source alert overlay (#obs-alerts)
   â”œâ”€â”€ OBSViewerCount â€” OBS browser source viewer count (#obs-viewers)
   â””â”€â”€ OBSNowPlaying â€” OBS browser source now-playing (#obs-nowplaying)
```

## Multi-Room Setup

| Room | MediaMTX Path | OBS Stream Key | Display Name |
|---|---|---|---|
| Main Stage | `live/stream` | `stream` | Main Stage |
| Music Lounge | `live/music` | `music` | Music Lounge |
| CTF Arena | `live/ctf` | `ctf` | CTF Arena |

OBS RTMP URL: `rtmp://localhost:1935/live` (user: `void`, pass in `.env`)

## Nginx Proxy Routes

| Path | Target | Access |
|---|---|---|
| `/` | `frontend/dist` (SPA) | Public |
| `/#obs-chat` | SPA hash route â†’ OBSChat component | Public (OBS browser source) |
| `/#obs-alerts` | SPA hash route â†’ OBSAlerts component | Public (OBS browser source) |
| `/#obs-viewers` | SPA hash route â†’ OBSViewerCount component | Public (OBS browser source) |
| `/#obs-nowplaying` | SPA hash route â†’ OBSNowPlaying component | Public (OBS browser source) |
| `/admin/` | `admin/dist` (SPA) | **Local only** (CF-Connecting-IP blocked) |
| `/api/` | `voidcast-api:8080` | Public (admin endpoints require X-Admin-Key) |
| `/api/admin/` | `voidcast-api:8080` | **Local only** (CF-Connecting-IP blocked) |
| `/ws` | `voidcast-api:8080` | Public (WebSocket upgrade) |
| `/stream/` | `mediamtx:8888` | Public (HLS) |
| `/stream/whep/` | `mediamtx:8889` | Public (WebRTC WHEP) |
| `/recordings/` | Named volume | Public (VOD files) |

**Note:** OBS overlays are served from the same SPA â€” they are hash routes (`#obs-*`). No additional nginx config needed.

## Docker Compose Services

| Service | Image | Ports (all 127.0.0.1 except nginx) |
|---|---|---|
| `mediamtx` | `bluenviron/mediamtx:latest` | 1935, 8554, 8888, 8889, 9997 |
| `voidcast-api` | Custom Go (`./backend`) | 8080 |
| `nginx` | `nginx:alpine` | **:80** (public) |

Shared volume: `voidcast_recordings` mounted to mediamtx (rw), backend (ro), nginx (ro).

## Security Posture

### Hardening (Phase 2 â€” Complete)
- [x] All ports except :80 bound to `127.0.0.1`
- [x] MediaMTX RTMP publish auth (user/pass from `.env`)
- [x] Admin key in `.env`, auth via `X-Admin-Key` header
- [x] Origin IP hidden behind Cloudflare Tunnel + nginx
- [x] Nginx: `limit_req` zones (API 10r/s, WS 5r/s), 20 conn/IP, `server_tokens off`
- [x] Go backend: per-IP token bucket (0.5 msg/s burst 3), 500-char message cap

### Security Audit Fixes (Phase 2.5 â€” Complete)
- [x] **CRITICAL:** Admin panel + API blocked for external traffic via `CF-Connecting-IP` header detection
- [x] Stored XSS prevention: `stripHTML()` on title, chat messages, nicknames
- [x] Title length cap: 100 chars
- [x] Slowmode validation: clamped 1-300 range
- [x] Nickname sanitization: HTML stripped, 32 char cap, control chars removed
- [x] WebSocket origin whitelist: `allowedOrigins` map validates `Origin` header
- [x] CORS scoped: origin-matched with `Vary: Origin`, no wildcard
- [x] Security headers: CSP (`script-src 'self'`), X-Content-Type-Options, X-Frame-Options: DENY, Referrer-Policy

### Auth Security (Phase 5 â€” Complete)
- [x] Auth code exchange flow (30s TTL, single-use codes instead of JWT in URL)
- [x] Frontend exchanges auth_code via POST, never exposes JWT in URL
- [x] Logout endpoint revokes token server-side

### CORS Allowed Origins
- `https://live.voidsecurity.tech`
- `https://voidsecurity.tech` (portfolio live badge)
- `http://localhost:5173` (dev)

## Environment Variables

| Var | Description |
|---|---|
| `MEDIAMTX_API` | MediaMTX API endpoint (default: `http://mediamtx:9997`) |
| `ADMIN_KEY` | Admin auth key |
| `RTMP_USER` | MediaMTX publish username |
| `RTMP_PASS` | MediaMTX publish password |
| `JWT_SECRET` | HMAC-SHA256 signing key for auth tokens |
| `DISCORD_CLIENT_ID` | Discord OAuth2 app client ID |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 app secret |
| `DISCORD_REDIRECT_URL` | OAuth2 callback URL |
| `DISCORD_WEBHOOK_URL` | Webhook for go-live / milestone notifications |
| `DISCORD_GUILD_ID` | Void Syndicate guild (default: `your-guild-id`) |

## Phase Completion

### Phase 1 â€” Core Platform âœ…
- [x] SolidJS frontend with void/cyberpunk theme
- [x] Nickname gate with localStorage persistence
- [x] WebSocket chat (Go hub pattern)
- [x] System messages (join/leave)
- [x] Real-time listener count
- [x] Stream player: WHEP primary + HLS fallback
- [x] Three visual modes: video, voice (waveform), offline (glitch)
- [x] Auto stream detection via MediaMTX API polling
- [x] Admin mode override
- [x] Docker Compose deployment
- [x] Nginx reverse proxy
- [x] Muted autoplay + UNMUTE button fix

### Phase 2 â€” Production Deploy âœ…
- [x] Cloudflare Tunnel route (`live.voidsecurity.tech â†’ localhost:80`)
- [x] DNS CNAME configured
- [x] MediaMTX RTMP auth locked
- [x] Secrets moved to `.env`
- [x] Rate limiting (Go + nginx)
- [x] IP hardening (all non-public ports â†’ 127.0.0.1)
- [x] Security audit + all fixes applied

### Phase 3 â€” Engagement Features âœ…
- [x] **Live Reactions** â€” 8 emojis, floating overlay, rate-limited (1/sec burst 3)
- [x] **Chat Commands** â€” `/shrug /void /lurk /unlurk /gg /salute /glitch /uptime /viewers /help`
- [x] **Polls** â€” Admin create/close, voter dedup by IP, auto-close timer, `PollWidget.tsx`
- [x] **Viewer History** â€” 30s sampling, 360-point buffer (3hrs), admin API
- [x] **Stream Alerts** â€” Milestone alerts (5/10/25/50/100/250/500), custom admin alerts, `AlertOverlay.tsx`

### Phase 4 â€” Content & Rooms âœ…
- [x] **VOD/Replay** â€” MediaMTX fmp4 recording, 1hr segments, 168hr retention, `/api/vods`, `VODArchive.tsx`
- [x] **Schedule** â€” Admin CRUD, public API, `Schedule.tsx` with countdown timers
- [x] **Multi-Room** â€” 3 rooms (Main Stage, Music Lounge, CTF Arena), `RoomSelector.tsx` with live indicators

### Phase 5 â€” Auth & Social âœ…
- [x] Custom JWT implementation (HMAC-SHA256, Go stdlib)
- [x] Type definitions (`UserProfile`, `DiscordTokenResponse`, `DiscordUser`, `JWTClaims`, `Clip`)
- [x] Hub auth extensions (users map, JWT secret, OAuth state, clips)
- [x] Client auth extensions (authenticated, discordID, profile fields)
- [x] WebSocket auth (JWT token in query params)
- [x] Authenticated chat broadcasts (badge, color, avatar, verified)
- [x] Discord OAuth2 endpoints (login redirect, callback, token exchange)
- [x] Auth code exchange flow (30s TTL, single-use)
- [x] Frontend auth code exchange (POST /api/auth/exchange)
- [x] Logout endpoint (POST /api/auth/logout)
- [x] Frontend auth UI â€” AuthProfile component (avatar, badge, dropdown, profile panel)
- [x] Chat avatar + badge display for verified users
- [x] Verified message glow effect

### Phase 6 â€” Mobile & OBS âœ…
- [x] Mobile responsive layout (hamburger menu, collapsible chat, full-width stream)
- [x] Touch-friendly tap targets (min 44px)
- [x] Reduced particle count on mobile
- [x] Mobile schedule full-screen overlay
- [x] OBS Chat overlay (`#obs-chat`)
- [x] OBS Alerts overlay (`#obs-alerts`) â€” animated entrance/exit, glitch effect
- [x] OBS Viewer Count overlay (`#obs-viewers`) â€” customizable position via URL params
- [x] OBS Now Playing overlay (`#obs-nowplaying`) â€” lower-third with ticker

## UI Color Palette

| Token | Hex | Usage |
|---|---|---|
| `void-black` | `#05000a` | Deepest background |
| `void-deep` | `#0a0012` | Primary background |
| `void-dark` | `#110020` | Card backgrounds |
| `void-purple` | `#2d1b69` | Accent surfaces |
| `void-violet` | `#7b2dff` | Primary accent |
| `void-glow` | `#9945ff` | Glow effects |
| `void-gray` | `#8580a0` | Subtext (readable) |

**Note:** Deep purple is primary. Cyan is secondary accent only.


### Phase 7 — Theme System ✅
- [x] 4 cyberpunk themes (Void Purple, Neon Tokyo, Ghost Wire, Blood Circuit)
- [x] Theme definitions with full color palettes
- [x] SolidJS ThemeProvider with CSS custom properties
- [x] localStorage persistence
- [x] ThemeSwitcher component in header
- [x] All hardcoded colors replaced with CSS variables
- [x] Tailwind config uses CSS variable references

## Known Issues (Open)
- OAuth state and auth codes are in-memory (lost on restart - short TTL mitigates)
- Voice mode renders offline visual underneath (cosmetic â€” resolves with active stream)
- Schedule data is in-memory (lost on container restart)

## Known Issues (Resolved)
- UTF-8 BOM encoding on source files â€” stripped from 13+ files
- Stream detection checked path `"live"` but OBS publishes to `"live/stream"` â€” fixed
- Subtext too dark (`void-gray` was too low contrast) â€” boosted to `#8580a0`
- Admin panel externally accessible via Cloudflare â€” blocked with CF-Connecting-IP detection

## Project Structure (Key Files)
```
projects/voidcast/
â”œâ”€â”€ backend/main.go          # Go backend (API + WebSocket + Auth)
â”œâ”€â”€ frontend/                 # SolidJS frontend
â”‚   â””â”€â”€ src/
â”‚       â”œâ”€â”€ App.tsx           # Root with auth code exchange + OBS routing
â”‚       â”œâ”€â”€ index.css         # Global styles + mobile responsive
â”‚       â””â”€â”€ components/
â”‚           â”œâ”€â”€ AuthProfile.tsx     # Auth user dropdown (profile, logout)
â”‚           â”œâ”€â”€ ChatPanel.tsx       # Chat with avatar/badge display
â”‚           â”œâ”€â”€ MainView.tsx        # Main layout (mobile responsive)
â”‚           â”œâ”€â”€ NicknameGate.tsx    # Login gate (mobile responsive)
â”‚           â”œâ”€â”€ OBSChat.tsx         # OBS chat overlay
â”‚           â”œâ”€â”€ OBSAlerts.tsx       # OBS alert overlay
â”‚           â”œâ”€â”€ OBSViewerCount.tsx  # OBS viewer count widget
â”‚           â””â”€â”€ OBSNowPlaying.tsx   # OBS now-playing lower-third
â”œâ”€â”€ admin/                    # SolidJS admin panel
â”œâ”€â”€ docker-compose.yml
â”œâ”€â”€ nginx/nginx.conf
â”œâ”€â”€ docs/
â”‚   â””â”€â”€ PHASE5-SECURITY-AUDIT.md  # Security audit report
â””â”€â”€ PROJECT.md
```

## Project Path
`C:\Users\thevo\Documents\Scripting\Openclaw\workspace\projects\voidcast\`



