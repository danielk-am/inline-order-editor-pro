<?php
/**
 * CLI tests for IOEFWP_Sales_Desk, block.json metadata, render.php access gate,
 * cache headers, and order-pay terms rendering.
 */
if ( 'cli' !== PHP_SAPI ) {
	exit;
}

define( 'ABSPATH', dirname( __DIR__ ) . '/' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );

$GLOBALS['test_state'] = array(
	'logged_in'        => false,
	'caps'             => array(),
	'is_admin'         => false,
	'is_json'          => false,
	'is_singular'      => false,
	'has_block_name'   => '',
	'nocache_calls'    => 0,
	'options'          => array(),
	'query_vars'       => array(),
	'orders'           => array(),
	'hooks'            => array(),
	'registered_block' => null,
);

function test_assert( $condition, $label ) {
	if ( ! $condition ) {
		fwrite( STDERR, 'FAIL ' . $label . "\n" );
		exit( 1 );
	}
	echo 'PASS ' . $label . "\n";
}

function __( $text, $domain = '' ) {
	return (string) $text;
}
function esc_html__( $text, $domain = '' ) {
	return esc_html( $text );
}
function esc_html_e( $text, $domain = '' ) {
	echo esc_html( $text );
}
function esc_html( $text ) {
	return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
}
function esc_attr( $text ) {
	return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
}
function esc_url( $url ) {
	return htmlspecialchars( (string) $url, ENT_QUOTES, 'UTF-8' );
}
function esc_url_raw( $url ) {
	return (string) $url;
}
function wp_json_encode( $data ) {
	return json_encode( $data );
}
function wp_unslash( $value ) {
	return is_array( $value ) ? array_map( 'wp_unslash', $value ) : stripslashes( (string) $value );
}
function sanitize_text_field( $str ) {
	return trim( preg_replace( '/\s+/', ' ', strip_tags( (string) $str ) ) );
}
function sanitize_textarea_field( $str ) {
	return trim( strip_tags( (string) $str ) );
}
function sanitize_title( $title ) {
	return strtolower( preg_replace( '/[^a-zA-Z0-9-]+/', '-', trim( (string) $title ) ) );
}
function absint( $maybeint ) {
	return abs( (int) $maybeint );
}
function wp_strip_all_tags( $text ) {
	return strip_tags( (string) $text );
}
function wp_kses_post( $text ) {
	return (string) $text;
}
function wpautop( $text ) {
	return '<p>' . nl2br( (string) $text, false ) . '</p>';
}
function make_clickable( $text ) {
	return preg_replace( '#(https?://[^\s<]+)#', '<a href="$1">$1</a>', (string) $text );
}
function is_admin() {
	return ! empty( $GLOBALS['test_state']['is_admin'] );
}
function wp_is_json_request() {
	return ! empty( $GLOBALS['test_state']['is_json'] );
}
function is_singular() {
	return ! empty( $GLOBALS['test_state']['is_singular'] );
}
function has_block( $block_name ) {
	return $block_name === $GLOBALS['test_state']['has_block_name'];
}
function nocache_headers() {
	++$GLOBALS['test_state']['nocache_calls'];
}
function is_user_logged_in() {
	return ! empty( $GLOBALS['test_state']['logged_in'] );
}
function current_user_can( $capability, $object_id = null ) {
	$key = null === $object_id ? $capability : $capability . ':' . $object_id;
	if ( isset( $GLOBALS['test_state']['caps'][ $key ] ) ) {
		return (bool) $GLOBALS['test_state']['caps'][ $key ];
	}
	return ! empty( $GLOBALS['test_state']['caps'][ $capability ] );
}
function get_permalink() {
	return 'https://example.test/sales-desk/';
}
function wp_login_url( $redirect = '' ) {
	return 'https://example.test/wp-login.php?redirect_to=' . rawurlencode( $redirect );
}
function get_block_wrapper_attributes( $extra = array() ) {
	$class = 'wp-block-alkamy-order-builder alignwide' . ( isset( $extra['class'] ) ? ' ' . $extra['class'] : '' );
	return 'class="' . esc_attr( $class ) . '"';
}
function rest_url( $path = '' ) {
	return 'https://example.test/wp-json/' . ltrim( $path, '/' );
}
function wp_create_nonce( $action = '' ) {
	return 'nonce-' . $action;
}
function admin_url( $path = '' ) {
	return 'https://example.test/wp-admin/' . ltrim( $path, '/' );
}
function get_option( $name, $default = false ) {
	return array_key_exists( $name, $GLOBALS['test_state']['options'] ) ? $GLOBALS['test_state']['options'][ $name ] : $default;
}
function get_query_var( $var, $default = '' ) {
	return isset( $GLOBALS['test_state']['query_vars'][ $var ] ) ? $GLOBALS['test_state']['query_vars'][ $var ] : $default;
}
function add_action( $hook, $callback, $priority = 10, $args = 1 ) {
	$GLOBALS['test_state']['hooks'][ $hook ][ $priority ][] = $callback;
}
function register_block_type( $block_type ) {
	$GLOBALS['test_state']['registered_block'] = $block_type;
	return true;
}
function wc_get_order( $id ) {
	return isset( $GLOBALS['test_state']['orders'][ (int) $id ] ) ? $GLOBALS['test_state']['orders'][ (int) $id ] : false;
}
function get_woocommerce_currency() {
	return 'SGD';
}
function get_woocommerce_currency_symbol() {
	return 'S&#36;';
}
function wc_get_price_decimals() {
	return 2;
}
function wc_get_price_decimal_separator() {
	return '.';
}
function wc_tax_enabled() {
	return true;
}
class WC_Tax {
	public static function get_tax_classes() {
		return array( 'Reduced rate', 'Zero rate' );
	}
}
class Fake_Countries {
	public function get_base_country() {
		return 'SG';
	}
	public function get_allowed_countries() {
		return array(
			'SG' => 'Singapore',
			'MY' => 'Malaysia',
		);
	}
}
class Fake_WC {
	public $countries;
	public function __construct() {
		$this->countries = new Fake_Countries();
	}
}
function WC() {
	static $wc = null;
	if ( null === $wc ) {
		$wc = new Fake_WC();
	}
	return $wc;
}

class WC_Order {
	private $id;
	private $order_key;
	private $terms;
	public function __construct( $id, $order_key, $terms = '' ) {
		$this->id        = (int) $id;
		$this->order_key = (string) $order_key;
		$this->terms     = (string) $terms;
	}
	public function get_id() {
		return $this->id;
	}
	public function get_order_key() {
		return $this->order_key;
	}
	public function get_meta( $key ) {
		return '_ioefw_order_terms' === $key ? $this->terms : '';
	}
}

// Mirror the real Free plugin: html() is private static, order_page() is public static.
class IOEFW_Terms {
	const META_KEY = '_ioefw_order_terms';
	public static function default_terms() {
		return (string) get_option( 'ioefw_default_terms', '' );
	}
	public static function get( $order, $context = 'view' ) {
		return $order instanceof WC_Order ? trim( (string) $order->get_meta( self::META_KEY ) ) : '';
	}
	public static function heading() {
		$heading = trim( (string) get_option( 'ioefw_terms_heading', '' ) );
		return '' === $heading ? 'Terms' : $heading;
	}
	public static function order_page( $order ) {
		if ( ! $order instanceof WC_Order || 'yes' !== get_option( 'ioefw_terms_on_order_page', 'yes' ) ) {
			return;
		}
		$terms = self::get( $order, 'order_page' );
		if ( '' === $terms ) {
			return;
		}
		echo '<section class="woocommerce-order-terms ioefw-order-terms"><h2 class="woocommerce-column__title">' . esc_html( self::heading() ) . '</h2>' . wp_kses_post( self::html( $terms ) ) . '</section>';
	}
	private static function html( $terms ) {
		return wpautop( make_clickable( esc_html( $terms ) ) );
	}
}

class IOEFWP_Saved_Terms {
	public static function get_all() {
		return array(
			array(
				'name' => 'Corporate',
				'text' => 'Net 14 days.',
			),
		);
	}
}

$class_file  = dirname( __DIR__ ) . '/includes/class-ioefwp-sales-desk.php';
$render_file = dirname( __DIR__ ) . '/blocks/order-editor-desk/src/render.php';
$block_json  = dirname( __DIR__ ) . '/blocks/order-editor-desk/src/block.json';

test_assert( is_readable( $class_file ), 'includes/class-ioefwp-sales-desk.php exists.' );
test_assert( is_readable( $render_file ), 'blocks/order-editor-desk/src/render.php exists.' );
test_assert( is_readable( $block_json ), 'blocks/order-editor-desk/src/block.json exists.' );

require_once $class_file;

// 1. Validate block.json metadata.
$meta = json_decode( (string) file_get_contents( $block_json ), true );
test_assert( is_array( $meta ), 'block.json decodes as valid JSON.' );
test_assert( 3 === ( $meta['apiVersion'] ?? null ), 'block.json apiVersion is 3.' );
test_assert( 'alkamy/order-builder' === ( $meta['name'] ?? null ), 'block.json name is alkamy/order-builder.' );
test_assert( 'Order Builder' === ( $meta['title'] ?? null ), 'block.json title is Order Builder.' );
test_assert( 'file:./render.php' === ( $meta['render'] ?? null ), 'block.json render is file:./render.php.' );
test_assert( 'file:./view.js' === ( $meta['viewScript'] ?? null ), 'block.json viewScript is file:./view.js.' );
test_assert( 'file:./index.js' === ( $meta['editorScript'] ?? null ), 'block.json editorScript is file:./index.js.' );
test_assert( 'file:./index.css' === ( $meta['editorStyle'] ?? null ), 'block.json editorStyle is file:./index.css.' );
test_assert( 'file:./style-index.css' === ( $meta['style'] ?? null ), 'block.json style is file:./style-index.css.' );
$expected_attrs = array( 'align', 'heading', 'whatsappTemplate', 'defaultCountryCode', 'showDiscounts', 'showTerms', 'showDelivery' );
test_assert( count( array_diff( $expected_attrs, array_keys( $meta['attributes'] ?? array() ) ) ) === 0, 'block.json defines all 7 required attributes.' );
test_assert( 'wide' === ( $meta['attributes']['align']['default'] ?? null ), 'block.json align defaults to wide.' );
test_assert( 'Order Builder' === ( $meta['attributes']['heading']['default'] ?? null ), 'block.json heading defaults to Order Builder.' );

// 2. Verify hooks and calling codes.
IOEFWP_Sales_Desk::init();
test_assert( isset( $GLOBALS['test_state']['hooks']['init'] ), 'init hook registered.' );
test_assert( isset( $GLOBALS['test_state']['hooks']['template_redirect'] ), 'template_redirect hook registered.' );
test_assert( isset( $GLOBALS['test_state']['hooks']['woocommerce_pay_order_before_submit'] ), 'woocommerce_pay_order_before_submit hook registered.' );
test_assert( '65' === IOEFWP_Sales_Desk::calling_code_for_country( 'SG' ), 'calling_code_for_country SG is 65.' );
test_assert( '44' === IOEFWP_Sales_Desk::calling_code_for_country( 'gb' ), 'calling_code_for_country gb is 44.' );
test_assert( '1' === IOEFWP_Sales_Desk::calling_code_for_country( 'US' ), 'calling_code_for_country US is 1.' );
test_assert( '' === IOEFWP_Sales_Desk::calling_code_for_country( 'ZZ' ), 'calling_code_for_country unknown returns empty string.' );

// Helper to render block template cleanly.
function render_desk_block( array $attributes = array() ) {
	ob_start();
	require dirname( __DIR__ ) . '/blocks/order-editor-desk/src/render.php';
	return (string) ob_get_clean();
}

$GLOBALS['test_state']['orders'][42] = new WC_Order( 42, 'wc_order_secret_42', "Pay within 7 days.\nSee https://example.test/terms" );
$GLOBALS['test_state']['options']['ioefw_default_terms'] = 'Default payment terms.';
$GLOBALS['test_state']['options']['ioefw_terms_heading'] = 'Booking & Payment Terms';

// 3. Logged-out render.
$_GET                                  = array( 'order_id' => '42' );
$GLOBALS['test_state']['logged_in']    = false;
$GLOBALS['test_state']['caps']         = array();
$GLOBALS['test_state']['nocache_calls'] = 0;
$logged_out_html = render_desk_block();
test_assert( 1 === $GLOBALS['test_state']['nocache_calls'], 'Logged-out render calls nocache_headers().' );
test_assert( false !== strpos( $logged_out_html, 'https://example.test/wp-login.php' ), 'Logged-out render shows login link.' );
test_assert( false === strpos( $logged_out_html, 'data-alkamy-desk-boot' ), 'Logged-out render omits boot attribute.' );
test_assert( false === strpos( $logged_out_html, 'restUrl' ), 'Logged-out render omits restUrl.' );
test_assert( false === strpos( $logged_out_html, 'savedTerms' ), 'Logged-out render omits savedTerms.' );
test_assert( false === strpos( $logged_out_html, '42' ), 'Logged-out render omits order ID.' );

// 4. Logged-in user without edit_shop_orders.
$GLOBALS['test_state']['logged_in']     = true;
$GLOBALS['test_state']['caps']          = array( 'read' => true );
$GLOBALS['test_state']['nocache_calls'] = 0;
$no_cap_html = render_desk_block();
test_assert( 1 === $GLOBALS['test_state']['nocache_calls'], 'Unauthorised render calls nocache_headers().' );
test_assert( false !== strpos( $no_cap_html, 'permission' ), 'Unauthorised render shows permission notice.' );
test_assert( false === strpos( $no_cap_html, 'data-alkamy-desk-boot' ), 'Unauthorised render omits boot attribute.' );
test_assert( false === strpos( $no_cap_html, 'Corporate' ), 'Unauthorised render omits saved terms data.' );
test_assert( false === strpos( $no_cap_html, '42' ), 'Unauthorised render omits order ID.' );

// 5. Authorised staff render + boot payload contract.
$GLOBALS['test_state']['caps']          = array(
	'edit_shop_orders'   => true,
	'edit_shop_order:42' => true,
);
$GLOBALS['test_state']['nocache_calls'] = 0;
$staff_html = render_desk_block(
	array(
		'heading'       => 'Phone Desk',
		'showDiscounts' => false,
	)
);
test_assert( 1 === $GLOBALS['test_state']['nocache_calls'], 'Authorised render calls nocache_headers().' );
test_assert( 1 === preg_match( '/data-alkamy-desk-boot="([^"]+)"/', $staff_html, $matches ), 'Authorised render outputs data-alkamy-desk-boot.' );
$boot = json_decode( html_entity_decode( $matches[1], ENT_QUOTES, 'UTF-8' ), true );
$required_keys = array(
	'restUrl',
	'nonce',
	'blockConfig',
	'currency',
	'taxEnabled',
	'taxClasses',
	'defaultCountry',
	'defaultCountryCode',
	'countries',
	'defaultTerms',
	'savedTerms',
	'invoicingAvailable',
	'invoicingBaseUrl',
	'initialOrderId',
);
test_assert( is_array( $boot ), 'data-alkamy-desk-boot decodes as JSON array.' );
test_assert( count( array_diff( $required_keys, array_keys( $boot ) ) ) === 0, 'boot payload contains all required keys.' );
test_assert( 'https://example.test/wp-json/alkamy-order-editor/v1' === $boot['restUrl'], 'boot restUrl matches namespace.' );
test_assert( 'nonce-wp_rest' === $boot['nonce'], 'boot nonce created with wp_rest.' );
test_assert( 'Phone Desk' === $boot['blockConfig']['heading'], 'boot blockConfig preserves heading.' );
test_assert( false === $boot['blockConfig']['showDiscounts'], 'boot blockConfig preserves showDiscounts=false.' );
test_assert( true === $boot['blockConfig']['showTerms'], 'boot blockConfig defaults showTerms=true.' );
test_assert( 'SGD' === $boot['currency']['code'], 'boot currency code is SGD.' );
test_assert( 'S$' === $boot['currency']['symbol'], 'boot currency symbol is decoded.' );
test_assert( '65' === $boot['defaultCountryCode'], 'boot defaultCountryCode falls back to SG 65.' );
test_assert( false === $boot['invoicingAvailable'], 'boot invoicingAvailable is false when invoicing classes missing.' );
test_assert( '' === $boot['invoicingBaseUrl'], 'boot invoicingBaseUrl is empty when invoicing unavailable.' );
test_assert( 42 === $boot['initialOrderId'], 'boot initialOrderId preserves authorised order 42.' );
test_assert( 'Default payment terms.' === $boot['defaultTerms'], 'boot defaultTerms populated.' );
test_assert( 'Corporate' === ( $boot['savedTerms'][0]['name'] ?? '' ), 'boot savedTerms populated.' );

// Explicit country code override + denied per-order cap + array query param safety.
$override_boot = IOEFWP_Sales_Desk::boot_payload( array( 'defaultCountryCode' => '+44' ) );
test_assert( '44' === $override_boot['defaultCountryCode'], 'explicit defaultCountryCode strips non-digits.' );

$GLOBALS['test_state']['caps']['edit_shop_order:42'] = false;
$denied_order_boot = IOEFWP_Sales_Desk::boot_payload( array() );
test_assert( 0 === $denied_order_boot['initialOrderId'], 'initialOrderId is 0 when edit_shop_order denied.' );

$_GET['order_id'] = array( '42' );
$array_order_boot = IOEFWP_Sales_Desk::boot_payload( array() );
test_assert( 0 === $array_order_boot['initialOrderId'], 'non-scalar order_id safely resolves to 0.' );

// Admin/JSON request skips nocache_headers().
$GLOBALS['test_state']['is_admin']      = true;
$GLOBALS['test_state']['nocache_calls'] = 0;
render_desk_block();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'admin render does not call nocache_headers().' );
$GLOBALS['test_state']['is_admin'] = false;
$GLOBALS['test_state']['is_json']  = true;
render_desk_block();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'JSON render does not call nocache_headers().' );
$GLOBALS['test_state']['is_json'] = false;

// 6. template_redirect nocache header hook.
$GLOBALS['test_state']['is_admin']       = false;
$GLOBALS['test_state']['is_json']        = false;
$GLOBALS['test_state']['is_singular']    = true;
$GLOBALS['test_state']['has_block_name'] = 'alkamy/order-builder';
$GLOBALS['test_state']['nocache_calls']  = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
test_assert( 1 === $GLOBALS['test_state']['nocache_calls'], 'maybe_send_nocache_headers sends headers on singular page with block.' );

$GLOBALS['test_state']['is_singular']   = false;
$GLOBALS['test_state']['nocache_calls'] = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'maybe_send_nocache_headers skips non-singular views.' );

$GLOBALS['test_state']['is_singular']    = true;
$GLOBALS['test_state']['has_block_name'] = 'core/paragraph';
$GLOBALS['test_state']['nocache_calls']  = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'maybe_send_nocache_headers skips pages without block.' );

$GLOBALS['test_state']['has_block_name'] = 'alkamy/order-builder';
$GLOBALS['test_state']['is_admin']       = true;
$GLOBALS['test_state']['nocache_calls']  = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'maybe_send_nocache_headers skips admin requests.' );
$GLOBALS['test_state']['is_admin'] = false;

$GLOBALS['test_state']['is_json']       = true;
$GLOBALS['test_state']['nocache_calls'] = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'maybe_send_nocache_headers skips JSON requests.' );
$GLOBALS['test_state']['is_json'] = false;

// 7. order-pay terms rendering.
function capture_order_pay_terms() {
	ob_start();
	IOEFWP_Sales_Desk::render_order_pay_terms();
	return (string) ob_get_clean();
}

$GLOBALS['test_state']['query_vars'] = array( 'order-pay' => '42' );
$GLOBALS['test_state']['options']['ioefw_terms_on_order_page'] = 'yes';

$_GET = array();
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when key missing.' );

$_GET = array( 'key' => 'wc_order_wrong' );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when key mismatched.' );

$_GET = array( 'key' => array( 'wc_order_secret_42' ) );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when key is non-string array.' );

$_GET = array( 'key' => 'wc_order_secret_42' );
$GLOBALS['test_state']['query_vars'] = array( 'order-pay' => array( '42' ) );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when order-pay query var is non-scalar array.' );

$GLOBALS['test_state']['query_vars'] = array( 'order-pay' => '42' );
$GLOBALS['test_state']['options']['ioefw_terms_on_order_page'] = 'no';
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when option is no.' );

$GLOBALS['test_state']['options']['ioefw_terms_on_order_page'] = 'yes';
$pay_terms_html = capture_order_pay_terms();
test_assert( false !== strpos( $pay_terms_html, 'Booking &amp; Payment Terms' ), 'order-pay terms outputs escaped heading.' );
test_assert( false !== strpos( $pay_terms_html, 'Pay within 7 days.' ), 'order-pay terms outputs saved terms text.' );
test_assert( false !== strpos( $pay_terms_html, '<a href="https://example.test/terms">' ), 'order-pay terms links URLs safely.' );

$GLOBALS['test_state']['orders'][43] = new WC_Order( 43, 'wc_order_secret_43', '' );
$GLOBALS['test_state']['query_vars'] = array( 'order-pay' => '43' );
$_GET                                = array( 'key' => 'wc_order_secret_43' );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when order has no terms.' );

$GLOBALS['test_state']['orders'][44] = new WC_Order( 44, '', 'Secret terms.' );
$GLOBALS['test_state']['query_vars'] = array( 'order-pay' => '44' );
$_GET                                = array( 'key' => '' );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when expected order key is empty.' );
$_GET                                = array( 'key' => 'wc_order_guess' );
test_assert( '' === capture_order_pay_terms(), 'order-pay terms empty when expected order key is empty and query key is set.' );

// 8. Invoicing link requires manage_woocommerce capability (runtime-conditional so earlier test sees classes absent).
if ( ! class_exists( 'Alkamy_Admin', false ) ) {
	class Alkamy_Admin {}
}
if ( ! class_exists( 'Alkamy_Local_Pdf', false ) ) {
	class Alkamy_Local_Pdf {
		public static function available() {
			return true;
		}
	}
}
$GLOBALS['test_state']['caps'] = array( 'edit_shop_orders' => true );
$no_manage_boot                = IOEFWP_Sales_Desk::boot_payload( array() );
test_assert( false === $no_manage_boot['invoicingAvailable'], 'invoicingAvailable is false without manage_woocommerce.' );
test_assert( '' === $no_manage_boot['invoicingBaseUrl'], 'invoicingBaseUrl is empty without manage_woocommerce.' );

$GLOBALS['test_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'manage_woocommerce' => true,
);
$manage_boot = IOEFWP_Sales_Desk::boot_payload( array() );
test_assert( true === $manage_boot['invoicingAvailable'], 'invoicingAvailable is true with manage_woocommerce and local PDF.' );
test_assert( 'https://example.test/wp-admin/admin.php?page=alkamy-invoicing' === $manage_boot['invoicingBaseUrl'], 'invoicingBaseUrl matches alkamy-invoicing admin page.' );

// 9. REST_REQUEST guard (defined last because PHP constants cannot be undefined).
define( 'REST_REQUEST', true );
$GLOBALS['test_state']['nocache_calls'] = 0;
IOEFWP_Sales_Desk::maybe_send_nocache_headers();
render_desk_block();
test_assert( 0 === $GLOBALS['test_state']['nocache_calls'], 'REST_REQUEST skips nocache_headers() in hook and render.php.' );

echo "All sales-desk-block tests passed.\n";
