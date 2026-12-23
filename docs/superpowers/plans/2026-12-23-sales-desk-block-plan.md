# Alkamy Order Editor — Staff Sales Desk Block Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the dynamic **`alkamy/order-editor-desk`** Gutenberg block (`apiVersion: 3`) in `danielk-am/inline-order-editor-pro` (v1.6.0) so logged-in staff (`edit_shop_orders`) can create and edit **Pending payment** WooCommerce orders on any frontend page and share ready-to-paste WhatsApp summaries + native WooCommerce `order-pay` links.

**Architecture:** A server-rendered dynamic block (`build/blocks/order-editor-desk/`) enforces `edit_shop_orders` and `nocache_headers()`, hydrating a standalone frontend React app (`view.js`) backed by a new `alkamy-order-editor/v1` REST API (`IOEFWP_Sales_Desk_Rest`) that delegates all order/tax/discount/terms math to `IOEFW_Orders`, `IOEFWP_Discount`, and `IOEFW_Terms`. The block lives strictly under `includes/` + `blocks/order-editor-desk/` (zero coupling to `modules/invoicing/`), and hooks `woocommerce_pay_order_before_submit` so customers see Order Terms on native `order-pay`.

**Tech Stack:** PHP 7.4+, WordPress 6.8+ (`apiVersion: 3`), WooCommerce 10.0+ (HPOS on/off), React / TypeScript, `@wordpress/scripts`, `@wordpress/blocks`, `@wordpress/block-editor`, `@wordpress/components`, `@wordpress/api-fetch`, `@wordpress/element`, `@wordpress/i18n`, Vitest.

**Spec:** [sales-desk-block-design.md](file:///Users/danielkam/.gemini/antigravity/brain/2945fa77-a36d-46ab-871c-7a045fcd1a0a/sales-desk-block-design.md)

---

## Global Constraints

- **Platform floor:** PHP 7.4+ (no PHP 8.x syntax), WordPress 6.8+ (`apiVersion: 3` for WP 6.9+/7.0 iframe editor), WooCommerce 10.0+ (HPOS enabled and disabled).
- **Tier 3 boundary:** Keep WooCommerce's native `order-pay` authentication and email-verification gates untouched; do NOT modify `woocommerce_valid_order_statuses_for_payment`, `Alkamy_Admin` payment/OAuth handlers, `Alkamy_Local_Pdf`, or `Alkamy_Invoice_Delivery`.
- **Staff gating & cache safety:** `render.php` enforces `is_user_logged_in()` + `current_user_can( 'edit_shop_orders' )` and calls `nocache_headers()` on frontend; zero order/customer data rendered to unauthorised visitors. Every `alkamy-order-editor/v1` REST route checks `current_user_can( 'edit_shop_orders' )`, per-order `edit_shop_order`, and sets `Cache-Control: no-store`.
- **Domain delegation & optimistic locking:** All line/delivery/discount/terms mutations delegate to `IOEFW_Orders`, `IOEFWP_Discount`, and `IOEFW_Terms`, enforcing `IOEFW_Orders::items_hash()` (`409 Conflict` with fresh state on stale hash) and forwarding effective tax address (`$tax_args`).
- **Guest `order-pay` frictionless default:** Picking an existing customer prefills billing fields with `customer_id = 0` by default unless `linkCustomer` is explicitly checked; billing → shipping mirrors by default (`shippingSameAsBilling = true`); Pay Link / WhatsApp / Email handoff requires `status === 'pending'`, `items.length >= 1`, and a valid billing email.
- **No blank \$0 orders & Sales Desk scope:** Page opens on an empty ready state; `GET /orders` lists only `pending` orders with `created_via = 'alkamy-sales-desk'`; `DELETE /orders/{id}` trashes only unpaid `alkamy-sales-desk` pending orders with zero payments/refunds.
- **Bundle isolation & Marketplace boundary:** Block builds to `build/blocks/order-editor-desk/` separately from `build/index.js` (zero admin/frontend cross-loading); `/blocks` excluded from `.distignore` (only compiled `build/blocks/order-editor-desk/` ships); zero affiliate/Direct-only copy; zero dependency on `modules/invoicing/` (PDF link shown only if `Alkamy_Admin` & `Alkamy_Local_Pdf::available()`).
- **Release hygiene:** `Issue -> PR` on `danielk-am/inline-order-editor-pro`; SemVer `1.6.0` aligned across `inline-order-editor-pro.php`, `IOEFWP_VERSION`, `readme.txt`, `changelog.txt`, `package.json`.

## Review Focus

1. **Unauthenticated / non-staff access leakage:** Logged-out or `customer`-role visitors hitting `render.php` or any `alkamy-order-editor/v1/*` route must never receive boot JSON, order IDs, customer data, or product search results (`403` on REST; login/permission gate + `nocache_headers()` on `render.php`) -> pinned in Task 2 (`tests/sales-desk-block.php`) and Task 3 (`tests/sales-desk-rest.php`).
2. **Concurrent edit collision (`409 Conflict`):** Mutating an item, adding a custom line/delivery, or applying a discount with a stale `items_hash` must return HTTP `409` with fresh `OrderDeskState` instead of overwriting lines -> pinned in Task 3 (`tests/sales-desk-rest.php`).
3. **`order-pay` Order Terms key validation:** Rendering terms on `woocommerce_pay_order_before_submit` with a missing or wrong `?key=` must output nothing (never leaking another order's terms) -> pinned in Task 2 (`tests/sales-desk-block.php`).
4. **`DELETE /orders/{id}` scope guard:** Attempting to discard a `processing`/`completed`/`on-hold` order, a refunded/paid order, or a storefront checkout order (`created_via !== 'alkamy-sales-desk'`) must fail with HTTP `400` without trashing the order -> pinned in Task 3 (`tests/sales-desk-rest.php`).
5. **Local & malformed phone normalisation for `wa.me`:** Local numbers (`9123 4567` with SG `65`, `07912 345678` with GB `44`), explicit international numbers (`+65 9123-4567`, `006591234567`), and blank/short numbers must normalise or safely disable `Open in WhatsApp` without breaking `Copy WhatsApp Message` -> pinned in Task 4 (`deskHelpers.test.ts`).

---

## File Structure

- **Create:**
  - `includes/class-ioefwp-sales-desk.php` — Block registration (`alkamy/order-editor-desk`), boot payload builder, country calling-code resolver, and `woocommerce_pay_order_before_submit` Order Terms renderer.
  - `includes/class-ioefwp-sales-desk-rest.php` — `IOEFWP_Sales_Desk_Rest` implementing all 11 `alkamy-order-editor/v1` routes with `Cache-Control: no-store` and `items_hash` `409` guards.
  - `blocks/order-editor-desk/src/block.json` — `apiVersion: 3` block metadata (`editorScript`, `editorStyle`, `style`, `viewScript`, `render`).
  - `blocks/order-editor-desk/src/render.php` — Server gate (`nocache_headers()`, login & `edit_shop_orders` checks) + `data-alkamy-desk-boot` mount element.
  - `blocks/order-editor-desk/src/types.ts` — Strict TypeScript interfaces for boot payload, `OrderDeskState`, items, customer/shipping, and REST payloads.
  - `blocks/order-editor-desk/src/utils/deskHelpers.ts` — Pure helpers: `countryToCallingCode`, `normaliseWhatsAppPhone`, `formatWhatsAppMessage`, `buildWhatsAppUrl`, `canSharePayLink`.
  - `blocks/order-editor-desk/src/__tests__/deskHelpers.test.ts` — Vitest unit tests for `deskHelpers.ts`.
  - `blocks/order-editor-desk/src/index.tsx`, `edit.tsx`, `editor.scss` — Block registration (`save: () => null`), `useBlockProps()`, InspectorControls, and editor preview card.
  - `blocks/order-editor-desk/src/view.tsx`, `style.scss`, `components/CustomerPanel.tsx`, `components/ItemsPanel.tsx`, `components/SharePayPanel.tsx` — Interactive frontend Sales Desk React app and theme-safe responsive styles.
  - `tests/sales-desk-block.php` — Standalone CLI tests for `render.php` gating, boot payload, and `order-pay` terms rendering.
  - `tests/sales-desk-rest.php` — Standalone CLI tests for all `alkamy-order-editor/v1` REST endpoints, `403`/`409`/`400` guards, and `Cache-Control: no-store`.
- **Modify:**
  - `package.json`, `package-lock.json`, `tsconfig.json`, `.distignore` — Add `@wordpress/blocks`, `@wordpress/block-editor`; split `build:invoicing` & `build:block`; include `blocks/*/src/**/*` in TypeScript; exclude `/blocks` source from ZIPs.
  - `inline-order-editor-pro.php`, `includes/class-ioefwp-plugin.php` — Require and initialise `IOEFWP_Sales_Desk` and `IOEFWP_Sales_Desk_Rest` on `ioefw_loaded`.
  - `bin/ci-regressions.sh` — Add `sales-desk-block` and `sales-desk-rest`.
  - `readme.txt`, `changelog.txt`, `build/*` — Version bump to `1.6.0` and compiled block + admin assets.

---

### Task 1: GitHub Issue, Feature Branch & Block Build Pipeline

**Files:**
- Modify: `package.json`, `tsconfig.json`, `.distignore`
- Copy (for repo traceability): `docs/superpowers/specs/2026-12-23-sales-desk-block-design.md`, `docs/superpowers/plans/2026-12-23-sales-desk-block-plan.md`

**Interfaces:**
- Produces: GitHub Issue `#<n>`, branch `feat/sales-desk-block` off `main`, `npm run build:invoicing` (unchanged `build/index.*`), `npm run build:block` (compiles `blocks/order-editor-desk/src` -> `build/blocks/order-editor-desk/` with `--webpack-copy-php`), `npm run build` running both, `/blocks` excluded in `.distignore`.

- [ ] **Step 1: Open GitHub Issue (`Issue -> PR`) and create feature branch**

Run:
```bash
gh issue create --repo danielk-am/inline-order-editor-pro \
  --title "Add Staff Sales Desk Gutenberg block (alkamy/order-editor-desk) for phone & WhatsApp quotes (v1.6.0)" \
  --body "Add a dynamic apiVersion 3 Gutenberg block (alkamy/order-editor-desk) gated to edit_shop_orders, backed by alkamy-order-editor/v1 REST endpoints delegating to IOEFW_Orders, IOEFWP_Discount, and IOEFW_Terms, with one-click WhatsApp summary copy and native WooCommerce order-pay handoff."
cd /Users/danielkam/Documents/inline-order-editor-pro && git checkout main && git pull origin main && git checkout -b feat/sales-desk-block
```
Expected: Issue URL returned and clean branch `feat/sales-desk-block` off `main`.

- [ ] **Step 2: Add block dependencies, multi-target build scripts, `tsconfig.json` include, and `.distignore` entry**

- In `package.json`:
  - Add `@wordpress/block-editor` (`^14.0.0` or compatible with `@wordpress/scripts@38.0.1`) and `@wordpress/blocks` (`^14.0.0` or compatible) under `dependencies`.
  - Update `scripts`:
    - `"build:invoicing": "wp-scripts build assets/src/index.tsx --output-path=build"`
    - `"build:block": "wp-scripts build --webpack-src-dir=blocks/order-editor-desk/src --output-path=build/blocks/order-editor-desk --webpack-copy-php"`
    - `"build": "npm run build:invoicing && npm run build:block"`
- In `tsconfig.json`: include `[ "assets/src/**/*", "blocks/*/src/**/*" ]`.
- In `.distignore`: add `/blocks` (so source TS/SCSS in `blocks/` never ships in ZIPs while compiled `build/blocks/order-editor-desk/` does).
- Run `npm install && npm test && npm run typecheck && npm run build:invoicing && bash bin/ci-regressions.sh`.
Expected: All installs and baseline checks pass with 0 errors.

- [ ] **Step 3: Copy spec & plan into `docs/superpowers/` and commit**

```bash
cp /Users/danielkam/.gemini/antigravity/brain/2945fa77-a36d-46ab-871c-7a045fcd1a0a/sales-desk-block-design.md docs/superpowers/specs/2026-12-23-sales-desk-block-design.md
cp /Users/danielkam/.gemini/antigravity/brain/2945fa77-a36d-46ab-871c-7a045fcd1a0a/sales-desk-block-plan.md docs/superpowers/plans/2026-12-23-sales-desk-block-plan.md
git add package.json package-lock.json tsconfig.json .distignore docs/superpowers/
git commit -m "chore(sales-desk): configure block build pipeline and add v1.6.0 design docs (Refs #<n>)"
```

---

### Task 2: Block Registration, Server Gate (`render.php`), Cache Headers & `order-pay` Terms (`IOEFWP_Sales_Desk`)

**Files:**
- Create: `includes/class-ioefwp-sales-desk.php`
- Create: `blocks/order-editor-desk/src/block.json`
- Create: `blocks/order-editor-desk/src/render.php`
- Modify: `inline-order-editor-pro.php`, `includes/class-ioefwp-plugin.php`
- Create: `tests/sales-desk-block.php`
- Modify: `bin/ci-regressions.sh`

**Interfaces:**
- Consumes: `IOEFW_Orders::can_edit()`, `IOEFW_Terms::default_terms()`, `IOEFW_Terms::get()`, `IOEFW_Terms::heading()`, `IOEFW_Terms::html()`, `IOEFWP_Saved_Terms::get_all()`.
- Produces (PHP):
  - `IOEFWP_Sales_Desk::init()` — hooks `init` (registers block metadata from `build/blocks/order-editor-desk`) and `woocommerce_pay_order_before_submit` (`render_order_pay_terms`).
  - `IOEFWP_Sales_Desk::boot_payload( array $attributes ): array` — builds sanitised frontend boot payload (`restUrl`, `nonce`, `blockConfig`, `currency`, `taxEnabled`, `taxClasses`, `defaultCountry`, `defaultCountryCode`, `countries`, `defaultTerms`, `savedTerms`, `invoicingAvailable`, `invoicingBaseUrl`, `initialOrderId`).
  - `IOEFWP_Sales_Desk::calling_code_for_country( string $country ): string` — PHP 7.4 calling-code lookup matching frontend `countryToCallingCode()`.
  - `IOEFWP_Sales_Desk::render_order_pay_terms()` — verifies `order-pay` order ID + `hash_equals( $order->get_order_key(), $key )` before printing `IOEFW_Terms::html( $terms )`.
  - `blocks/order-editor-desk/src/block.json` (`apiVersion: 3`, `name: "alkamy/order-editor-desk"`, attributes `heading`, `whatsappTemplate`, `defaultCountryCode`, `showDiscounts`, `showTerms`, `showDelivery`).
  - `blocks/order-editor-desk/src/render.php` — calls `nocache_headers()`, enforces `is_user_logged_in()` and `current_user_can( 'edit_shop_orders' )`, outputs `data-alkamy-desk-boot` only for authorised staff.

- [ ] **Step 1: Write failing CLI test `tests/sales-desk-block.php`**

Stub minimal WP/WC functions and assert:
1. Logged-out render of `render.php` calls `nocache_headers()`, outputs login link (`wp_login_url`), and outputs ZERO `data-alkamy-desk-boot`, `restUrl`, `savedTerms`, or order IDs.
2. Logged-in user without `edit_shop_orders` gets plain permission notice and ZERO `data-alkamy-desk-boot` or order data.
3. Authorised staff (`edit_shop_orders`) gets `data-alkamy-desk-boot` JSON with exact keys (`restUrl`, `nonce`, `blockConfig`, `currency`, `defaultCountryCode`, `savedTerms`, `invoicingAvailable`, `initialOrderId`) and `nocache_headers()` called.
4. `IOEFWP_Sales_Desk::render_order_pay_terms()`:
   - Outputs nothing when `$_GET['key']` is missing or mismatched (`! hash_equals`).
   - Outputs nothing when `ioefw_terms_on_order_page` is `'no'`.
   - Outputs escaped heading + `IOEFW_Terms::html( $terms )` when `order_key` matches and terms are non-empty.
5. `blocks/order-editor-desk/src/block.json` decodes as valid JSON with `apiVersion === 3`, `name === 'alkamy/order-editor-desk'`, `render === 'file:./render.php'`, `viewScript === 'file:./view.js'`.

- [ ] **Step 2: Run test to verify RED**

Run: `php tests/sales-desk-block.php`
Expected: FAIL (`class-ioefwp-sales-desk.php` / `render.php` not found).

- [ ] **Step 3: Implement `IOEFWP_Sales_Desk`, `block.json`, `render.php`, and wire into bootstrap**

- Write `includes/class-ioefwp-sales-desk.php` (PHP 7.4 compatible; all `$_GET` reads cleanly sanitised via `sanitize_text_field( wp_unslash( ... ) )` / `absint()` to pass WordPress Plugin Check with 0 warnings!).
- Write `blocks/order-editor-desk/src/block.json` (`apiVersion: 3`) and `blocks/order-editor-desk/src/render.php` (strict escaping with `get_block_wrapper_attributes()`).
- Require `includes/class-ioefwp-sales-desk.php` in `inline-order-editor-pro.php` and call `IOEFWP_Sales_Desk::init()` inside `IOEFWP_Plugin::init()`.
- Add `sales-desk-block` to `bin/ci-regressions.sh`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `php -l includes/class-ioefwp-sales-desk.php blocks/order-editor-desk/src/render.php && php tests/sales-desk-block.php && bash bin/ci-regressions.sh`
Expected: PASS on all new and existing regression tests.

- [ ] **Step 5: Commit**

```bash
git add includes/class-ioefwp-sales-desk.php blocks/order-editor-desk/src/block.json \
  blocks/order-editor-desk/src/render.php inline-order-editor-pro.php \
  includes/class-ioefwp-plugin.php tests/sales-desk-block.php bin/ci-regressions.sh
git commit -m "feat(sales-desk): register alkamy/order-editor-desk block with server auth gate and order-pay terms (Refs #<n>)"
```

---

### Task 3: Namespaced REST API (`alkamy-order-editor/v1`)

**Files:**
- Create: `includes/class-ioefwp-sales-desk-rest.php`
- Modify: `inline-order-editor-pro.php`, `includes/class-ioefwp-plugin.php`
- Create: `tests/sales-desk-rest.php`
- Modify: `bin/ci-regressions.sh`

**Interfaces:**
- Consumes: `IOEFW_Orders` (`can_edit`, `items_hash`, `get_state`, `add_custom_item`, `add_delivery`, `update_item`, `settle`, `amounts_include_tax`, `plain_price`), `IOEFWP_Discount::add()`, `IOEFW_Terms` (`default_terms`, `get`, `set`).
- Produces (`alkamy-order-editor/v1`, permission `current_user_can( 'edit_shop_orders' )`, response header `Cache-Control: no-store`):
  - `GET /orders` — up to 10 recent `pending` orders with `created_via = 'alkamy-sales-desk'`.
  - `POST /orders` — creates new `pending` order (`created_via = 'alkamy-sales-desk'`, default terms prefilled), returns `201` `OrderDeskState`.
  - `GET /orders/(?P<id>\d+)` — returns `200` `OrderDeskState` (`id`, `number`, `status`, `payable`, `editable`, `lockedReason`, `createdVia`, `hash`, `customer`, `shipping`, `shippingSameAsBilling`, `items`, `totals`, `terms`, `payUrl`, `adminEditUrl`, `invoicingUrl`).
  - `DELETE /orders/(?P<id>\d+)` — trashes an unpaid `pending` order with `created_via === 'alkamy-sales-desk'` and 0 payments/refunds; rejects others with `400`.
  - `POST /orders/(?P<id>\d+)/customer` — updates optional `linkCustomer` (`customer_id = 0` unless `linkCustomer === true`), billing fields, `shippingSameAsBilling` (mirrors billing → shipping when true), optional shipping fields; calls `IOEFW_Orders::settle()` with effective tax address; returns `OrderDeskState`.
  - `POST /orders/(?P<id>\d+)/items` — `kind: 'product' | 'custom' | 'delivery'`; enforces `hash` (`409` with fresh `OrderDeskState` if stale), rejects variable parent containers on `product`, passes effective tax address; returns `OrderDeskState`.
  - `PATCH /orders/(?P<id>\d+)/items/(?P<item_id>\d+)` & `DELETE /orders/(?P<id>\d+)/items/(?P<item_id>\d+)` — enforces `hash` (`409` if stale), delegates to `IOEFW_Orders::update_item()` or `$order->remove_item( $item_id )` + `IOEFW_Orders::settle()`.
  - `POST /orders/(?P<id>\d+)/discount` — enforces `hash` (`409` if stale), delegates to `IOEFWP_Discount::add()` with effective tax address.
  - `POST /orders/(?P<id>\d+)/terms` — delegates to `IOEFW_Terms::set()`.
  - `POST /orders/(?P<id>\d+)/send-invoice` — rejects `400` if order not `pending`, has 0 items, or invalid/blank billing email; triggers `WC_Email_Customer_Invoice` + order note.
  - `GET /products/search` (`term`, min 2 chars, limit 8, skips `variable` parent containers) & `GET /customers/search` (`term`, min 2 chars, limit 8, minimal billing fields only).

- [ ] **Step 1: Write failing CLI test `tests/sales-desk-rest.php`**

Stub minimal WP/WC REST and order/product/customer doubles asserting:
1. `IOEFWP_Sales_Desk_Rest::can_edit_orders()` returns `false` without `edit_shop_orders`, `true` with it.
2. Every REST response includes `Cache-Control: no-store`.
3. `POST /orders` creates a `pending` order with `created_via = 'alkamy-sales-desk'` and default terms; `GET /orders` excludes non-sales-desk and non-pending orders.
4. `GET /orders/{id}` sets `payable: false` on an `on-hold` order and `payable: true` on `pending`; rejects `403` when `edit_shop_order` fails.
5. `POST /orders/{id}/customer`:
   - Leaves `customer_id === 0` when `linkCustomer` is omitted/`false` even if `customerId` is passed; sets `customer_id` only when `linkCustomer === true`.
   - Mirrors billing → shipping when `shippingSameAsBilling === true` and preserves separate shipping when `false`.
6. `POST /orders/{id}/items`, `PATCH /items/{item_id}`, `DELETE /items/{item_id}`, `POST /discount`:
   - Return `409 Conflict` with fresh `order` state when `hash` is stale.
   - Reject `variable` parent product ID on `kind: 'product'` with `400`.
   - Succeed (`200`) with valid `hash` for product, custom item, delivery, inline update, removal, and discount.
7. `POST /orders/{id}/send-invoice` returns `400` on blank/invalid billing email or 0 items; triggers `WC_Email_Customer_Invoice` and returns `200` on valid pending order.
8. `DELETE /orders/{id}` rejects (`400`) non-sales-desk orders, `on-hold`/`completed` orders, and paid/refunded orders; trashes unpaid `alkamy-sales-desk` pending orders (`200`).
9. `GET /products/search` and `GET /customers/search` cap at 8, skip variable parents, and omit sensitive user fields (`user_pass`, etc.).

- [ ] **Step 2: Run test to verify RED**

Run: `php tests/sales-desk-rest.php`
Expected: FAIL (`class-ioefwp-sales-desk-rest.php` not found).

- [ ] **Step 3: Implement `includes/class-ioefwp-sales-desk-rest.php` and register in bootstrap**

- Implement `IOEFWP_Sales_Desk_Rest` (PHP 7.4 compatible; wrap every response via a helper `respond( $data, $status = 200 )` that attaches `Cache-Control: no-store`).
- Require in `inline-order-editor-pro.php`, call `IOEFWP_Sales_Desk_Rest::init()` in `IOEFWP_Plugin::init()`, and add `sales-desk-rest` to `bin/ci-regressions.sh`.

- [ ] **Step 4: Run tests to verify GREEN**

Run: `php -l includes/class-ioefwp-sales-desk-rest.php && php tests/sales-desk-rest.php && bash bin/ci-regressions.sh`
Expected: PASS on all new and existing regression tests.

- [ ] **Step 5: Commit**

```bash
git add includes/class-ioefwp-sales-desk-rest.php inline-order-editor-pro.php \
  includes/class-ioefwp-plugin.php tests/sales-desk-rest.php bin/ci-regressions.sh
git commit -m "feat(sales-desk): implement alkamy-order-editor/v1 REST API with optimistic locking and no-store headers (Refs #<n>)"
```

---

### Task 4: Pure Frontend Helpers (`deskHelpers.ts`) & Vitest Suite

**Files:**
- Create: `blocks/order-editor-desk/src/types.ts`
- Create: `blocks/order-editor-desk/src/utils/deskHelpers.ts`
- Create: `blocks/order-editor-desk/src/__tests__/deskHelpers.test.ts`

**Interfaces:**
- Consumes: Boot payload contract from Task 2 and `OrderDeskState` contract from Task 3.
- Produces (TypeScript, Node-pure for Vitest):
  - `types.ts`: `SalesDeskBootPayload`, `SalesDeskBlockConfig`, `OrderDeskState`, `OrderDeskLineItem`, `OrderDeskAddress`, `RecentOrderSummary`, `ProductSearchHit`, `CustomerSearchHit`.
  - `deskHelpers.ts`:
    - `countryToCallingCode( country: string ): string`
    - `normaliseWhatsAppPhone( rawPhone: string, fallbackCallingCode: string ): string | null`
    - `formatWhatsAppMessage( template: string, order: OrderDeskState ): string`
    - `buildWhatsAppUrl( phoneDigits: string | null, message: string ): string | null`
    - `canSharePayLink( order: OrderDeskState | null ): { ready: boolean; missing: Array< 'order' | 'status' | 'items' | 'email' > }`

- [ ] **Step 1: Write failing Vitest tests in `blocks/order-editor-desk/src/__tests__/deskHelpers.test.ts`**

Write tests verifying:
1. `countryToCallingCode`: `'SG'` -> `'65'`, `'GB'` -> `'44'`, `'US'` -> `'1'`, lowercase `'sg'` -> `'65'`, unknown `'ZZ'` -> `''`.
2. `normaliseWhatsAppPhone`:
   - Explicit `+65 9123-4567` -> `'6591234567'`; `0065 9123 4567` -> `'6591234567'`.
   - Local SG `9123 4567` with fallback `'65'` -> `'6591234567'`.
   - Local UK `07912 345678` with fallback `'44'` -> `'447912345678'` (trunk `0` stripped).
   - Blank / `'1234'` (< 8 digits) / local number with empty fallback -> `null`.
3. `formatWhatsAppMessage`: interpolates `{customer_name}`, `{order_number}`, `{items}` (bulleted lines with qty & amount), `{total}`, `{pay_url}`, falling back gracefully to `'there'` when customer name is blank.
4. `buildWhatsAppUrl`: returns `https://wa.me/6591234567?text=...` when digits valid, `null` when digits `null`.
5. `canSharePayLink`: returns `ready: false` with `'status'` on `on-hold`, `'items'` on 0 lines, `'email'` on blank/invalid billing email; returns `ready: true, missing: []` on valid `pending` order with ≥ 1 line and valid email.

- [ ] **Step 2: Run Vitest to verify RED**

Run: `npm test`
Expected: FAIL (`deskHelpers` module not found).

- [ ] **Step 3: Implement `types.ts` and `deskHelpers.ts`**

Write strict TypeScript interfaces matching Task 2 & Task 3 PHP payloads verbatim, and implement all 5 pure helper functions.

- [ ] **Step 4: Run Vitest and typecheck to verify GREEN**

Run: `npm test && npm run typecheck`
Expected: All existing Invoicing tests + new `deskHelpers` tests PASS; `tsc --noEmit` exits 0.

- [ ] **Step 5: Commit**

```bash
git add blocks/order-editor-desk/src/types.ts \
  blocks/order-editor-desk/src/utils/deskHelpers.ts \
  blocks/order-editor-desk/src/__tests__/deskHelpers.test.ts
git commit -m "feat(sales-desk): add Sales Desk TypeScript contracts, WhatsApp helpers, and unit tests (Refs #<n>)"
```

---

### Task 5: Block Editor Registration & Preview (`index.tsx`, `edit.tsx`, `editor.scss`)

**Files:**
- Create: `blocks/order-editor-desk/src/index.tsx`
- Create: `blocks/order-editor-desk/src/edit.tsx`
- Create: `blocks/order-editor-desk/src/editor.scss`

**Interfaces:**
- Consumes: `blocks/order-editor-desk/src/block.json` (`apiVersion: 3`, attributes `heading`, `whatsappTemplate`, `defaultCountryCode`, `showDiscounts`, `showTerms`, `showDelivery`).
- Produces: Compiled Block Editor script (`build/blocks/order-editor-desk/index.js`) with `save: () => null`, `useBlockProps()`, and InspectorControls.

- [ ] **Step 1: Implement `index.tsx`, `edit.tsx`, and `editor.scss`**

- `index.tsx`: register block from `block.json` with `edit: Edit`, `save: () => null`.
- `edit.tsx`:
  - Uses `useBlockProps()` cleanly for WP 6.9+/7.0 iframe compatibility.
  - `InspectorControls` with two `PanelBody` panels:
    - *Sales Desk settings*: `TextControl` (`heading`), `TextControl` (`defaultCountryCode` with helper text noting blank uses WooCommerce store base country), `ToggleControl` (`showDiscounts`, `showDelivery`, `showTerms`).
    - *WhatsApp message*: `TextareaControl` (`whatsappTemplate`) listing supported tokens `{customer_name}`, `{order_number}`, `{items}`, `{total}`, `{pay_url}`.
  - Canvas preview: clean static wireframe card displaying the live `heading`, a clear badge (`Staff only · Requires edit_shop_orders`), and toggle-aware placeholder regions (Customer, Inline Items, Summary & WhatsApp Pay Link).
- `editor.scss`: lightweight styles scoped to `.alkamy-desk-editor-preview`.

- [ ] **Step 2: Verify typecheck and block build**

Create a minimal temporary stub `blocks/order-editor-desk/src/view.tsx` (or check after Task 6) — wait: so Task 5 builds cleanly on its own, include a minimal typed mount entry in `blocks/order-editor-desk/src/view.tsx` + `style.scss` that mounts cleanly and gets expanded in Task 6!
Run: `npm run typecheck && npm run build:block`
Expected: `build/blocks/order-editor-desk/block.json`, `render.php`, `index.js`, `index.asset.php`, `index.css`, `view.js`, `view.asset.php` compile cleanly with `wp-blocks` & `wp-block-editor` externalised (`git checkout -- build/` before committing Task 5 source).

- [ ] **Step 3: Commit**

```bash
git add blocks/order-editor-desk/src/index.tsx blocks/order-editor-desk/src/edit.tsx \
  blocks/order-editor-desk/src/editor.scss blocks/order-editor-desk/src/view.tsx \
  blocks/order-editor-desk/src/style.scss
git commit -m "feat(sales-desk): add apiVersion 3 Block Editor component and InspectorControls (Refs #<n>)"
```

---

### Task 6: Interactive Frontend Sales Desk App (`view.tsx`, Subcomponents & Theme-Safe Styles)

**Files:**
- Modify: `blocks/order-editor-desk/src/view.tsx`, `blocks/order-editor-desk/src/style.scss`
- Create: `blocks/order-editor-desk/src/components/CustomerPanel.tsx`
- Create: `blocks/order-editor-desk/src/components/ItemsPanel.tsx`
- Create: `blocks/order-editor-desk/src/components/SharePayPanel.tsx`

**Interfaces:**
- Consumes: `data-alkamy-desk-boot` (`SalesDeskBootPayload`), all 11 `alkamy-order-editor/v1` REST routes (Task 3), and `deskHelpers.ts` (Task 4).
- Produces: Complete interactive frontend Sales Desk app rendered inside `.alkamy-desk-root` without any `wp-admin` stylesheet dependency.

- [ ] **Step 1: Implement `CustomerPanel.tsx`, `ItemsPanel.tsx`, and `SharePayPanel.tsx`**

- **`CustomerPanel.tsx`:**
  - Debounced customer search (`GET /customers/search?term=...`) dropdown; clicking a hit prefills billing fields without automatically setting `linkCustomer = true`.
  - Optional checkbox: *"Link to customer account (customer must log in to pay)"* (visible when a customer search hit was chosen or `customer_id > 0`).
  - Billing inputs: First name, Last name, Email (marked required for Pay Link), Phone, Address 1, City, Postcode, Country `<select>` (using `boot.countries`).
  - Checkbox *"Shipping address same as billing"* (default `true`); unchecking shows shipping fields.
  - **Save customer** button calling `POST /orders/{id}/customer` (shows unsaved indicator when edited).
- **`ItemsPanel.tsx`:**
  - Debounced catalogue product/variation search (`GET /products/search?term=...`); 1-click **Add** calls `POST /orders/{id}/items` (`kind: 'product'`).
  - Toggleable inline **Custom item** form (`name`, `quantity`, `price`, `note`, optional `tax_class` when `boot.taxClasses.length > 0`) and (when `showDelivery`) **Delivery charge** form (`name`, `amount`).
  - Editable line items table: click any editable field (`name`, `quantity`, `price`, `total`) to edit inline (Enter/blur commits `PATCH /orders/{id}/items/{item_id}` with `hash`), plus **Remove** button (`DELETE /orders/{id}/items/{item_id}` with `hash`).
  - When `showDiscounts`: inline **Add discount** (`10` or `10%`, optional label) calling `POST /orders/{id}/discount` with `hash`.
  - When `showTerms`: **Order terms** `<textarea>`, **Saved terms** picker (from `boot.savedTerms` + `boot.defaultTerms`), and **Save terms** button calling `POST /orders/{id}/terms`.
- **`SharePayPanel.tsx`:**
  - Sticky summary card showing `Order #<number>`, status badge, `wp-admin` Edit Order link, optional `PDF / Invoicing` link (when `boot.invoicingAvailable`), and **Discard draft** button (inline confirm prompt -> `DELETE /orders/{id}` returning to empty state).
  - Itemised totals (Subtotal, Discounts, Shipping, Tax, **Total**).
  - Share & Pay controls gated by `canSharePayLink( order )` (showing clear inline checklist when items or valid billing email are missing):
    - Read-only Pay Link + **Copy Pay Link** (clipboard with "Copied" confirmation).
    - Editable WhatsApp message `<textarea>` prefilled via `formatWhatsAppMessage( boot.blockConfig.whatsappTemplate, order )` (updates automatically when order changes unless staff manually edited, with a Reset template link) + **Copy WhatsApp Message** + **Open in WhatsApp** (`buildWhatsAppUrl`, disabled with country-code hint when phone normalises to `null`).
    - **Email Pay Link** button calling `POST /orders/{id}/send-invoice`.

- [ ] **Step 2: Wire `view.tsx` and write theme-safe responsive `style.scss`**

- `view.tsx`:
  - Configure `apiFetch` with `createNonceMiddleware( boot.nonce )` and `createRootURLMiddleware` (or explicit `url` built from `boot.restUrl`) so REST requests work cleanly on both pretty and plain permalinks.
  - On mount: load `GET /orders` (recent Sales Desk pending orders); if `boot.initialOrderId > 0`, load `GET /orders/{initialOrderId}`; otherwise display clean empty ready state with prominent **New Order** CTA and recent orders list.
  - Handle HTTP `409` responses across all mutation callbacks by replacing local `order` state with `err.data.order` and showing a clear notice (*"This order was updated elsewhere — lines refreshed. Please retry your change."*).
  - When `order.status !== 'pending'`, display a non-editable status banner with a direct link to `order.adminEditUrl`.
- `style.scss`:
  - Responsive 2-column grid (`minmax(0, 1.4fr) minmax(300px, 1fr)`, collapses to 1 column under `900px`), sticky right summary card on desktop, clean accessible focus rings, zero dependency on `wp-admin` CSS, and zero local `--wpds-*:` variable redefinitions.

- [ ] **Step 3: Verify tests, typecheck, and build**

Run: `npm test && npm run typecheck && npm run build && ! grep -rnE -- '--wpds-[a-z-]+\s*:' assets/src/ blocks/`
Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, both `build:invoicing` and `build:block` compile cleanly (`git checkout -- build/` before committing Task 6 source).

- [ ] **Step 4: Commit**

```bash
git add blocks/order-editor-desk/src/
git commit -m "feat(sales-desk): implement interactive frontend Sales Desk app and theme-safe styles (Refs #<n>)"
```

---

### Task 7: Version Bump (`1.6.0`), Production Build, QA Gates, Live Studio Verification & Tier 3 PR

**Files:**
- Modify: `inline-order-editor-pro.php` (`Version: 1.6.0`, `IOEFWP_VERSION = '1.6.0'`)
- Modify: `readme.txt` (`Stable tag: 1.6.0`, changelog entry)
- Modify: `changelog.txt` (`2026-12-23 - version 1.6.0` entry at top)
- Modify: `package.json` (`"version": "1.6.0"`)
- Rebuild: `build/*` (including `build/blocks/order-editor-desk/*`)

**Interfaces:**
- Produces: Verified v1.6.0 Direct & Marketplace ZIPs, passing `wpqa-local.sh` + CI regressions + live WordPress Studio verification on `http://localhost:8890`, and a Tier 3 PR (`Closes #<n>`).

- [ ] **Step 1: Bump SemVer to `1.6.0` and rebuild all production assets**

Update version strings in `inline-order-editor-pro.php`, `readme.txt`, `changelog.txt`, `package.json` (and sync `package-lock.json`), then run:
```bash
npm test && npm run typecheck && npm run build
```
Expected: All tests PASS and `build/blocks/order-editor-desk/` + `build/index.*` emit cleanly.

- [ ] **Step 2: Run full static, security, regression, packaging, and `wp-plugin-qa` gates**

Run:
```bash
find includes modules/invoicing/includes build/blocks/order-editor-desk inline-order-editor-pro.php uninstall.php build/index.asset.php -name '*.php' -print0 | xargs -0 -n1 php -l
bash bin/ci-regressions.sh
php tests/plugin-check-gate.php
bash bin/build.sh
bash bin/build-marketplace.sh
php tests/package.php build/inline-order-editor-pro
php tests/package.php build/marketplace/inline-order-editor-pro
php tests/marketplace-package.php build/marketplace/inline-order-editor-pro build/inline-order-editor-pro
bash /Users/danielkam/dev/wp-plugin-qa/bin/wpqa-local.sh --main-file inline-order-editor-pro.php --slug inline-order-editor-pro --woo true
```
Expected: Every gate exits 0; ZIPs ship `build/blocks/order-editor-desk/` and exclude `/blocks` source.

- [ ] **Step 3: Live WordPress Studio verification (`Alkamy Plugins`, `http://localhost:8890`)**

1. Create a published `Sales Desk` page containing `<!-- wp:alkamy/order-editor-desk /-->` via WP-CLI.
2. Verify in browser:
   - Logged-in staff opens `/sales-desk/`: empty ready state renders cleanly with zero console errors; clicking **New Order** creates a Pending order, adds `Sunset Dinner Cruise` + custom item + `10%` discount + saved terms + customer email/phone, enables **Copy Pay Link** / **Copy WhatsApp Message** / **Open in WhatsApp** (`wa.me/65...`).
   - Opening the generated `order-pay` URL displays the full itemised summary, discount, **Order terms** right above Pay, and native payment gateways.
   - Logged-out request to `/sales-desk/` returns `Cache-Control: no-store` and ONLY the login prompt (zero `data-alkamy-desk-boot`).

- [ ] **Step 4: Commit release bump + `build/*`, run Final Whole-Branch Review, and prepare Tier 3 PR**

Commit on `feat/sales-desk-block`, verify untouched Tier 3 payment/invoicing files, complete Final Whole-Branch Review, then present integration options before pushing/opening the Tier 3 PR.
