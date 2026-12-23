<?php
/** CLI regression tests for alkamy-invoicing/v1 REST endpoints. */
if ( 'cli' !== PHP_SAPI ) { exit; }

define( 'ABSPATH', __DIR__ );
define( 'ALKAMY_INVOICING_FILE', dirname( __DIR__ ) . '/modules/invoicing/invoicing.php' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );
define( 'IOEFWP_VERSION', '1.5.0' );

$GLOBALS['actions']         = array();
$GLOBALS['filters']         = array();
$GLOBALS['rest_routes']     = array();
$GLOBALS['options']         = array();
$GLOBALS['option_autoload'] = array();
$GLOBALS['posts']           = array();
$GLOBALS['orders']          = array();
$GLOBALS['attachments']     = array();
$GLOBALS['can_manage']      = true;
$GLOBALS['can_edit_post']   = true;
$GLOBALS['can_edit_order']  = true;
$GLOBALS['base_country']    = 'SG';

$root = sys_get_temp_dir() . '/alkamy-rest-' . bin2hex( random_bytes( 6 ) );
mkdir( $root, 0700, true );
$png = base64_decode( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jT0YAAAAASUVORK5CYII=' );
file_put_contents( $root . '/logo.png', $png );
$GLOBALS['attachments'][55] = $root . '/logo.png';
$GLOBALS['attachments'][99] = $root . '/missing.png';

class WP_Error {
	private $code;
	private $message;
	private $data;
	public function __construct( $code = '', $message = '', $data = '' ) {
		$this->code    = $code;
		$this->message = $message;
		$this->data    = $data;
	}
	public function get_error_code() { return $this->code; }
	public function get_error_message() { return $this->message; }
	public function get_error_data() { return $this->data; }
}

function is_wp_error( $thing ) {
	return $thing instanceof WP_Error;
}

class WP_REST_Response {
	private $data;
	private $status;
	private $headers = array();
	public function __construct( $data = null, $status = 200 ) {
		$this->data   = $data;
		$this->status = (int) $status;
	}
	public function get_data() { return $this->data; }
	public function get_status() { return $this->status; }
	public function header( $key, $value, $replace = true ) {
		$this->headers[ $key ] = $value;
	}
	public function get_headers() { return $this->headers; }
}

class WP_REST_Request {
	private $json_params;
	private $params;
	private $route;
	private $url_params;
	public function __construct( $json_params = array(), $params = array(), $route = '', $url_params = array() ) {
		$this->json_params = $json_params;
		$this->params      = $params;
		$this->route       = $route;
		$this->url_params  = $url_params;
	}
	public function get_route() { return $this->route; }
	public function get_url_params() { return $this->url_params; }
	public function get_json_params() { return $this->json_params; }
	public function get_params() { return $this->params; }
	public function get_param( $key ) {
		if ( is_array( $this->url_params ) && array_key_exists( $key, $this->url_params ) ) {
			return $this->url_params[ $key ];
		}
		if ( is_array( $this->json_params ) && array_key_exists( $key, $this->json_params ) ) {
			return $this->json_params[ $key ];
		}
		return $this->params[ $key ] ?? null;
	}
}

class Rest_Stub_Refund {
	private $id;
	private $amount;
	public function __construct( $id, $amount ) {
		$this->id     = (int) $id;
		$this->amount = $amount;
	}
	public function get_id() { return $this->id; }
	public function get_amount() { return $this->amount; }
}

class Rest_Stub_Order {
	private $id;
	private $number;
	private $status;
	private $currency;
	private $refunds;
	public $meta = array();
	public $saved = 0;
	public function __construct( $id, $number = '', $status = 'pending', $currency = 'SGD', $refunds = array() ) {
		$this->id       = (int) $id;
		$this->number   = '' !== $number ? $number : (string) $id;
		$this->status   = $status;
		$this->currency = $currency;
		$this->refunds  = $refunds;
	}
	public function get_id() { return $this->id; }
	public function get_order_number() { return $this->number; }
	public function get_status() { return $this->status; }
	public function get_currency() { return $this->currency; }
	public function get_meta( $key ) { return $this->meta[ $key ] ?? ''; }
	public function meta_exists( $key ) { return array_key_exists( $key, $this->meta ); }
	public function update_meta_data( $key, $value ) { $this->meta[ $key ] = $value; }
	public function delete_meta_data( $key ) { unset( $this->meta[ $key ] ); }
	public function read_meta_data( $force_read = false ) {}
	public function save_meta_data() { $this->saved++; }
	public function save() { $this->saved++; }
	public function get_refunds() { return $this->refunds; }
}

class Rest_Stub_Wpdb {
	public $options = 'wp_options';
	public function suppress_errors( $suppress = true ) { return false; }
	public function insert( $table, $data, $format = null ) {
		$name = $data['option_name'] ?? '';
		if ( '' === $name || array_key_exists( $name, $GLOBALS['options'] ) ) {
			return false;
		}
		$GLOBALS['options'][ $name ]         = $data['option_value'] ?? '';
		$GLOBALS['option_autoload'][ $name ] = $data['autoload'] ?? null;
		return 1;
	}
}
$GLOBALS['wpdb'] = new Rest_Stub_Wpdb();

eval( 'namespace Automattic\\WooCommerce\\Utilities; class OrderUtil { public static function custom_orders_table_usage_is_enabled() { return true; } }' );

function __( $s, $domain = '' ) { return $s; }
function esc_html__( $s, $domain = '' ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ) { return esc_html( $s ); }
function esc_url( $s ) { return $s; }
function absint( $n ) { return abs( (int) $n ); }
function sanitize_key( $key ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $key ) ); }
function sanitize_text_field( $s ) { return is_scalar( $s ) ? trim( strip_tags( (string) $s ) ) : ''; }
function sanitize_textarea_field( $s ) { return is_scalar( $s ) ? trim( strip_tags( (string) $s ) ) : ''; }
function wp_strip_all_tags( $s ) { return strip_tags( (string) $s ); }
function wp_unslash( $v ) { return $v; }
function add_action( $hook, $cb, $priority = 10, $args = 1 ) { $GLOBALS['actions'][ $hook ][] = $cb; }
function add_filter( $hook, $cb, $priority = 10, $args = 1 ) { $GLOBALS['filters'][ $hook ][] = $cb; }
function register_rest_route( $namespace, $route, $args = array() ) {
	$GLOBALS['rest_routes'][ $namespace . $route ] = $args;
}
function rest_ensure_response( $response ) {
	if ( $response instanceof WP_REST_Response || $response instanceof WP_Error ) {
		return $response;
	}
	return new WP_REST_Response( $response, 200 );
}
function current_user_can( $cap, ...$args ) {
	if ( 'manage_woocommerce' === $cap ) {
		return ! empty( $GLOBALS['can_manage'] );
	}
	if ( 'edit_post' === $cap ) {
		return ! empty( $GLOBALS['can_edit_post'] );
	}
	if ( 'edit_shop_order' === $cap ) {
		if ( is_callable( $GLOBALS['can_edit_order'] ) ) {
			return (bool) call_user_func( $GLOBALS['can_edit_order'], $args[0] ?? 0 );
		}
		return ! empty( $GLOBALS['can_edit_order'] );
	}
	return true;
}
function get_option( $key, $default = array() ) {
	return array_key_exists( $key, $GLOBALS['options'] ) ? $GLOBALS['options'][ $key ] : $default;
}
function get_site_option( $key, $default = array() ) { return $default; }
function update_option( $key, $value, $autoload = null ) {
	$GLOBALS['options'][ $key ]         = $value;
	$GLOBALS['option_autoload'][ $key ] = $autoload;
	return true;
}
function delete_option( $key ) {
	unset( $GLOBALS['options'][ $key ], $GLOBALS['option_autoload'][ $key ] );
	return true;
}
function maybe_serialize( $value ) { return $value; }
function wp_cache_delete( $key, $group = '' ) { return true; }
function wp_date( $format ) {
	if ( 'Ym' === $format ) { return '202612'; }
	if ( 'Y' === $format ) { return '2026'; }
	if ( 'm' === $format ) { return '12'; }
	return gmdate( $format );
}
function wc_get_order( $id ) { return $GLOBALS['orders'][ (int) $id ] ?? false; }
function wc_get_order_statuses() {
	return array(
		'wc-pending'    => 'Pending payment',
		'wc-processing' => 'Processing',
		'wc-completed'  => 'Completed',
	);
}
function wc_get_order_status_name( $status ) {
	$map = array(
		'pending'    => 'Pending payment',
		'processing' => 'Processing',
		'completed'  => 'Completed',
	);
	return $map[ ltrim( (string) $status, 'wc-' ) ] ?? (string) $status;
}
function wc_get_orders( $args = array() ) {
	$matches = array();
	$query   = $args['meta_query'][0] ?? null;
	foreach ( $GLOBALS['orders'] as $order ) {
		if ( is_array( $query ) && $order->get_meta( $query['key'] ) === $query['value'] ) {
			$matches[] = $order->get_id();
		}
	}
	return $matches;
}
function wc_price( $amount, $args = array() ) {
	$currency = $args['currency'] ?? 'SGD';
	return ( 'SGD' === $currency ? '$' : $currency . ' ' ) . number_format( (float) $amount, 2, '.', ',' );
}
function get_posts( $args = array() ) {
	return array_values( $GLOBALS['posts'] );
}
function get_theme_mod( $key, $default = false ) { return $default; }
function get_bloginfo( $show = '' ) { return 'Test Store'; }
function get_attached_file( $id ) { return $GLOBALS['attachments'][ (int) $id ] ?? false; }
function wp_getimagesize( $file ) { return @getimagesize( $file ); }
function get_the_title( $id ) { return 55 === (int) $id ? 'Store Logo' : ''; }
function get_post( $id ) { return $GLOBALS['posts'][ (int) $id ] ?? null; }
function get_edit_post_link( $id, $context = 'display' ) {
	return 'https://store.test/wp-admin/post.php?post=' . (int) $id . '&action=edit';
}
function wc_get_base_location() { return array( 'country' => $GLOBALS['base_country'] ); }
function admin_url( $path ) { return 'https://store.test/wp-admin/' . $path; }
function add_query_arg( $args, $url ) {
	$sep = false === strpos( $url, '?' ) ? '?' : '&';
	return $url . $sep . http_build_query( $args );
}
function wp_create_nonce( $action ) { return 'nonce-' . $action; }
function wp_nonce_url( $url, $action ) { return esc_html( add_query_arg( array( '_wpnonce' => wp_create_nonce( $action ) ), $url ) ); }
function wp_json_encode( $value, $flags = 0 ) { return json_encode( $value, $flags ); }
function parse_blocks( $content ) {
	$decoded = json_decode( (string) $content, true );
	return is_array( $decoded ) ? $decoded : array();
}

class Alkamy_Local_Pdf {
	public static function available() { return true; }
}
class Alkamy_Service {
	public static function configured() { return false; }
}

require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-documents.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-document-numbers.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-order-enhancements.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-layout.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-invoice-settings.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-invoice-delivery.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-workspace.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-admin.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-rest.php';

$failures = 0;
function rest_assert( $ok, $label ) {
	if ( ! $ok ) {
		fwrite( STDERR, 'FAIL ' . $label . "\n" );
		$GLOBALS['failures']++;
		return;
	}
	echo 'PASS ' . $label . "\n";
}

function error_status( $result ) {
	if ( ! ( $result instanceof WP_Error ) ) {
		return 0;
	}
	$data = $result->get_error_data();
	return is_array( $data ) ? (int) ( $data['status'] ?? 0 ) : 0;
}

function dispatch_route( $route_key, $method, $json = array(), $params = array(), $route = '', $url_params = array() ) {
	$entry = $GLOBALS['rest_routes'][ $route_key ] ?? null;
	if ( ! $entry ) {
		return new WP_Error( 'missing_route', 'Route not registered: ' . $route_key, array( 'status' => 404 ) );
	}
	$resolved_route = '' !== $route ? $route : '/' . $route_key;
	$request        = new WP_REST_Request( $json, $params, $resolved_route, $url_params );
	$endpoints      = isset( $entry['methods'] ) ? array( $entry ) : $entry;
	foreach ( $endpoints as $endpoint ) {
		if ( $method === $endpoint['methods'] ) {
			if ( ! call_user_func( $endpoint['permission_callback'], $request ) ) {
				return new WP_Error( 'rest_forbidden', 'Forbidden', array( 'status' => 403 ) );
			}
			$response = call_user_func( $endpoint['callback'], $request );
			if ( $response instanceof WP_REST_Response ) {
				foreach ( $GLOBALS['filters']['rest_post_dispatch'] ?? array() as $filter_cb ) {
					$response = call_user_func( $filter_cb, $response, null, $request );
				}
			}
			return $response;
		}
	}
	return new WP_Error( 'method_not_allowed', 'Method not allowed', array( 'status' => 405 ) );
}

try {
	// 1. Permission callback and route registration.
	$GLOBALS['can_manage'] = false;
	rest_assert( false === Alkamy_Rest::can_manage(), 'can_manage() denies without manage_woocommerce' );
	$GLOBALS['can_manage'] = true;
	rest_assert( true === Alkamy_Rest::can_manage(), 'can_manage() allows with manage_woocommerce' );

	rest_assert( 'alkamy-invoicing/v1' === Alkamy_Rest::NAMESPACE, 'REST namespace constant matches alkamy-invoicing/v1' );
	Alkamy_Rest::init();
	foreach ( $GLOBALS['actions']['rest_api_init'] ?? array() as $cb ) {
		call_user_func( $cb );
	}
	foreach ( array( '/layouts/assign', '/branding', '/delivery', '/presets', '/orders/(?P<id>\d+)/documents' ) as $suffix ) {
		$key = 'alkamy-invoicing/v1' . $suffix;
		rest_assert( isset( $GLOBALS['rest_routes'][ $key ] ), 'Registered route ' . $key );
	}

	$GLOBALS['can_manage'] = false;
	$forbidden             = dispatch_route( 'alkamy-invoicing/v1/branding', 'GET' );
	rest_assert( 403 === error_status( $forbidden ), 'GET /branding enforces manage_woocommerce permission' );
	$GLOBALS['can_manage'] = true;

	// 2. POST /layouts/assign.
	$complete_blocks = wp_json_encode(
		array(
			array( 'blockName' => 'alkamy/document-part', 'attrs' => array( 'part' => 'header' ) ),
			array( 'blockName' => 'alkamy/document-part', 'attrs' => array( 'part' => 'recipient' ) ),
			array( 'blockName' => 'alkamy/document-part', 'attrs' => array( 'part' => 'items' ) ),
			array( 'blockName' => 'alkamy/document-part', 'attrs' => array( 'part' => 'totals' ) ),
		)
	);
	$incomplete_blocks = wp_json_encode(
		array(
			array( 'blockName' => 'alkamy/document-part', 'attrs' => array( 'part' => 'header' ) ),
		)
	);
	$GLOBALS['posts'][12] = (object) array( 'ID' => 12, 'post_type' => 'alkamy_pdf_layout', 'post_status' => 'publish', 'post_title' => 'Studio Invoice', 'post_content' => $complete_blocks );
	$GLOBALS['posts'][13] = (object) array( 'ID' => 13, 'post_type' => 'alkamy_pdf_layout', 'post_status' => 'draft', 'post_title' => 'Draft Layout', 'post_content' => $complete_blocks );
	$GLOBALS['posts'][14] = (object) array( 'ID' => 14, 'post_type' => 'alkamy_pdf_layout', 'post_status' => 'publish', 'post_title' => 'Missing Areas', 'post_content' => $incomplete_blocks );
	$GLOBALS['posts'][15] = (object) array( 'ID' => 15, 'post_type' => 'post', 'post_status' => 'publish', 'post_title' => 'Blog Post', 'post_content' => $complete_blocks );
	$GLOBALS['options']['alkamy_layout_templates'] = array( 'quotation' => 12 );

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'unknown', 'layoutId' => 0 ) );
	rest_assert( 400 === error_status( $res ), 'layouts/assign rejects unknown documentType with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => true ) );
	rest_assert( 400 === error_status( $res ), 'layouts/assign rejects boolean layoutId with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => -3 ) );
	rest_assert( 400 === error_status( $res ), 'layouts/assign rejects negative layoutId with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 15 ) );
	rest_assert( 400 === error_status( $res ), 'layouts/assign rejects non-layout post type with 400' );

	$GLOBALS['can_edit_post'] = false;
	$res                      = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 12 ) );
	rest_assert( 403 === error_status( $res ), 'layouts/assign rejects uneditable layout with 403' );
	$GLOBALS['can_edit_post'] = true;

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 13 ) );
	rest_assert( 400 === error_status( $res ), 'layouts/assign rejects draft layout with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 14 ) );
	rest_assert(
		400 === error_status( $res )
		&& false !== strpos( $res->get_error_message(), 'items' )
		&& false !== strpos( $res->get_error_message(), 'recipient' )
		&& false !== strpos( $res->get_error_message(), 'totals' ),
		'layouts/assign rejects incomplete layout with 400 listing missing areas'
	);

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 12 ) );
	$row = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 12 === ( $GLOBALS['options']['alkamy_layout_templates']['invoice'] ?? null )
		&& 12 === ( $GLOBALS['options']['alkamy_layout_templates']['quotation'] ?? null )
		&& false === $GLOBALS['option_autoload']['alkamy_layout_templates']
		&& 'invoice' === ( $row['id'] ?? '' )
		&& 'Studio Invoice' === ( $row['layoutName'] ?? '' )
		&& 'custom' === ( $row['layoutSource'] ?? '' )
		&& '' !== ( $row['layoutEditUrl'] ?? '' )
		&& false !== strpos( $row['sampleUrl'] ?? '', 'action=alkamy_layout_sample' )
		&& false !== strpos( $row['sampleUrl'] ?? '', '_wpnonce=' )
		&& false === strpos( $row['sampleUrl'] ?? '', '&amp;' ),
		'layouts/assign assigns valid published layout and returns DocumentTypeRow with raw sampleUrl'
	);

	$_GET['tab']  = 'documents';
	$boot_method  = new ReflectionMethod( 'Alkamy_Admin', 'wpds_boot_payload' );
	$boot_payload = $boot_method->invoke( null );
	rest_assert(
		is_array( $boot_payload )
		&& '1.5.0' === ( $boot_payload['version'] ?? '' )
		&& false !== strpos( $boot_payload['sampleBaseUrl'] ?? '', 'action=alkamy_layout_sample' )
		&& false !== strpos( $boot_payload['sampleBaseUrl'] ?? '', '_wpnonce=' )
		&& false === strpos( $boot_payload['sampleBaseUrl'] ?? '', '&amp;' ),
		'wpds_boot_payload() returns version 1.5.0 and raw unescaped sampleBaseUrl'
	);

	$res = dispatch_route( 'alkamy-invoicing/v1/layouts/assign', 'POST', array( 'documentType' => 'invoice', 'layoutId' => 0 ) );
	$row = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 0 === ( $GLOBALS['options']['alkamy_layout_templates']['invoice'] ?? null )
		&& 'house' === ( $row['layoutSource'] ?? '' )
		&& 'Folio house layout' === ( $row['layoutName'] ?? '' ),
		'layouts/assign assigns 0 (house layout) and returns house DocumentTypeRow'
	);

	// 3. GET & POST /branding.
	$orig_identity = array( 'name' => 'Original Co', 'address' => '1 Old St', 'uen' => '202012345A', 'gst' => 'M9-123', 'peppolId' => '0195:SGUEN202012345A' );
	$orig_brand    = array( 'logo_id' => 55, 'logo_width' => 110, 'paper' => 'a4', 'phone' => '61234567', 'email' => 'hi@orig.test', 'website' => 'https://orig.test', 'prepared_by' => 'Ops', 'footer' => 'Old footer', 'density' => 'standard', 'footer_type' => 'signature' );
	$GLOBALS['options']['alkamy_identity']       = $orig_identity;
	$GLOBALS['options']['alkamy_document_brand'] = $orig_brand;

	$res  = dispatch_route( 'alkamy-invoicing/v1/branding', 'GET' );
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 'Original Co' === ( $data['identity']['name'] ?? '' )
		&& 55 === ( $data['brand']['logo_id'] ?? 0 )
		&& 0 === strpos( $data['logoUrl'] ?? '', 'data:image/png;base64,' )
		&& 'Store Logo' === ( $data['logoTitle'] ?? '' ),
		'GET /branding returns identity, brand, logoUrl, and logoTitle'
	);

	$res = dispatch_route(
		'alkamy-invoicing/v1/branding',
		'POST',
		array(
			'identity' => array( 'name' => 'Should Not Save', 'address' => '9 Bad Rd', 'uen' => 'BADUEN', 'gst' => 'BADGST', 'peppolId' => 'BADPEPPOL' ),
			'brand'    => array( 'logo_id' => 99, 'logo_width' => 120, 'paper' => 'letter' ),
		)
	);
	rest_assert(
		400 === error_status( $res )
		&& $orig_identity === $GLOBALS['options']['alkamy_identity']
		&& $orig_brand === $GLOBALS['options']['alkamy_document_brand'],
		'POST /branding rejects invalid logo_id with 400 without mutating identity or brand'
	);

	$res = dispatch_route( 'alkamy-invoicing/v1/branding', 'POST', array( 'identity' => 'invalid', 'brand' => array( 'logo_id' => 0 ) ) );
	rest_assert( 400 === error_status( $res ), 'POST /branding rejects non-array identity with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/branding', 'POST', array( 'identity' => array( 'name' => 'Ok' ), 'brand' => 'invalid' ) );
	rest_assert( 400 === error_status( $res ), 'POST /branding rejects non-array brand with 400' );

	$GLOBALS['base_country'] = 'SG';
	$res                     = dispatch_route(
		'alkamy-invoicing/v1/branding',
		'POST',
		array(
			'identity' => array(
				'name'     => '<b>New Co</b>',
				'address'  => "10 New Way\nSingapore",
				'uen'      => ' 202699999Z<script>x</script> ',
				'gst'      => 'M9-999',
				'peppolId' => ' 0195:SGUEN202699999Z ',
			),
			'brand'    => array(
				'logo_id'     => 55,
				'logo_width'  => 999,
				'paper'       => 'letter',
				'phone'       => '69990000',
				'email'       => 'billing@new.test',
				'website'     => 'https://new.test',
				'prepared_by' => 'Finance',
				'footer'      => "Thanks\nLine 2",
				'density'     => 'compact',
				'footer_type' => 'company',
			),
		)
	);
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& false === $GLOBALS['option_autoload']['alkamy_identity']
		&& false === $GLOBALS['option_autoload']['alkamy_document_brand']
		&& 'New Co' === ( $data['identity']['name'] ?? '' )
		&& '202699999Zx' === ( $data['identity']['uen'] ?? '' )
		&& '0195:SGUEN202699999Z' === ( $data['identity']['peppolId'] ?? '' )
		&& 180 === ( $data['brand']['logo_width'] ?? 0 )
		&& 'letter' === ( $data['brand']['paper'] ?? '' )
		&& 'compact' === ( $data['brand']['density'] ?? '' )
		&& 'company' === ( $data['brand']['footer_type'] ?? '' )
		&& 0 === strpos( $data['logoUrl'] ?? '', 'data:image/png;base64,' )
		&& 'Store Logo' === ( $data['logoTitle'] ?? '' ),
		'POST /branding saves sanitized identity and clean_brand on SG store'
	);

	$GLOBALS['base_country'] = 'US';
	$res                     = dispatch_route(
		'alkamy-invoicing/v1/branding',
		'POST',
		array(
			'identity' => array( 'name' => 'US Co', 'uen' => 'OVERWRITE', 'peppolId' => 'OVERWRITE' ),
			'brand'    => array( 'logo_id' => 0, 'paper' => 'a4' ),
		)
	);
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 'US Co' === ( $data['identity']['name'] ?? '' )
		&& '202699999Zx' === ( $data['identity']['uen'] ?? '' )
		&& '0195:SGUEN202699999Z' === ( $data['identity']['peppolId'] ?? '' )
		&& 0 === ( $data['brand']['logo_id'] ?? -1 )
		&& '' === ( $data['logoUrl'] ?? 'x' )
		&& '' === ( $data['logoTitle'] ?? 'x' ),
		'POST /branding preserves uen/peppolId on non-SG store and clears logo_id=0'
	);

	// 4. GET & POST /delivery.
	$orig_delivery = array( 'enabled' => false, 'email_ids' => array( 'customer_processing_order' ), 'numbering_prefix' => '{year}{month}-', 'number_padding' => 6 );
	$GLOBALS['options']['alkamy_invoice_delivery'] = $orig_delivery;
	$GLOBALS['options']['active_plugins']          = array( 'wpc-pdf-invoices-premium/wpc-pdf-invoices.php' );

	$res  = dispatch_route( 'alkamy-invoicing/v1/delivery', 'GET' );
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& false === ( $data['delivery']['enabled'] ?? null )
		&& true === ( $data['delivery']['wpCleverConflict'] ?? null )
		&& isset( $data['delivery']['emailLabels']['customer_processing_order'] )
		&& false === ( $data['status']['autoDeliveryEnabled'] ?? null )
		&& 1 === ( $data['status']['autoDeliveryEmailCount'] ?? -1 ),
		'GET /delivery returns delivery payload and status summary'
	);

	$res = dispatch_route(
		'alkamy-invoicing/v1/delivery',
		'POST',
		array( 'enabled' => true, 'email_ids' => array( 'customer_completed_order' ), 'numbering_prefix' => '{year}-', 'number_padding' => 6 )
	);
	rest_assert(
		400 === error_status( $res )
		&& false !== strpos( $res->get_error_message(), '{month}' )
		&& $orig_delivery === $GLOBALS['options']['alkamy_invoice_delivery'],
		'POST /delivery rejects prefix missing {month} with 400 without mutating option'
	);

	$res = dispatch_route(
		'alkamy-invoicing/v1/delivery',
		'POST',
		array( 'enabled' => true, 'email_ids' => array( 'customer_completed_order' ), 'numbering_prefix' => '{year}{month}-', 'number_padding' => 11 )
	);
	rest_assert(
		400 === error_status( $res )
		&& false !== strpos( $res->get_error_message(), '2 and 10' )
		&& $orig_delivery === $GLOBALS['options']['alkamy_invoice_delivery'],
		'POST /delivery rejects padding 11 with 400 without mutating option'
	);

	$res = dispatch_route(
		'alkamy-invoicing/v1/delivery',
		'POST',
		array(
			'enabled'          => true,
			'email_ids'        => array( 'customer_processing_order', 'customer_invoice', 'unknown_email' ),
			'numbering_prefix' => 'INV-{year}{month}-',
			'number_padding'   => 5,
		)
	);
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& false === $GLOBALS['option_autoload']['alkamy_invoice_delivery']
		&& true === ( $data['delivery']['enabled'] ?? null )
		&& array( 'customer_processing_order', 'customer_invoice' ) === ( $data['delivery']['email_ids'] ?? array() )
		&& 'INV-{year}{month}-' === ( $data['delivery']['numbering_prefix'] ?? '' )
		&& 5 === ( $data['delivery']['number_padding'] ?? 0 )
		&& true === ( $data['status']['autoDeliveryEnabled'] ?? null )
		&& 2 === ( $data['status']['autoDeliveryEmailCount'] ?? -1 ),
		'POST /delivery saves valid settings and returns updated delivery and status'
	);

	// 5. GET & POST /presets.
	$res = dispatch_route( 'alkamy-invoicing/v1/presets', 'POST', array( 'presets' => 'not-an-array' ) );
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects non-array presets with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/presets', 'POST', array( 'presets' => array( 'a' => array( 'heading' => 'Hi', 'body' => 'Body' ) ) ) );
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects associative presets object with 400' );

	$too_many = array();
	for ( $i = 1; $i <= 32; $i++ ) {
		$too_many[] = array( 'heading' => 'Preset ' . $i, 'body' => 'Content ' . $i, 'documents' => array( 'invoice' ) );
	}
	$res = dispatch_route( 'alkamy-invoicing/v1/presets', 'POST', array( 'presets' => $too_many ) );
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects more than 31 presets with 400' );

	$res = dispatch_route( 'alkamy-invoicing/v1/presets', 'POST', array( 'presets' => array( 'bad-row' ) ) );
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects non-array row item with 400' );

	$res = dispatch_route(
		'alkamy-invoicing/v1/presets',
		'POST',
		array(
			'presets' => array(
				array( 'heading' => '   ', 'body' => "\t\n" ),
			),
		)
	);
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects row with blank heading and body with 400' );

	$res = dispatch_route(
		'alkamy-invoicing/v1/presets',
		'POST',
		array(
			'presets' => array(
				array( 'heading' => '<b></b>', 'body' => '  ' ),
			),
		)
	);
	rest_assert( 400 === error_status( $res ), 'POST /presets rejects row blank after sanitization with 400' );

	$res = dispatch_route(
		'alkamy-invoicing/v1/presets',
		'POST',
		array(
			'presets' => array(
				array( 'kind' => 'text', 'position' => 'invalid', 'heading' => '', 'body' => 'Body-only legacy preset', 'documents' => array( 'invoice', 'bogus' ) ),
				array( 'kind' => 'text', 'position' => 'footer', 'heading' => 'Heading-only legacy preset', 'body' => '', 'documents' => array( 'quotation' ) ),
			),
		)
	);
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& false === $GLOBALS['option_autoload']['alkamy_presets']
		&& 2 === ( $data['presetCount'] ?? -1 )
		&& '' === ( $data['presets'][0]['heading'] ?? null )
		&& 'Body-only legacy preset' === ( $data['presets'][0]['body'] ?? '' )
		&& 'after_items' === ( $data['presets'][0]['position'] ?? '' )
		&& array( 'invoice' ) === ( $data['presets'][0]['documents'] ?? array() )
		&& 'Heading-only legacy preset' === ( $data['presets'][1]['heading'] ?? '' )
		&& '' === ( $data['presets'][1]['body'] ?? null )
		&& 'footer' === ( $data['presets'][1]['position'] ?? '' ),
		'POST /presets preserves single-field legacy rows and normalizes via clean_sections()'
	);

	$res  = dispatch_route( 'alkamy-invoicing/v1/presets', 'GET' );
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 2 === ( $data['presetCount'] ?? -1 ),
		'GET /presets returns saved presets and presetCount'
	);

	$res  = dispatch_route( 'alkamy-invoicing/v1/presets', 'POST', array( 'presets' => array() ) );
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 0 === ( $data['presetCount'] ?? -1 )
		&& array() === ( $data['presets'] ?? null ),
		'POST /presets allows clearing all presets with empty array'
	);

	// 6. Cache-Control: no-store via rest_post_dispatch on alkamy-invoicing/v1 only.
	rest_assert(
		'no-store' === ( $res instanceof WP_REST_Response ? ( $res->get_headers()['Cache-Control'] ?? '' ) : '' ),
		'alkamy-invoicing/v1 responses receive Cache-Control: no-store'
	);
	$other_response = new WP_REST_Response( array( 'ok' => true ), 200 );
	$other_request  = new WP_REST_Request( array(), array(), '/wp/v2/posts' );
	foreach ( $GLOBALS['filters']['rest_post_dispatch'] ?? array() as $filter_cb ) {
		$other_response = call_user_func( $filter_cb, $other_response, null, $other_request );
	}
	rest_assert(
		'' === ( $other_response->get_headers()['Cache-Control'] ?? '' ),
		'rest_post_dispatch does not set Cache-Control: no-store on unrelated routes'
	);

	// 7. GET & POST /alkamy-invoicing/v1/orders/(?P<id>\d+)/documents.
	$doc_route_key = 'alkamy-invoicing/v1/orders/(?P<id>\d+)/documents';
	$GLOBALS['base_country'] = 'SG';
	$GLOBALS['options']['alkamy_document_brand'] = array( 'paper' => 'letter', 'density' => 'standard', 'footer_type' => 'signature' );
	$GLOBALS['options']['alkamy_presets']        = array(
		array( 'kind' => 'text', 'position' => 'footer', 'heading' => 'Payment instructions', 'body' => 'PayNow UEN 12345A', 'documents' => array( 'invoice' ) ),
	);

	$order_25 = new Rest_Stub_Order( 25, '25', 'pending', 'SGD', array( new Rest_Stub_Refund( 31, '50.00' ) ) );
	$order_25->meta = array(
		'_alkamy_number_invoice'         => '202612-000001',
		'_alkamy_number_quotation'       => '',
		'_alkamy_number_delivery_order'  => '',
		'_alkamy_number_packing_slip'    => '',
		'_alkamy_buyer_uen'              => '202012345A',
		'_alkamy_buyer_peppol'           => '0195:SGUEN202012345A',
		'_alkamy_custom_fields'          => array(
			array( 'label' => 'PO Number', 'value' => 'PO-9912', 'send_to_payment_provider' => false ),
		),
		'_ioefw_order_terms'             => 'Valid for 14 days.',
		'_alkamy_invoice_delivery_error' => '2026-12-23T08:00:00+00:00',
		'_alkamy_documents'              => array(
			'doc_123' => array(
				'id'           => 'doc_123',
				'number'       => 'INV-123',
				'status'       => 'open',
				'created'      => '2026-12-23T08:00:00Z',
				'stripeId'     => 'in_abc',
				'paymentUrl'   => 'https://pay.test/in_abc',
				'refundStatus' => '',
				'snapshot'     => array( 'type' => 'invoice' ),
			),
		),
	);
	$order_26 = new Rest_Stub_Order( 26, '26', 'pending', 'SGD' );
	$order_26->meta = array( '_alkamy_number_invoice' => 'INV-DUP-26' );
	$GLOBALS['orders'] = array( 25 => $order_25, 26 => $order_26 );

	// 403 without manage_woocommerce.
	$GLOBALS['can_manage']     = false;
	$GLOBALS['can_edit_order'] = true;
	rest_assert(
		403 === error_status( dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) ) ),
		'GET /orders/{id}/documents returns 403 without manage_woocommerce'
	);
	rest_assert(
		403 === error_status( dispatch_route( $doc_route_key, 'POST', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) ) ),
		'POST /orders/{id}/documents returns 403 without manage_woocommerce'
	);

	// 403 without edit_shop_order.
	$GLOBALS['can_manage']     = true;
	$GLOBALS['can_edit_order'] = false;
	rest_assert(
		403 === error_status( dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) ) ),
		'GET /orders/{id}/documents returns 403 without edit_shop_order'
	);
	rest_assert(
		403 === error_status( dispatch_route( $doc_route_key, 'POST', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) ) ),
		'POST /orders/{id}/documents returns 403 without edit_shop_order'
	);

	// 404 for nonexistent order ID.
	$GLOBALS['can_edit_order'] = true;
	rest_assert(
		404 === error_status( dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/999/documents', array( 'id' => 999 ) ) ),
		'GET /orders/{id}/documents returns 404 for nonexistent order'
	);
	rest_assert(
		404 === error_status( dispatch_route( $doc_route_key, 'POST', array(), array(), '/alkamy-invoicing/v1/orders/999/documents', array( 'id' => 999 ) ) ),
		'POST /orders/{id}/documents returns 404 for nonexistent order'
	);

	// GET returns full OrderDocumentsPayload.
	$res  = dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) );
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	$expected_keys = array(
		'orderId',
		'orderNumber',
		'orderStatus',
		'orderStatusLabel',
		'isSingaporeStore',
		'numbers',
		'invoiceNumberLocked',
		'invoiceNumberLockReason',
		'archivedInvoice',
		'deliveryError',
		'buyerIdentifiers',
		'customFields',
		'sections',
		'presets',
		'availableLayouts',
		'defaultPaper',
		'localPdfAvailable',
		'serviceConfigured',
		'refunds',
		'issuedRecords',
		'adminPostUrl',
		'actionNonce',
		'presetsUrl',
		'settingsUrl',
	);
	$missing_keys = array_diff( $expected_keys, array_keys( is_array( $data ) ? $data : array() ) );
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& 'no-store' === ( $res->get_headers()['Cache-Control'] ?? '' )
		&& empty( $missing_keys )
		&& 25 === ( $data['orderId'] ?? 0 )
		&& '25' === ( $data['orderNumber'] ?? '' )
		&& 'pending' === ( $data['orderStatus'] ?? '' )
		&& 'Pending payment' === ( $data['orderStatusLabel'] ?? '' )
		&& true === ( $data['isSingaporeStore'] ?? null )
		&& '202612-000001' === ( $data['numbers']['invoice'] ?? '' )
		&& false === ( $data['invoiceNumberLocked'] ?? null )
		&& '' === ( $data['invoiceNumberLockReason'] ?? 'x' )
		&& array( 'issued' => false, 'number' => '' ) === ( $data['archivedInvoice'] ?? null )
		&& '' !== ( $data['deliveryError'] ?? '' )
		&& '202012345A' === ( $data['buyerIdentifiers']['uen'] ?? '' )
		&& '0195:SGUEN202012345A' === ( $data['buyerIdentifiers']['peppol'] ?? '' )
		&& 'PO Number' === ( $data['customFields'][0]['label'] ?? '' )
		&& 'order_terms' === ( $data['sections'][0]['kind'] ?? '' )
		&& 'Payment instructions' === ( $data['presets'][0]['heading'] ?? '' )
		&& 0 === ( $data['availableLayouts'][0]['id'] ?? -1 )
		&& 'letter' === ( $data['defaultPaper'] ?? '' )
		&& true === ( $data['localPdfAvailable'] ?? null )
		&& false === ( $data['serviceConfigured'] ?? null )
		&& 31 === ( $data['refunds'][0]['id'] ?? 0 )
		&& 'doc_123' === ( $data['issuedRecords'][0]['id'] ?? '' )
		&& true === ( $data['issuedRecords'][0]['canSync'] ?? null )
		&& true === ( $data['issuedRecords'][0]['canCredit'] ?? null )
		&& 'nonce-alkamy_action' === ( $data['actionNonce'] ?? '' )
		&& false === strpos( $data['actionNonce'] ?? '', '&amp;' )
		&& false !== strpos( $data['adminPostUrl'] ?? '', 'admin-post.php' )
		&& false !== strpos( $data['presetsUrl'] ?? '', 'tab=presets' )
		&& false !== strpos( $data['settingsUrl'] ?? '', 'page=alkamy-invoicing' ),
		'GET /orders/25/documents returns full OrderDocumentsPayload with no-store header' . ( $missing_keys ? ' (missing: ' . implode( ',', $missing_keys ) . ')' : '' )
	);

	// POST saves numbers, buyerIdentifiers, customFields, sections (syncing _ioefw_order_terms), and auto-assigns missing numbers.
	$res = dispatch_route(
		$doc_route_key,
		'POST',
		array(
			'numbers'          => array( 'invoice' => '202612-000001' ),
			'buyerIdentifiers' => array( 'uen' => '<b>202655555K</b>', 'peppol' => '0195:SGUEN202655555K' ),
			'customFields'     => array(
				array( 'label' => 'Project', 'value' => 'Alpha', 'send_to_payment_provider' => true ),
			),
			'sections'         => array(
				array( 'kind' => 'order_terms', 'position' => 'footer', 'heading' => 'Terms', 'body' => 'Net 30 days.', 'documents' => array( 'invoice', 'quotation' ) ),
				array( 'kind' => 'text', 'position' => 'footer', 'heading' => 'Bank', 'body' => 'PayNow UEN 202655555K', 'documents' => array( 'invoice' ) ),
			),
		),
		array(),
		'/alkamy-invoicing/v1/orders/25/documents',
		array( 'id' => 25 )
	);
	$data = $res instanceof WP_REST_Response ? $res->get_data() : array();
	rest_assert(
		$res instanceof WP_REST_Response
		&& 200 === $res->get_status()
		&& '202655555K' === $order_25->get_meta( '_alkamy_buyer_uen' )
		&& '0195:SGUEN202655555K' === $order_25->get_meta( '_alkamy_buyer_peppol' )
		&& 'Project' === ( $order_25->get_meta( '_alkamy_custom_fields' )[0]['label'] ?? '' )
		&& true === ( $order_25->get_meta( '_alkamy_custom_fields' )[0]['send_to_payment_provider'] ?? false )
		&& 'Net 30 days.' === $order_25->get_meta( '_ioefw_order_terms' )
		&& 'Bank' === ( $order_25->get_meta( '_alkamy_sections' )[1]['heading'] ?? '' )
		&& '' !== ( $data['numbers']['quotation'] ?? '' )
		&& '' !== ( $data['numbers']['delivery_order'] ?? '' )
		&& '' !== ( $data['numbers']['packing_slip'] ?? '' )
		&& 'Net 30 days.' === ( $data['sections'][0]['body'] ?? '' ),
		'POST /orders/25/documents saves payload, syncs _ioefw_order_terms, auto-assigns missing numbers, and returns fresh payload'
	);

	// POST with duplicate invoice number returns 400 and does NOT mutate order meta.
	$saved_sections = $order_25->get_meta( '_alkamy_sections' );
	$saved_fields   = $order_25->get_meta( '_alkamy_custom_fields' );
	$saved_uen      = $order_25->get_meta( '_alkamy_buyer_uen' );
	$saved_terms    = $order_25->get_meta( '_ioefw_order_terms' );
	$res = dispatch_route(
		$doc_route_key,
		'POST',
		array(
			'numbers'          => array( 'invoice' => 'INV-DUP-26' ),
			'buyerIdentifiers' => array( 'uen' => 'SHOULD-NOT-SAVE' ),
			'customFields'     => array( array( 'label' => 'Bad', 'value' => 'Bad' ) ),
			'sections'         => array( array( 'kind' => 'order_terms', 'heading' => 'Bad', 'body' => 'Bad', 'documents' => array( 'invoice' ) ) ),
		),
		array(),
		'/alkamy-invoicing/v1/orders/25/documents',
		array( 'id' => 25 )
	);
	rest_assert(
		400 === error_status( $res )
		&& 'alkamy_invalid_document_number' === ( $res instanceof WP_Error ? $res->get_error_code() : '' )
		&& $saved_sections === $order_25->get_meta( '_alkamy_sections' )
		&& $saved_fields === $order_25->get_meta( '_alkamy_custom_fields' )
		&& $saved_uen === $order_25->get_meta( '_alkamy_buyer_uen' )
		&& $saved_terms === $order_25->get_meta( '_ioefw_order_terms' ),
		'POST /orders/25/documents rejects duplicate invoice number with 400 without mutating sections, custom fields, or buyer UEN'
	);

	// POST with reserved/locked invoice number returns 400 without mutating meta, and GET reports invoiceNumberLocked=true.
	$GLOBALS['options']['alkamy_invoice_reservation_25'] = '202612-000001';
	$get_locked = dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) );
	$locked_data = $get_locked instanceof WP_REST_Response ? $get_locked->get_data() : array();
	rest_assert(
		true === ( $locked_data['invoiceNumberLocked'] ?? null )
		&& '' !== ( $locked_data['invoiceNumberLockReason'] ?? '' ),
		'GET /orders/25/documents reports invoiceNumberLocked=true when reservation exists'
	);
	$res = dispatch_route(
		$doc_route_key,
		'POST',
		array(
			'numbers'          => array( 'invoice' => '202612-999999' ),
			'buyerIdentifiers' => array( 'uen' => 'SHOULD-NOT-SAVE' ),
			'customFields'     => array( array( 'label' => 'Bad', 'value' => 'Bad' ) ),
			'sections'         => array( array( 'kind' => 'order_terms', 'heading' => 'Bad', 'body' => 'Bad', 'documents' => array( 'invoice' ) ) ),
		),
		array(),
		'/alkamy-invoicing/v1/orders/25/documents',
		array( 'id' => 25 )
	);
	rest_assert(
		400 === error_status( $res )
		&& 'alkamy_invalid_document_number' === ( $res instanceof WP_Error ? $res->get_error_code() : '' )
		&& $saved_sections === $order_25->get_meta( '_alkamy_sections' )
		&& $saved_fields === $order_25->get_meta( '_alkamy_custom_fields' )
		&& $saved_uen === $order_25->get_meta( '_alkamy_buyer_uen' )
		&& $saved_terms === $order_25->get_meta( '_ioefw_order_terms' ),
		'POST /orders/25/documents rejects reserved invoice number with 400 without mutating sections, custom fields, or buyer UEN'
	);

	// GET reports archivedInvoice when issued invoice exists.
	$GLOBALS['options']['alkamy_issued_invoice_25'] = array( 'number' => '202612-000001' );
	$get_issued  = dispatch_route( $doc_route_key, 'GET', array(), array(), '/alkamy-invoicing/v1/orders/25/documents', array( 'id' => 25 ) );
	$issued_data = $get_issued instanceof WP_REST_Response ? $get_issued->get_data() : array();
	rest_assert(
		true === ( $issued_data['invoiceNumberLocked'] ?? null )
		&& array( 'issued' => true, 'number' => '202612-000001' ) === ( $issued_data['archivedInvoice'] ?? null ),
		'GET /orders/25/documents reports archivedInvoice when issued invoice exists'
	);

	// POST returns 409 when auto_assign() lock is busy.
	$GLOBALS['options']['alkamy_document_lock_25'] = time();
	$res = dispatch_route(
		$doc_route_key,
		'POST',
		array( 'numbers' => array( 'invoice' => '202612-000001' ) ),
		array(),
		'/alkamy-invoicing/v1/orders/25/documents',
		array( 'id' => 25 )
	);
	rest_assert(
		409 === error_status( $res )
		&& 'alkamy_number_assign_busy' === ( $res instanceof WP_Error ? $res->get_error_code() : '' ),
		'POST /orders/25/documents returns 409 when document number lock is busy'
	);
	unset( $GLOBALS['options']['alkamy_document_lock_25'] );
} finally {
	if ( is_file( $root . '/logo.png' ) ) {
		unlink( $root . '/logo.png' );
	}
	if ( is_dir( $root ) ) {
		rmdir( $root );
	}
}

echo ( $failures ? "FAILED ($failures)\n" : "ALL PASSED\n" );
exit( $failures ? 1 : 0 );
