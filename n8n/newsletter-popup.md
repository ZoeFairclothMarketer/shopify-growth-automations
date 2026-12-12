# Newsletter popup

## Workflow

| # | Node | Settings |
|---|---|---|
| 1 | Webhook | POST `newsletter`, respond with a Respond to Webhook node, allowed origins: your site's domains, ignore bots on |
| 2 | Set "Normalize Input" | `email` lowercased and trimmed, `consent` boolean, `source` (default `store-popup`), `isValid` = email matches `^[^@\s]+@[^@\s]+\.[^@\s]+$` **and** consent is `true` |
| 3 | IF `isValid` | false: respond 400 `{ ok: false, message: "Please enter a valid email address and tick the consent box." }` |
| 4 | HTTP Request "Get Shopify Access Token" | POST `https://YOUR-STORE.myshopify.com/admin/oauth/access_token`, body `grant_type=client_credentials`, client ID and secret in an n8n credential |
| 5 | HTTP Request "Create Shopify Subscriber" | GraphQL below, header `X-Shopify-Access-Token: {{ $json.access_token }}`, *Never error* on |
| 6 | IF created | `!$json.errors && !!$json.data?.customerCreate?.customer?.id` |
| 7 | IF already a customer | `userErrors` contains "already been taken": look them up, then update their consent (GraphQL below). Otherwise respond 502 |
| 8 | Set + Respond | `{ ok: true, code: "WELCOME10", message: "You're on the list. Here's your 10% off code." }` |

Create the discount code in Shopify first and keep the code in one place.

The Shopify app needs the `write_customers` and `read_customers` scopes.

## GraphQL

**Create subscriber**

```graphql
mutation customerCreate($input: CustomerInput!) {
  customerCreate(input: $input) {
    customer { id email }
    userErrors { field message }
  }
}
```

```json
{
  "input": {
    "email": "{{ $('Normalize Input').item.json.email }}",
    "emailMarketingConsent": {
      "marketingState": "SUBSCRIBED",
      "marketingOptInLevel": "SINGLE_OPT_IN",
      "consentUpdatedAt": "{{ $now.toISO() }}"
    },
    "tags": ["newsletter-popup", "{{ $('Normalize Input').item.json.source }}"]
  }
}
```

**Find an existing customer**

```graphql
query($q: String!) { customers(first: 1, query: $q) { edges { node { id email } } } }
```

with `{ "q": "email:{{ $('Normalize Input').item.json.email }}" }`

**Subscribe an existing customer**

```graphql
mutation($input: CustomerEmailMarketingConsentUpdateInput!) {
  customerEmailMarketingConsentUpdate(input: $input) {
    customer { id email emailMarketingConsent { marketingState } }
    userErrors { field message }
  }
}
```

```json
{
  "input": {
    "customerId": "{{ $('Find Existing Customer').item.json.data.customers.edges[0].node.id }}",
    "emailMarketingConsent": {
      "marketingState": "SUBSCRIBED",
      "marketingOptInLevel": "SINGLE_OPT_IN",
      "consentUpdatedAt": "{{ $now.toISO() }}"
    }
  }
}
```

Building the JSON body with `{{ }}` inside a string works for emails, but if you accept free text (names, notes) build the body in a Code node with `JSON.stringify` instead, so quotes can't break it.

## Popup snippet

```html
<form id="nl">
  <input type="email" name="email" required placeholder="you@email.com">
  <label><input type="checkbox" name="consent" required> Email me drops and events</label>
  <button>Get 10% off</button>
  <p id="nl-msg"></p>
</form>
<script>
document.getElementById('nl').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = ev.target;
  const res = await fetch('https://YOUR-N8N-HOST/webhook/newsletter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: f.email.value, consent: f.consent.checked, source: 'site-popup' })
  });
  const data = await res.json();
  document.getElementById('nl-msg').textContent = data.ok ? data.message + ' ' + data.code : data.message;
});
</script>
```
