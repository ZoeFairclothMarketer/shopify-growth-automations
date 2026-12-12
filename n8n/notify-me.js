// n8n Code node: "Clean Request" (mode: run once for all items)
// Input: POST from a "Notify me when in stock" button: { email, product, handle, page }.
// Output: one cleaned item. An IF on `ok` follows; the *_html fields are safe for Telegram HTML.

const wh = $input.first().json;
let body = (wh && wh.body) ? wh.body : {};
if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }

const email = String(body.email || '').trim().toLowerCase().slice(0, 120);
const product = String(body.product || 'Unknown product').trim().slice(0, 120);
const handle = String(body.handle || '').trim().slice(0, 80);
const pageUrl = String(body.page || '').trim().slice(0, 300);
const ok = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

return [{ json: {
  ok,
  email,
  product,
  handle,
  page_url: pageUrl,
  created_at: new Date().toISOString(),
  email_html: esc(email),
  product_html: esc(product)
} }];

// Button on the product page (example):
//
// fetch('https://YOUR-N8N-HOST/webhook/store/notify-me', {
//   method: 'POST',
//   headers: { 'Content-Type': 'application/json' },
//   body: JSON.stringify({ email, product: 'Product title', handle: 'product-handle', page: location.href })
// });
