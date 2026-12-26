# Deployment

## The backend requirement (read this first)

SANTA AI LIVE is **not** a static site. To receive TikTok LIVE events the Node
server must:

1. hold an outbound connection to TikTok (unofficial WebSocket API),
2. run the show director and the voice cache,
3. serve the stage and the token-protected admin panel.

You therefore need a small always-on host with Node.js 20.11+. A €4–5/month VPS
(1 vCPU, 1 GB RAM, 1 TB traffic) is plenty: the 3D work happens on the viewer's
phone, not on the server. Shared “static website” hosting, Vercel/Netlify static
exports and GitHub Pages will not work.

```
Streamer phone (TikTok LIVE)  ──TikTok servers──▶  Node server (this project)
                                                     │  WebSocket /ws
Viewer phone (browser, 9:16 stage) ◀─────────────────┘
Operator laptop (/admin) ────────────────────────────┘
```

## 1. VPS + systemd (recommended)

```bash
# as root on Ubuntu 24.04
apt update && apt install -y curl
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

adduser --system --group santa
mkdir -p /opt/santa && chown santa:santa /opt/santa
# copy the project (or unzip the delivered ZIP) to /opt/santa
cd /opt/santa/santa-ai-live
sudo -u santa npm ci
sudo -u santa npm run build
```

`/etc/systemd/system/santa-ai-live.service`:

```ini
[Unit]
Description=SANTA AI LIVE
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=santa
Group=santa
WorkingDirectory=/opt/santa/santa-ai-live
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=HOST=127.0.0.1
Environment=DATA_DIR=/opt/santa/data
# Environment=ADMIN_TOKEN=change-me
# Environment=TIKTOK_USERNAME=
# Environment=TTS_ENGINE=auto
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

```bash
chown -R santa:santa /opt/santa
systemctl daemon-reload
systemctl enable --now santa-ai-live
journalctl -u santa-ai-live -f        # shows the admin token on first start
```

## 2. HTTPS reverse proxy

TikTok’s connector needs outbound TLS only, but the browser should be served over
HTTPS: it avoids mixed-content problems, keeps the admin token off plain HTTP and
makes the device voice more reliable. Use Caddy for automatic certificates:

`/etc/caddy/Caddyfile`:

```
live.example.com {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Forwarded-For {remote_host}
        # WebSocket upgrade is handled automatically by Caddy
    }
}
```

Nginx equivalent:

```nginx
server {
    listen 443 ssl http2;
    server_name live.example.com;
    ssl_certificate     /etc/letsencrypt/live/live.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/live.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }
}
```

Do not cache `/api`, `/ws`, `/avatar` or `/tts` at the proxy; the server already
sets correct cache headers for avatars and audio.

## 3. Docker

```bash
docker build -t santa-ai-live .
docker run -d --name santa \
  -p 127.0.0.1:3000:3000 \
  -v santa-data:/app/data \
  --env-file .env \
  --restart unless-stopped \
  santa-ai-live
```

The image builds the stage, installs production dependencies only, and keeps
`/app/data` (admin token, TTS cache, avatar cache) on a volume. Put it behind the
same Caddy/Nginx proxy.

## 4. Streaming setup

1. Start the LIVE on TikTok (phone camera on the workshop screen, or the streamer
   himself — the connector only reads the chat, it does not publish video).
2. On the viewer phone, open the HTTPS URL in Chrome, portrait, and add it to the
   home screen if you want a full-screen kiosk feel.
3. Operator: open `/admin` (the stage's **⚙** button and the splash card both link
   to it), log in, connect the username, set AI/voice on, choose a device voice if
   you prefer it, and keep the event log visible. On a hosted instance the token is
   in the host's log — e.g. **Render → service → Logs**, line `admin token: …` — and
   it changes whenever the container restarts.
4. Emergency stop is always one tap away; **Clear memory** resets the session.

### OBS / second screen

If you want the stage inside OBS, add a **Browser source** pointing at the same URL
(1080×1920, 30 fps, “control audio via OBS” off if you route audio separately).
The automatic desktop start (1.4 s) unlocks audio for capture. No Arena or desktop
software is required by the game itself.

## 5. TikTok connector notes (important)

- The connector is **unofficial** and changes can break it. Update it with
  `npm install tiktok-live-connector@latest` and re-run the tests.
- Connector v2.6 delegates WebSocket signing to an Euler Stream sign server. It
  has a bundled free path, but TikTok or that service may demand a key:
  - update the connector first,
  - try a different region/IP (some datacenter IPs are blocked),
  - if you choose to add a signing provider, set `TIKTOK_SIGN_API_KEY`. That key
    may come from a paid provider; it is the streamer’s choice and is **not**
    included, required or used by default in this project.
- Some rooms require a logged-in `sessionid` cookie (`TIKTOK_SESSION_ID`). Treat
  that cookie as a password.
- Using an unofficial client may violate TikTok’s Terms of Service. Operate at your
  own risk, and prefer reading a LIVE you are authorised to read.

## 6. Voice hosting

- The free Edge voice needs outbound access to Microsoft’s read-aloud endpoint. Most
  VPS providers allow it. When it fails, the game automatically uses the device’s
  `speechSynthesis` and says so in the panel; audio lines are cached on disk so
  repeated greetings are instant.
- No paid TTS key is used, ever. `TTS_ENGINE=browser` forces the device voice;
  `TTS_ENGINE=off` gives captions only.
- The optional local LLM (`LLM_ENABLED=1`) expects Ollama/LM Studio/llama.cpp on the
  same host or LAN. On a 1 GB VPS, keep it off or run it on another machine.

## 7. Operations

| Task | How |
| --- | --- |
| Update | `git pull` / unzip, `npm ci`, `npm run build`, `systemctl restart santa-ai-live` |
| Backup | `data/admin-token.txt` and the two caches are disposable; settings are env variables |
| Logs | `journalctl -u santa-ai-live` or the admin event log |
| Health check | `GET /health` (also a Docker healthcheck) |
| Rotate admin token | change `ADMIN_TOKEN`, restart, log in again |
| Resource use | < 150 MB RAM idle; CPU spikes briefly while synthesising voice |
| Security | keep the panel behind HTTPS, use a long random token, do not enable `ALLOW_SIMULATION` in production |

## 8. Known failure modes and what the game does

| Failure | Behaviour |
| --- | --- |
| TikTok disconnect | Status “reconnecting”, exponential backoff, automatic re-connect |
| Account not LIVE | Plain-language message, no crash |
| Edge TTS unreachable | One logged failure, device voice speaks, automatic retry after 2 minutes |
| Browser blocks audio | Captions continue; server has a timeout watchdog so the queue never stalls |
| Phone GPU drops frames | Quality steps down to medium then low automatically |
| WebGL lost | Error card with a reload instruction |
| Server restart | Stage reconnects automatically; fresh session memory |
