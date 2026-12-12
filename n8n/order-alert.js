// n8n Code node: "Build Order Message" (mode: run once for each item)
// Input: a Shopify orders/create or orders/paid webhook (both can feed this one node).
// Output: { message } for a Telegram node with parse mode HTML.
// Set the trigger node names below to match yours.

const PAID_TRIGGER = 'Shopify Order Paid Webhook';

const j = $json;
const o = j.body ?? j;
const isPaidEvent = $prevNode.name === PAID_TRIGGER;

const v = x => String(x ?? '').trim();
const e = x => v(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const total = e(o.total_price ?? '?') + ' ' + e(o.currency ?? '');
const customer = e([o.customer?.first_name, o.customer?.last_name].map(v).filter(Boolean).join(' ')) || 'Guest checkout';
const email = e(o.email ?? o.contact_email ?? 'no email');
const payment = e((o.payment_gateway_names ?? []).join(', ') || o.gateway || 'unknown');
const status = v(o.financial_status) || 'unknown';

function shippingBlock() {
  const a = o.shipping_address;
  if (!a || !Object.values(a).some(x => v(x))) return '🚚 <b>Shipping address:</b> ⚠️ NO SHIPPING ADDRESS';

  const name = [a.first_name, a.last_name].map(v).filter(Boolean).join(' ') || v(a.name);
  const region = [v(a.province), v(a.province_code) && v(a.province_code) !== v(a.province) ? '(' + v(a.province_code) + ')' : '']
    .filter(Boolean).join(' ') || '-';
  const country = [v(a.country), v(a.country_code) && v(a.country_code) !== v(a.country) ? '(' + v(a.country_code) + ')' : '']
    .filter(Boolean).join(' ') || '-';
  const phone = v(a.phone) || v(o.phone);

  const missing = [
    ['recipient name', name],
    ['address line 1', v(a.address1)],
    ['city', v(a.city)],
    ['postal code', v(a.zip)],
    ['country', v(a.country) || v(a.country_code)]
  ].filter(x => !x[1]).map(x => x[0]);

  return [
    '🚚 <b>Shipping address (full):</b>',
    '👤 <b>Recipient:</b> ' + (e(name) || '⚠️ MISSING'),
    '🏢 <b>Company:</b> ' + (e(a.company) || '-'),
    '📍 <b>Address line 1:</b> ' + (e(a.address1) || '⚠️ MISSING'),
    '📍 <b>Address line 2:</b> ' + (e(a.address2) || '-'),
    '🏙 <b>City:</b> ' + (e(a.city) || '⚠️ MISSING'),
    '🗺 <b>State/Province:</b> ' + e(region),
    '📮 <b>Postal code:</b> ' + (e(a.zip) || '⚠️ MISSING'),
    '🌍 <b>Country:</b> ' + e(country),
    '☎️ <b>Phone:</b> ' + (e(phone) || '-'),
    missing.length ? '⚠️ <b>Missing required:</b> ' + missing.join(', ') : '✅ <b>Required address fields present</b>'
  ].join('\n');
}

let message;
if (isPaidEvent) {
  message = [
    '💸 <b>Order ' + e(o.name) + ' PAID</b>: <b>' + total + '</b>',
    '',
    '👤 ' + customer + ' (✉️ ' + email + ')',
    '💳 ' + payment + ' (' + e(status) + ')',
    '',
    shippingBlock()
  ].join('\n');
} else {
  const items = (o.line_items ?? [])
    .map(i => '• ' + i.quantity + ' × ' + e(i.title) + ': ' + e(i.price))
    .join('\n');
  message = [
    '🛒 <b>New order ' + e(o.name) + '</b>: <b>' + total + '</b>',
    status === 'paid' ? '✅ <b>PAID</b>' : '❌ <b>NOT PAID</b> (' + e(status) + ')',
    '',
    '👤 <b>Customer:</b> ' + customer,
    '✉️ ' + email,
    '',
    '📦 <b>Items:</b>',
    items,
    '',
    shippingBlock(),
    '',
    '💳 <b>Payment:</b> ' + payment
  ].join('\n');
}

return { json: { message } };
