# 🎅 Ninja Santa Bot

Bot Telegram serverless su **Cloudflare Workers** per organizzare il **Secret Santa** tra amici direttamente in chat, senza front-end o siti esterni.

## ✨ Funzionalità principali

- **Zero front-end**: tutto avviene tramite messaggi e pulsanti inline su Telegram.
- **Wizard guidato per l'organizzatore**: scelta lingua (`IT`/`EN`), titolo, budget, limite partecipanti, note/regole e partecipazione dell'organizzatore.
- **Condivisione inline nei gruppi** (come i bot dei sondaggi): con un click condividi la scheda nel gruppo e gli amici entrano cliccando su **🎁 Partecipa**.
- **Algoritmo anti-cricche garantito**: l'estrazione costruisce un unico **ciclo hamiltoniano casuale** che include tutti i partecipanti (`A → B → C → ... → A`). Con almeno 3 partecipanti è matematicamente impossibile avere auto-assegnazioni, coppie reciproche (`A ↔ B`) o sotto-cricche interne da 3+ persone.
- **Privacy totale & zero DB permanente**: i dati temporanei dell'evento (solo fino all'estrazione) vivono su **Cloudflare KV** e vengono **cancellati automaticamente** subito dopo l'invio dei messaggi privati. Gli abbinamenti esistono solo in RAM durante l'estrazione e non vengono mai salvati su KV.
- **CI/CD automatico**: ogni push su `main` esegue typecheck, test e deploy su Cloudflare Workers via GitHub Actions.

---

## 🛠️ Configurazione iniziale (una tantum)

### 1. Cloudflare: KV Namespace + API Token + Account ID

1. Accedi a [dash.cloudflare.com](https://dash.cloudflare.com) e copia il tuo **Account ID** (nella barra laterale destra della dashboard Workers & Pages, oppure dall'URL).
2. Crea un **KV Namespace**:
   - Da dashboard: **Storage & Databases → Workers KV → Create a namespace** → chiamalo `SANTA_KV` e copia il suo **ID**.
   - Oppure da terminale locale:
     ```bash
     npx wrangler login
     npx wrangler kv namespace create SANTA_KV
     ```
3. Apri [wrangler.toml](wrangler.toml) e sostituisci `REPLACE_WITH_KV_NAMESPACE_ID` con l'ID del namespace KV appena creato.
4. Crea un **API Token** su Cloudflare (**My Profile → API Tokens → Create Token**):
   - Usa il template **"Edit Cloudflare Workers"** (oppure Custom Token con permessi `Account → Workers Scripts: Edit`, `Account → Workers KV Storage: Edit`, `Account → Account Settings: Read`).

### 2. Segreti su GitHub (per il deploy automatico)

Nel repository GitHub (`Settings → Secrets and variables → Actions → New repository secret`), aggiungi:

- `CLOUDFLARE_API_TOKEN` → il token API Cloudflare creato sopra
- `CLOUDFLARE_ACCOUNT_ID` → il tuo Account ID Cloudflare

### 3. Segreti del Worker su Cloudflare

Dopo il primo deploy (o via CLI / dashboard Cloudflare **Workers & Pages → ninja-santa-bot → Settings → Variables and Secrets**), imposta questi segreti sul Worker:

- `TELEGRAM_BOT_TOKEN` → il token del bot ottenuto da `@BotFather`
- `TELEGRAM_WEBHOOK_SECRET` → una stringa casuale segreta (es. generata con `openssl rand -hex 24`) per autenticare le chiamate webhook da Telegram

> **Nota di sicurezza**: non inserire mai `TELEGRAM_BOT_TOKEN` o `TELEGRAM_WEBHOOK_SECRET` nel codice, in `wrangler.toml` o nel repository Git.

### 4. Impostazioni su `@BotFather`

Apri `@BotFather` su Telegram e configura:

1. `/setinline` → seleziona il bot → abilita inline mode (es. placeholder `Cerca un tuo Secret Santa...`)
2. `/setinlinefeedback` → seleziona il bot → imposta **`100%`** (serve affinché il bot possa aggiornare la scheda nel gruppo quando entrano nuovi partecipanti o termina l'estrazione)
3. *(Opzionale)* `/setcommands`:
   ```text
   new - Crea un nuovo Secret Santa
   events - Gestisci i tuoi eventi aperti
   cancel - Annulla la creazione in corso
   help - Come funziona
   ```

### 5. Registrazione del Webhook Telegram

Una volta effettuato il deploy su `https://ninja-santa-bot.<tuo-subdomain>.workers.dev`, registra il webhook:

**PowerShell:**
```powershell
$token = "<TELEGRAM_BOT_TOKEN>"
$secret = "<TELEGRAM_WEBHOOK_SECRET>"
$workerUrl = "https://ninja-santa-bot.<tuo-subdomain>.workers.dev/webhook"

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
    "url": "https://ninja-santa-bot.<tuo-subdomain>.workers.dev/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
    "allowed_updates": ["message", "callback_query", "inline_query", "chosen_inline_result"]
  }'
```

Puoi verificare lo stato del Worker aprendo `https://ninja-santa-bot.<tuo-subdomain>.workers.dev/health`.

---

## 🧪 Sviluppo locale e test

```bash
npm install
npm run typecheck
npm test
```
