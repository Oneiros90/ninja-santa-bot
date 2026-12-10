# 🎅 Ninja Santa Bot

![Ninja Santa Bot](screenshots/image_147def57.jpeg)

A serverless Telegram bot running on **Cloudflare Workers** to organize a **Secret Santa** with friends directly in chat—zero frontend, zero external websites.

👉 Try it on Telegram: **[@NinjaSantaBot](https://t.me/NinjaSantaBot)**

## ✨ Key Features

- **Zero frontend**: everything happens via Telegram messages and inline buttons.
- **Multi-language (12 languages, English default)**: supports English, Italian, Spanish, French, German, Portuguese, Dutch, Polish, Russian, Ukrainian, Turkish, and Japanese—with easy switching via `/language` or the **🌍 Language** button.
- **Guided organizer wizard**: configure event language, title, budget, participant cap, extra notes/rules, and whether the organizer joins the draw.
- **Inline group sharing** (just like poll bots): share an interactive event card in any group chat, and friends join with one tap on **🎁 Join**.
- **Guaranteed clique-free draw**: assignments form a single **random Hamiltonian cycle** covering all participants (`A → B → C → ... → A`). With at least 3 participants, self-assignments, mutual pairs (`A ↔ B`), and internal sub-cliques of 3+ people are mathematically impossible.
- **Total privacy & no permanent database**: temporary event data (only prior to the draw) lives in **Cloudflare KV** and is **automatically wiped** right after sending private matches. Assignments exist only in RAM during the draw and are never persisted to KV.
- **Automated CI/CD**: every push to `main` runs typechecking, tests, and deploys to Cloudflare Workers via GitHub Actions.

---

## 🛠️ Initial Setup (One-Time)

### 1. Cloudflare: KV Namespace + API Token + Account ID

1. Log in to [dash.cloudflare.com](https://dash.cloudflare.com) and copy your **Account ID** (from the right sidebar under *Workers & Pages* or the URL).
2. Create a **KV Namespace**:
   - From the dashboard: **Storage & Databases → Workers KV → Create a namespace** → name it `SANTA_KV` and copy its **ID**.
   - Or via local CLI:
     ```bash
     npx wrangler login
     npx wrangler kv namespace create SANTA_KV
     ```
3. Open [wrangler.toml](wrangler.toml) and replace the KV namespace `id` with the ID of the namespace you created.
4. Create a Cloudflare **API Token** (**My Profile → API Tokens → Create Token**):
   - Use the **"Edit Cloudflare Workers"** template (or a Custom Token with `Account → Workers Scripts: Edit`, `Account → Workers KV Storage: Edit`, `Account → Account Settings: Read`).

### 2. GitHub Secrets (Auto-Deploy & Worker Secrets)

In your GitHub repository (`Settings → Secrets and variables → Actions → New repository secret`), add these 4 secrets:

- `CLOUDFLARE_API_TOKEN` → the Cloudflare API token created above
- `CLOUDFLARE_ACCOUNT_ID` → your Cloudflare Account ID
- `TELEGRAM_BOT_TOKEN` → your bot token from `@BotFather`
- `TELEGRAM_WEBHOOK_SECRET` → *(recommended)* a random secret string (e.g. generated with `openssl rand -hex 24`) to authenticate incoming webhook requests from Telegram

On every push to `main`, the GitHub Actions workflow deploys the Worker and automatically syncs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` as encrypted Cloudflare Worker Secrets via `wrangler secret bulk`, so you never have to re-enter them in the Cloudflare dashboard.

> **Security note**: never commit `TELEGRAM_BOT_TOKEN` or `TELEGRAM_WEBHOOK_SECRET` in source code, `wrangler.toml`, or your Git repository.

### 3. `@BotFather` Settings

Open `@BotFather` on Telegram and configure:

1. `/setinline` → select your bot → enable inline mode (e.g. placeholder `Search your Secret Santa...`)
2. `/setinlinefeedback` → select your bot → set to **`100%`** (required so the bot receives `inline_message_id` and can live-update the group card when participants join or when the draw finishes)
3. *(Optional)* `/setcommands`:
   ```text
   new - Create a new Secret Santa
   events - Manage your open events
   language - Change bot language
   cancel - Cancel current setup
   help - How it works
   ```

### 4. Register the Telegram Webhook

Once deployed to `https://ninja-santa-bot.<your-subdomain>.workers.dev`, register the webhook:

**PowerShell:**
```powershell
$token = "<TELEGRAM_BOT_TOKEN>"
$secret = "<TELEGRAM_WEBHOOK_SECRET>"
$workerUrl = "https://ninja-santa-bot.<your-subdomain>.workers.dev/webhook"

Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" -ContentType "application/json" -Body (@{
  url = $workerUrl
  secret_token = $secret
  allowed_updates = @("message", "callback_query", "inline_query", "chosen_inline_result")
} | ConvertTo-Json)
```

**curl:**
```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://ninja-santa-bot.<your-subdomain>.workers.dev/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
    "allowed_updates": ["message", "callback_query", "inline_query", "chosen_inline_result"]
  }'
```

You can verify the Worker is live by visiting `https://ninja-santa-bot.<your-subdomain>.workers.dev/health`.

---

## 🧪 Local Development & Testing

```bash
npm install
npm run typecheck
npm test
```
