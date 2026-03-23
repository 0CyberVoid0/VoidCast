# ◈ VoidCast

**Interdimensional Live Streaming Platform**

> A self-hosted cyberpunk streaming platform built with SolidJS, Go, and MediaMTX. Real-time chat, live reactions, polls, VOD archive, multi-room support, Discord OAuth2, OBS overlays, and 4 switchable cyberpunk themes.

<!-- Screenshot placeholder: main view -->
<!-- ![VoidCast Main View](docs/screenshots/main.png) -->

---

## ◈ Features

- **Live Streaming** — RTMP ingest via OBS, WebRTC (WHEP) + HLS playback
- **Real-time Chat** — WebSocket-powered with rate limiting, commands, emoji
- **Discord OAuth2** — PKCE flow with secure JWT auth, badges, avatars
- **Live Reactions** — 8 floating emoji reactions with per-user rate limits
- **Polls** — Admin-created live polls with real-time vote updates
- **Stream Alerts** — Milestone alerts (5/10/25/50/100+ viewers) + custom
- **VOD Archive** — Automatic recording with replay browser
- **Schedule** — Upcoming stream schedule with countdown timers
- **Multi-Room** — 3 configurable rooms (Main Stage, Music Lounge, CTF Arena)
- **OBS Overlays** — Chat, alerts, viewer count, now-playing browser sources
- **4 Cyberpunk Themes** — Void Purple, Neon Toxin, Blood Circuit, Ghost Wire
- **Mobile Responsive** — Touch-friendly layout with collapsible chat
- **Security Hardened** — CSP, CORS, rate limiting, input sanitization

---

## ◈ Tech Stack

| Layer | Technology |
|---|---|
| Frontend | SolidJS + Vite + Tailwind CSS v3 |
| Admin Panel | SolidJS + Vite + Tailwind CSS v4 |
| Backend | Go (single binary) + gorilla/websocket |
| Streaming | MediaMTX v1.17 (RTMP → HLS/WebRTC) |
| Auth | Discord OAuth2 + HMAC-SHA256 JWT |
| Deploy | Docker Compose + Cloudflare Tunnel |

---

## ◈ Quick Start

```bash
# Clone
git clone https://github.com/0CyberVoid0/voidcast.git
cd voidcast

# Configure
cp .env.example .env
# Edit .env with your secrets (ADMIN_KEY, RTMP credentials, JWT_SECRET)

# Launch
docker-compose up -d

# Access
# Frontend: http://localhost (or your tunnel domain)
# Admin:    http://localhost/admin/ (local access only)
```

---

## ◈ Architecture

```
[OBS Studio] --RTMP:1935--> [MediaMTX] --WebRTC/HLS--> [Nginx :80] --> [Browser]
                                  |                          |
                            API:9997 (polling)               |
                                  |                          |
[Go Backend :8080] <---- status polls                        |
   ├── /api/status, /api/rooms, /api/vods, /api/schedule     |
   ├── /api/auth/* (Discord OAuth2 + JWT)                    |
   ├── /api/admin/* (protected endpoints)                    |
   └── /ws (WebSocket: chat + reactions + polls + alerts)    |
                                                             |
[SolidJS Frontend] <-- served by Nginx ---------------<------┘
```

---

## ◈ Theme System

VoidCast includes 4 cyberpunk themes with live switching:

| Theme | Primary | Glow | Accent |
|---|---|---|---|
| **Void Purple** (default) | #7b2dff | #9945ff | #ff00aa |
| **Neon Toxin** | #00ff88 | #39ff8e | #ffcc00 |
| **Blood Circuit** | #ff2d5b | #ff4570 | #ffaa00 |
| **Ghost Wire** | #8888cc | #aaaaee | #ffffff |

Click the ⚙ gear icon in the header to switch themes. Selection persists in localStorage.

See [docs/THEMES.md](docs/THEMES.md) for full documentation.

---

## ◈ OBS Overlay Setup

Add these as **Browser Sources** in OBS:

| Overlay | URL | Recommended Size |
|---|---|---|
| Chat | `https://your-domain/#obs-chat` | 400×800 |
| Alerts | `https://your-domain/#obs-alerts` | 800×200 |
| Viewer Count | `https://your-domain/#obs-viewers` | 200×60 |
| Now Playing | `https://your-domain/#obs-nowplaying` | 600×80 |

**Settings:** Custom CSS = empty, Shutdown source when not visible = ON, Refresh when active = OFF.

---

## ◈ Environment Variables

| Variable | Description | Required |
|---|---|---|
| `ADMIN_KEY` | Admin API authentication key | Yes |
| `RTMP_PUBLISH_USER` | OBS RTMP username | Yes |
| `RTMP_PUBLISH_PASS` | OBS RTMP password | Yes |
| `JWT_SECRET` | JWT signing secret (≥32 chars) | Yes |
| `DISCORD_CLIENT_ID` | Discord OAuth2 client ID | No |
| `DISCORD_CLIENT_SECRET` | Discord OAuth2 client secret | No |
| `DISCORD_REDIRECT_URI` | OAuth2 callback URL | No |
| `DISCORD_WEBHOOK_URL` | Go-live notification webhook | No |
| `DISCORD_GUILD_ID` | Discord server ID for roles | No |

See `.env.example` for a template.

---

## ◈ Security

- All non-public ports bound to `127.0.0.1`
- Admin panel blocked for external traffic (CF-Connecting-IP detection)
- Input sanitization (XSS prevention on all user inputs)
- Rate limiting (Go token bucket + nginx limit_req)
- Security headers (CSP, X-Frame-Options, Referrer-Policy)
- Auth code exchange flow (no JWT in URLs)

See [docs/PHASE5-SECURITY-AUDIT.md](docs/PHASE5-SECURITY-AUDIT.md) for the full audit report.

---

## ◈ Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/void-enhancement`)
3. Commit your changes
4. Push to the branch
5. Open a Pull Request

---

## ◈ License

MIT License — see [LICENSE](LICENSE) for details.

---

<p align="center">
  <strong>◈ Built from the void, for the void ◈</strong><br>
  <sub>VoidCast v1.0.0-alpha</sub>
</p>
