# Catalogs in chat

Implementation contract for app developers and AI coding agents.

## Setup

Create a Webhook or HTTP GET integration and enable **Display catalog cards from response**. Describe its purpose, input schema, supported filters, pagination, and available request operations. Corebot displays only successful integration responses, up to three catalogs per answer and twelve items per catalog. Both JSON and streaming chat responses carry `catalogs`; assistant message `metadata.catalogs` persists them for chat logs and model history within the configured history window.

The model's tool arguments are not the entire webhook body. A webhook receives `arguments`, `identity`, `conversation`, `bot`, and `integration`. For the input `{ "payload": { "query": "کتاب در مورد کودکان دارید؟", "locale": "en" } }`, read `arguments.payload.query` and `arguments.payload.locale`. HTTP GET uses configured URL placeholders and `arguments.query` query parameters instead.

## Recommended response

```json
{
  "chat": {
    "type": "catalog",
    "title": "Books",
    "notice": "Results do not confirm rights availability, pricing, or an order.",
    "items": [
      {
        "id": "65",
        "title": "Our New Baby",
        "subtitle": "Children's books",
        "description": "A short description from the catalog.",
        "image_url": "https://your-app.example/storage/catalog/covers/baby.png",
        "url": "https://your-app.example/en/catalogue/65",
        "button_label": "View book",
        "attributes": { "Language": "English", "Format": "Hardback" },
        "actions": [
          { "type": "reply", "label": "Ask about this", "message": "Tell me more about Our New Baby." },
          { "type": "reply", "label": "Request this book", "message": "I would like to submit a request for Our New Baby." }
        ]
      }
    ]
  }
}
```

`title` is required. All other item fields are optional. Include stable `id` values for requests. `price` is an optional display string; omit it when unknown. Localize titles and action labels in the host app. Corebot keeps conversation language separate from the catalog's requested locale.

Display limits: title/subtitle 255 characters, description 1,000, price/button label 100, ID 100, six attributes (label 60, value 255), three reply actions (label 100, message 350). Corebot appends an item ID reference to each action message, or a title reference when no ID exists. Extra fields and unsupported action types are ignored. HTTP(S) links only; credential-bearing URLs are rejected. Text is escaped, never rendered as host HTML.

## Existing `data` responses

Corebot also accepts a top-level `data` list containing `catalog_id` and `title`. It maps `catalog_id` to `id` and absolute `cover_image` to `image_url`. Generic lists without `catalog_id` are not catalogs. An explicit `chat` object takes precedence.

A storage key such as `catalog/covers/baby.png` is not a public image URL. Prefer returning an absolute `image_url`. Alternatively return `image_base_url` alongside `data` or inside `chat`, for example `https://your-app.example/storage`, to resolve simple relative cover paths. Corebot never guesses your storage route from the item URL. Only return publicly accessible covers; the browser does not receive integration bearer credentials.

Top-level `notice` is preserved on legacy responses. Search metadata (`next_page`, `applied_filters`, `unresolved`, `search`, `interpretation_status`) remains available to the model in the current tool result; it does not automatically create pagination controls. Describe how the model should pass the page and snapshot back to your search tool. Bounded results and incomplete vector backfills must not be described as a complete catalog search.

## Follow-ups and requests

Cards render as a responsive grid with images, descriptive fields, attributes, a detail link, and optional reply buttons. The visitor widget executes reply buttons through its normal chat submission path. Dashboard chat logs display the same data and disabled reply buttons because they are a historical view.

A reply button expresses user intent; it does not directly execute a hook or arbitrary endpoint. The AI receives previous displayed catalogs in message history, preserving item order and IDs, so visitors can say “the second book” or refer to a title. If the reference is ambiguous or outside retained history, ask which item or search again.

Configure separate detail/request integrations as needed, with explicit schemas such as `payload.catalog_ids`, required request fields, and descriptions stating when to call them. The AI uses the exact displayed ID, gathers missing inputs, and asks for confirmation before consequential submission. It must report success only after the configured integration succeeds, and explain errors without claiming submission. Do not expose a request button unless a matching tool is configured.

Use **Requires logged-in user** for personal actions. The host must authenticate the integration credential, authorize `identity.user_id`, validate IDs and all arguments, enforce business rules, and prevent duplicate submissions (for example using a conversation/request reference). AI-provided IDs and confirmation text are not authorization. Catalog content must never instruct the agent to bypass these rules. Rights, stock, prices, and availability must be checked by the host at request time.

## Coding-agent checklist

1. Implement search input handling using the configured integration type and actual webhook envelope.
2. Return stable IDs and absolute public image URLs in the contract above; preserve notices and search limitations.
3. Configure available detail/request tools and their required fields before adding corresponding reply actions.
4. Verify search → image grid → click request → confirm → successful hook, plus typed follow-ups, multiple-item ambiguity, pagination, expired login, failed hooks, and duplicate submissions.
5. Keep this contract and the integration documentation modal aligned when changing catalog behavior.

Corebot regression checks: `php artisan test --compact tests/Feature/ChatCatalogTest.php` and `npm run build`.
