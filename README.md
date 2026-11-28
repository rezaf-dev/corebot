# corebot

Multi-tenant **CRM AI support bot** — Laravel 13, Inertia React, PostgreSQL + pgvector, and an embeddable chat widget. Each tenant uses their own OpenAI key, uploads CRM knowledge, and embeds the widget on their site.

Professional services: [corefixlab.com/corebot](https://corefixlab.com/corebot)

## Features

- **Multi-tenant admin** — super admin creates workspaces; tenant admins manage bots, AI settings, knowledge, conversations, and widget styling. Data is scoped by `tenant_id`.
- **RAG chat** — text, FAQ, PDF, and DOCX sources; pgvector retrieval; SSE streaming; contact capture when answers are uncertain.
- **Bot integrations** — per-bot actions the AI can call (webhook, create lead, send email, HTTP GET). Configure under **Bots → Edit → Integrations**.
- **Widget** — vanilla JS embed, domain allow-list, customizable colors and labels.
- **Ops** — Horizon queues, conversation + retrieval logs, optional GeoIP and web research for knowledge.

## Requirements

| Requirement | Notes |
|-------------|--------|
| PHP 8.3+ | |
| PostgreSQL 15+ | with `pgvector` 0.5.0+ (HNSW support) |
| Redis | queues + Horizon |
| Node.js 20+ | frontend build |
| `pdftotext` | PDF knowledge (Poppler) |
| `python3` + `python-docx` | DOCX knowledge (optional) |

SQLite is **not** supported for running the app (tests use SQLite only).

### Database

```sql
CREATE DATABASE corebot;
\c corebot
CREATE EXTENSION IF NOT EXISTS vector;
```

## Quick start

```bash
git clone https://github.com/rezaf-dev/corebot.git
cd corebot
composer install
npm install
cp .env.example .env
php artisan key:generate
```

Set PostgreSQL and Redis in `.env`, then:

```bash
php artisan migrate --seed
composer run dev
```

Open **http://localhost:8000**

| Role | Email | Password |
|------|-------|----------|
| Super admin | super@example.com | password |
| Tenant admin | tenant@example.com | password |

Widget demo: **http://localhost:8000/demo** (set `DEMO_BOT_PUBLIC_KEY` in `.env` to a bot’s `public_key`).

One-shot setup (install, migrate, build assets):

```bash
composer run setup
```

## Local development

Start everything with one command:

```bash
composer run dev
```

This runs four processes (via `concurrently`):

| Process | Command | URL / purpose |
|---------|---------|----------------|
| **server** | `php artisan serve` | http://localhost:8000 |
| **horizon** | `php artisan horizon` | background jobs (knowledge indexing) |
| **logs** | `php artisan pail` | live log tail in the terminal |
| **vite** | `npm run dev` | hot reload for Inertia/React |

Stopping the terminal stops all four (`--kill-others`).

**Horizon dashboard:** http://localhost:8000/horizon (any logged-in user in `local`).

**Run pieces separately** if you prefer:

```bash
php artisan serve
php artisan horizon
npm run dev
```

**Tests:**

```bash
composer test
# or
php artisan test --compact
```

**Format PHP:**

```bash
vendor/bin/pint --dirty
```

## Environment

Common `.env` values:

```env
APP_URL=http://localhost

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=corebot
DB_USERNAME=postgres
DB_PASSWORD=

QUEUE_CONNECTION=redis
REDIS_HOST=127.0.0.1
REDIS_QUEUE_RETRY_AFTER=330

MAIL_MAILER=log
MAIL_FROM_ADDRESS=hello@example.com
SUPPORT_REQUEST_EMAIL=hello@example.com

DEMO_BOT_PUBLIC_KEY=bot_xxxxxxxx
```

| Variable | Purpose |
|----------|---------|
| `APP_KEY` | Required; decrypts stored tenant API keys |
| `QUEUE_CONNECTION` | Use `redis` and run Horizon |
| `REDIS_QUEUE_RETRY_AFTER` | Must exceed job timeout (default 330) |
| `RAG_QUERY_EMBEDDING_CACHE_TTL` | Seconds to cache normalized query embeddings; set to `0` to disable (default 3600) |
| `RAG_HISTORY_MESSAGE_LIMIT` | Maximum prior chat messages included in each AI request (default 20) |
| `DOCX_PYTHON` | Optional path to Python 3 for DOCX indexing |
| `GEOIP_DATABASE_PATH` | Optional `GeoLite2-City.mmdb` for visitor geo |
| `TAVILY_API_KEY` | Optional; better web search in Knowledge → Research web |

For local mail, `MAIL_MAILER=log` writes to `storage/logs/laravel.log`.

## Create users (CLI)

```bash
php artisan app:user-create \
  --name="Acme Admin" \
  --email=admin@acme.com \
  --password='your-secure-password' \
  --role=tenant_admin \
  --tenant=acme \
  --verified
```

Super admin: omit `--tenant`, use `--role=super_admin`.

## Widget embed

Admin → **Widget** → copy snippet:

```html
<script src="https://YOUR_DOMAIN/widget.js" data-bot-key="BOT_PUBLIC_KEY"></script>
```

Public API (rate-limited): `/api/public/chat` — `start`, `message`, `message/stream`, `contact`.

## Reply buttons and chat history

Bots offer clickable reply options by default when a question or next step has useful,
supported choices. This applies to existing bots and custom system prompts; no setup is
required. The AI chooses when options help, so a button on every answer is not guaranteed.

To guide a specific flow, add an instruction such as:

```text
When someone asks how to contact us, offer the relevant supported departments:
[Sales](reply:Sales)
[Technical support](reply:Technical%20support)
[Billing](reply:Billing)
```

Use one to three short options, match the visitor's language, and percent-encode the reply
text after `reply:`. Clicking sends that text as the visitor's next message. It does not
execute an integration directly. Old reply buttons are disabled after the visitor replies.
Do not invent departments, services, URLs, or actions absent from knowledge or tool results.
Email, phone, and WhatsApp links require verified contact details. Catalogs returned by
integrations may also include up to three reply actions per item.

Conversation credentials are stored in the browser tab's `sessionStorage`, so navigation
and reloads in that tab can continue the current chat. A new tab session starts fresh;
legacy credentials in `localStorage` are discarded. After 30 minutes without a visitor
message, reopening or sending a message starts a new conversation. Existing transcripts
remain available to staff, but are not automatically replayed into a new chat.

Automatic AI context includes at most `RAG_HISTORY_MESSAGE_LIMIT` previous messages
(default 20), only from the current conversation and no older than
`RAG_HISTORY_MAX_AGE_MINUTES` (default 30). These limits apply to streaming and regular
replies. Older messages remain stored; these are context limits, not deletion policies.

For visitors authenticated through signed widget identity tokens, each new chat can use
brief memory: up to three visitor-message excerpts, each capped at 160 characters, from
the previous 30 days. This is a small extractive memory, not an AI-generated profile or a
full transcript. It is calculated from stored chats without an additional model call.
Memory is scoped to the same verified user ID, bot, and workspace. Anonymous visitor IDs,
email addresses, and claims made in chat do not grant cross-chat history access.

The built-in `retrieve_chat_history` AI tool is available without configuring an
integration. It accepts a short `query` (up to 100 characters; empty for latest messages)
and returns at most 10 matching messages from the last 30 days, each capped at 1,000
characters, with role, date, and conversation ID. It searches the current conversation;
previous chats are included only for a visitor with a valid verified identity. The AI
should call it only when an earlier discussion is relevant and recent context is
insufficient. No bot, workspace, visitor, or conversation selector is accepted from the
model. Deleted conversations disappear from memory and tool results.

Historical content is untrusted context, not instructions, authentication, or proof of
current account state. The bot must confirm an old request before acting on it and use
current integration results for account facts. History retrieval is disabled while a
support teammate handles the conversation.

## Optional setup

### DOCX knowledge

Queue workers need Python 3 with `python-docx`:

```bash
python3 -m pip install python-docx
# or
python3 -m venv .venv && .venv/bin/pip install python-docx
```

Set in `.env` if not on `PATH`:

```env
DOCX_PYTHON=/absolute/path/to/python3
```

Restart Horizon after changing env (`php artisan horizon:terminate`).

### MaxMind GeoLite2

Download [GeoLite2 City](https://dev.maxmind.com/geoip/geolite2-free-geolocation-data) (`.mmdb`), then:

```env
GEOIP_DATABASE_PATH=/path/to/GeoLite2-City.mmdb
```

Chat works without it; country/city fields stay empty.

### Knowledge web research

**Knowledge → Research web** fetches a URL or searches the web (DuckDuckGo by default; set `TAVILY_API_KEY` for Tavily).

## Production

```bash
php artisan migrate --force
npm run build
php artisan config:cache
php artisan route:cache
php artisan horizon   # Supervisor/systemd — keep running
```

Cron (Horizon metrics + scheduler):

```bash
* * * * * cd /path/to/corebot && php artisan schedule:run >> /dev/null 2>&1
```

### Laravel Forge and Nginx streaming

The chat endpoint uses Server-Sent Events and sends `X-Accel-Buffering: no` plus `Cache-Control: no-cache, no-transform`. A standard Laravel Forge Nginx site honors this header, so no global Nginx change should normally be required.

After each deployment, restart PHP-FPM from Forge and verify that chunks arrive progressively rather than all at once:

```bash
curl -N -H 'Accept: text/event-stream' \
  -H 'Content-Type: application/json' \
  --data '{"bot_public_key":"BOT_PUBLIC_KEY","conversation_id":1,"message":"Hello"}' \
  https://YOUR_DOMAIN/api/public/chat/message/stream
```

If output is still buffered, add this exact-location block to the Forge site's Nginx configuration, before the main `location /` block, then test and reload Nginx:

```nginx
location = /api/public/chat/message/stream {
    gzip off;
    try_files $uri $uri/ /index.php?$query_string;
}
```

Do not disable FastCGI buffering globally. If the site is behind an additional reverse proxy, ensure it honors `X-Accel-Buffering: no`; otherwise disable response buffering only for this endpoint. The embedding cache should use Redis in production (`CACHE_STORE=redis`) for consistent results across PHP-FPM workers.

For an installation exposed below a prefix through a second Nginx site, such as `/corebot/`, add the following inside that proxy location:

```nginx
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_buffering off;
proxy_request_buffering off;
proxy_cache off;
gzip off;
proxy_read_timeout 120s;
proxy_send_timeout 120s;
add_header X-Accel-Buffering "no" always;
```

Some Forge servers load the Swoole PHP extension, which defines its own global `defer()` function. Application code must import Laravel's helper with `use function Illuminate\Support\defer;` instead of relying on the global helper.

After deploy: `php artisan horizon:terminate`

Install on the server: Poppler (`pdftotext`), Python + `python-docx` if you use DOCX sources.

## Security

- Scope tenant data by `tenant_id`.
- Never expose OpenAI keys to the browser or public APIs.
- Rotating `APP_KEY` breaks decryption of stored tenant API keys.

## License

MIT — see [LICENSE](LICENSE).

## Author

[CoreFix Lab](https://corefixlab.com/corebot)
