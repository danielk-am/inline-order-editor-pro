# Alkamy Order Editor Pro — Multi-Tab WPDS Admin UI Design (v1.5.0)

**Target repository:** `danielk-am/inline-order-editor-pro` (current version `1.4.0`)  
**Target surface:** `WooCommerce → Invoicing` (`woocommerce_page_alkamy-invoicing`)  
**Governance tier:** Tier 3 (invoicing/payment plugin — human parity sign-off required before merge or release)

---

## 1. Intent & Why

In v1.4.0 (PR #2), `WooCommerce → Invoicing` received a non-invasive WPDS wrapper (`@wordpress/admin-ui` `Page` header, read-only 5-row `DataViews` overview, and the quiet Alkamy 9-dot footer), while leaving 5–6 legacy PHP `.alkamy-card` forms stacked vertically below it with full-page `admin-post.php` reloads, jQuery/vanilla DOM cloning, and an unbundled React island (`invoice-settings.js`).

This design completes the WPDS & Admin UI unification of `WooCommerce → Invoicing`:
- Replaces the long vertical wall of cards with focused, URL-routed WPDS tabs using `@wordpress/admin-ui` `Page`'s native `navigation` bar.
- Upgrades document layout assignment, branding, invoice delivery, and section presets to typed WPDS React screens (`DataViews`, `DataForm` / WPDS controls, `@wordpress/api-fetch` REST) reusing existing validated PHP sanitisers.
- Keeps all Tier 3 payment, OAuth, PDF rendering, and order-edit business logic untouched.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Server-routed multi-tab navigation:** Keep one visible `WooCommerce → Invoicing` submenu item, using `Page` `navigation` links (`?page=alkamy-invoicing&tab=<slug>`) with `aria-current="page"`.
2. **WPDS admin-page grammar compliance:** Hairline-separated settings groups on the page ground (no `.alkamy-card` boxes), single `<h1>` in `Page`, constant 32px header row height (`Button size="compact"`), equal `24px` (`--wpds-dimension-padding-2xl`) header/content left edge, `CustomSelectControl` instead of native `<select>` in modals/forms, and zero local `--wpds-*:` token redefinitions.
3. **REST-backed settings without page reloads:** Add namespaced `alkamy-invoicing/v1` REST endpoints for layout assignment, branding/identity, invoice delivery, and presets, delegating validation/sanitisation to existing PHP domain methods.
4. **Cleaner information architecture:** Move the 5 document-type layout selectors out of Branding into the `Documents & Layouts` tab (`DataViews` row action + modal), leaving Branding focused on company identity, logo, paper/spacing, and footer.
5. **Retire redundant settings scripts:** Stop enqueuing legacy `modules/invoicing/assets/invoice-settings.js` and `modules/invoicing/assets/brand.js` on the settings tabs; consolidate into `build/index.js`.
6. **Per-order mode header cleanup:** On `?page=alkamy-invoicing&order_id=X`, remove the duplicate `<h2>Order #…</h2>` and redundant `Connection and presets` back-link sitting directly under the WPDS `Page` header.
7. **Direct vs Marketplace parity:** Show the `Payments` tab only when `Alkamy_Direct_Distribution` is present (Direct package) or when the store base country is Singapore (`InvoiceNow` notice), and keep existing `admin-post.php` Stripe Connect / OAuth / HitPay forms intact.

### Non-Goals
- Rebuilding `?page=alkamy-invoicing&order_id=X` (`Alkamy_Workspace::page()`) or WooCommerce Order Edit meta boxes (`#alkamy-sections`, `#alkamy-export`, `#order_data`) in React (deferred to Phase 2).
- Merging `IOEFWP_Saved_Terms` (in `WooCommerce → Settings → General`) into `alkamy_presets` (deferred to Phase 2).
- Modifying PDF generation (`Alkamy_Local_Pdf`, `Alkamy_Layout::html`), archived invoice delivery (`Alkamy_Invoice_Delivery`), document numbering (`Alkamy_Document_Numbers`), or Stripe Connect / OAuth (`Alkamy_Admin::stripe_redirect`, `connect_return`, `handle`).
- Replacing the Block Editor for authoring `alkamy_pdf_layout` custom post types.

### Anti-Goals
- Breaking existing `admin-post.php` handlers or regression suites (`tests/document-branding.php`, `tests/invoice-delivery.php`, `tests/invoicing-output-boundaries.php`, `tests/invoicing-security.php`, `tests/package.php`, `tests/marketplace-package.php`, `bin/ci-browser.mjs`).
- Rendering both React UI and legacy PHP forms for the same tab simultaneously, or introducing a second `<h1>`.
- Using client-side SPA routing or adding extra WooCommerce left-sidebar menu items.
- Shipping `assets/src/`, `node_modules/`, or `class-alkamy-direct-distribution.php` in the Marketplace ZIP.

---

## 3. Constraints

- **Platform compatibility:** PHP 7.4+ (no PHP 8.x-only syntax), WordPress 6.8+, WooCommerce 10.0+ (HPOS enabled and disabled).
- **Security & capabilities:**
  - All REST endpoints require `current_user_can( 'manage_woocommerce' )` in `permission_callback`.
  - Layout assignment additionally enforces `current_user_can( 'edit_post', $layout_id )`, `'alkamy_pdf_layout' === $post->post_type`, `'publish' === $post->post_status`, and `Alkamy_Layout::validation_errors( $type, Alkamy_Layout::preset( $type, $layout_id ) )`.
  - Logo updates enforce `Alkamy_Layout::raster( $logo_id )` (PNG/JPEG, ≤ 256 KB, ≤ 2000 × 2000 px) when `$logo_id > 0`.
  - Keep existing `admin-post.php` handlers (`alkamy_document_brand`, `alkamy_invoice_delivery_settings`, `alkamy_action`) registered for backward compatibility and existing tests.
  - Keep transient notice output (`alkamy_notice_<uid>`) escaped strictly at display via `esc_html()` so `tests/invoicing-output-boundaries.php` stays green.
- **Legacy anchor compatibility:** Existing internal links such as `Alkamy_Admin::url() . '#alkamy-presets'`, `#document-design`, and `#invoice-delivery` must still land on the intended tab. When `tab` is omitted on `admin.php?page=alkamy-invoicing` and `window.location.hash` matches `#document-design`, `#invoice-delivery`, or `#alkamy-presets`, redirect cleanly in JS (`window.location.replace`) to `?page=alkamy-invoicing&tab=branding|delivery|presets`. Update internal plugin links (`class-alkamy-admin.php`, `class-alkamy-workspace.php`, `class-alkamy-layout-editor.php`, `class-alkamy-invoice-settings.php`) to use the `?tab=` URLs directly.
- **Media picker loading:** Call `wp_enqueue_media()` only on `woocommerce_page_alkamy-invoicing` when `tab === 'branding'` and `current_user_can( 'manage_woocommerce' )`.
- **Bundling & dependencies:**
  - Add `@wordpress/api-fetch` (externalised to core `wp-api-fetch`) and `@wordpress/icons` (bundled via `webpack.config.js` `BUNDLED_PACKAGES`, matching `alkamy-order-status-for-woocommerce`).
  - Keep `@wordpress/components` externalised to `wp-components` by importing `DataViews` and `DataForm` from `@wordpress/dataviews` (root).
  - Enqueue `build/index.css` and `build/style-index.css` with `wp-components` (and `wp-theme` when registered).
  - Do **not** enqueue `modules/invoicing/assets/admin.css` or `admin.js` on settings tabs (`documents`, `branding`, `delivery`, `presets`) so legacy hex rules cannot collide with WPDS tokens; enqueue them only when `order_id > 0` or `tab === 'payments'`.

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Server-routed WPDS tabs + REST** | Native `Page` `navigation` tabs (`?page=alkamy-invoicing&tab=…`), WPDS React tabs backed by `alkamy-invoicing/v1` REST delegating to existing PHP sanitisers; `Payments` and `order_id` keep server forms untouched. | Full Alkamy WPDS quality bar, zero page reloads on settings saves, retires split JS islands, zero Tier 3 payment/OAuth regression risk. Medium scope (v1.5.0). | **Selected** |
| **B. WPDS tab wrapper over legacy PHP forms** | Add `Page` tabs but keep legacy PHP forms and `admin-post.php` reloads beneath each tab. | Fastest diff, but retains page reloads, raw `<select>`/`<fieldset>` cloning, and split JS (`brand.js`, `invoice-settings.js`) needing a later rewrite. | Rejected |
| **C. Full Pro overhaul (Settings + Per-order React + `Saved terms` merge)** | Approach A plus React per-order workspace and merging `IOEFWP_Saved_Terms` from WC General Settings. | Single-shot unification, but high Tier 3 blast radius across order exports, numbering, and Free-plugin Woo settings hooks. Better as Phase 2. | Rejected for v1.5.0 |

---

## 5. Architecture & Screen Design

### 5.1 URL Routing & Tabs (`Alkamy_Admin`)

- Single WooCommerce submenu remains `admin.php?page=alkamy-invoicing`.
- Server reads `$_GET['order_id']` and `$_GET['tab']` (sanitised with `sanitize_key()`).
  - When `order_id > 0`: `mode = 'order'` (no settings tabs shown).
  - Otherwise: `mode = 'settings'`, `activeTab` validated against allowed tabs (defaulting to `'documents'`):

| Tab slug | Label | Shown when | Data owner |
|---|---|---|---|
| `documents` | Documents & Layouts | Always (default) | React `DataViews` + REST `/layouts/assign` |
| `branding` | Branding | Always | React WPDS form + live preview + REST `/branding` |
| `delivery` | Invoice Emails | Always | React WPDS form + REST `/delivery` |
| `presets` | Presets | Always | React `DataViews` + `DataForm` modal + REST `/presets` |
| `payments` | Payments | `class_exists( 'Alkamy_Direct_Distribution', false ) \|\| Alkamy_Workspace::singapore_store()` | Server-rendered PHP inside WPDS layout (Stripe/OAuth/HitPay/InvoiceNow) |

- Pass `navigation={{ items, currentHref, ariaLabel: __( 'Invoicing sections', 'inline-order-editor-pro' ) }}` directly to `@wordpress/admin-ui` `Page` in settings mode.
- Update `Alkamy_Admin::url( $order_id = 0, $tab = '' )` (keeping default `$tab = ''` backward-compatible with all existing callers) so callers can link directly to a tab (`Alkamy_Admin::url( 0, 'presets' )`).

### 5.2 Shared Header, Notices & Footer Shell

- **Shell:** `.alkamy-inv-root` → `.alkamy-inv-shell` (`display: flex; flex-direction: column; min-height: calc( 100vh - 84px ); scrollbar-gutter: stable;`).
- **Header (`Page`):**
  - `title`: `Invoicing` (settings tabs) or `Invoicing · Order #<number>` (order mode).
  - `badges`: Live state badges (`Local PDF ready` / `PDF renderer unavailable`, `Auto-attach (N emails)` / `Auto-attach off`, optional `Stripe OAuth connected` / `Service connected`). Updated immediately in React state when `delivery` saves.
  - `subTitle`: Short one-line description tailored to the active tab (or order mode).
  - `actions` (all `Button size="compact"` to keep a uniform 32px header row height across every tab):
    - `documents`: primary `New PDF Layout` + `⋮` `DropdownMenu` (`All PDF layouts`, `Orders`).
    - `branding`: subtle unsaved state label (only when `isDirty` after user edit — never armed by read normalisation) + primary `Save branding`.
    - `delivery`: subtle unsaved state label (only when `isDirty`) + primary `Save delivery settings`.
    - `presets`: primary `Add preset`.
    - `payments`: secondary `Orders` link (each server form inside the tab owns its own submit action).
    - `order` mode: secondary `Invoicing Settings` + primary `Edit Order`.
- **Feedback notices:** Inline WPDS `Notice` stack (`padding: 16px 24px 0`) for REST save success/error feedback on React tabs. Server-side `alkamy_notice_<uid>` transients remain rendered and `esc_html()`-escaped across **all** settings tabs and order mode (so untouched Tier 3 `admin-post.php` redirects such as Stripe OAuth return or HitPay dismissal—which redirect to `Alkamy_Admin::url()` / default `documents` tab—always display their status notice immediately alongside the updated header badges).
- **Unsaved-changes guard:** On `branding` and `delivery`, `isDirty` drives the header unsaved indicator + primary Save button state and registers a standard `beforeunload` prompt only while `isDirty === true`, keeping `Page` `navigation` `<a>` links native and un-hijacked.
- **Footer:** Quiet Alkamy 9-dot wordmark `|` `Order Editor Pro for WooCommerce` left, `v1.5.0` right, pinned at the bottom of `.alkamy-inv-shell` above `#wpfooter`.

### 5.3 Tab-by-Tab Details

#### Tab 1: `Documents & Layouts` (`tab=documents`)
- Flush `<DataViews>` directly inside `<Page>` listing the 5 document types (`Invoice`, `Quotation`, `Packing slip`, `Delivery order`, `Credit note`).
- Columns: `Document Type` (title + slug meta), `Assigned PDF Layout`, `Layout Source` badge (`House layout` / `Custom block layout`), `Delivery` badge (`Auto-attach` / `Manual export` / `On-demand PDF`), `Paper & Spacing`.
- Row actions:
  1. **Preview sample** *(primary)* — opens nonce-protected `admin-post.php?action=alkamy_layout_sample&type=<type>` in a new tab.
  2. **Assign layout** — opens a WPDS `Modal` with a `CustomSelectControl` (`__next40pxDefaultSize`) listing `Folio house layout` (`0`) plus all published `alkamy_pdf_layout` posts the user can edit (`boot.availableLayouts`), plus a direct link to create a new block layout. Submitting calls `POST /alkamy-invoicing/v1/layouts/assign`, validates required document areas server-side, displays any validation error inline in the modal, or updates the row in place and closes on success.
  3. **Edit block layout** — shown when a custom layout is assigned and editable; navigates to the Block Editor (`layoutEditUrl`).

#### Tab 2: `Branding` (`tab=branding`)
- Responsive 2-column grid on the page ground (`padding: 20px 24px 24px`, `gap: 24px`, collapsing to 1 column under `1000px`).
- **Left column (settings groups separated by a single top hairline, omitted on the first group):**
  1. **Company details:** `TextControl` for Legal business name, `TextareaControl` for Business address, `TextControl` for GST registration number, plus UEN and Peppol ID when `boot.isSingaporeStore` is true.
  2. **Logo & contact:** Logo preview thumbnail (when set, max `240×80` object-fit contain) + `Choose logo` (opens WP Media frame filtered to `image/png, image/jpeg`) + `Remove logo` buttons + helper text (`PNG or JPEG, up to 256 KB and 2000 × 2000 px`), `TextControl` (`type="number"`, `40–180`) for Logo width (pt), `TextControl` for Business phone, Business email, Website, and Prepared by.
  3. **Paper, spacing & footer:** `CustomSelectControl` (`__next40pxDefaultSize`) for Paper size (`A4` / `US Letter`), Line spacing (`Standard` / `Compact`), Footer type (`Signature fields and text` / `Text only` / `Company details and text` / `No footer`), and `TextareaControl` for optional Footer text.
- **Right column (sticky preview):**
  - `CustomSelectControl` to choose preview document type (`Invoice`, `Quotation`, `Packing slip`, `Delivery order`, `Credit note`).
  - Helper text noting preview reflects saved branding, with a sandboxed `<iframe>` (`sandbox=""`, `height: 680px`) pointing to the nonce-protected `alkamy_layout_sample` URL.
  - On successful `POST /alkamy-invoicing/v1/branding`, increment a `previewVersion` query param (`&_v=<n>`) so the iframe refreshes automatically without reloading the admin page.

#### Tab 3: `Invoice Emails` (`tab=delivery`)
- Left-aligned comfortable measure (`max-width: 720px`, `padding: 20px 24px 24px`) — never centred with `margin: auto`.
- **Group 1 — Automatic attachments:**
  - If WP Clever PDF Invoices is active (`boot.delivery.wpCleverConflict`), show a persistent WPDS `Notice` (`status="warning"`, `isDismissible={ false }`) explaining Alkamy skips auto-attachments while WP Clever is active.
  - `ToggleControl` (`Attach PDF invoices automatically`) with `forms.css` `::before` neutralisation.
  - `CheckboxControl` list for WooCommerce customer emails (`Processing order`, `Completed order`, `Order details / customer invoice`).
- **Group 2 — Invoice numbering** *(top hairline separator)*:
  - `TextControl` for `Invoice number prefix` (default `{year}{month}-`) with inline client-side hint + server validation (`{year}` and `{month}` required).
  - `TextControl` (`type="number"`, `min=2`, `max=10`) for `Number of digits` (default `6`).
  - Live formatted example readout (e.g. `Next invoice format: 202612-000001`) derived purely from current inputs + server year/month.
  - Helper note that numbering applies only to future invoices and archived PDFs stay immutable on resends.
- Saving calls `POST /alkamy-invoicing/v1/delivery`, updates `Page` header `Auto-attach` badge immediately, and clears dirty state.

#### Tab 4: `Presets` (`tab=presets`)
- Flush `<DataViews>` directly inside `<Page>` displaying `alkamy_presets` rows (each assigned a stable client key based on index on load/save).
- Columns: `Heading` (title), `Position` badge (`Before item table` / `After item table` / `Footer`), `Documents` (compact list of enabled document types), `Content` (single-line plain excerpt).
- Row actions:
  1. **Edit** *(primary)* — opens a WPDS `Modal` (`Add preset` / `Edit preset`) with:
     - `TextControl` Heading (required in modal, max 120 chars)
     - `CustomSelectControl` Position (`before_items`, `after_items`, `footer`) + compact visual position strip showing placement relative to item table and totals
     - `TextareaControl` Markdown content (required in modal, max 10,000 chars) with Markdown help line
     - `CheckboxControl` group for the 5 document types (`Invoice`, `Quotation`, `Packing slip`, `Delivery order`, `Credit note`; all 5 pre-checked for new presets; 0 checked allowed with an inline helper note)
  2. **Move up** (eligible when `index > 0`) — swaps with previous row and persists via `POST /alkamy-invoicing/v1/presets`.
  3. **Move down** (eligible when `index < length - 1`) — swaps with next row and persists via `POST /alkamy-invoicing/v1/presets`.
  4. **Delete** (`isDestructive: true`) — opens a small confirmation `Modal`, then removes row and persists via `POST /alkamy-invoicing/v1/presets`.
- Empty state when 0 presets exist shows a short explanation and `Add preset` button.

#### Tab 5: `Payments` (`tab=payments`, conditional)
- Registered in `navigation` only when `class_exists( 'Alkamy_Direct_Distribution', false ) || Alkamy_Workspace::singapore_store()`.
- Renders `Alkamy_Direct_Distribution::render()` (when available) and the Singapore `InvoiceNow` section inside `.alkamy-inv-workspace--payments`, styled with clean hairline sections (matching WPDS typography and spacing) rather than boxed `.alkamy-card` panels.
- **Payments redirects stay untouched (Tier 3 boundary):** `Alkamy_Admin::stripe_redirect()`, `connect_return()`, `handle()`, and `Alkamy_Direct_Distribution::dismiss_hitpay()` remain completely unchanged (zero Tier 3 OAuth/payment diff). Their existing `Alkamy_Admin::url()` redirect lands on the default `documents` tab where the server `alkamy_notice_<uid>` transient and updated `Page` header badges display immediately.
- **No-JS / transient boundary:** `Alkamy_Admin::page()` continues outputting any `alkamy_notice_<uid>` transient escaped at display via `esc_html()` across all tabs so `tests/invoicing-output-boundaries.php` passes unmodified.

#### Per-Order Mode (`?page=alkamy-invoicing&order_id=X`)
- Keeps `Alkamy_Workspace::page( $order )` unchanged in behaviour and form handlers.
- Removes the redundant `<h2>Order #…</h2>` and `Connection and presets` back-link that currently duplicate the WPDS `Page` header (`Invoicing · Order #…` + `Invoicing Settings` + `Edit Order`).

---

## 6. REST API Contract (`modules/invoicing/includes/class-alkamy-rest.php`)

Namespace: `alkamy-invoicing/v1`  
Permission check on all routes: `current_user_can( 'manage_woocommerce' )`

| Route | Method | Request payload | PHP domain delegate | Response / Error |
|---|---|---|---|---|
| `/layouts/assign` | `POST` | `{ documentType: string, layoutId: int }` | Validates `Alkamy_Documents::TYPES`, `edit_post`, `publish`, `Alkamy_Layout::validation_errors()`; updates `alkamy_layout_templates` | `200` updated `DocumentTypeRow`; `400` with missing document areas; `403` if uneditable |
| `/branding` | `GET`, `POST` | `{ identity: {...}, brand: {...} }` | `Alkamy_Layout::identity()`, `Alkamy_Layout::clean_brand()`, `Alkamy_Layout::raster()`; updates `alkamy_identity` + `alkamy_document_brand` | `200` `{ identity, brand, logoUrl, logoTitle }`; `400` if invalid logo |
| `/delivery` | `GET`, `POST` | `{ enabled: bool, email_ids: string[], numbering_prefix: string, number_padding: int }` | `Alkamy_Invoice_Settings::clean()`; updates `alkamy_invoice_delivery` | `200` `{ delivery, status }`; `400` with `InvalidArgumentException` message |
| `/presets` | `GET`, `POST` | `{ presets: Array<{ heading, body, position, documents }> }` | Validates array payload (≤ 31 items, no row with both `heading` and `body` blank) then delegates to `Alkamy_Documents::clean_sections()`; updates `alkamy_presets` | `200` `{ presets, presetCount }`; `400` if payload is not an array, exceeds 31 rows, or contains a completely empty row (legacy rows with only heading or only body remain valid during reorder/delete) |

*Note:* Initial tab data is still hydrated in `window.alkamyInvoicingBoot` on page load (scoped to the active tab) so tabs paint immediately without an initial loading spinner; REST `GET` endpoints also support refreshing state and automated API tests.

---

## 7. Verification & Release Plan

- **Local automated checks:**
  - `npm run typecheck` (`tsc --noEmit`), `npm run build` (`wp-scripts build`), Vitest unit tests (dirty-state tracking, live invoice number formatting, preset reordering, legacy hash redirect).
  - Local `--wpds-*:` redefinition check (`rg -- '--wpds-[a-z-]+\s*:' assets/src/` -> 0 matches).
  - PHPUnit tests for `Alkamy_Rest` (permissions, nonce/capability rejection, sanitiser delegation, invalid logo/layout/prefix 400 errors, clean 200 saves).
  - All existing 17 standalone regressions (`bin/ci-regressions.sh`), `tests/plugin-check-gate.php`, `tests/package.php`, `tests/marketplace-package.php`, and `wp-plugin-qa`.
- **Browser / visual measurements (per `admin-ui-page-grammar.md`):**
  - Verify single `<h1>` (`15px / 20px / 600`), identical 32px header row height across all 5 tabs (no vertical jump when switching tabs), equal `24px` left alignment between header and content, and zero console/page errors across `1440px`, `768px`, and `390px`.
  - Verify Marketplace package omits `Payments` tab (non-SG store) and still builds cleanly.
- **Workflow & versioning:**
  - Clone `danielk-am/inline-order-editor-pro` locally, open GitHub Issue first, implement on a feature branch, bump SemVer to `1.5.0` (`inline-order-editor-pro.php`, `IOEFWP_VERSION`, `readme.txt`, `changelog.txt`, `package.json`), open a Tier 3 PR referencing the issue for human parity sign-off.

---

## 8. Left to the Builder

- Internal React file/component layout under `assets/src/` and TypeScript interfaces in `assets/src/types.ts`.
- Exact SCSS class names and responsive breakpoint styling details (provided all colours/spacing use `--wpds-*` tokens with published fallbacks and zero local `--wpds-*:` definitions).
- Unit test file organisation (Vitest and PHPUnit).
- Exact copy of inline confirmation dialogs and helper microcopy where behaviour is already specified above.
