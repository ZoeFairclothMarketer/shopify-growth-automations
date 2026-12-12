# Shopify growth automations

Four small n8n workflows that sit around a Shopify merch store and do the jobs a small team would otherwise do by hand or pay an app for. Each one is a webhook plus a couple of nodes, so you can take just the one you need.

Built with Claude by [Zoe Faircloth](https://x.com/ZoeCatherineF).

| Workflow | What it does | Why it matters |
|---|---|---|
| [Order alerts to Telegram](#1-order-alerts-to-telegram) | New and paid orders post to the team chat with items, payment and the full shipping address | Whoever packs the order sees everything in one place, and a missing address field is flagged before it ships |
| [Paid orders to PostHog](#2-paid-orders-to-posthog) | Every paid order becomes a `store order paid` event with numeric revenue and line items | Real revenue next to your site analytics, without double counting on retries |
| [Newsletter popup with a discount code](#3-newsletter-popup-with-a-discount-code) | A popup on your own site creates a Shopify subscriber with marketing consent and returns a 10% code | Grows the Shopify email list from any site, not just the Shopify theme |
| [Notify me when in stock](#4-notify-me-when-in-stock) | A button on sold-out products saves the email and pings the team | A ready-made list to email the day stock lands, and a signal for what to restock |

## 1. Order alerts to Telegram

Two Shopify webhooks (`orders/create` and `orders/paid`) go into one Code node, [`n8n/order-alert.js`](n8n/order-alert.js), and then one Telegram node (parse mode HTML).

- Shows PAID or NOT PAID on new orders, so manual or crypto payments that are still pending stand out.
- Lists every shipping field and flags the required ones that are missing (name, line 1, city, postcode, country).
- Escapes customer-entered text, so a product title or address with `<` or `&` doesn't break Telegram's HTML.

## 2. Paid orders to PostHog

Webhook (`orders/paid`), then an IF gate, then [`n8n/posthog-event.js`](n8n/posthog-event.js), then an HTTP Request POST to `{{ $json.posthog_url }}` with body `{{ JSON.stringify($json.posthog_payload) }}` (retry on fail, 3 tries).

Gate condition: `{{ ['paid','partially_paid'].includes($json.body?.financial_status) || $json.headers?.['x-shopify-test'] === 'true' }}`

Gotchas it handles:

- **Shopify's "Send test notification" sends `financial_status: "voided"`.** The gate lets test deliveries through by header instead.
- **Order IDs are too big for JavaScript numbers** and get rounded. The real ID is parsed from `admin_graphql_api_id`.
- **Retries don't double count.** The event `uuid` is derived from the order ID, and PostHog dedupes on it.
- **Money is numbers, not strings**, so PostHog can sum it. Test orders carry `is_test_order: true`; filter them out of revenue insights.

## 3. Newsletter popup with a discount code

Webhook (POST, allowed origins: your site only, ignore bots), then validate the email and the consent box, then get a fresh Shopify Admin token (client credentials grant, so nothing expires), then `customerCreate` with `emailMarketingConsent: SUBSCRIBED`. If the email already belongs to a customer, look them up and set their consent instead. Return `{ ok, code, message }`.

The GraphQL bodies and a popup snippet are in [`n8n/newsletter-popup.md`](n8n/newsletter-popup.md).

## 4. Notify me when in stock

Webhook (POST), then [`n8n/notify-me.js`](n8n/notify-me.js), then IF valid email, then Data table insert into `stock_notify_requests` (email, product, product_handle, page_url, created_at), then in parallel: respond `{ ok: true }`, a Telegram alert and an email to the team.

## Security notes

- These webhooks are public URLs. For the two order workflows, add Shopify HMAC verification (`x-shopify-hmac-sha256`) before trusting the payload, or anyone who learns the URL can post fake orders.
- Keep tokens in n8n credentials, never in Code nodes. The PostHog project key is a public, write-only key, but it still belongs in one config node rather than scattered through the workflow.
