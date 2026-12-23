<?php
/**
 * CLI regression tests for IOEFWP_Order_Builder_Admin, classic Edit Order link-through,
 * capability gating, boot payload contracts, and return_to=order_builder redirects.
 */
if ( 'cli' !== PHP_SAPI ) {
	exit;
}

define( 'ABSPATH', dirname( __DIR__ ) . '/' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );
define( 'IOEFWP_VERSION', '1.6.0' );
define( 'ALKAMY_INVOICING_FILE', dirname( __DIR__ ) . '/modules/invoicing/invoicing.php' );

$GLOBALS['ob_state'] = array(
	'caps'             => array(),
	'orders'           => array(),
	'hooks'            => array(),
	'submenus'         => array(),
	'enqueued_styles'  => array(),
	'enqueued_scripts' => array(),
	'inline_scripts'   => array(),
	'transient'        => '',
	'options'          => array(),
	'hpos'             => true,
	'wp_die_code'      => 0,
	'wp_die_msg'       => '',
	'base_country'     => 'SG',
	'prices_inc_tax'   => false,
	'invoice_mode'     => false,
	'posts'            => array(),
);

function ob_assert( $ok, $label ) {
	if ( ! $ok ) {
		fwrite( STDERR, 'FAIL ' . $label . "\n" );
		exit( 1 );
	}
	echo 'PASS ' . $label . "\n";
}

function __( $s, $domain = '' ) { return (string) $s; }
function esc_html__( $s, $domain = '' ) { return esc_html( $s ); }
function esc_attr__( $s, $domain = '' ) { return esc_attr( $s ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ) { return esc_html( $s ); }
function esc_textarea( $s ) { return esc_html( $s ); }
function esc_url( $s ) { return preg_match( '/^https?:\/\//', (string) $s ) ? htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ) : ''; }
function esc_url_raw( $s ) { return (string) $s; }
function sanitize_key( $key ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $key ) ); }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function sanitize_textarea_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function sanitize_title( $s ) { return strtolower( preg_replace( '/[^a-zA-Z0-9-]+/', '-', trim( (string) $s ) ) ); }
function wp_unslash( $value ) { return $value; }
function absint( $n ) { return abs( (int) $n ); }
function add_query_arg( $args, $url ) {
	$sep = false === strpos( $url, '?' ) ? '?' : '&';
	return $url . $sep . http_build_query( $args );
}
function admin_url( $path ) { return 'https://store.test/wp-admin/' . ltrim( $path, '/' ); }
function plugins_url( $path, $file ) { return 'https://store.test/plugins/' . ltrim( $path, '/' ); }
function plugin_dir_path( $file ) { return dirname( $file ) . '/'; }
function plugin_dir_url( $file ) { return 'https://store.test/plugins/'; }
function rest_url( $path = '' ) { return 'https://store.test/wp-json/' . ltrim( $path, '/' ); }
function wp_create_nonce( $action ) { return 'nonce-' . $action; }
function wp_json_encode( $value, $flags = 0 ) { return json_encode( $value, $flags ); }
function checked( $checked, $current = true, $display = true ) { return $checked === $current ? 'checked="checked"' : ''; }
function get_current_user_id() { return 9; }
function get_transient( $key ) { return 'alkamy_notice_9' === $key ? $GLOBALS['ob_state']['transient'] : false; }
function delete_transient( $key ) { if ( 'alkamy_notice_9' === $key ) { $GLOBALS['ob_state']['transient'] = ''; } }
function get_option( $key, $default = false ) { return array_key_exists( $key, $GLOBALS['ob_state']['options'] ) ? $GLOBALS['ob_state']['options'][ $key ] : $default; }
function current_user_can( $cap, $object_id = null ) {
	if ( null !== $object_id ) {
		$key = $cap . ':' . $object_id;
		if ( array_key_exists( $key, $GLOBALS['ob_state']['caps'] ) ) {
			return (bool) $GLOBALS['ob_state']['caps'][ $key ];
		}
	}
	return ! empty( $GLOBALS['ob_state']['caps'][ $cap ] );
}
function add_action( $hook, $cb, $priority = 10, $args = 1 ) {
	$GLOBALS['ob_state']['hooks'][ $hook ][] = $cb;
}
function add_submenu_page( $parent, $page_title, $menu_title, $capability, $menu_slug, $callback ) {
	$GLOBALS['ob_state']['submenus'][ $menu_slug ] = compact( 'parent', 'page_title', 'menu_title', 'capability', 'menu_slug', 'callback' );
	return 'woocommerce_page_' . $menu_slug;
}
function wp_enqueue_style( $handle, $src = '', ...$args ) {
	$GLOBALS['ob_state']['enqueued_styles'][ $handle ] = $src;
}
function wp_enqueue_script( $handle, $src = '', ...$args ) {
	$GLOBALS['ob_state']['enqueued_scripts'][ $handle ] = $src;
}
function wp_add_inline_script( $handle, $data, $position = 'after' ) {
	$GLOBALS['ob_state']['inline_scripts'][ $handle ] = $data;
}
function wp_style_is( $handle, $list = 'enqueued' ) {
	return 'wp-theme' === $handle;
}
function wp_die( $message = '', $title = '', $args = array() ) {
	$GLOBALS['ob_state']['wp_die_msg']  = (string) $message;
	$GLOBALS['ob_state']['wp_die_code'] = isset( $args['response'] ) ? (int) $args['response'] : 500;
	throw new RuntimeException( 'WP_DIE:' . $GLOBALS['ob_state']['wp_die_code'] . ':' . $message );
}
function wc_get_order( $id ) {
	return $GLOBALS['ob_state']['orders'][ (int) $id ] ?? false;
}
function get_posts( $args = array() ) {
	$type     = $args['post_type'] ?? '';
	$statuses = isset( $args['post_status'] ) ? (array) $args['post_status'] : array( 'publish' );
	$out      = array();
	foreach ( $GLOBALS['ob_state']['posts'] as $post ) {
		if ( '' !== $type && ( $post->post_type ?? '' ) !== $type ) {
			continue;
		}
		if ( ! in_array( 'any', $statuses, true ) && ! in_array( $post->post_status ?? '', $statuses, true ) ) {
			continue;
		}
		$out[] = $post;
	}
	return $out;
}
function get_edit_post_link( $id, $context = 'display' ) {
	return 'https://store.test/wp-admin/post.php?post=' . (int) $id . '&action=edit';
}
function get_woocommerce_currency() { return 'SGD'; }
function get_woocommerce_currency_symbol() { return 'S&#36;'; }
function wc_get_price_decimals() { return 2; }
function wc_get_price_decimal_separator() { return '.'; }
function wc_tax_enabled() { return true; }
function wc_prices_include_tax() { return ! empty( $GLOBALS['ob_state']['prices_inc_tax'] ); }

class WC_Tax {
	public static function get_tax_classes() {
		return array( 'Reduced rate' );
	}
}
class OB_Fake_Countries {
	public function get_base_country() { return $GLOBALS['ob_state']['base_country']; }
	public function get_allowed_countries() { return array( 'SG' => 'Singapore', 'US' => 'United States' ); }
}
class OB_Fake_WC {
	public $countries;
	public function __construct() { $this->countries = new OB_Fake_Countries(); }
}
function WC() {
	static $wc = null;
	if ( null === $wc ) { $wc = new OB_Fake_WC(); }
	return $wc;
}

class WC_Order {
	private $id;
	public function __construct( $id ) { $this->id = (int) $id; }
	public function get_id() { return $this->id; }
	public function get_order_number() { return 'OB-' . $this->id; }
	public function get_edit_order_url() { return 'https://store.test/wp-admin/admin.php?page=wc-orders&action=edit&id=' . $this->id; }
}

class IOEFW_Terms {
	public static function default_terms() { return 'Default 14-day validity.'; }
}
class IOEFWP_Saved_Terms {
	public static function get_all() { return array( array( 'name' => 'Corporate', 'text' => 'Net 30.' ) ); }
}
class IOEFWP_Sales_Desk_Rest {
	public static function serialize_order( WC_Order $order ) {
		return array(
			'id'         => $order->get_id(),
			'number'     => $order->get_order_number(),
			'canDiscard' => true,
			'customer'   => array( 'company' => 'Acme SG' ),
			'shipping'   => array( 'company' => 'Acme SG' ),
		);
	}
}

// Stub OrderUtil for HPOS URL detection.
eval( 'namespace Automattic\WooCommerce\Utilities; class OrderUtil { public static function custom_orders_table_usage_is_enabled() { return ! empty( $GLOBALS["ob_state"]["hpos"] ); } }' );

require_once dirname( __DIR__ ) . '/includes/class-ioefwp-sales-desk.php';
require_once dirname( __DIR__ ) . '/includes/class-ioefwp-order-builder-admin.php';

$GLOBALS['ob_state']['orders'][25] = new WC_Order( 25 );

// 1. Verify shared store_context() helper exists on IOEFWP_Sales_Desk.
$ctx = IOEFWP_Sales_Desk::store_context();
ob_assert(
	'SGD' === ( $ctx['currencyCode'] ?? '' )
	&& 'S$' === ( $ctx['currencySymbol'] ?? '' )
	&& 2 === ( $ctx['priceDecimals'] ?? null )
	&& false === ( $ctx['pricesIncludeTax'] ?? null )
	&& true === ( $ctx['taxEnabled'] ?? null )
	&& 'SG' === ( $ctx['defaultCountry'] ?? '' )
	&& '65' === ( $ctx['defaultCountryCode'] ?? '' )
	&& isset( $ctx['countries']['SG'] )
	&& 'Default 14-day validity.' === ( $ctx['defaultTerms'] ?? '' )
	&& 'Corporate' === ( $ctx['savedTerms'][0]['name'] ?? '' )
	&& count( $ctx['taxClasses'] ?? array() ) === 2,
	'IOEFWP_Sales_Desk::store_context() exposes shared commerce context including pricesIncludeTax'
);

// 2. Verify url() helper shapes.
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder' === IOEFWP_Order_Builder_Admin::url(),
	'url() builds clean base Order Builder URL'
);
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&order_id=25' === IOEFWP_Order_Builder_Admin::url( 25 ),
	'url(25) appends order_id=25'
);
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&order_id=25&tab=documents' === IOEFWP_Order_Builder_Admin::url( 25, 'documents' ),
	'url(25, documents) appends order_id=25&tab=documents'
);
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&order_id=25&tab=order' === IOEFWP_Order_Builder_Admin::url( 25, 'order' ),
	'url(25, order) appends order_id=25&tab=order'
);
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder' === IOEFWP_Order_Builder_Admin::url( 0, 'documents' ),
	'url(0, documents) omits tab when order_id is 0'
);

// 3. Verify init() registers submenu, enqueue_assets, and classic link fallback.
IOEFWP_Order_Builder_Admin::init();
ob_assert( ! empty( $GLOBALS['ob_state']['hooks']['admin_menu'] ), 'init() registers admin_menu hook' );
foreach ( $GLOBALS['ob_state']['hooks']['admin_menu'] as $cb ) {
	$cb();
}
$submenu = $GLOBALS['ob_state']['submenus']['alkamy-order-builder'] ?? null;
ob_assert(
	is_array( $submenu )
	&& 'woocommerce' === $submenu['parent']
	&& 'edit_shop_orders' === $submenu['capability']
	&& 'Order Builder' === $submenu['menu_title'],
	'init() registers WooCommerce -> Order Builder submenu with edit_shop_orders capability'
);
ob_assert( ! empty( $GLOBALS['ob_state']['hooks']['admin_enqueue_scripts'] ), 'init() registers admin_enqueue_scripts hook' );
ob_assert( ! empty( $GLOBALS['ob_state']['hooks']['woocommerce_admin_order_data_after_order_details'] ), 'init() registers classic order link fallback hook' );

// 4. Verify enqueue_assets() gating and asset paths.
$GLOBALS['ob_state']['caps']             = array( 'edit_shop_orders' => true );
$GLOBALS['ob_state']['enqueued_styles']  = array();
$GLOBALS['ob_state']['enqueued_scripts'] = array();
$GLOBALS['ob_state']['inline_scripts']   = array();
IOEFWP_Order_Builder_Admin::enqueue_assets( 'woocommerce_page_other' );
ob_assert(
	empty( $GLOBALS['ob_state']['enqueued_scripts'] ) && empty( $GLOBALS['ob_state']['enqueued_styles'] ),
	'enqueue_assets() ignores non-matching hook_suffix'
);

$GLOBALS['ob_state']['caps'] = array( 'read' => true );
IOEFWP_Order_Builder_Admin::enqueue_assets( 'woocommerce_page_alkamy-order-builder' );
ob_assert(
	empty( $GLOBALS['ob_state']['enqueued_scripts'] ) && empty( $GLOBALS['ob_state']['enqueued_styles'] ),
	'enqueue_assets() ignores users lacking edit_shop_orders'
);

unset( $_GET['order_id'], $_GET['tab'] );
$GLOBALS['ob_state']['caps'] = array( 'edit_shop_orders' => true );
IOEFWP_Order_Builder_Admin::enqueue_assets( 'woocommerce_page_alkamy-order-builder' );
$script_src = reset( $GLOBALS['ob_state']['enqueued_scripts'] );
$style_srcs = array_values( $GLOBALS['ob_state']['enqueued_styles'] );
ob_assert(
	false !== strpos( (string) $script_src, 'build/index.js' )
	&& count( array_filter( $style_srcs, static function ( $s ) { return false !== strpos( $s, 'build/index.css' ); } ) ) === 1
	&& count( array_filter( $style_srcs, static function ( $s ) { return false !== strpos( $s, 'build/style-index.css' ); } ) ) === 1,
	'enqueue_assets() enqueues build/index.js, build/index.css, and build/style-index.css on matching hook'
);
$inline = reset( $GLOBALS['ob_state']['inline_scripts'] );
ob_assert(
	is_string( $inline ) && 0 === strpos( $inline, 'window.alkamyOrderBuilderBoot = ' ),
	'enqueue_assets() injects window.alkamyOrderBuilderBoot inline before script'
);

// 5. List mode boot_payload() with Invoicing inactive.
$list_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'list' === $list_boot['mode']
	&& 0 === $list_boot['orderId']
	&& true === $list_boot['orderFound']
	&& array() === $list_boot['tabs']
	&& false === $list_boot['invoicingActive']
	&& false === $list_boot['canManageInvoicing']
	&& false === IOEFWP_Order_Builder_Admin::invoicing_available()
	&& '' === $list_boot['invoicingSettingsUrl']
	&& null === $list_boot['initialOrder']
	&& null === $list_boot['initialDocuments']
	&& 'alkamy-order-editor/v1' === $list_boot['restOrderNamespace']
	&& 'alkamy-invoicing/v1' === $list_boot['restInvoicingNamespace']
	&& 'https://store.test/wp-admin/admin.php?page=wc-orders' === $list_boot['classicOrdersUrl']
	&& 'Default 14-day validity.' === $list_boot['defaultTerms']
	&& 'Corporate' === ( $list_boot['savedTerms'][0]['name'] ?? '' )
	&& isset( $list_boot['countries']['SG'] )
	&& 'SG' === $list_boot['defaultCountry']
	&& '65' === $list_boot['defaultCountryCode']
	&& true === $list_boot['taxEnabled']
	&& count( $list_boot['taxClasses'] ) === 2
	&& 'SGD' === $list_boot['currencyCode']
	&& 'S$' === $list_boot['currencySymbol']
	&& 2 === $list_boot['priceDecimals']
	&& false === $list_boot['pricesIncludeTax'],
	'list mode boot_payload() returns mode=list, orderId=0, orderFound=true, store context, and invoicing inactive flags'
);

// Legacy CPT orders URL check.
$GLOBALS['ob_state']['hpos'] = false;
$cpt_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'https://store.test/wp-admin/edit.php?post_type=shop_order' === $cpt_boot['classicOrdersUrl'],
	'boot_payload() classicOrdersUrl falls back to edit.php?post_type=shop_order when HPOS disabled'
);
$GLOBALS['ob_state']['hpos'] = true;

// Non-scalar order_id safely stays in list mode.
$_GET['order_id'] = array( '25' );
$array_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert( 'list' === $array_boot['mode'] && 0 === $array_boot['orderId'], 'non-scalar order_id safely resolves to list mode' );

// 6. Classic Edit Order link fallback BEFORE Alkamy_Order_Enhancements loads.
ob_start();
IOEFWP_Order_Builder_Admin::render_classic_order_link( $GLOBALS['ob_state']['orders'][25] );
$fallback_html = ob_get_clean();
ob_assert(
	false !== strpos( $fallback_html, '<nav class="alkamy-mode-controls alkamy-order-builder-link"' )
	&& false !== strpos( $fallback_html, 'aria-label="Order workspace links"' )
	&& false !== strpos( $fallback_html, 'Open in Order Builder' )
	&& false !== strpos( $fallback_html, 'page=alkamy-order-builder&amp;order_id=25&amp;tab=order' )
	&& false === strpos( $fallback_html, 'class="button' )
	&& false === strpos( $fallback_html, 'style=' ),
	'fallback classic Edit Order hook renders WPDS link nav without button classes or inline styles'
);
$GLOBALS['ob_state']['caps'] = array( 'read' => true );
ob_start();
IOEFWP_Order_Builder_Admin::render_classic_order_link( $GLOBALS['ob_state']['orders'][25] );
ob_assert( '' === ob_get_clean(), 'fallback classic Edit Order hook hides link without edit_shop_orders' );

// 7. page() access denial, HTML mount, and escaped notice.
$die_caught = false;
try {
	IOEFWP_Order_Builder_Admin::page();
} catch ( RuntimeException $e ) {
	$die_caught = 403 === $GLOBALS['ob_state']['wp_die_code'];
}
ob_assert( $die_caught, 'page() denies users without edit_shop_orders with 403' );

$GLOBALS['ob_state']['caps']      = array( 'edit_shop_orders' => true );
$GLOBALS['ob_state']['transient'] = '<script>alert(1)</script>Saved!';
ob_start();
IOEFWP_Order_Builder_Admin::page();
$page_html = ob_get_clean();
ob_assert(
	false !== strpos( $page_html, 'id="alkamy-order-builder-app"' )
	&& false !== strpos( $page_html, 'id="alkamy-order-builder-footer"' )
	&& false !== strpos( $page_html, '<noscript>' )
	&& false === strpos( $page_html, '<script>' )
	&& false !== strpos( $page_html, '&lt;script&gt;alert(1)&lt;/script&gt;Saved!' ),
	'page() mounts #alkamy-order-builder-app, #alkamy-order-builder-footer, noscript fallback, and escapes transient notice'
);

// 8. Activate Invoicing stubs conditionally (avoids PHP compile-time class hoisting).
if ( ! class_exists( 'Alkamy_Admin', false ) ) {
	class Alkamy_Admin {
		public static function url( $id = 0, $tab = '' ) {
			return 'https://store.test/wp-admin/admin.php?page=alkamy-invoicing' . ( $id > 0 ? '&order_id=' . (int) $id : '' ) . ( '' !== $tab ? '&tab=' . $tab : '' );
		}
	}
}
if ( ! class_exists( 'Alkamy_Rest', false ) ) {
	class Alkamy_Rest {
		public static function documents_payload( $order ) {
			return array(
				'orderId'     => $order->get_id(),
				'orderNumber' => $order->get_order_number(),
				'numbers'     => array( 'invoice' => 'INV-25' ),
			);
		}
	}
}
if ( ! class_exists( 'Alkamy_Workspace', false ) ) {
	class Alkamy_Workspace {
		public static function mode_enabled() { return ! empty( $GLOBALS['ob_state']['invoice_mode'] ); }
	}
}

// Order mode with manage_woocommerce + tab=order.
$_GET['order_id'] = '25';
$_GET['tab']      = 'order';
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'edit_shop_order:25' => true,
	'manage_woocommerce' => true,
);
$order_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'order' === $order_boot['mode']
	&& 25 === $order_boot['orderId']
	&& true === $order_boot['orderFound']
	&& 'OB-25' === $order_boot['orderNumber']
	&& 'order' === $order_boot['activeTab']
	&& array( 'order', 'documents' ) === array_column( $order_boot['tabs'], 'slug' )
	&& true === $order_boot['invoicingActive']
	&& true === $order_boot['canManageInvoicing']
	&& 'https://store.test/wp-admin/admin.php?page=alkamy-invoicing' === $order_boot['invoicingSettingsUrl']
	&& 25 === ( $order_boot['initialOrder']['id'] ?? 0 )
	&& 'Acme SG' === ( $order_boot['initialOrder']['customer']['company'] ?? '' )
	&& 'Acme SG' === ( $order_boot['initialOrder']['shipping']['company'] ?? '' )
	&& null === $order_boot['initialDocuments'],
	'order mode (tab=order) with manage_woocommerce returns both tabs, initialOrder, and initialDocuments=null'
);

// Order mode with manage_woocommerce + tab=documents hydrates initialDocuments.
$_GET['tab'] = 'documents';
$docs_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'documents' === $docs_boot['activeTab']
	&& array( 'order', 'documents' ) === array_column( $docs_boot['tabs'], 'slug' )
	&& 25 === ( $docs_boot['initialOrder']['id'] ?? 0 )
	&& 'INV-25' === ( $docs_boot['initialDocuments']['numbers']['invoice'] ?? '' ),
	'order mode (tab=documents) with manage_woocommerce hydrates initialDocuments'
);

// Order mode WITHOUT manage_woocommerce requesting tab=documents forces order tab & omits documents.
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'edit_shop_order:25' => true,
	'manage_woocommerce' => false,
);
$no_manage_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'order' === $no_manage_boot['activeTab']
	&& array( 'order' ) === array_column( $no_manage_boot['tabs'], 'slug' )
	&& true === $no_manage_boot['invoicingActive']
	&& false === $no_manage_boot['canManageInvoicing']
	&& '' === $no_manage_boot['invoicingSettingsUrl']
	&& 25 === ( $no_manage_boot['initialOrder']['id'] ?? 0 )
	&& null === $no_manage_boot['initialDocuments'],
	'order mode without manage_woocommerce forces activeTab=order, omits documents tab, and sets initialDocuments=null'
);

// Missing order_id=999 sets orderFound=false.
$_GET['order_id'] = '999';
$_GET['tab']      = 'documents';
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'edit_shop_order:999' => true,
	'manage_woocommerce' => true,
);
$missing_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'order' === $missing_boot['mode']
	&& 999 === $missing_boot['orderId']
	&& false === $missing_boot['orderFound']
	&& '' === $missing_boot['orderNumber']
	&& '' === $missing_boot['classicOrderEditUrl']
	&& 'order' === $missing_boot['activeTab']
	&& array() === $missing_boot['tabs']
	&& null === $missing_boot['initialOrder']
	&& null === $missing_boot['initialDocuments'],
	'missing order_id sets orderFound=false, activeTab=order, tabs=[], initialOrder=null, initialDocuments=null'
);

// Unauthorized order_id=25 sets orderFound=false.
$_GET['order_id'] = '25';
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'edit_shop_order:25' => false,
	'manage_woocommerce' => true,
);
$unauth_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'order' === $unauth_boot['mode']
	&& false === $unauth_boot['orderFound']
	&& 'order' === $unauth_boot['activeTab']
	&& array() === $unauth_boot['tabs']
	&& null === $unauth_boot['initialOrder']
	&& null === $unauth_boot['initialDocuments'],
	'unauthorized order_id sets orderFound=false, activeTab=order, tabs=[], initialOrder=null, initialDocuments=null'
);

// 9. Alkamy_Order_Enhancements::header() renders clean Order Builder & Documents links without deprecated Invoicing mode.
require_once dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-order-enhancements.php';
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'manage_woocommerce' => true,
);
ob_start();
IOEFWP_Order_Builder_Admin::render_classic_order_link( $GLOBALS['ob_state']['orders'][25] );
ob_assert( '' === ob_get_clean(), 'fallback classic Edit Order hook stays silent once Alkamy_Order_Enhancements is loaded' );

ob_start();
Alkamy_Order_Enhancements::header( $GLOBALS['ob_state']['orders'][25] );
$enh_html = ob_get_clean();
ob_assert(
	false !== strpos( $enh_html, '<nav class="alkamy-mode-controls" aria-label="Order workspace links">' )
	&& false !== strpos( $enh_html, 'alkamy-mode-controls__brand' )
	&& false !== strpos( $enh_html, 'Open in Order Builder' )
	&& false !== strpos( $enh_html, 'page=alkamy-order-builder&amp;order_id=25&amp;tab=order' )
	&& false !== strpos( $enh_html, 'Documents &amp; PDF' )
	&& false !== strpos( $enh_html, 'page=alkamy-order-builder&amp;order_id=25&amp;tab=documents' )
	&& false !== strpos( $enh_html, 'page=alkamy-invoicing' )
	&& false !== strpos( $enh_html, 'rel="noopener noreferrer"' )
	&& false !== strpos( $enh_html, '<span class="screen-reader-text"> (opens in a new tab)</span>' )
	&& false === strpos( $enh_html, 'class="button' )
	&& false === strpos( $enh_html, 'button-primary' )
	&& false === strpos( $enh_html, 'style=' )
	&& false === strpos( $enh_html, 'alkamy-invoice-mode' )
	&& false === strpos( $enh_html, 'Invoicing mode' )
	&& false === strpos( $enh_html, 'alkamy-custom-fields' ),
	'Alkamy_Order_Enhancements::header() renders 3 WPDS links inside semantic nav without button classes or deprecated Invoicing mode UI'
);

$GLOBALS['ob_state']['hooks'] = array();
Alkamy_Order_Enhancements::init();
ob_assert(
	! empty( $GLOBALS['ob_state']['hooks']['wp_ajax_ioefw_add_item'] ),
	'Alkamy_Order_Enhancements::init() keeps classic wp_ajax_ioefw_add_item Add custom item handler'
);

$GLOBALS['ob_state']['caps'] = array( 'manage_woocommerce' => true );
ob_start();
Alkamy_Order_Enhancements::header( $GLOBALS['ob_state']['orders'][25] );
$enh_no_cap_html = ob_get_clean();
ob_assert(
	false === strpos( $enh_no_cap_html, 'Open in Order Builder' )
	&& false !== strpos( $enh_no_cap_html, 'Documents &amp; PDF' ),
	'Alkamy_Order_Enhancements::header() omits Open in Order Builder without edit_shop_orders while keeping Documents & PDF for manage_woocommerce'
);

// 9b. Real Alkamy_Workspace deprecates mode_enabled() and skips legacy meta-box / AJAX hooks.
$ws_script = <<<'PHP'
define( 'ABSPATH', $argv[1] . '/' );
define( 'ALKAMY_INVOICING_FILE', $argv[1] . '/modules/invoicing/invoicing.php' );
$actions = array();
$filters = array();
function add_action( $h, $c, $p = 10, $a = 1 ) { $GLOBALS['actions'][ $h ] = true; }
function add_filter( $h, $c, $p = 10, $a = 1 ) { $GLOBALS['filters'][ $h ] = true; }
function get_current_user_id() { return 1; }
function get_user_meta( $u, $k, $s = false ) { return '1'; }
require $argv[1] . '/modules/invoicing/includes/class-alkamy-workspace.php';
Alkamy_Workspace::init();
echo json_encode( array(
	'mode_enabled' => Alkamy_Workspace::mode_enabled(),
	'has_ajax'     => ! empty( $actions['wp_ajax_alkamy_invoice_mode'] ),
	'has_boxes'    => ! empty( $actions['add_meta_boxes'] ),
	'has_save'     => ! empty( $actions['woocommerce_process_shop_order_meta'] ),
	'has_terms'    => ! empty( $filters['ioefw_order_terms'] ),
	'has_saved'    => ! empty( $actions['ioefw_terms_saved'] ),
) );
PHP;
$ws_out = array();
$ws_rc  = 0;
exec( escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( $ws_script ) . ' ' . escapeshellarg( dirname( __DIR__ ) ), $ws_out, $ws_rc );
$ws_data = json_decode( implode( "\n", $ws_out ), true );
ob_assert(
	0 === $ws_rc
	&& is_array( $ws_data )
	&& false === $ws_data['mode_enabled']
	&& false === $ws_data['has_ajax']
	&& false === $ws_data['has_boxes']
	&& false === $ws_data['has_save']
	&& true === $ws_data['has_terms']
	&& true === $ws_data['has_saved'],
	'Alkamy_Workspace::mode_enabled() returns false and init() skips deprecated classic meta-box/AJAX hooks while preserving terms sync'
);

// 10. Verify Alkamy_Admin::handle() return_to=order_builder redirects to IOEFWP_Order_Builder_Admin::url(25, 'documents').
$expected_redirect = IOEFWP_Order_Builder_Admin::url( 25, 'documents' );
$script = <<<'PHP'
define( 'ABSPATH', $argv[1] . '/' );
define( 'ALKAMY_INVOICING_FILE', $argv[1] . '/modules/invoicing/invoicing.php' );
define( 'IOEFWP_PLUGIN_FILE', $argv[1] . '/inline-order-editor-pro.php' );
function __( $s, $d = '' ) { return $s; }
function esc_html__( $s, $d = '' ) { return $s; }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function current_user_can( $c, $id = null ) { return true; }
function check_admin_referer( $a ) { return true; }
function sanitize_key( $k ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) ); }
function wp_unslash( $v ) { return $v; }
function absint( $n ) { return abs( (int) $n ); }
function add_query_arg( $a, $u ) { return $u . '?' . http_build_query( $a ); }
function admin_url( $p ) { return 'https://store.test/wp-admin/' . ltrim( $p, '/' ); }
function add_option( $k, $v, $d = '', $a = true ) { return true; }
function delete_option( $k ) { return true; }
function set_transient( $k, $v, $t = 0 ) { return true; }
function get_current_user_id() { return 9; }
function wp_safe_redirect( $url ) { echo 'REDIRECT:' . $url; return true; }
class WC_Order {
	public function get_id() { return 25; }
	public function get_edit_order_url() { return 'https://store.test/wp-admin/edit-25'; }
}
function wc_get_order( $id ) { return 25 === (int) $id ? new WC_Order() : false; }
require $argv[1] . '/includes/class-ioefwp-order-builder-admin.php';
require $argv[1] . '/modules/invoicing/includes/class-alkamy-admin.php';
$_POST = array( 'operation' => 'noop_test', 'order_id' => 25, 'return_to' => 'order_builder' );
Alkamy_Admin::handle();
PHP;
$cmd = escapeshellarg( PHP_BINARY ) . ' -r ' . escapeshellarg( $script ) . ' ' . escapeshellarg( dirname( __DIR__ ) );
$out = array();
$rc  = 0;
exec( $cmd, $out, $rc );
$redirect_line = implode( "\n", $out );
ob_assert(
	0 === $rc && 'REDIRECT:' . $expected_redirect === $redirect_line,
	'Alkamy_Admin::handle() return_to=order_builder redirects to IOEFWP_Order_Builder_Admin::url(25, documents)'
);

// 11. List mode PDF Layouts tab routing, hydration, and capability gating.
ob_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&tab=layouts' === IOEFWP_Order_Builder_Admin::url( 0, 'layouts' ),
	'url(0, layouts) appends tab=layouts for list mode'
);

$GLOBALS['ob_state']['posts'] = array(
	(object) array(
		'ID'            => 31,
		'post_type'     => 'alkamy_pdf_layout',
		'post_status'   => 'publish',
		'post_title'    => 'Corporate Invoice',
		'post_modified' => '2026-12-23 12:00:00',
	),
	(object) array(
		'ID'            => 32,
		'post_type'     => 'alkamy_pdf_layout',
		'post_status'   => 'draft',
		'post_title'    => 'Draft Packing Slip',
		'post_modified' => '2026-12-22 09:30:00',
	),
);
$GLOBALS['ob_state']['options']['alkamy_layout_templates'] = array(
	'invoice'      => 31,
	'quotation'    => 31,
	'packing_slip' => 32,
);

$_GET                        = array();
$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'manage_woocommerce' => true,
	'edit_post'          => true,
);
$list_orders_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'list' === $list_orders_boot['mode']
	&& 'orders' === ( $list_orders_boot['listTab'] ?? '' )
	&& 2 === count( $list_orders_boot['listTabs'] ?? array() )
	&& 'orders' === ( $list_orders_boot['listTabs'][0]['slug'] ?? '' )
	&& 'layouts' === ( $list_orders_boot['listTabs'][1]['slug'] ?? '' )
	&& array() === ( $list_orders_boot['pdfLayouts'] ?? null ),
	'list mode with manage_woocommerce exposes Orders and PDF Layouts tabs and skips pdfLayouts on orders tab'
);

$_GET['tab']       = 'layouts';
$list_layouts_boot = IOEFWP_Order_Builder_Admin::boot_payload();
$first_layout      = $list_layouts_boot['pdfLayouts'][0] ?? array();
$second_layout     = $list_layouts_boot['pdfLayouts'][1] ?? array();
ob_assert(
	'layouts' === ( $list_layouts_boot['listTab'] ?? '' )
	&& 'https://store.test/wp-admin/post-new.php?post_type=alkamy_pdf_layout' === ( $list_layouts_boot['newLayoutUrl'] ?? '' )
	&& 'https://store.test/wp-admin/edit.php?post_type=alkamy_pdf_layout' === ( $list_layouts_boot['classicLayoutsUrl'] ?? '' )
	&& 2 === count( $list_layouts_boot['pdfLayouts'] ?? array() )
	&& 31 === ( $first_layout['id'] ?? 0 )
	&& 'Corporate Invoice' === ( $first_layout['title'] ?? '' )
	&& 'publish' === ( $first_layout['status'] ?? '' )
	&& array( 'Invoice', 'Quotation' ) === ( $first_layout['assignedTo'] ?? array() )
	&& 32 === ( $second_layout['id'] ?? 0 )
	&& array() === ( $second_layout['assignedTo'] ?? null )
	&& false !== strpos( (string) ( $first_layout['sampleUrl'] ?? '' ), 'action=alkamy_layout_sample' )
	&& false !== strpos( (string) ( $first_layout['sampleUrl'] ?? '' ), 'layout_id=31' )
	&& false !== strpos( (string) ( $first_layout['sampleUrl'] ?? '' ), '_wpnonce=' )
	&& false === strpos( (string) ( $first_layout['sampleUrl'] ?? '' ), '&amp;' ),
	'list mode tab=layouts hydrates pdfLayouts with published assignedTo labels only and raw unescaped sampleUrl'
);

// 12. Classic Edit Order & Settings WPDS craft, token discipline, accessibility, and JS guards.
$pro_order_js    = (string) file_get_contents( dirname( __DIR__ ) . '/assets/js/pro-order.js' );
$pro_settings_js = (string) file_get_contents( dirname( __DIR__ ) . '/assets/js/pro-settings.js' );
$pro_plugin      = (string) file_get_contents( dirname( __DIR__ ) . '/includes/class-ioefwp-plugin.php' );
$pro_discount    = (string) file_get_contents( dirname( __DIR__ ) . '/includes/class-ioefwp-discount.php' );
$pro_saved_terms = (string) file_get_contents( dirname( __DIR__ ) . '/includes/class-ioefwp-saved-terms.php' );
$pro_order_css   = (string) file_get_contents( dirname( __DIR__ ) . '/assets/css/pro.css' );
$pro_settings_css = (string) file_get_contents( dirname( __DIR__ ) . '/assets/css/pro-settings.css' );
$legacy_admin_css = (string) file_get_contents( dirname( __DIR__ ) . '/modules/invoicing/assets/admin.css' );

ob_assert(
	false !== strpos( $pro_order_js, 'ioefw:suggestions' )
	&& false !== strpos( $pro_order_js, 'custom_product' )
	&& false !== strpos( $pro_plugin, 'canCreateProducts' ),
	'classic Edit Order retains Pro custom_product suggestion listener in pro-order.js gated by canCreateProducts'
);
ob_assert(
	false !== strpos( $pro_order_css, '.alkamy-mode-controls' )
	&& false !== strpos( $pro_order_css, 'clear: both' )
	&& false !== strpos( $pro_order_css, '--wpds-color-foreground-interactive-brand' )
	&& false !== strpos( $pro_order_css, '--wpds-color-stroke-focus' )
	&& 0 === preg_match( '/--wpds-[a-z0-9-]+\s*:/', $pro_order_css )
	&& false !== strpos( $pro_settings_css, '--wpds-color-stroke-surface-neutral' )
	&& 0 === preg_match( '/--wpds-[a-z0-9-]+\s*:/', $pro_settings_css )
	&& false === strpos( $legacy_admin_css, '#order_data .alkamy-mode-controls{' )
	&& false !== strpos( $pro_plugin, "wp_style_is( 'wp-theme', 'registered' )" )
	&& false !== strpos( $pro_saved_terms, "wp_style_is( 'wp-theme', 'registered' )" )
	&& false !== strpos( $pro_saved_terms, 'assets/css/pro-settings.css' ),
	'classic Edit Order and Settings CSS use WPDS tokens with wp-theme dependency and zero local --wpds-* overrides'
);
ob_assert(
	false !== strpos( $pro_discount, 'aria-expanded="false" aria-controls="ioefwp-discount-form"' )
	&& false !== strpos( $pro_discount, 'inputmode="text"' )
	&& false === strpos( $pro_discount, 'inputmode="decimal"' )
	&& false !== strpos( $pro_discount, 'Apply discount' )
	&& false === strpos( $pro_discount, 'button-primary' )
	&& false !== strpos( $pro_order_js, 'aria-invalid' )
	&& false !== strpos( $pro_order_js, 'window.confirm' ),
	'classic discount form and order terms picker implement accessible mobile inputmode, WPDS secondary apply, ARIA state, and overwrite confirm'
);
ob_assert(
	false === strpos( $pro_saved_terms, 'style=' )
	&& false !== strpos( $pro_saved_terms, 'class="ioefwp-saved-terms__row"' )
	&& false !== strpos( $pro_saved_terms, 'ioefwp-saved-terms-divider' )
	&& false !== strpos( $pro_settings_js, 'nextIndex' )
	&& false === strpos( $pro_settings_js, 'const index = rows.children.length' ),
	'Saved terms field omits inline style attributes, preserves row class contract, and uses monotonic row indices in pro-settings.js'
);

$GLOBALS['ob_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'manage_woocommerce' => false,
);
$list_no_inv_boot = IOEFWP_Order_Builder_Admin::boot_payload();
ob_assert(
	'orders' === ( $list_no_inv_boot['listTab'] ?? '' )
	&& array() === ( $list_no_inv_boot['listTabs'] ?? null )
	&& array() === ( $list_no_inv_boot['pdfLayouts'] ?? null )
	&& '' === ( $list_no_inv_boot['newLayoutUrl'] ?? null ),
	'list mode tab=layouts without manage_woocommerce forces listTab=orders and omits listTabs and pdfLayouts'
);

echo "All order-builder-admin tests passed.\n";
