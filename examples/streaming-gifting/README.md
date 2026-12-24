# Streaming Gifting

A complete, runnable reference for Fourthwall's **gift-purchase giveaway** flow,
built as a Platform App so you can read the code end to end. While a creator is
live, a supporter buys a **gift offer**; Fourthwall starts a draw and fires
`GIFT_DRAW_STARTED`; viewers enter in chat with `!enter`; when the window closes
the app **picks the winner(s) itself** and finishes the draw with them.

The key thing this models is the integrator's half of the flow:

- **Fourthwall starts the draw.** It arrives on the `GIFT_DRAW_STARTED` webhook with
  its own `gdr_…` ID — the app **never creates a giveaway**.
- **The app picks the winners and finishes the draw.** It opens a short window (the
  config's entry time limit), gathers `!enter` from chat, picks up to one winner
  per gift at random, and calls `PUT /open-api/v1.0/gifting/draw/{id}/finish`.

> ### The swappable seam
> - **Entry collection** lives behind `POST /api/chat` + `lib/draw.ts`. Swap it for
>   Twitch chat (EventSub `channel.chat.message`), Discord, or a web form.
> - **Send your viewers' real Twitch user IDs.** The mock chat's are made up, so those
>   winners can't claim a gift. To try it all, use `/chat?user=<name>&id=<your Twitch user ID>`.
>   That's a number, not your username: the `id` that the Twitch API returns for your account.
>   Anyone who opens the mock chat can enter, so replace it before you go live.

## What's here

| Page | Purpose |
| --- | --- |
| `/` | **Embedded settings / operator cockpit** — iframed inside the Fourthwall dashboard and HMAC-verified. Set the gifting rules, flip the shop **live** (by hand in this example — see below), watch the draw, and read the winner(s) + their redeem link. No connect button: the app is installed via OAuth and managed here. |
| `/installed` | **Install fallback** — on success the callback returns the creator to the app's page in the dashboard; this page only shows install errors. |
| `/chat?user=<name>` | **Mock chat** — post as the viewer named in `?user=`; `!enter` joins the open draw. Open several tabs with different names to enter as distinct viewers. The entry seam. |

This is **embed-first**: the creator installs the app and manages it inside the
Fourthwall dashboard, the same shape as the Streaming Alerts example. In-memory
only — the tokens and the current draw (with its winners) live in memory and reset
on restart. No database, no broker.

## Setup

1. **Start a tunnel first** — Fourthwall must reach this app over the public
   internet (it delivers webhooks *and* iframes the settings page), and the app's
   redirect URI + embedded-settings URL are configured against this `<base-url>`.
   ```bash
   ngrok http 3000   # or: cloudflared tunnel --url http://localhost:3000
   ```
   > **Prefer a stable URL.** A free ngrok tunnel mints a new URL every restart.
   > Use a reserved ngrok domain (`ngrok http --url=<your>.ngrok.app 3000`) or a
   > named Cloudflare tunnel so `<base-url>` stays fixed.

2. **Register a Platform App** in Fourthwall (Settings → For developers / Platform
   Apps).
   - Grant the scopes **`giveaway_read` + `giveaway_write` + `webhook_write` + `offer_read`**.
   - In the **OAuth** tab set the redirect URI to `<base-url>/oauth`.
   - Set the app's **embedded settings URL** to `<base-url>/` and note its **HMAC
     key**.

3. **Configure `.env.local`.** Copy `.env.local.example` to `.env.local` and fill
   it in:

   | Variable | What it is |
   | --- | --- |
   | `NEXT_PUBLIC_FOURTHWALL_APP_ID` | The Platform App's public id. |
   | `NEXT_PUBLIC_BASE_URL` | Where this app runs — your tunnel URL. The embedded-settings URL, OAuth redirect, and webhook URL are all built from it. |
   | `NEXT_PUBLIC_FOURTHWALL_BASE_URL` | The Fourthwall instance — `fourthwall.com`. The API host is derived as `api.<base>`. |
   | `FOURTHWALL_APP_SECRET` | The Platform App's client secret. **Server-only** — read solely to get and renew tokens. Never prefix it with `NEXT_PUBLIC_`. |
   | `FOURTHWALL_APP_HMAC_KEY` | The Platform App's single HMAC key, from the app's settings page. **Server-only.** Used for both signatures: inbound webhook delivery (`X-Fourthwall-Hmac-Apps-SHA256`) and the embedded-settings handoff. One fixed value per app. |

4. **Run it** (from this folder, or `pnpm --filter streaming-gifting dev` from the
   repo root):

   ```bash
   pnpm install   # from the repo root, once
   pnpm dev
   ```

5. **Install the app** from your Fourthwall dashboard. The OAuth callback registers
   the webhooks and returns you **to the app's page in the dashboard**
   (`/admin/dashboard/apps/<appId>`), where the settings page (`/`) loads embedded
   and HMAC-verified. (On an install error you land on this app's `/installed` page.)

## Local preview (no dashboard)

The settings page is signed by Fourthwall, so it can't load from a raw `localhost`
(or bare tunnel) URL — it shows a notice without valid `shop_id`/`hmac`/`timestamp`.
Mint a signed one (dev only) and open it:

```bash
curl "http://localhost:3000/api/dev/settings-url?shop_id=sh_xxx"
```

The verification path is identical to production — no bypass.

## Running a giveaway

1. In the embedded settings page, set the **gifting rules** — gift-while-live,
   entry time limit (20–180s), shipping policy, giftable products — and **Save**.
   These persist through `GET`/`PUT /open-api/v1.0/gifting/config`.
2. **Go live.** The gift offer is only purchasable while the shop is live. In
   production your app must set this when the creator's stream starts
   (`PUT /open-api/v1.0/streaming/start`); this example has a **Go live** toggle in the
   cockpit instead, so you can exercise the flow without a real stream.
3. A supporter buys a **gift offer** on the storefront. Fourthwall starts a draw
   and fires `GIFT_DRAW_STARTED`; the app opens an entry window and posts the
   `NEW GIVEAWAY — !ENTER TO WIN…` announcement.
4. Open `/chat?user=alice` in another tab and post `!enter`; open more tabs with
   different `?user=` names to enter as distinct viewers. Watch the entrant count
   climb on the settings page.
5. When the window elapses (or you hit **Draw now**), the app picks up to one
   winner per gift at random and finishes the draw with them. The winner panel shows
   the winners and the **redeem link** to post in chat. It's the same for all of them.
6. Each winner opens that link, signs in with Twitch and claims their gift. This needs
   the winner's real Twitch user ID (see above).

> **Draws open from `GIFT_DRAW_STARTED`** — there's no manual "open" button. To
> exercise the full flow, make a real gift-offer purchase on the storefront while
> the shop is live.

## Webhooks

At install the app registers `GIFT_DRAW_STARTED` + `PLATFORM_APP_DISCONNECTED` pointed
at `POST /api/webhooks`. Inbound delivery is HMAC-verified (HMAC-SHA256 over the
raw body, constant-time compared against `X-Fourthwall-Hmac-Apps-SHA256`; 401 on
mismatch). `GIFT_DRAW_STARTED` opens a draw. A repeated delivery has the same draw ID
and is ignored; a redo has a new one. The disconnect event forgets the shop on uninstall.

## Notes

- **Finish the draw in time.** The entry window closes `durationSeconds` after the draw's
  `createdAt`, even if the webhook arrives late. One minute later, Fourthwall ends the
  draw with no winners. Until then, **Send again** retries a failed call with the same ones.
- **One draw at a time.** A draw that starts while another is open, or can still be sent
  again, is ignored. Fourthwall ends it without winners, so the creator has to redo it.
- **Keep gift IDs private.** Anyone who has a `gft_…` ID can open that gift's page and
  claim it, so the app never shows or logs one.
- **The Go-live toggle is a stand-in.** A real integration must start streaming through
  the API when the creator's stream starts, and end it when the stream ends. Until the
  shop is live, nobody can buy a gift.
- **One platform per shop.** Gifting has a single slot. If another integration
  (`TWITCH`/`STREAMELEMENTS`) owns it, saving the rules takes it over, or fails while the
  shop is live. This settings page turns **Save** off; in your app, ask the creator first.
- **Reference code, not production.** No persistence, no anti-fraud beyond
  per-`userId` dedupe, no automated chat posting.

## Code map

```
app/
  page.tsx                  Embedded settings page — HMAC-verify, then render Controls
  Controls.tsx              Operator cockpit (stream status, settings, draw, winners); signed calls
  installed/page.tsx        Install fallback (errors / domain-less success)
  chat/page.tsx             Mock chat (the entry seam)
  oauth/page.tsx            Install hand-off → forwards ?code to /api/oauth
  api/oauth/route.ts        Token exchange, register webhooks, store → back to dashboard
  api/dev/settings-url/route.ts  DEV ONLY: mint a signed settings URL for localhost
  api/settings/route.ts     Write the gifting config (signed)
  api/streaming/route.ts    Read/toggle the shop's live status (signed) — the Go-live affordance
  api/webhooks/route.ts     Verify HMAC; GIFT_DRAW_STARTED → open draw; disconnect → forget shop
  api/chat/route.ts         !enter → add to the open draw's entrant set
  api/draw/finish/route.ts  Close the window early, or send the same winners again (signed)
  api/events/[shopId]/route.ts  SSE draw-state stream for the cockpit
  api/state/route.ts        Cockpit bootstrap — products + gifting config + draw (signed)
lib/
  fourthwall.ts             Platform API client (tokens/shop/products/gifting/streaming/webhook)
  store.ts                  In-memory per-shop connection state + token renewal
  draw.ts                   Lifecycle: open from webhook, entry window, winner pick, finish
  channel.ts                In-memory per-shop pub/sub for SSE
  hmac.ts                   Webhook + embedded-settings HMAC (verify/sign)
  embeddedSettings.ts       getVerifiedShopId — the signed-request gate for operator routes
  useDrawStream.ts          Client hook: EventSource → current Draw
```
