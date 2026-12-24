# Streaming Alerts

On-stream alerts for Fourthwall **orders** and **tips**, the kind Streamlabs shows
for donations. The creator installs the app, opens its settings **inside the
Fourthwall dashboard**, drops an overlay URL into OBS, and every order/tip
animates as an on-stream card. Embed-first and entirely in-memory, to stay
legible. Companion to the [Alerts guide](https://docs.fourthwall.com/streaming/alerts).

## Setup

1. Start a tunnel **first** — Fourthwall must reach this app over the public
   internet (it delivers webhooks and iframes the settings page), and the app's
   redirect URI + settings URL are configured against this `<base-url>`, so you
   need it before step 2. This is a chicken-and-egg: get the URL, then register it.
   ```bash
   ngrok http 3000   # or a named Cloudflare tunnel; its quick tunnels can't stream alerts
   ```
   > **On ngrok's free plan**, your URL stays the same, but browsers get a
   > [warning page](https://ngrok.com/docs/pricing-limits/free-plan-limits) before
   > this app. That could get in the way in the dashboard and in OBS. A paid ngrok
   > plan or a named Cloudflare tunnel avoids it.
2. Create a new app in Fourthwall: [Platform Apps Settings](https://my-shop.fourthwall.com/admin/dashboard/settings/platform-apps/)
   - Grant the **`webhook_write`** scope.
   - In the **OAuth** tab set the redirect URI to `<base-url>/oauth`.
   - Set the app's **settings URL** to `<base-url>/` and note its **HMAC key**. It
     verifies both the settings page and the webhooks.
3. In `examples/streaming-alerts`, run `cp .env.local.example .env.local` and fill in:
   - `NEXT_PUBLIC_FOURTHWALL_APP_ID` — your app's client ID
   - `FOURTHWALL_APP_SECRET` — your app's OAuth client secret
   - `FOURTHWALL_APP_HMAC_KEY` — your app's HMAC key
   - `NEXT_PUBLIC_BASE_URL` — where this app runs (your tunnel URL)
   - `NEXT_PUBLIC_FOURTHWALL_BASE_URL` — `fourthwall.com`
4. Build and run it, and build again whenever you change `.env.local`:
   ```bash
   pnpm install
   pnpm --filter streaming-alerts build && pnpm --filter streaming-alerts start
   ```
   Use `dev` only for the local preview below. In dev mode, Next.js saves request URLs
   to `.next/dev/trace`, and they contain the settings signature and the overlay key.
5. Install the app: open the authorize URL from its **OAuth** tab and approve it.
   Then open the app's **settings** in your Fourthwall dashboard.
6. Copy the overlay URL into OBS as a **Browser Source**, hit **Send test alert**,
   then place a real order or send a tip.

Everything is in memory, so a restart forgets your shop. Install the app again as in
step 5, then paste the new overlay URL into OBS.

## Privacy

- **Overlay URL.** Anyone who has it can see the alerts, so it carries a random key
  instead of the shop ID. **Replace URL** in the settings makes a new one, and the
  old one stops getting alerts, even in a page that is already open.
- **Show names** and **Show messages** are off after every install. With names off,
  or for a supporter without a username, alerts say "A supporter".
- An order also holds the supporter's email, and can hold their name, address and
  phone number. `toAlert` in `lib/alert.ts` copies only what the card shows. Never
  publish the event itself.
- A signed settings URL doesn't expire in this example. Treat it like a password.
- Uninstall the app before you give up a tunnel address. Until then, orders are still
  sent there, and somebody else could get the address.

## Local preview (no dashboard)

The settings page is signed by Fourthwall, so it can't load from a raw
`localhost` URL. Mint a signed one for a demo shop (dev only) and open it. Stop your
tunnel first, and set `NEXT_PUBLIC_BASE_URL=http://localhost:3000` in `.env.local`. The
app ID and HMAC key can be any text.

```bash
pnpm --filter streaming-alerts dev
curl http://localhost:3000/api/dev/settings-url   # in another terminal
```

## How it works

```
Install (OAuth) ─► new overlay key ─► register one webhook
Dashboard ─► iframes /?shop_id&hmac&timestamp ─► HMAC-verified settings
Order/tip ─► POST /api/webhooks/:installId ─► in-memory channel ─► SSE ─► /overlay/:overlayKey (OBS)
```

Two signatures, both Base64 and made with the app's HMAC key: embedded settings
(HMAC-SHA512) and webhook delivery (HMAC-SHA256 over the raw body). A production
build would use a database + a real broker.
