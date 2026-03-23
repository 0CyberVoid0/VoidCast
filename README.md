# ◈ VoidCast — Interdimensional Live Streaming Platform

> *A self-hosted cyberpunk streaming platform built for the void between dimensions.*

![Status](https://img.shields.io/badge/status-v0.5--alpha-7b2dff?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-00f0ff?style=flat-square)
![Stack](https://img.shields.io/badge/stack-SolidJS%20%2B%20Go%20%2B%20MediaMTX-9945ff?style=flat-square)

---

## Features

- 🎥 **Real-time streaming** — WebRTC WHEP (low-latency) + HLS fallback via MediaMTX
- 💬 **WebSocket chat** — commands, reactions, rate limiting, XSS protection
- 🔐 **Discord OAuth2** — PKCE-secured auth with JWT tokens
- 📊 **Live polls** — voter dedup by IP, auto-close timer
- 📼 **VOD archive** — auto-recording with fmp4 segments, 7-day retention
- 🏠 **Multi-room** — 3 rooms (Main Stage, Music Lounge, CTF Arena)
- 🚨 **Stream alerts** — milestone alerts + custom admin alerts
- 🎨 **4 cyberpunk themes** — Void Purple, Neon Tokyo, Ghost Wire, Blood Circuit
- 📡 **OBS overlays** — chat, alerts, viewer count, now playing (browser source)
- 📱 **Mobile responsive** — touch-friendly, collapsible chat drawer
- ⚙️ **Admin panel** — stream control, polls, alerts, schedule, analytics
- 🛡️ **Security hardened** — rate limiting, CORS, CSP, input sanitization

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | SolidJS + Vite + Tailwind CSS v3 |
| Admin Panel | SolidJS + Vite + Tailwind CSS v4 |
| Backend | Go (stdlib + gorilla/websocket) |
| Stream Server | MediaMTX v1.17 (RTMP → HLS/WebRTC) |
| Auth | Discord OAuth2 + HMAC-SHA256 JWT |
| Deploy | Docker Compose |
| Proxy | Nginx (rate limiting, security headers) |
| Tunnel | Cloudflare Tunnel |

## Quick Start

### Prerequisites
- Docker & Docker Compose
- OBS Studio (for streaming)
- Discord OAuth2 application (optional, for login)

### Setup

`ash
# Clone
git clone https://github.com/0CyberVoid0/voidcast.git
cd voidcast

# Configure
cp .env.example .env
# Edit .env with your secrets

# Build & run
docker compose up -d --build

# Access
# Frontend: http://localhost
# Admin:    http://localhost/admin/
`

### OBS Stream Settings

| Setting | Value |
|---|---|
| Server | `rtmp://your-host:1935/live` |
| Stream Key | `stream` (or `music` / `ctf`) |
| Username | Value of `RTMP_PUBLISH_USER` |
| Password | Value of `RTMP_PUBLISH_PASS` |

### OBS Browser Source Overlays

| Overlay | URL |
|---|---|
| Chat | `http://your-host/#obs-chat` |
| Alerts | `http://your-host/#obs-alerts` |
| Viewer Count | `http://your-host/#obs-viewers` |
| Now Playing | `http://your-host/#obs-nowplaying` |

## Configuration

| Variable | Description | Required |
|---|---|---|
| `ADMIN_KEY` | Admin API authentication key | Yes |
| `RTMP_PUBLISH_USER` | MediaMTX publish username | Yes |
| `RTMP_PUBLISH_PASS` | MediaMTX publish password | Yes |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | Yes |
| `DISCORD_CLIENT_ID` | Discord OAuth2 client ID | No |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 client secret | No |
| `DISCORD_REDIRECT_URI` | OAuth2 callback URL | No |
| `DISCORD_WEBHOOK_URL` | Discord notification webhook | No |
| `DISCORD_GUILD_ID` | Discord guild for member check | No |

## Architecture

`
[OBS] --RTMP--> [MediaMTX] --WebRTC/HLS--> [Nginx :80] --> [Browser]
                     |                          |
                 API:9997                       |
                     |                          |
[Go Backend :8080] <--polling                   |
  ├── /api/*  (REST)                            |
  ├── /ws     (WebSocket)                       |
  └── Auth (Discord OAuth2 + JWT)               |
                                                |
[SolidJS Frontend] <-- served by Nginx ------<--┘
  ├── NicknameGate (login)
  ├── MainView (stream + chat + reactions)
  ├── VODArchive (replays)
  └── OBS Overlays (chat, alerts, viewers, now playing)
`

## Themes

VoidCast includes 4 switchable cyberpunk themes:

| Theme | Accent | Vibe |
|---|---|---|
| **Void Purple** | 💜 Purple/Cyan | Default — deep void aesthetic |
| **Neon Tokyo** | 💗 Pink/Cyan | Hot pink Japanese cyberpunk |
| **Ghost Wire** | 💚 Green/White | Hacker terminal / Matrix |
| **Blood Circuit** | ❤️ Red/Orange | Dark industrial |

Themes persist in localStorage and can be switched from the gear icon in the header.

## Security

- All internal ports bound to `127.0.0.1`
- Admin panel blocked for external traffic (CF-Connecting-IP detection)
- Rate limiting: Go token bucket (0.5 msg/s) + Nginx limit_req
- Input sanitization: HTML stripping on all user inputs
- CORS: origin-matched, no wildcards
- Security headers: CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy
- Auth code exchange flow (30s TTL, single-use)
- WebSocket origin whitelist

## License

MIT License — see [LICENSE](LICENSE)

---

*Built by [Void](https://github.com/0CyberVoid0) — transmitting from the void between dimensions.*
