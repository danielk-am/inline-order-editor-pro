# Alkamy Order Editor Pro — Multi-Tab WPDS Admin UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify `WooCommerce → Invoicing` (`woocommerce_page_alkamy-invoicing`) in `danielk-am/inline-order-editor-pro` (v1.5.0) into a server-routed multi-tab WPDS Admin UI backed by `alkamy-invoicing/v1` REST endpoints while keeping Tier 3 payment, OAuth, and order-level PDF handlers untouched.

**Architecture:** One visible `WooCommerce → Invoicing` submenu routes `?page=alkamy-invoicing&tab=documents|branding|delivery|presets|payments` (plus `?order_id=X` order mode) through `@wordpress/admin-ui` `Page`'s native `navigation` bar. Four settings tabs render in React (`DataViews`, `DataForm` / WPDS controls, `@wordpress/api-fetch`) delegating saves to a new `Alkamy_Rest` controller that calls existing validated PHP sanitisers; `Payments` and `order_id` modes retain their untouched server-side forms, with server `alkamy_notice_<uid>` transients displayed across all tabs.

**Tech Stack:** PHP 7.4+, WordPress 6.8+, WooCommerce 10.0+ (HPOS on/off), React / TypeScript, `@wordpress/admin-ui` (^3.4.1), `@wordpress/dataviews` (^22.3.1), `@wordpress/components` (^45.2.1), `@wordpress/theme` (^5.2.1), `@wordpress/api-fetch`, `@wordpress/icons`, `@wordpress/scripts` (^38.0.1), Vitest.

**Spec:** [invoicing-wpds-tabs-design.md](file:///Users/danielkam/.gemini/antigravity/brain/2945fa77-a36d-46ab-871c-7a045fcd1a0a/invoicing-wpds-tabs-design.md)

---

## Global Constraints

- **Platform floor:** PHP 7.4+ (no PHP 8.x syntax), WordPress 6.8+, WooCommerce 10.0+ (HPOS enabled and disabled).
- **Tier 3 boundary:** Do NOT modify `Alkamy_Admin::stripe_redirect()`, `connect_return()`, `handle()`, `Alkamy_Direct_Distribution::dismiss_hitpay()`, `Alkamy_Local_Pdf`, `Alkamy_Layout::html()`, `Alkamy_Invoice_Delivery`, or `Alkamy_Document_Numbers`.
- **Backward-compatible `admin-post.php`:** Keep `alkamy_document_brand`, `alkamy_invoice_delivery_settings`, and `alkamy_action` handlers registered and untouched.
- **Capabilities:** All REST routes enforce `current_user_can( 'manage_woocommerce' )`; layout assignment enforces `edit_post`, `alkamy_pdf_layout`, `publish`, and `Alkamy_Layout::validation_errors()`.
- **WPDS Admin UI grammar:** Single `<h1>` in `Page` (`15px / 20px / 600`), uniform `32px` header content row (`Button size="compact"`), equal `24px` (`--wpds-dimension-padding-2xl`) header/content left edge, hairline-separated settings groups on the page ground (no `.alkamy-card` boxes on settings tabs), `CustomSelectControl` (`__next40pxDefaultSize`) for dropdowns, zero local `--wpds-*:` redefinitions in `assets/src/`.
- **Bundling:** Root `@wordpress/dataviews` import (externalising `wp-components`), `@wordpress/api-fetch` externalised to `wp-api-fetch`, `@wordpress/theme` + `@wordpress/admin-ui` + `@wordpress/dataviews` + `@wordpress/icons` bundled via `webpack.config.js`.
- **Marketplace boundary:** Zero affiliate URLs/codes or Direct-only copy (`referral_code=`, `automattic.pxf.io`, `DANIEXCBRX`, `Legacy hosted document service`, `Optional setup with Alkamy`) outside `class-alkamy-direct-distribution.php`; `Payments` tab shown only when `class_exists( 'Alkamy_Direct_Distribution', false ) || Alkamy_Workspace::singapore_store()`.
- **Release hygiene:** `Issue -> PR` on `danielk-am/inline-order-editor-pro`; SemVer `1.5.0` aligned across `inline-order-editor-pro.php`, `IOEFWP_VERSION`, `readme.txt`, `changelog.txt`, `package.json`; compiled `build/index.*` + `build/style-index.*` shipped in ZIPs while dev/test files remain excluded in `.distignore`.

## Review Focus

1. **Unstubbed WP helpers in standalone CLI boundary tests:** `tests/invoicing-output-boundaries.php` calls `Alkamy_Admin::page()` with minimal stubs (no `sanitize_key()` / `wp_unslash()`). Guard helper calls in `Alkamy_Admin::active_tab()` -> pinned in Task 2 (`tests/invoicing-output-boundaries.php`, `tests/invoicing-tabs.php`).
2. **Read normalisation falsely arming Save (`isDirty`):** Default-filled `Alkamy_Layout::brand()`, `identity()`, and `Alkamy_Invoice_Settings::defaults()` must not trigger `Unsaved changes` on initial render -> pinned in Task 4 (`assets/src/__tests__/invoicingHelpers.test.ts`).
3. **Legacy single-field presets during reorder/delete:** Pre-existing `alkamy_presets` rows with only `heading` or only `body` (allowed by `Alkamy_Documents::clean_sections()`) must survive reorder/delete via `POST /presets`, while completely empty rows (`heading === '' && body === ''`) return `400` -> pinned in Task 3 (`tests/invoicing-rest.php`).
4. **Marketplace leakage & empty Payments tab:** Non-SG Marketplace installs (without `Alkamy_Direct_Distribution`) must omit the `Payments` tab entirely, and `build/index.js` + PHP must pass `tests/marketplace-package.php` -> pinned in Task 2 (`tests/invoicing-tabs.php`) and Task 8 (`tests/marketplace-package.php`).
5. **Invalid media attachment on `POST /branding`:** Submitting a non-raster (SVG/WebP), oversized (> 256 KB or > 2000×2000 px), or non-existent `logo_id` must return HTTP `400` without overwriting saved `alkamy_identity` or `alkamy_document_brand` -> pinned in Task 3 (`tests/invoicing-rest.php`).

---

## File Structure

- **Create:**
  - `modules/invoicing/includes/class-alkamy-rest.php` — `Alkamy_Rest` registering `alkamy-invoicing/v1` endpoints (`/layouts/assign`, `/branding`, `/delivery`, `/presets`).
  - `assets/src/utils/invoicingHelpers.ts` — Pure helpers: canonical dirty comparison, live invoice number preview formatter, preset validation/reordering, legacy hash-to-tab URL resolver.
  - `assets/src/__tests__/invoicingHelpers.test.ts` — Vitest unit tests for `invoicingHelpers.ts`.
  - `assets/src/components/DocumentsTab.tsx` — Flush `DataViews` for 5 document types + `Assign layout` WPDS modal.
  - `assets/src/components/BrandingTab.tsx` — 2-column hairline-separated branding/identity form, `wp.media` logo picker, sticky auto-refreshing sample `<iframe>`.
  - `assets/src/components/DeliveryTab.tsx` — `720px` left-aligned invoice email & monthly numbering form with WP Clever conflict notice and live next-number preview.
  - `assets/src/components/PresetsTab.tsx` — Flush `DataViews` for `alkamy_presets` + `Add/Edit preset` modal + move up/down + delete confirmation modal.
  - `tests/invoicing-tabs.php` — Standalone CLI tests for `Alkamy_Admin` tab routing, Marketplace conditional `Payments` tab, boot payload, and order-mode header cleanup.
  - `tests/invoicing-rest.php` — Standalone CLI tests for `Alkamy_Rest` capability checks, 400 validation errors, legacy preset preservation, and 200 saves.
- **Modify:**
  - `package.json`, `package-lock.json`, `.distignore` — Add `@wordpress/api-fetch`, `@wordpress/icons`, `vitest`; bump to `1.5.0`; exclude any dev test config.
  - `modules/invoicing/invoicing.php` — Load and initialise `Alkamy_Rest`.
  - `modules/invoicing/includes/class-alkamy-admin.php` — Add `active_tab()`, `available_tabs()`, `url( $id = 0, $tab = '' )`, tab-scoped `wpds_boot_payload()`, conditional media/legacy asset gating, tab-aware `page()` rendering, universal `alkamy_notice_<uid>` display.
  - `modules/invoicing/includes/class-alkamy-workspace.php` — Update `terms_presets()` link to `Alkamy_Admin::url( 0, 'presets' )`; remove duplicate `<h2>Order #…</h2>` and redundant back-link inside `page( $order )`.
  - `modules/invoicing/includes/class-alkamy-layout-editor.php` — Stop enqueuing `assets/brand.js` and global `wp_enqueue_media()` from `init()` on `woocommerce_page_alkamy-invoicing` (moved to `Alkamy_Admin::enqueue_wpds_assets()` gated to `tab=branding`); update redirect target in `save()` to `Alkamy_Admin::url( 0, 'branding' )`.
  - `modules/invoicing/includes/class-alkamy-invoice-settings.php` — Update redirect target in `save()` to `Alkamy_Admin::url( 0, 'delivery' )`.
  - `assets/src/types.ts`, `assets/src/components/InvoicingScreen.tsx`, `assets/src/style.scss` — Shared `Page` `navigation` shell, inline `Notice` stack, `beforeunload` dirty guard, active tab rendering, WPDS token styles.
  - `bin/ci-regressions.sh` — Add `invoicing-tabs` and `invoicing-rest` to the regression loop.
  - `inline-order-editor-pro.php`, `readme.txt`, `changelog.txt`, `build/*` — Version bump to `1.5.0` and compiled assets.

---

### Task 1: Local Clone, GitHub Issue, Feature Branch & Dev Tooling

**Files:**
- Modify: `package.json`
- Modify: `.distignore` (only if `vitest.config.ts` is needed)
- Copy (for repo traceability): `docs/superpowers/specs/2026-12-23-invoicing-wpds-tabs-design.md`, `docs/superpowers/plans/2026-12-23-invoicing-wpds-tabs-plan.md`

**Interfaces:**
- Produces: Local repo at `/Users/danielkam/Documents/inline-order-editor-pro` on branch `feat/wpds-invoicing-tabs`, open GitHub Issue `#<n>`, working `npm run typecheck`, `npm run build`, `npm test`, and `bin/ci-regressions.sh`.

- [ ] **Step 1: Clone `danielk-am/inline-order-editor-pro` locally and check open issues**

Run:
```bash
gh issue list --repo danielk-am/inline-order-editor-pro --state all --limit 20
git clone https://github.com/danielk-am/inline-order-editor-pro.git /Users/danielkam/Documents/inline-order-editor-pro
```
Expected: Clean checkout of `main` at v1.4.0 (`03f8094`) with no duplicate open issue for v1.5.0 WPDS tabs.

- [ ] **Step 2: Create the GitHub Issue (`Issue -> PR`) and checkout feature branch**

Run:
```bash
gh issue create --repo danielk-am/inline-order-editor-pro \
  --title "Unify WooCommerce Invoicing screen into multi-tab WPDS Admin UI (v1.5.0)" \
  --body "Implement server-routed WPDS tabs (Documents & Layouts, Branding, Invoice Emails, Presets, conditional Payments) backed by alkamy-invoicing/v1 REST endpoints while keeping Tier 3 Stripe/OAuth/PDF handlers untouched."
cd /Users/danielkam/Documents/inline-order-editor-pro && git checkout -b feat/wpds-invoicing-tabs
```
Expected: Issue URL returned and local repo on `feat/wpds-invoicing-tabs`.

- [ ] **Step 3: Install npm dependencies including `@wordpress/api-fetch`, `@wordpress/icons`, and `vitest`**

Update `package.json` to add `@wordpress/api-fetch` (`^8.4.1`) and `@wordpress/icons` (`^10.17.0`) under `dependencies`, `vitest` (`^3.2.4` or latest compatible with local Node) under `devDependencies`, and `"test": "vitest run"` under `scripts`.
Run:
```bash
cd /Users/danielkam/Documents/inline-order-editor-pro && npm install
```
Expected: Clean `node_modules` install and updated `package-lock.json`.

- [ ] **Step 4: Verify baseline checks pass before making feature changes**

Run:
```bash
cd /Users/danielkam/Documents/inline-order-editor-pro && npm run typecheck && npm run build && bash bin/ci-regressions.sh
```
Expected: `tsc --noEmit` exits 0, `wp-scripts build` succeeds, all 17 existing regression checks PASS.

- [ ] **Step 5: Commit spec, plan, and tooling baseline**

Copy design doc and plan into `docs/superpowers/specs/` and `docs/superpowers/plans/`, then commit:
```bash
git add package.json package-lock.json docs/superpowers/
git commit -m "chore: add WPDS API/icon deps, vitest, and v1.5.0 design docs"
```

---

### Task 2: Server-Routed Tabs, Boot Payload, Asset Gating & Order Mode Cleanup

**Files:**
- Modify: `modules/invoicing/includes/class-alkamy-admin.php`
- Modify: `modules/invoicing/includes/class-alkamy-workspace.php`
- Modify: `modules/invoicing/includes/class-alkamy-layout-editor.php`
- Modify: `modules/invoicing/includes/class-alkamy-invoice-settings.php`
- Create: `tests/invoicing-tabs.php`
- Modify: `bin/ci-regressions.sh`

**Interfaces:**
- Produces (PHP):
  - `Alkamy_Admin::available_tabs(): array` — ordered list of tab definitions `array( array( 'slug' => string, 'label' => string, 'href' => string ), ... )` (`documents`, `branding`, `delivery`, `presets`, plus `payments` only when `class_exists( 'Alkamy_Direct_Distribution', false ) || Alkamy_Workspace::singapore_store()`).
  - `Alkamy_Admin::active_tab(): string` — returns validated `$_GET['tab']` against `available_tabs()`, defaulting to `'documents'`; safe when `sanitize_key()` is not defined.
  - `Alkamy_Admin::url( $id = 0, $tab = '' ): string` — returns `admin.php?page=alkamy-invoicing` with `order_id` when `$id > 0` or `tab` when `$tab !== ''` and `$id === 0`.
  - `Alkamy_Admin::document_type_row( string $type ): array` — builds one `DocumentTypeRow` array (reused by both `wpds_boot_payload()` and `Alkamy_Rest::assign_layout()`).
  - `window.alkamyInvoicingBoot` payload fields added to existing contract:
    - `activeTab: 'documents' | 'branding' | 'delivery' | 'presets' | 'payments'`
    - `tabs: Array<{ slug: string; label: string; href: string }>`
    - `restNamespace: 'alkamy-invoicing/v1'`
    - `isSingaporeStore: boolean`
    - `sampleBaseUrl: string` (nonce-protected `alkamy_layout_sample` URL)
    - `currentYear: string`, `currentMonth: string`
    - `availableLayouts: Array<{ id: number; title: string; editUrl: string }>` (populated on `documents`)
    - `branding: { identity: IdentitySettings; brand: BrandSettings; logoUrl: string; logoTitle: string }` (populated on `branding`)
    - `delivery: { enabled: boolean; email_ids: string[]; numbering_prefix: string; number_padding: number; emailLabels: Record<string, string>; wpCleverConflict: boolean }` (populated on `delivery`)
    - `presets: PresetRow[]` (populated on `presets`)

- [ ] **Step 1: Write failing CLI test `tests/invoicing-tabs.php`**

Create `tests/invoicing-tabs.php` stubbing minimal WP/WC helpers (including a toggle for `Alkamy_Direct_Distribution` and Singapore store country) asserting:
1. Default `Alkamy_Admin::active_tab()` returns `'documents'` when `$_GET['tab']` is unset or unknown (`'unknown'`).
2. `Alkamy_Admin::available_tabs()` returns 4 tabs (`documents`, `branding`, `delivery`, `presets`) when `Alkamy_Direct_Distribution` is absent and base country is `'US'`, and 5 tabs (adding `payments`) when base country is `'SG'`.
3. `Alkamy_Admin::url( 0, 'presets' )` contains `page=alkamy-invoicing` and `tab=presets` (and omits `order_id=0`); `Alkamy_Admin::url( 42 )` contains `order_id=42`.
4. `Alkamy_Admin::page()` on `tab=documents` does NOT render legacy `<section class="alkamy-card" id="document-design">` or `id="invoice-delivery"` or `id="alkamy-presets"`, while STILL outputting an `esc_html()`-escaped transient `alkamy_notice_<uid>`.
5. `Alkamy_Admin::page()` on `tab=payments` (when SG store) renders the `InvoiceNow` section inside `.alkamy-inv-workspace--payments`.
6. `Alkamy_Workspace::page( $order )` does NOT output a duplicate `<h2>Order ` heading (while keeping `.alkamy-columns` and document sections intact).

- [ ] **Step 2: Run test to verify it fails**

Run: `php tests/invoicing-tabs.php`
Expected: FAIL (missing `Alkamy_Admin::available_tabs()` / `active_tab()` and legacy cards still rendered).

- [ ] **Step 3: Implement tab routing, boot payload, asset gating, and header cleanup**

- In `modules/invoicing/includes/class-alkamy-admin.php`:
  - Add `available_tabs()` and `active_tab()` (guarding `function_exists( 'sanitize_key' )` and `function_exists( 'wp_unslash' )`).
  - Update `url( $id = 0, $tab = '' )` keeping `url()` (no args) and `url( $id )` backward-compatible.
  - Update `enqueue_wpds_assets( $hook_suffix )`: call `wp_enqueue_media()` ONLY when `0 === $order_id && 'branding' === self::active_tab()`.
  - Expand `wpds_boot_payload()` with `activeTab`, `tabs`, `restNamespace`, `isSingaporeStore`, `sampleBaseUrl`, `currentYear`, `currentMonth`, and tab-scoped data (`availableLayouts`, `branding`, `delivery`, `presets`).
  - Update `page()`:
    - Enqueue legacy `modules/invoicing/assets/admin.css` and `admin.js` ONLY when `$order_id > 0` or `'payments' === $active_tab`.
    - Always output `alkamy_notice_<uid>` transient via `esc_html()` when present (preserving `tests/invoicing-output-boundaries.php`).
    - When `$order_id > 0`: render `.alkamy-inv-workspace--order` without the redundant `Connection and presets` back-link; call `self::order_page( $order )` (or inaccessible message if invalid order).
    - When `$order_id === 0 && 'payments' === $active_tab`: render `.alkamy-inv-workspace--payments` with `Alkamy_Direct_Distribution::render()` (if loaded) and SG `InvoiceNow` section using hairline wrappers (no `.alkamy-card`).
    - When `$order_id === 0` on `documents|branding|delivery|presets`: do NOT render `settings_page()` legacy forms.
  - Leave `stripe_redirect()`, `connect_return()`, `handle()`, `local_record()`, `email_body()`, `layout_preview()`, `sync_order()`, and `schedule()` untouched.
- In `modules/invoicing/includes/class-alkamy-workspace.php`:
  - Remove the leading `<h2>Order %s</h2><p><a href="...">Edit order details and items</a></p>` from `page( $order )` (already shown in WPDS `Page` header + `Edit Order` primary CTA).
  - Point `terms_presets()` link to `Alkamy_Admin::url( 0, 'presets' )`.
- In `modules/invoicing/includes/class-alkamy-layout-editor.php`:
  - Remove `woocommerce_page_alkamy-invoicing` enqueue of `wp_enqueue_media()` + `assets/brand.js` from `init()` (handled conditionally in `Alkamy_Admin::enqueue_wpds_assets()`).
  - Update `save()` redirect to `Alkamy_Admin::url( 0, 'branding' )`.
- In `modules/invoicing/includes/class-alkamy-invoice-settings.php`:
  - Update `save()` redirect to `Alkamy_Admin::url( 0, 'delivery' )`.
- Add `invoicing-tabs` to `bin/ci-regressions.sh`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `php tests/invoicing-tabs.php && php tests/invoicing-output-boundaries.php && bash bin/ci-regressions.sh`
Expected: PASS on all new and existing regression checks.

- [ ] **Step 5: Commit**

```bash
git add modules/invoicing/includes/class-alkamy-admin.php \
  modules/invoicing/includes/class-alkamy-workspace.php \
  modules/invoicing/includes/class-alkamy-layout-editor.php \
  modules/invoicing/includes/class-alkamy-invoice-settings.php \
  tests/invoicing-tabs.php bin/ci-regressions.sh
git commit -m "feat(invoicing): add server-routed WPDS tabs, boot payload, and order-header cleanup"
```

---

### Task 3: Namespaced REST API (`alkamy-invoicing/v1`)

**Files:**
- Create: `modules/invoicing/includes/class-alkamy-rest.php`
- Modify: `modules/invoicing/invoicing.php`
- Create: `tests/invoicing-rest.php`
- Modify: `bin/ci-regressions.sh`

**Interfaces:**
- Consumes: `Alkamy_Documents::TYPES`, `Alkamy_Documents::clean_sections()`, `Alkamy_Layout::identity()`, `Alkamy_Layout::brand()`, `Alkamy_Layout::clean_brand()`, `Alkamy_Layout::raster()`, `Alkamy_Layout::preset()`, `Alkamy_Layout::validation_errors()`, `Alkamy_Invoice_Settings::defaults()`, `Alkamy_Invoice_Settings::clean()`, `Alkamy_Invoice_Delivery::settings()`, `Alkamy_Admin::document_type_row( string $type )` (extract small public helper on `Alkamy_Admin` or share in `Alkamy_Rest`).
- Produces (REST routes under `alkamy-invoicing/v1`, permission `current_user_can( 'manage_woocommerce' )`):
  - `POST /alkamy-invoicing/v1/layouts/assign` — body `{ documentType: string, layoutId: int }` → `200` `DocumentTypeRow` | `400` | `403`.
  - `GET /alkamy-invoicing/v1/branding` & `POST /alkamy-invoicing/v1/branding` — body `{ identity: {...}, brand: {...} }` → `200` `{ identity, brand, logoUrl, logoTitle }` | `400` (invalid logo without mutating options).
  - `GET /alkamy-invoicing/v1/delivery` & `POST /alkamy-invoicing/v1/delivery` — body `{ enabled: bool, email_ids: string[], numbering_prefix: string, number_padding: int }` → `200` `{ delivery, status }` | `400` (`InvalidArgumentException` message).
  - `GET /alkamy-invoicing/v1/presets` & `POST /alkamy-invoicing/v1/presets` — body `{ presets: PresetRow[] }` → `200` `{ presets, presetCount }` | `400` (non-array, `> 31` items, or any row with both `heading` and `body` blank after trim).

- [ ] **Step 1: Write failing CLI test `tests/invoicing-rest.php`**

Create `tests/invoicing-rest.php` with minimal `WP_REST_Request` / `WP_Error` stubs asserting:
1. `Alkamy_Rest::can_manage()` returns `false` when `current_user_can( 'manage_woocommerce' )` is `false`, `true` when `true`.
2. `POST /layouts/assign`:
   - Rejects unknown `documentType` with `400`.
   - Rejects uneditable or unpublished `alkamy_pdf_layout` post with `403`/`400`.
   - Rejects custom layout failing `Alkamy_Layout::validation_errors()` with `400` listing missing areas.
   - Assigns `0` (house layout) or valid published layout ID, updates `alkamy_layout_templates`, and returns `200` with updated `DocumentTypeRow`.
3. `POST /branding`:
   - Rejects `logo_id > 0` when `Alkamy_Layout::raster( $logo_id )` returns `''` with `400`, leaving existing `alkamy_identity` and `alkamy_document_brand` options untouched.
   - Saves valid `identity` (filtering `uen`/`peppolId` safely) and `Alkamy_Layout::clean_brand( $brand )`, returning `200` with `{ identity, brand, logoUrl, logoTitle }`.
4. `POST /delivery`:
   - Rejects invalid prefix (missing `{month}`) or out-of-range padding (`11`) via `Alkamy_Invoice_Settings::clean()` with `400`.
   - Saves valid delivery settings, returning `200` with `{ delivery, status: { autoDeliveryEnabled, autoDeliveryEmailCount } }`.
5. `POST /presets`:
   - Rejects non-array `presets`, `> 31` rows, or a row with both `heading` and `body` blank with `400`.
   - Preserves a legacy row that has only `heading` (blank `body`) or only `body` (blank `heading`) during reorder/delete and returns `200` with `{ presets, presetCount }` normalised via `Alkamy_Documents::clean_sections()`.

- [ ] **Step 2: Run test to verify it fails**

Run: `php tests/invoicing-rest.php`
Expected: FAIL (`class-alkamy-rest.php` does not exist).

- [ ] **Step 3: Implement `modules/invoicing/includes/class-alkamy-rest.php` and register in `invoicing.php`**

- Implement `Alkamy_Rest` (PHP 7.4 compatible, `register_routes()` hooked on `rest_api_init`, `NAMESPACE = 'alkamy-invoicing/v1'`).
- On `POST /branding`, validate `Alkamy_Layout::raster( $brand['logo_id'] )` BEFORE writing either `alkamy_identity` or `alkamy_document_brand` so invalid logos never partially overwrite saved data.
- On `POST /presets`, validate `is_array( $rows )`, `count( $rows ) <= 31`, and reject any non-array item or item where both trimmed `heading` and trimmed `body` are `''` with `400`; otherwise persist `Alkamy_Documents::clean_sections( $rows )` with `autoload = false`.
- Require and call `Alkamy_Rest::init()` inside `modules/invoicing/invoicing.php`.
- Add `invoicing-rest` to `bin/ci-regressions.sh`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `php tests/invoicing-rest.php && bash bin/ci-regressions.sh`
Expected: PASS on all REST and existing regression checks.

- [ ] **Step 5: Commit**

```bash
git add modules/invoicing/includes/class-alkamy-rest.php \
  modules/invoicing/invoicing.php \
  tests/invoicing-rest.php bin/ci-regressions.sh
git commit -m "feat(invoicing): add alkamy-invoicing/v1 REST endpoints for layouts, branding, delivery, and presets"
```

---

### Task 4: Shared WPDS Tab Shell, Pure Helpers & Vitest Suite

**Files:**
- Modify: `assets/src/types.ts`
- Create: `assets/src/utils/invoicingHelpers.ts`
- Create: `assets/src/__tests__/invoicingHelpers.test.ts`
- Modify: `assets/src/components/InvoicingScreen.tsx`
- Modify: `assets/src/style.scss`

**Interfaces:**
- Consumes: `window.alkamyInvoicingBoot` from Task 2; `@wordpress/admin-ui` `Page` `navigation` prop (`{ items, currentHref, ariaLabel }`).
- Produces (TypeScript):
  - `assets/src/types.ts`: `InvoicingTabSlug`, `InvoicingTabItem`, `LayoutOption`, `IdentitySettings`, `BrandSettings`, `BrandingState`, `DeliverySettings`, `PresetRow`, updated `InvoicingBootPayload`.
  - `assets/src/utils/invoicingHelpers.ts`:
    - `isBrandingDirty( saved: BrandingState, draft: BrandingState ): boolean`
    - `isDeliveryDirty( saved: DeliverySettings, draft: DeliverySettings ): boolean`
    - `formatInvoicePreviewNumber( prefix: string, padding: number, year: string, month: string ): string`
    - `reorderPresets( rows: PresetRow[], fromIndex: number, toIndex: number ): PresetRow[]`
    - `validatePresetDraft( draft: PresetRow ): string | null`
    - `resolveLegacyHashRedirect( search: string, hash: string, tabs: InvoicingTabItem[] ): string | null`
  - `InvoicingScreen.tsx`: shared `Page` shell managing `status` badges, inline `Notice` feedback (`onNotice`), header `actions` slot per tab, and `beforeunload` registration when `isDirty === true`.

- [ ] **Step 1: Write failing Vitest tests in `assets/src/__tests__/invoicingHelpers.test.ts`**

Write tests verifying:
1. `isBrandingDirty`: identical normalised initial object returns `false` (never armed on read normalisation); changing `brand.paper` or `identity.name` returns `true`; reverting returns `false`.
2. `isDeliveryDirty`: identical object with reordered `email_ids` returns `false`; toggling `enabled` or changing `numbering_prefix` returns `true`.
3. `formatInvoicePreviewNumber( '{year}{month}-', 6, '2026', '12' )` returns `'202612-000001'`; custom `'INV/{year}/{month}/'` with padding `4` returns `'INV/2026/12/0001'`.
4. `reorderPresets`: swaps indices immutably without mutating input array; out-of-bounds indices return unchanged array.
5. `validatePresetDraft`: rejects blank heading or blank body with a user-readable error; accepts valid heading + body even when `documents` is empty.
6. `resolveLegacyHashRedirect`: maps `#document-design` -> `branding` href, `#invoice-delivery` -> `delivery` href, `#alkamy-presets` -> `presets` href ONLY when `search` has no `tab=` parameter; returns `null` when `tab=` is already present or hash is unknown.

- [ ] **Step 2: Run Vitest to verify tests fail**

Run: `npm test`
Expected: FAIL (`invoicingHelpers` module not found).

- [ ] **Step 3: Implement `types.ts`, `invoicingHelpers.ts`, shared `InvoicingScreen.tsx` shell, and WPDS SCSS**

- Define complete strict TypeScript interfaces in `assets/src/types.ts`.
- Implement all 6 pure functions in `assets/src/utils/invoicingHelpers.ts`.
- Refactor `assets/src/components/InvoicingScreen.tsx`:
  - On mount (when `boot.mode === 'settings'`), call `resolveLegacyHashRedirect( window.location.search, window.location.hash, boot.tabs )` and `window.location.replace( target )` if matched.
  - Register `beforeunload` listener ONLY while `isDirty === true`.
  - Render `<Page title={ pageTitle } badges={ badges } subTitle={ pageSubTitle } actions={ headerActions } navigation={ navigation }>`.
  - Render inline `<Notice>` stack (`padding: 16px 24px 0`) for REST success/error messages.
  - Dispatch `documents`, `branding`, `delivery`, `presets` tabs cleanly (placeholder stubs replaced in Tasks 5–7; `payments` and `order` render their server-rendered sibling workspace below `<Page>`).
  - Replace custom inline `MoreVerticalIcon` SVG with `moreVertical` from `@wordpress/icons`.
- Update `assets/src/style.scss`:
  - Add hairline-separated settings group classes (`.alkamy-inv-settings`, `.alkamy-inv-section`, `.alkamy-inv-section + .alkamy-inv-section` top border), `720px` left-aligned measure (`.alkamy-inv-measure`), 2-column branding grid (`.alkamy-inv-branding-grid`), modal layout (`.alkamy-inv-modal`), unsaved-state label (`.alkamy-inv-unsaved`), and hairline restyling for `.alkamy-inv-workspace--payments`.
  - Keep `scrollbar-gutter: stable;` on `.alkamy-inv-shell` and zero local `--wpds-*:` variable declarations.

- [ ] **Step 4: Run Vitest, typecheck, and token audit**

Run: `npm test && npm run typecheck && ! rg -- '--wpds-[a-z-]+\s*:' assets/src/`
Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, zero local `--wpds-*:` redefinitions.

- [ ] **Step 5: Commit**

```bash
git add assets/src/types.ts assets/src/utils/invoicingHelpers.ts \
  assets/src/__tests__/invoicingHelpers.test.ts \
  assets/src/components/InvoicingScreen.tsx assets/src/style.scss
git commit -m "feat(invoicing): build shared WPDS Page navigation shell, helpers, and unit tests"
```

---

### Task 5: `Documents & Layouts` Tab + Assign Layout Modal

**Files:**
- Create: `assets/src/components/DocumentsTab.tsx`
- Modify: `assets/src/components/InvoicingScreen.tsx`

**Interfaces:**
- Consumes: `boot.documentTypes`, `boot.availableLayouts`, `boot.newLayoutUrl`, `POST /alkamy-invoicing/v1/layouts/assign` (Task 3), `onNotice` callback (Task 4).
- Produces: `DocumentsTab` component rendering flush `<DataViews>` and `Assign layout` WPDS `Modal` with `CustomSelectControl` (`__next40pxDefaultSize`).

- [ ] **Step 1: Implement `DocumentsTab.tsx` and wire into `InvoicingScreen.tsx`**

- Move the 5-row document types `<DataViews>` from `InvoicingScreen.tsx` into `DocumentsTab.tsx` (stateful `rows` initialised from `boot.documentTypes`).
- Row actions:
  1. `Preview sample` (`isPrimary: true`) — opens `item.sampleUrl` in new tab.
  2. `Assign layout` — opens WPDS `Modal` for `selectedDoc`, displaying `CustomSelectControl` (`__next40pxDefaultSize`) with `Folio house layout` (`key: '0'`) + every entry in `boot.availableLayouts`, plus a link to `boot.newLayoutUrl` (`Create a custom block layout`).
  3. `Edit block layout` — eligible when `item.layoutEditUrl` is non-empty; navigates to Block Editor.
- Modal submit calls `apiFetch( { path: '/alkamy-invoicing/v1/layouts/assign', method: 'POST', data: { documentType: selectedDoc.id, layoutId } } )`.
  - On `200`: update the matching `DocumentTypeRow` in state, close modal, call `onNotice( 'success', ... )`.
  - On error (`400`/`403`): display the exact server error message inside an inline modal `<Notice status="error">` without closing the modal.
- Wire `DocumentsTab` into `InvoicingScreen.tsx` for `activeTab === 'documents'`.

- [ ] **Step 2: Verify typecheck and build**

Run: `npm run typecheck && npm run build`
Expected: `tsc --noEmit` exits 0; `build/index.js` and `build/index.asset.php` compile cleanly with `wp-api-fetch` and `wp-components` externalised.

- [ ] **Step 3: Commit**

```bash
git add assets/src/components/DocumentsTab.tsx assets/src/components/InvoicingScreen.tsx
git commit -m "feat(invoicing): add Documents & Layouts tab with REST layout assignment modal"
```

---

### Task 6: `Branding` Tab + WP Media Logo Picker + Sticky Auto-Refreshing Preview

**Files:**
- Create: `assets/src/components/BrandingTab.tsx`
- Modify: `assets/src/components/InvoicingScreen.tsx`

**Interfaces:**
- Consumes: `boot.branding`, `boot.isSingaporeStore`, `boot.sampleBaseUrl`, `isBrandingDirty` (Task 4), `POST /alkamy-invoicing/v1/branding` (Task 3), `onDirtyChange`, `onRegisterSave`, `onNotice` callbacks from `InvoicingScreen.tsx`.
- Produces: `BrandingTab` component with 2-column responsive layout, WP Media logo picker, header Save binding, and auto-refreshing sandboxed preview `<iframe>`.

- [ ] **Step 1: Implement `BrandingTab.tsx` and wire into `InvoicingScreen.tsx`**

- Maintain `saved` (initialised from `boot.branding`) and `draft` state; compute `dirty = isBrandingDirty( saved, draft )` and sync to `InvoicingScreen` via `onDirtyChange( dirty )` so `Page` `actions` renders `Unsaved changes` + compact primary `Save branding` button (disabled when `! dirty || isSaving`).
- **Left column (3 hairline-separated settings groups on page ground):**
  1. `Company details`: `TextControl` (`name`, `gst`, plus `uen` and `peppolId` when `boot.isSingaporeStore`), `TextareaControl` (`address`).
  2. `Logo & contact`: preview `<img>` (when `logoUrl` present, `max-width: 240px; max-height: 80px; object-fit: contain`), `Choose logo` button opening `window.wp.media( { title, library: { type: [ 'image/png', 'image/jpeg' ] }, multiple: false } )` to set `brand.logo_id` + preview thumbnail/title, `Remove logo` button clearing `logo_id` to `0`, helper copy (`PNG or JPEG, up to 256 KB and 2000 × 2000 pixels`), `TextControl` (`type="number"`, `min=40`, `max=180`) for `logo_width`, and `TextControl` for `phone`, `email`, `website`, `prepared_by`.
  3. `Paper, spacing & footer`: `CustomSelectControl` (`__next40pxDefaultSize`) for `paper` (`a4` / `letter`), `density` (`standard` / `compact`), `footer_type` (`signature` / `text` / `company` / `none`), and `TextareaControl` for `footer`.
- **Right column (sticky preview):**
  - `CustomSelectControl` (`__next40pxDefaultSize`) for preview document type (`invoice`, `quotation`, `packing_slip`, `delivery_order`, `credit_note`).
  - Sandboxed `<iframe sandbox="" title="..." src={ previewSrc } />` where `previewSrc` appends `&type=<previewType>&_v=<previewVersion>` to `boot.sampleBaseUrl`.
- Saving calls `apiFetch( { path: '/alkamy-invoicing/v1/branding', method: 'POST', data: { identity: draft.identity, brand: draft.brand } } )`:
  - On `200`: update both `saved` and `draft` from response, increment `previewVersion` to refresh iframe, clear dirty state, call `onNotice( 'success', ... )`.
  - On `400`/error: preserve `draft`, call `onNotice( 'error', err.message )`.

- [ ] **Step 2: Verify typecheck, unit tests, and build**

Run: `npm test && npm run typecheck && npm run build`
Expected: All pass with 0 errors.

- [ ] **Step 3: Commit**

```bash
git add assets/src/components/BrandingTab.tsx assets/src/components/InvoicingScreen.tsx
git commit -m "feat(invoicing): add Branding WPDS tab with media logo picker and auto-refreshing preview"
```

---

### Task 7: `Invoice Emails` (`DeliveryTab`) & `Presets` (`PresetsTab`) Tabs

**Files:**
- Create: `assets/src/components/DeliveryTab.tsx`
- Create: `assets/src/components/PresetsTab.tsx`
- Modify: `assets/src/components/InvoicingScreen.tsx`

**Interfaces:**
- Consumes: `boot.delivery`, `boot.presets`, `boot.currentYear`, `boot.currentMonth`, `isDeliveryDirty`, `formatInvoicePreviewNumber`, `reorderPresets`, `validatePresetDraft` (Task 4), `POST /alkamy-invoicing/v1/delivery` & `POST /alkamy-invoicing/v1/presets` (Task 3), `onStatusChange`, `onDirtyChange`, `onRegisterSave`, `onNotice` callbacks from `InvoicingScreen.tsx`.
- Produces: `DeliveryTab` and `PresetsTab` wired into `InvoicingScreen.tsx`.

- [ ] **Step 1: Implement `DeliveryTab.tsx`**

- Render inside `.alkamy-inv-measure` (`max-width: 720px`, left-aligned at `24px` padding).
- Group 1 (`Automatic attachments`):
  - Conditional `<Notice status="warning" isDismissible={ false }>` when `boot.delivery.wpCleverConflict` is true.
  - `ToggleControl` (`Attach PDF invoices automatically`) and `CheckboxControl` group for `boot.delivery.emailLabels`.
- Group 2 (`Invoice numbering`, hairline-separated):
  - `TextControl` for `numbering_prefix` (`maxLength=60`) and `TextControl` (`type="number"`, `min=2`, `max=10`) for `number_padding`.
  - Live formatted preview line using `formatInvoicePreviewNumber( draft.numbering_prefix, draft.number_padding, boot.currentYear, boot.currentMonth )`.
- Header Save calls `POST /alkamy-invoicing/v1/delivery`; on `200`, updates `saved`/`draft`, updates `Page` header `Auto-attach` badge live via `onStatusChange`, and calls `onNotice( 'success', ... )`.

- [ ] **Step 2: Implement `PresetsTab.tsx`**

- Render flush `<DataViews>` directly inside `<Page>` listing `presets` (`Heading`, `Position` badge, `Documents` tags, `Content` single-line excerpt).
- When `presets.length === 0`, show clean empty state with primary `Add preset` button.
- Header primary CTA `Add preset` and row action `Edit` open WPDS `Modal` with:
  - `TextControl` Heading (required, max 120),
  - `CustomSelectControl` Position (`before_items`, `after_items`, `footer`) + compact visual position strip highlighting the chosen zone relative to `Item table` and `Totals / payment`,
  - `TextareaControl` Markdown content (required, max 10,000) + Markdown syntax helper,
  - `CheckboxControl` group for all 5 document types (all 5 checked on new preset; inline helper note if 0 checked).
- Validate modal draft with `validatePresetDraft( draft )` before calling `POST /alkamy-invoicing/v1/presets`.
- Row actions `Move up` (`index > 0`), `Move down` (`index < presets.length - 1`), and `Delete` (confirmation `Modal`, `isDestructive: true`) compute the next array via `reorderPresets()` / filter and persist via `POST /alkamy-invoicing/v1/presets`, updating state + `onNotice` on `200`.

- [ ] **Step 3: Wire both tabs into `InvoicingScreen.tsx` and verify**

Run: `npm test && npm run typecheck && npm run build`
Expected: All Vitest tests PASS, `tsc --noEmit` exits 0, `wp-scripts build` succeeds.

- [ ] **Step 4: Commit**

```bash
git add assets/src/components/DeliveryTab.tsx assets/src/components/PresetsTab.tsx \
  assets/src/components/InvoicingScreen.tsx
git commit -m "feat(invoicing): add Invoice Emails and Presets WPDS tabs"
```

---

### Task 8: Version Bump (`1.5.0`), Packaging, QA, Measured Browser Checks & Tier 3 PR

**Files:**
- Modify: `inline-order-editor-pro.php` (`Version: 1.5.0`, `IOEFWP_VERSION = '1.5.0'`)
- Modify: `readme.txt` (`Stable tag: 1.5.0`, changelog entry)
- Modify: `changelog.txt` (`2026-12-23 - version 1.5.0` entry at top)
- Modify: `package.json` (`"version": "1.5.0"`)
- Rebuild: `build/*`

**Interfaces:**
- Produces: Clean `1.5.0` Direct + Marketplace ZIPs, passing `wp-plugin-qa` + regression suites + measured WPDS browser checks, and a Tier 3 PR on `danielk-am/inline-order-editor-pro` referencing the GitHub Issue.

- [ ] **Step 1: Bump SemVer to `1.5.0` and rebuild production assets**

Update version strings in `inline-order-editor-pro.php`, `readme.txt`, `changelog.txt`, and `package.json`.
Run:
```bash
npm test && npm run typecheck && npm run build
```
Expected: All tests pass and compiled `build/index.js`, `build/index.css`, `build/style-index.css`, `build/index.asset.php` are up to date.

- [ ] **Step 2: Run full static, security, regression, and packaging verification**

Run:
```bash
! rg -- '--wpds-[a-z-]+\s*:' assets/src/
find includes modules/invoicing/includes inline-order-editor-pro.php uninstall.php build/index.asset.php -name '*.php' -print0 | xargs -0 -n1 php -l
bash bin/ci-regressions.sh
php tests/plugin-check-gate.php
bash bin/build.sh
bash bin/build-marketplace.sh
php tests/package.php build/inline-order-editor-pro
php tests/package.php build/marketplace/inline-order-editor-pro
php tests/marketplace-package.php build/marketplace/inline-order-editor-pro build/inline-order-editor-pro
```
Expected: Every check exits 0 with zero failures; Marketplace package omits `class-alkamy-direct-distribution.php` and passes affiliate/promotional scan; Direct and Marketplace ZIPs ship `build/index.*` + `build/style-index.*` and exclude `assets/src`, `node_modules`, `tests`, `docs`.

- [ ] **Step 3: Run `wp-plugin-qa` and verify live/browser WPDS measurements**

Run local `wp-plugin-qa` (`wpqa-local.sh`) and verify rendered `WooCommerce → Invoicing` tabs in a local WordPress Studio / Playground environment (recording computed box measurements per `admin-ui-page-grammar.md`):
- Single `<h1>` (`15px / 20px / 600`) on every tab.
- Identical header content row height (`32px`) across `Documents & Layouts`, `Branding`, `Invoice Emails`, `Presets`, and `Payments` (no vertical shift when switching tabs).
- Equal `24px` left edge between `Page` header and tab content.
- Live REST save verification for `Assign layout`, `Branding` (with iframe refresh), `Invoice Emails` (with live header badge update), and `Presets` (add, edit, move up/down, delete), plus zero console/page errors at `1440px`, `768px`, and `390px`.

- [ ] **Step 4: Confirm untouched Tier 3 diff and open Tier 3 Pull Request**

Run:
```bash
git diff main -- modules/invoicing/includes/class-alkamy-service.php \
  modules/invoicing/includes/class-alkamy-local-pdf.php \
  modules/invoicing/includes/class-alkamy-invoice-delivery.php \
  modules/invoicing/includes/class-alkamy-document-numbers.php \
  modules/invoicing/includes/class-alkamy-direct-distribution.php
```
Expected: Empty diff on all 5 core payment/PDF/delivery files, and zero changes to `Alkamy_Admin::stripe_redirect()`, `connect_return()`, or `handle()`.

Commit release metadata + `build/*`, push `feat/wpds-invoicing-tabs`, and open a Tier 3 PR (`Closes #<n>`) with the Human Tier 3 Parity Checklist (no auto-merge).
