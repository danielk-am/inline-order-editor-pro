# Alkamy Order Editor — Staff Sales Desk Gutenberg Block Design

**Target repository:** `danielk-am/inline-order-editor-pro` (next minor release `1.6.0`; cleanly decoupled from `modules/invoicing/` so it stays inside Alkamy Order Editor when Alkamy PDF Invoices splits out later)  
**Block name:** `alkamy/order-editor-desk` (`apiVersion: 3`, dynamic server-rendered block)  
**Governance tier:** Tier 3 (creates/modifies WooCommerce orders, discounts, and customer payment links — human parity sign-off required before merge or release)

---

## 1. Intent & Why

When customers call or message on WhatsApp asking for a quotation or assisted order, staff currently have to log into `wp-admin`, open the dense classic WooCommerce Order Edit screen, add items/discounts/terms, update the order, and manually hunt for the customer payment URL.

This feature lets store owners drop a **`Sales Desk` Gutenberg block (`alkamy/order-editor-desk`)** onto any WordPress page (e.g. `/sales-desk/`). Logged-in staff (`edit_shop_orders`) get a fast, mobile-friendly frontend workspace backed by `IOEFW_Orders` and `IOEFWP_Discount` to build a **Pending payment** WooCommerce order, then copy a ready-to-send **WhatsApp message + native WooCommerce `order-pay` link** (or email the order details directly) so the customer reviews their summary and pays without navigating the store.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Dynamic Gutenberg block (`alkamy/order-editor-desk`, `apiVersion: 3`):** Deployable on any WordPress page via the Block Editor, with InspectorControls for block title, default WhatsApp message template, and optional toggles (show saved terms, show discounts, show delivery charge).
2. **Strict staff-only gating & cache safety:** Server-side `render.php` enforces `current_user_can( 'edit_shop_orders' )` and sends `nocache_headers()` (`Cache-Control: no-store, no-cache, must-revalidate`) on frontend render. Logged-out users see a clean login prompt (`wp_login_url( get_permalink() )`); logged-in users without `edit_shop_orders` see a plain permission notice. Zero order/customer data is ever rendered or hydrated for unauthorised visitors.
3. **Full phone/WhatsApp order-building workflow on the frontend:**
   - Start cleanly on an empty welcome state (never auto-creating blank \$0 orders on page load). Clicking **New Order** creates a `Pending payment` order (`created_via = 'alkamy-sales-desk'`); staff can also resume recent `alkamy-sales-desk` pending orders or open a specific `?order_id=<n>`, and discard an unpaid `alkamy-sales-desk` draft order cleanly.
   - Only **payable `pending` orders** are editable in the Sales Desk; opening a non-`pending` order (e.g. `on-hold`, `processing`, `completed`) shows a clear status banner with a link to `wp-admin` Edit Order and disables Pay Link handoff (zero overrides of WooCommerce's `woocommerce_valid_order_statuses_for_payment`).
   - Search catalogue products & variations (reusing the same `WC_Data_Store::load( 'product' )->search_products()` logic as `IOEFW_Ajax::search_products()` — skipping variable parent containers so only purchasable simple products & variations are added).
   - Add catalogue products, custom typed items (`IOEFW_Orders::add_custom_item()`), delivery charges (`IOEFW_Orders::add_delivery()`), inline-edit line name / qty / unit price / total (`IOEFW_Orders::update_item()`), remove lines, and apply order discounts (`10` or `10%`, `IOEFWP_Discount::add()`).
   - Set customer details: search existing WooCommerce customers (prefills billing fields by default without forcing `customer_id` login on `order-pay`, with an optional **"Link to customer account (requires login to pay)"** checkbox) OR enter guest billing details. Includes **"Shipping same as billing"** (checked by default, mirroring billing → shipping on `WC_Order` so `woocommerce_tax_based_on = 'shipping'` and packing slips/delivery orders work accurately, with optional separate shipping fields when unchecked).
   - Pick from `IOEFWP_Saved_Terms` (or default terms) and save order terms (`IOEFW_Terms::set()`).
4. **One-click WhatsApp & Pay Link handoff:**
   - Keep WooCommerce 10.0+'s native `order-pay` security gates untouched (no auth/email-verification bypass). Require a valid **billing email** + **≥ 1 line item** before enabling Pay Link / WhatsApp / Email handoff so gateways (Stripe, WooPayments, HitPay) never reject blank-email guest payments.
   - Display the live **Order Summary** (order #, status, subtotal, discount, tax, total) and native WooCommerce **Customer Payment Link** (`$order->get_checkout_payment_url()`).
   - **Copy Pay Link** button + **Copy WhatsApp Message** button (interpolates `{customer_name}`, `{order_number}`, `{items}`, `{total}`, `{pay_url}` into a clean paste-ready WhatsApp message) + direct `https://wa.me/<digits>?text=...` launch link (normalising explicit `+`/`00` international numbers, or prepending the block's `defaultCountryCode` / store base country calling code after stripping leading trunk `0`; disables with hint if fewer than 8 digits).
   - **Email Pay Link** action triggering WooCommerce's native `WC_Email_Customer_Invoice` (`WC()->mailer()->emails['WC_Email_Customer_Invoice']->trigger( $order->get_id(), $order )`).
   - **Optional PDF Quotation / Invoice shortcut** when `Alkamy_Admin` & `Alkamy_Local_Pdf::available()` are active (links straight to `?page=alkamy-invoicing&order_id=<id>`).
5. **Show Order Terms on WooCommerce `order-pay`:** Hook `woocommerce_pay_order_before_submit` (when `ioefw_terms_on_order_page === 'yes'`) so customers landing on `order-pay` see the order's saved terms right above the payment button, matching what they see on Thank You and email views.
6. **Zero bundle cross-contamination:** Build the block editor (`edit`) and frontend (`viewScript`) as separate webpack entry points from `wp-admin` Invoicing (`build/index.js`) so admin assets never load on the frontend and block assets only load on pages containing the block.

### Non-Goals
- Public/guest customer self-serve cart editing or custom checkout/payment gateway UI (Approach B branded quote page is deferred to Phase 2; actual payment always runs through native WooCommerce `order-pay`).
- Replacing the classic `wp-admin` Order Edit screen (`assets/js/order-editor.js` remains untouched).
- Splitting `modules/invoicing/` into a standalone plugin (tracked separately; this block stays strictly outside `modules/invoicing/` to keep that split clean).
- Auto-expiring/cancelling unpaid pending orders (relies on WooCommerce's built-in Hold Stock / pending order lifecycle unless configured later).

### Anti-Goals
- Allowing unauthenticated or non-`edit_shop_orders` users to read orders, search customers, create orders, or modify prices/discounts.
- Caching rendered Sales Desk markup or REST responses in page/CDN caches.
- Duplicating tax/rounding/discount math instead of delegating to `IOEFW_Orders`, `IOEFWP_Discount`, and `IOEFW_Terms`.
- Shipping `assets/src/`, `blocks/*/src/`, or `node_modules/` in release ZIPs, or breaking `tests/marketplace-package.php` parity.

---

## 3. Constraints

- **Platform compatibility:** PHP 7.4+, WordPress 6.8+ (`apiVersion: 3` for WP 6.9+/7.0 iframe editor), WooCommerce 10.0+ (HPOS on & off).
- **Capability & security boundaries:**
  - Every `alkamy-order-editor/v1` REST route requires `current_user_can( 'edit_shop_orders' )` in `permission_callback` (WP REST cookie + `X-WP-Nonce` enforced automatically by WordPress).
  - Order-specific routes additionally verify `current_user_can( 'edit_shop_order', $order_id )` and `IOEFW_Orders::can_edit( $order )` before any mutation.
  - Line mutations carry `hash` (`IOEFW_Orders::items_hash( $order )`) to prevent clobbering concurrent edits in `wp-admin` (returns HTTP `409 Conflict` with fresh order state on stale hash).
  - Customer search returns minimal fields only (`id`, `name`, `email`, `phone`, `billing`) and caps results at 8 matches; never exposes passwords, meta blobs, or non-customer admin secrets.
  - All REST responses set `Cache-Control: no-store`.
- **Theme-safe frontend UI:**
  - Frontend block renders inside `.alkamy-desk-root` scoped cleanly to its own CSS custom properties (using `--wpds-*` / sensible neutral fallbacks so it looks crisp on any WordPress block or classic theme without depending on `wp-admin` stylesheets!).
  - Do NOT load `wp-components` admin stylesheets blindly if unnecessary, or scope cleanly; prefer lightweight semantic React controls with `--wpds-*` tokens + crisp focus rings so frontend bundle stays fast and theme-harmonious.
- **Standalone/split readiness:**
  - Lives under `includes/class-ioefwp-sales-desk.php`, `includes/class-ioefwp-sales-desk-rest.php`, and `blocks/order-editor-desk/` (loaded from `IOEFWP_Plugin::init()` once `ioefw_loaded` fires — zero hard dependency on `modules/invoicing/`).

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Staff Sales Desk Block + Native `order-pay` Link** | Dynamic `alkamy/order-editor-desk` block (`edit_shop_orders`) backed by `alkamy-order-editor/v1` REST wrapping `IOEFW_Orders`/`IOEFWP_Discount`; outputs native `order-pay` link, WhatsApp message copy, and WC invoice email. | Zero custom payment/gateway risk, works with all gateways (PayNow, HitPay, WooPayments, Stripe), fastest path to a phone/WhatsApp quote desk. | **Selected** |
| **B. Sales Desk Block + Branded Customer Quote Summary Block** | Approach A plus a second public token-validated Quote Summary block before `order-pay`. | Better mobile quote-first layout before payment, but adds public token/cache surface and doubles UI scope; cleanly layered later as Phase 2. | Deferred to Phase 2 |
| **C. Unified Editor + Embedded Custom Checkout** | Collect payments directly inside the custom block. | High Tier 3 payment risk and fragile across third-party gateways. | Rejected |

---

## 5. Block, UI & REST Design

### 5.1 Block Metadata (`blocks/order-editor-desk/block.json`)
- `apiVersion`: `3`
- `name`: `alkamy/order-editor-desk`
- `title`: `Order Editor Sales Desk`
- `category`: `woocommerce` (fallback `widgets` if WooCommerce block category unavailable)
- `attributes`:
  - `heading` (`string`, default `"Quick Order & Quote Desk"`)
  - `whatsappTemplate` (`string`, default `"Hi {customer_name}, here is your order summary (#{order_number}):\n{items}\nTotal: {total}\nPay securely here: {pay_url}"`)
  - `defaultCountryCode` (`string`, default `""` — falls back to calling code derived from WooCommerce store base country, e.g. `65` for SG)
  - `showDiscounts` (`boolean`, default `true`)
  - `showTerms` (`boolean`, default `true`)
  - `showDelivery` (`boolean`, default `true`)
- `supports`: `{ "html": false, "align": [ "wide", "full" ], "multiple": false }`
- `editorScript`: `file:./index.js`
- `editorStyle`: `file:./index.css`
- `style`: `file:./style-index.css`
- `viewScript`: `file:./view.js`
- `render`: `file:./render.php`

### 5.2 Server Render (`blocks/order-editor-desk/render.php`)
1. Call `nocache_headers()` when `! is_admin()` and `! wp_is_json_request()`.
2. If `! is_user_logged_in()`: render a clean wrapper (`get_block_wrapper_attributes( array( 'class' => 'alkamy-desk-root alkamy-desk-gate' ) )`) with a short message (`Sign in with a staff account to use the Sales Desk.`) and `wp_login_url( get_permalink() )` link.
3. If `! current_user_can( 'edit_shop_orders' )`: render a plain permission notice (`You do not have permission to create or edit orders.`).
4. If authorised (`edit_shop_orders`):
   - Output `<div {get_block_wrapper_attributes( ['class' => 'alkamy-desk-root'] )} data-alkamy-desk-boot="{esc_attr( wp_json_encode( $boot ) )}">` with a lightweight loading placeholder.
   - `$boot` includes: `restUrl` (`esc_url_raw( rest_url( 'alkamy-order-editor/v1' ) )`), `nonce` (`wp_create_nonce( 'wp_rest' )`), `blockConfig` (sanitised block attributes), `currency` (symbol, code, decimals, decimalPoint), `taxEnabled`, `taxClasses`, `countries` (store default country + WooCommerce allowed countries list), `defaultTerms`, `savedTerms` (`IOEFWP_Saved_Terms::get_all()`), `invoicingAvailable` (`class_exists( 'Alkamy_Admin', false ) && class_exists( 'Alkamy_Local_Pdf', false ) && Alkamy_Local_Pdf::available()`), `invoicingBaseUrl`, and `initialOrderId` (`absint( $_GET['order_id'] ?? 0 )` if editable).

### 5.3 Frontend Sales Desk UI (`blocks/order-editor-desk/view.tsx`)
Clean 2-column responsive layout (stacks to 1 column on tablets/phones under `900px`):
- **Top bar:** Block heading + compact **New Order** button + **Recent Sales Desk Orders** switcher dropdown (loads last 10 `pending` orders with `created_via = 'alkamy-sales-desk'`). Opens in an empty ready state when no `?order_id=` is passed so loading the page never creates blank \$0 orders.
- **Left column (Order Builder):**
  1. **Customer:** Search existing customers (prefills billing fields; optional **"Link to customer account (customer must log in to pay)"** checkbox, unchecked by default) OR fill inline billing fields (First name, Last name, Email [required to share Pay Link], Phone, Address 1, City, Postcode, Country) + **"Shipping same as billing"** checkbox (checked by default; unchecking reveals shipping fields). Saving mirrors billing → shipping when checked and recalculates taxes.
  2. **Items (Inline Editor):**
     - Search bar to add **catalogue products & variations** (debounced search via `GET /products/search`, shows name, SKU, price, stock; 1-click add).
     - Toggleable inline row to add a **Custom item** (name, qty, price, note, optional tax class) and **Delivery charge** (label, amount).
     - Editable line table: click/edit Name, Qty, Unit Price, or Total inline (commits on Enter / blur via `PATCH /orders/{id}/items/{item_id}` with `hash`), plus Remove button (`DELETE /orders/{id}/items/{item_id}`).
  3. **Discount & Terms** *(respecting block attributes)*:
     - Inline **Add discount** (`10` or `10%` + optional label) calling `POST /orders/{id}/discount`.
     - **Order terms** textarea + **Saved terms** picker dropdown (`IOEFWP_Saved_Terms`) + Save terms action.
- **Right column (Sticky Summary & Share Panel):**
  - Order `#<number>` + `Pending payment` status badge + link to `wp-admin` Edit Order (and optional `Invoicing / PDF` link if active) + subtle **Discard draft** button (with confirmation, for unpaid `alkamy-sales-desk` pending orders).
  - Live itemised totals breakdown (Subtotal, Discounts, Shipping, Tax, **Total**).
  - **Share & Pay actions** (enabled once order is `pending`, has ≥ 1 line item, and has a valid billing email; shows clear checklist hint when email or items are missing):
    - Read-only Pay Link input + **Copy Pay Link** button.
    - Editable preview of the **WhatsApp message** (built from `whatsappTemplate`) + **Copy WhatsApp Message** button + **Open in WhatsApp** (`https://wa.me/<normalised_digits>?text=...`, disabled with hint if phone lacks valid international/country-code digits, opening in a new tab with `noopener,noreferrer`).
    - **Email Pay Link to Customer** button (calls `POST /orders/{id}/send-invoice`).

### 5.4 REST API (`includes/class-ioefwp-sales-desk-rest.php`)
Namespace: `alkamy-order-editor/v1`  
Permission on all routes: `current_user_can( 'edit_shop_orders' )`; every response adds `Cache-Control: no-store`.

| Route | Method | Purpose & Delegate |
|---|---|---|
| `/orders` | `GET` | List up to 10 recent `pending` orders created via `'alkamy-sales-desk'` (`id`, `number`, `status`, `customerName`, `total`, `created`). |
| `/orders` | `POST` | Create a new `pending` order (`created_via = 'alkamy-sales-desk'`, default terms prefilled via `IOEFW_Terms::default_terms()`), return full serialized `OrderDeskState`. |
| `/orders/(?P<id>\d+)` | `GET`, `DELETE` | `GET`: Read full `OrderDeskState` (`id`, `number`, `status`, `payable`, `editable`, `lockedReason`, `hash`, `customer`, `shipping`, `shippingSameAsBilling`, `items`, `totals`, `terms`, `payUrl`, `adminEditUrl`, `invoicingUrl`). `DELETE`: Trash an unpaid `pending` order created via `'alkamy-sales-desk'` (rejects `400` if paid, refunded, or not a Sales Desk pending order). Checks `edit_shop_order`. |
| `/orders/(?P<id>\d+)/customer` | `POST` | Update optional `linkCustomer` (`customer_id` saved only when explicitly linked; defaults to `0` for frictionless guest `order-pay`), billing fields, `shippingSameAsBilling` (mirrors billing → shipping when true), and optional shipping fields; recalculate taxes via `IOEFW_Orders::settle()` with effective tax address, return `OrderDeskState`. |
| `/orders/(?P<id>\d+)/items` | `POST` | Add catalogue product (`kind: 'product'`, `productId`, `quantity`), custom item (`kind: 'custom'` -> `IOEFW_Orders::add_custom_item()`), or delivery (`kind: 'delivery'` -> `IOEFW_Orders::add_delivery()`). Enforces `hash` (`409` if stale). |
| `/orders/(?P<id>\d+)/items/(?P<item_id>\d+)` | `PATCH`, `DELETE` | Inline update (`field`, `value` -> `IOEFW_Orders::update_item()`) or remove line (`$order->remove_item( $item_id )` + `IOEFW_Orders::settle()`). Enforces `hash` (`409` if stale). |
| `/orders/(?P<id>\d+)/discount` | `POST` | Apply order discount (`amount`, `label` -> `IOEFWP_Discount::add()`). Enforces `hash` (`409` if stale). |
| `/orders/(?P<id>\d+)/terms` | `POST` | Save order terms (`terms` -> `IOEFW_Terms::set()`). |
| `/orders/(?P<id>\d+)/send-invoice` | `POST` | Validate billing email is non-empty (`400` otherwise) and trigger `WC_Email_Customer_Invoice` + add order note. |
| `/products/search` | `GET` | Search readable simple products & variations (`term`, min 2 chars, limit 8 — matching `IOEFW_Ajax::search_products()`). |
| `/customers/search` | `GET` | Search WP users / WC customers (`term`, min 2 chars, limit 8, minimal billing fields only). |

### 5.5 Order Terms on `order-pay`
- Hook `woocommerce_pay_order_before_submit` in `IOEFWP_Sales_Desk`: when `'yes' === get_option( 'ioefw_terms_on_order_page', 'yes' )`, resolve the current `order-pay` order via `absint( get_query_var( 'order-pay' ) )` and verify `order_key` matches `$_GET['key']` before rendering `IOEFW_Terms::get( $order, 'order_page' )` escaped via `wp_kses_post( IOEFW_Terms::html( $terms ) )`.

---

## 6. Verification & Release Plan

- **Automated tests:**
  - Standalone PHP CLI test suite (`tests/sales-desk-rest.php`, added to `bin/ci-regressions.sh`): capability rejection (`403`), stale `items_hash` rejection (`409`), catalogue/custom/delivery/discount/terms mutations, `Cache-Control: no-store` header, `order-pay` terms rendering, and unauthenticated `render.php` gate (zero order data leaked).
  - Vitest unit tests (`blocks/order-editor-desk/__tests__/whatsappHelpers.test.ts`): WhatsApp message template interpolation, phone number digit normalisation for `wa.me`, empty-email email-send guard.
  - `npm run typecheck`, `npm run build`, `php -l`, `tests/plugin-check-gate.php`, Direct & Marketplace ZIP parity (`tests/package.php`, `tests/marketplace-package.php`), and `wpqa-local.sh`.
- **Live WordPress Studio verification (`Alkamy Plugins`):**
  - Insert `Order Editor Sales Desk` block onto a page in the iframed Block Editor (verify `apiVersion: 3`, no invalid block on save/reload, InspectorControls persist).
  - Verify logged-out incognito visit shows ONLY login prompt with `Cache-Control: no-store`.
  - Walk full WhatsApp scenario as staff: create Pending order, add Simple + Variable product, custom item, 10% discount, saved terms, copy WhatsApp link, open `order-pay` URL as customer and verify full summary + Order Terms + payment gateways render cleanly.
- **Workflow:** `Issue -> PR` on `danielk-am/inline-order-editor-pro`, SemVer bump to `1.6.0`, Tier 3 human parity sign-off.

---

## 7. Left to the Builder

- Exact webpack multi-entry configuration in `webpack.config.js` so `assets/src/index.tsx` -> `build/` and `blocks/order-editor-desk/` -> `build/blocks/order-editor-desk/` compile cleanly in one `npm run build` pass.
- Internal React sub-component split inside `blocks/order-editor-desk/src/`.
- Exact CSS class names and responsive styling details inside `blocks/order-editor-desk/src/style.scss` (keeping frontend markup clean, accessible, and independent of `wp-admin` styles).
- Exact copy for empty states and toast notifications where behaviour is already specified above.
