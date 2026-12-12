// n8n Code node: "Build PostHog Event" (mode: run once for all items)
// Input: Shopify orders/paid webhook items that passed the paid-or-test gate.
// Output: { posthog_url, posthog_payload } for an HTTP Request node.

// ===== EDIT HERE =====
// Your PostHog host (or your own reverse proxy in front of it) and the project API key.
// The project key is write-only and safe in a browser, but keep it in one place.
const POSTHOG_HOST = 'https://eu.i.posthog.com';
const POSTHOG_PROJECT_KEY = 'phc_YOUR_PROJECT_KEY';
const EVENT_NAME = 'store order paid';
// =====================

const toNum = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// Shopify IDs are bigger than JavaScript's safe integers, so take them from the GraphQL GID string
const idFromGid = (gid, fallback) => {
  const m = String(gid ?? '').match(/\/([^\/]+)$/);
  if (m && m[1]) return m[1];
  return fallback == null ? null : String(fallback);
};

// Deterministic UUID from a string, so Shopify retries produce the same event and PostHog dedupes it
const fnv = (str, seed) => {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(16).padStart(8, '0');
};
const deterministicUuid = key => {
  const hex = fnv(key, 0x811c9dc5) + fnv(key, 0x01000193) + fnv(key, 0xdeadbeef) + fnv(key, 0xcafebabe);
  return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-4' + hex.slice(13, 16) + '-8' + hex.slice(17, 20) + '-' + hex.slice(20, 32);
};

const out = [];
for (const item of $input.all()) {
  const j = item.json ?? {};
  const o = j.body ?? j;
  const headers = j.headers ?? {};

  const customer = o.customer ?? {};
  const email = String(o.email ?? o.contact_email ?? customer.email ?? '').trim().toLowerCase();
  const orderId = idFromGid(o.admin_graphql_api_id, o.id ?? o.order_number) ?? '';
  const customerId = idFromGid(customer.admin_graphql_api_id, customer.id);
  const distinctId = email || (customerId ? 'shopify_customer_' + customerId : 'shopify_order_' + (orderId || 'unknown'));

  const items = (Array.isArray(o.line_items) ? o.line_items : []).map(l => ({
    line_item_id: idFromGid(l.admin_graphql_api_id, l.id),
    product_id: l.product_id == null ? null : String(l.product_id),
    variant_id: l.variant_id == null ? null : String(l.variant_id),
    sku: l.sku ? String(l.sku) : null,
    title: l.title ?? l.name ?? null,
    variant_title: l.variant_title ?? null,
    quantity: toNum(l.quantity),
    price: toNum(l.price),
    line_value: toNum(l.price) * toNum(l.quantity)
  }));

  const isTest = Boolean(o.test) || String(headers['x-shopify-test'] ?? '') === 'true';
  const firstName = customer.first_name ?? null;
  const lastName = customer.last_name ?? null;

  const properties = {
    order_id: orderId,
    order_number: o.name ?? null,
    value: toNum(o.total_price),
    currency: o.currency ?? o.presentment_currency ?? null,
    financial_status: o.financial_status ?? null,
    created_at: o.created_at ?? null,
    is_test_order: isTest,
    shop_domain: headers['x-shopify-shop-domain'] ?? null,
    line_item_count: items.length,
    total_quantity: items.reduce((s, l) => s + l.quantity, 0),
    products: items.map(l => l.title).filter(Boolean),
    variant_titles: items.map(l => l.variant_title).filter(Boolean),
    skus: items.map(l => l.sku).filter(Boolean),
    line_items: items,
    $set: {
      email: email || null,
      first_name: firstName,
      last_name: lastName,
      name: [firstName, lastName].filter(Boolean).join(' ') || null
    }
  };

  out.push({ json: {
    posthog_url: POSTHOG_HOST.replace(/\/+$/, '') + '/capture/',
    posthog_payload: {
      api_key: POSTHOG_PROJECT_KEY,
      event: EVENT_NAME,
      distinct_id: distinctId,
      timestamp: o.processed_at ?? o.updated_at ?? o.created_at ?? new Date().toISOString(),
      uuid: deterministicUuid('shopify:' + EVENT_NAME + ':' + (orderId || distinctId)),
      properties
    },
    order_id: orderId,
    value: properties.value,
    is_test_order: isTest
  } });
}
return out;
