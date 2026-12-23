<?php
/** CLI regression tests for alkamy-invoicing/v1 REST endpoints. */
if ( 'cli' !== PHP_SAPI ) { exit; }

define( 'ABSPATH', __DIR__ );
define( 'ALKAMY_INVOICING_FILE', dirname( __DIR__ ) . '/modules/invoicing/invoicing.php' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );
define( 'IOEFWP_VERSION', '1.5.0' );

$GLOBALS['actions']         = array();
$GLOBALS['rest_routes']     = array();
$GLOBALS['options']         = array();
$GLOBALS['option_autoload'] = array();
$GLOBALS['posts']           = array();
$GLOBALS['attachments']     = array();
$GLOBALS['can_manage']      = true;
$GLOBALS['can_edit_post']   = true;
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

class WP_REST_Response {
	private $data;
	private $status;
	public function __construct( $data = null, $status = 200 ) {
		$this->data   = $data;
		$this->status = (int) $status;
	}
	public function get_data() { return $this->data; }
	public function get_status() { return $this->status; }
}

class WP_REST_Request {
	private $json_params;
	private $params;
	public function __construct( $json_params = array(), $params = array() ) {
		$this->json_params = $json_params;
		$this->params      = $params;
	}
	public function get_json_params() { return $this->json_params; }
	public function get_params() { return $this->params; }
	public function get_param( $key ) {
		if ( is_array( $this->json_params ) && array_key_exists( $key, $this->json_params ) ) {
			return $this->json_params[ $key ];
		}
		return $this->params[ $key ] ?? null;
	}
}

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
function add_filter( $hook, $cb, $priority = 10, $args = 1 ) {}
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

require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-documents.php';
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

function dispatch_route( $route_key, $method, $json = array(), $params = array() ) {
	$entry = $GLOBALS['rest_routes'][ $route_key ] ?? null;
	if ( ! $entry ) {
		return new WP_Error( 'missing_route', 'Route not registered: ' . $route_key, array( 'status' => 404 ) );
	}
	$endpoints = isset( $entry['methods'] ) ? array( $entry ) : $entry;
	foreach ( $endpoints as $endpoint ) {
		if ( $method === $endpoint['methods'] ) {
			if ( ! call_user_func( $endpoint['permission_callback'] ) ) {
				return new WP_Error( 'rest_forbidden', 'Forbidden', array( 'status' => 403 ) );
			}
			return call_user_func( $endpoint['callback'], new WP_REST_Request( $json, $params ) );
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
	foreach ( array( '/layouts/assign', '/branding', '/delivery', '/presets' ) as $suffix ) {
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
