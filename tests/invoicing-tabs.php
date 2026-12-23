<?php
/** CLI regression tests for server-routed WPDS tabs, boot payload, asset gating, and order-mode header cleanup. */
if ( 'cli' !== PHP_SAPI ) { exit; }

define( 'ABSPATH', __DIR__ );
define( 'ALKAMY_INVOICING_FILE', dirname( __DIR__ ) . '/modules/invoicing/invoicing.php' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );
define( 'IOEFWP_VERSION', '1.5.0' );

$GLOBALS['base_country']      = 'US';
$GLOBALS['transient']         = '';
$GLOBALS['enqueued_styles']   = array();
$GLOBALS['enqueued_scripts']  = array();
$GLOBALS['inline_scripts']    = array();
$GLOBALS['media_enqueued']    = 0;
$GLOBALS['options']           = array();
$GLOBALS['posts']             = array();
$GLOBALS['can_edit_post']     = true;
$GLOBALS['direct_rendered']   = 0;
$GLOBALS['orders']            = array();

function __( $s, $domain = '' ) { return $s; }
function esc_html__( $s, $domain = '' ) { return esc_html( $s ); }
function esc_attr__( $s, $domain = '' ) { return esc_attr( $s ); }
function esc_html( $s ) { return htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ); }
function esc_attr( $s ) { return esc_html( $s ); }
function esc_textarea( $s ) { return esc_html( $s ); }
function esc_url( $s ) { return preg_match( '/^https?:\/\//', (string) $s ) ? htmlspecialchars( (string) $s, ENT_QUOTES, 'UTF-8' ) : ''; }
function sanitize_key( $key ) { return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $key ) ); }
function sanitize_text_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function sanitize_textarea_field( $s ) { return trim( strip_tags( (string) $s ) ); }
function wp_unslash( $value ) { return $value; }
function absint( $n ) { return abs( (int) $n ); }
function current_user_can( $cap, ...$args ) {
	if ( 'edit_post' === $cap ) {
		return ! empty( $GLOBALS['can_edit_post'] );
	}
	return true;
}
function get_current_user_id() { return 7; }
function get_transient( $key ) { return 'alkamy_notice_7' === $key ? $GLOBALS['transient'] : false; }
function delete_transient( $key ) { if ( 'alkamy_notice_7' === $key ) { $GLOBALS['transient'] = ''; } }
function get_option( $key, $default = array() ) { return array_key_exists( $key, $GLOBALS['options'] ) ? $GLOBALS['options'][ $key ] : $default; }
function get_site_option( $key, $default = array() ) { return $default; }
function add_query_arg( $args, $url ) {
	$sep = false === strpos( $url, '?' ) ? '?' : '&';
	return $url . $sep . http_build_query( $args );
}
function admin_url( $path ) { return 'https://store.test/wp-admin/' . $path; }
function plugins_url( $path, $file ) { return 'https://store.test/plugins/' . $path; }
function plugin_dir_path( $file ) { return dirname( $file ) . '/'; }
function plugin_dir_url( $file ) { return 'https://store.test/plugins/'; }
function wp_nonce_url( $url, $action ) { return esc_html( add_query_arg( array( '_wpnonce' => wp_create_nonce( $action ) ), $url ) ); }
function wp_create_nonce( $action ) { return 'nonce-' . $action; }
function wp_nonce_field( $action, $name = '_wpnonce', $referer = true, $echo = true ) { return ''; }
function wp_json_encode( $value, $flags = 0 ) { return json_encode( $value, $flags ); }
function wp_date( $format ) { return 'Y' === $format ? '2026' : ( 'm' === $format ? '12' : gmdate( $format ) ); }
function wp_enqueue_style( $handle, ...$args ) { $GLOBALS['enqueued_styles'][] = $handle; }
function wp_enqueue_script( $handle, ...$args ) { $GLOBALS['enqueued_scripts'][] = $handle; }
function wp_add_inline_script( $handle, $data, $position = 'after' ) { $GLOBALS['inline_scripts'][ $handle ] = $data; }
function wp_style_is( $handle, $list = 'enqueued' ) { return 'wp-theme' === $handle; }
function wp_enqueue_media() { $GLOBALS['media_enqueued']++; }
function wc_get_base_location() { return array( 'country' => $GLOBALS['base_country'] ); }
function wc_get_order( $id ) { return $GLOBALS['orders'][ $id ] ?? false; }
function get_post( $id ) { return $GLOBALS['posts'][ $id ] ?? null; }
function get_posts( $args = array() ) { return array_values( $GLOBALS['posts'] ); }
function get_edit_post_link( $id, $context = 'display' ) { return 'https://store.test/wp-admin/post.php?post=' . (int) $id . '&action=edit'; }
function get_the_title( $id ) { return 'Store Logo'; }
function get_bloginfo( $show = '' ) { return 'Test Store'; }
function checked( $checked, $current = true, $display = true ) { return $checked === $current ? 'checked="checked"' : ''; }
function selected( $selected, $current = true, $display = true ) { return $selected === $current ? 'selected="selected"' : ''; }

class Alkamy_Documents {
	const TYPES = array( 'invoice', 'quotation', 'packing_slip', 'delivery_order', 'credit_note' );
	public static function clean_sections( $rows ) {
		return is_array( $rows ) ? array_values( $rows ) : array();
	}
	public static function records( $order ) {
		return array();
	}
	public static function editor_sections( $order ) {
		return array(
			array(
				'kind'      => 'order_terms',
				'heading'   => 'Order terms',
				'body'      => 'Pay in 14 days',
				'position'  => 'footer',
				'documents' => self::TYPES,
			),
		);
	}
}
class Alkamy_Document_Numbers {
	public static function read( $order ) {
		return array( 'invoice' => 'INV-1', 'quotation' => '', 'packing_slip' => '', 'delivery_order' => '' );
	}
	public static function labels() {
		return array( 'invoice' => 'Invoice', 'quotation' => 'Quotation', 'packing_slip' => 'Packing slip', 'delivery_order' => 'Delivery order' );
	}
}
class Alkamy_Invoice_Delivery {
	public static function settings() {
		$value = get_option( 'alkamy_invoice_delivery', array() );
		return array(
			'enabled'          => ! empty( $value['enabled'] ),
			'email_ids'        => isset( $value['email_ids'] ) && is_array( $value['email_ids'] ) ? $value['email_ids'] : array( 'customer_processing_order' ),
			'numbering_prefix' => $value['numbering_prefix'] ?? '{year}{month}-',
			'number_padding'   => (int) ( $value['number_padding'] ?? 6 ),
		);
	}
	public static function get_issued( $id ) { return null; }
}
class Alkamy_Invoice_Settings {
	public static function defaults() {
		return array( 'enabled' => false, 'email_ids' => array( 'customer_processing_order', 'customer_completed_order' ), 'numbering_prefix' => '{year}{month}-', 'number_padding' => 6 );
	}
	public static function email_labels() {
		return array( 'customer_processing_order' => 'Processing order', 'customer_completed_order' => 'Completed order', 'customer_invoice' => 'Order details / customer invoice' );
	}
}
class Alkamy_Layout {
	public static function identity() {
		return array( 'name' => 'Test Co', 'address' => '1 Main St', 'uen' => 'UEN1', 'gst' => 'GST1', 'peppolId' => '' );
	}
	public static function brand() {
		return array( 'logo_id' => 55, 'logo_width' => 120, 'paper' => 'a4', 'phone' => '1234', 'email' => 'hi@test.co', 'website' => 'https://test.co', 'prepared_by' => 'Admin', 'footer' => 'Thanks', 'density' => 'compact', 'footer_type' => 'text' );
	}
	public static function raster( $id ) { return 55 === (int) $id ? 'data:image/png;base64,AAA=' : ''; }
}
class Alkamy_Local_Pdf {
	public static function available() { return true; }
}
class Alkamy_Service {
	public static function configured() { return false; }
}
class Alkamy_Order_Enhancements {
	public static function fields( $order ) {}
}

class Stub_Order {
	private $id;
	public function __construct( $id ) { $this->id = $id; }
	public function get_id() { return $this->id; }
	public function get_order_number() { return '100' . $this->id; }
	public function get_edit_order_url() { return 'https://store.test/wp-admin/admin.php?page=wc-orders&action=edit&id=' . $this->id; }
	public function get_meta( $key ) { return ''; }
	public function get_refunds() { return array(); }
}

require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-workspace.php';
require dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-admin.php';

$failures = 0;
function tabs_assert( $ok, $label ) {
	if ( ! $ok ) {
		fwrite( STDERR, 'FAIL ' . $label . "\n" );
		$GLOBALS['failures']++;
		return;
	}
	echo 'PASS ' . $label . "\n";
}

function decode_boot_payload() {
	$GLOBALS['enqueued_styles']  = array();
	$GLOBALS['enqueued_scripts'] = array();
	$GLOBALS['inline_scripts']   = array();
	$GLOBALS['media_enqueued']   = 0;
	Alkamy_Admin::enqueue_wpds_assets( 'woocommerce_page_alkamy-invoicing' );
	$inline = $GLOBALS['inline_scripts'][ Alkamy_Admin::WPDS_SCRIPT_HANDLE ] ?? '';
	$prefix = 'window.alkamyInvoicingBoot = ';
	if ( 0 !== strpos( $inline, $prefix ) ) {
		return null;
	}
	$json = rtrim( substr( $inline, strlen( $prefix ) ), ';' );
	return json_decode( $json, true );
}

// 1. Default active_tab() when unset or unknown.
unset( $_GET['tab'], $_GET['order_id'] );
tabs_assert( 'documents' === Alkamy_Admin::active_tab(), 'Unset tab defaults to documents' );
$_GET['tab'] = 'unknown';
tabs_assert( 'documents' === Alkamy_Admin::active_tab(), 'Unknown tab falls back to documents' );
$_GET['tab'] = 'payments';
tabs_assert( 'documents' === Alkamy_Admin::active_tab(), 'Payments tab falls back to documents when US store without Direct class' );

// 2. available_tabs() count for US vs SG without Direct distribution.
$GLOBALS['base_country'] = 'US';
$us_slugs = array_column( Alkamy_Admin::available_tabs(), 'slug' );
tabs_assert( array( 'documents', 'branding', 'delivery', 'presets' ) === $us_slugs, 'US store without Direct class has 4 tabs' );

$GLOBALS['base_country'] = 'SG';
$sg_slugs = array_column( Alkamy_Admin::available_tabs(), 'slug' );
tabs_assert( array( 'documents', 'branding', 'delivery', 'presets', 'payments' ) === $sg_slugs, 'SG store has 5 tabs including payments' );
$_GET['tab'] = 'payments';
tabs_assert( 'payments' === Alkamy_Admin::active_tab(), 'SG store accepts payments active tab' );

// 3. url() helper routing.
$presets_url = Alkamy_Admin::url( 0, 'presets' );
tabs_assert(
	false !== strpos( $presets_url, 'page=alkamy-invoicing' )
	&& false !== strpos( $presets_url, 'tab=presets' )
	&& false === strpos( $presets_url, 'order_id=0' ),
	'url(0, presets) contains page and tab and omits order_id=0'
);
$order_url = Alkamy_Admin::url( 42 );
tabs_assert(
	false !== strpos( $order_url, 'page=alkamy-invoicing' )
	&& false !== strpos( $order_url, 'order_id=42' ),
	'url(42) contains page and order_id=42'
);

// 4. page() on tab=documents omits legacy cards & legacy assets while escaping alkamy_notice_<uid>.
$GLOBALS['base_country']     = 'US';
$GLOBALS['enqueued_styles']  = array();
$GLOBALS['enqueued_scripts'] = array();
$GLOBALS['transient']        = '<script>alert(1)</script>Saved!';
$_GET['tab']                 = 'documents';
unset( $_GET['order_id'] );
ob_start();
Alkamy_Admin::page();
$docs_html = ob_get_clean();
tabs_assert(
	false === strpos( $docs_html, 'id="document-design"' )
	&& false === strpos( $docs_html, 'id="invoice-delivery"' )
	&& false === strpos( $docs_html, 'id="alkamy-presets"' ),
	'tab=documents does not render legacy settings cards'
);
tabs_assert(
	false === strpos( $docs_html, '<script>' )
	&& false !== strpos( $docs_html, 'alkamy-inv-server-notice' )
	&& false !== strpos( $docs_html, '&lt;script&gt;alert(1)&lt;/script&gt;Saved!' ),
	'tab=documents renders esc_html-escaped transient notice with alkamy-inv-server-notice hook class'
);
tabs_assert(
	! in_array( 'alkamy-admin', $GLOBALS['enqueued_styles'], true )
	&& ! in_array( 'alkamy-admin', $GLOBALS['enqueued_scripts'], true ),
	'tab=documents does not enqueue legacy admin.css/admin.js'
);

// 5. page() on tab=payments (SG store) renders InvoiceNow inside .alkamy-inv-workspace--payments without .alkamy-card.
$GLOBALS['base_country']     = 'SG';
$GLOBALS['enqueued_styles']  = array();
$GLOBALS['enqueued_scripts'] = array();
$_GET['tab']                 = 'payments';
ob_start();
Alkamy_Admin::page();
$payments_html = ob_get_clean();
tabs_assert(
	false !== strpos( $payments_html, 'alkamy-inv-workspace--payments' )
	&& false !== strpos( $payments_html, 'InvoiceNow' )
	&& false === strpos( $payments_html, 'class="alkamy-card"' ),
	'tab=payments on SG store renders InvoiceNow inside .alkamy-inv-workspace--payments without .alkamy-card'
);
tabs_assert(
	in_array( 'alkamy-admin', $GLOBALS['enqueued_styles'], true )
	&& in_array( 'alkamy-admin', $GLOBALS['enqueued_scripts'], true ),
	'tab=payments enqueues legacy admin.css/admin.js for payment forms'
);

// 6. Boot payload and media gating across tabs.
$GLOBALS['posts'][12] = (object) array( 'ID' => 12, 'post_type' => 'alkamy_pdf_layout', 'post_status' => 'publish', 'post_title' => 'Custom Invoice' );
$GLOBALS['options']['alkamy_layout_templates'] = array( 'invoice' => 12 );
$GLOBALS['options']['alkamy_presets']          = array( array( 'kind' => 'text', 'position' => 'footer', 'heading' => 'Bank Details', 'body' => 'PayNow UEN', 'documents' => array( 'invoice' ) ) );
$GLOBALS['options']['active_plugins']          = array( 'wpc-pdf-invoices-premium/wpc-pdf-invoices.php' );

$_GET['tab'] = 'documents';
$boot_docs   = decode_boot_payload();
tabs_assert(
	is_array( $boot_docs )
	&& 'documents' === $boot_docs['activeTab']
	&& 'alkamy-invoicing/v1' === $boot_docs['restNamespace']
	&& true === $boot_docs['isSingaporeStore']
	&& '2026' === $boot_docs['currentYear']
	&& '12' === $boot_docs['currentMonth']
	&& false !== strpos( $boot_docs['sampleBaseUrl'], 'action=alkamy_layout_sample' )
	&& false !== strpos( $boot_docs['sampleBaseUrl'], '_wpnonce=' )
	&& false === strpos( $boot_docs['sampleBaseUrl'], '&amp;' )
	&& 0 === $GLOBALS['media_enqueued']
	&& 1 === count( $boot_docs['availableLayouts'] ?? array() )
	&& 12 === ( $boot_docs['availableLayouts'][0]['id'] ?? 0 ),
	'documents boot payload includes routing fields, raw sampleBaseUrl nonce URL, and availableLayouts without wp_enqueue_media()'
);

$row = Alkamy_Admin::document_type_row( 'invoice' );
tabs_assert(
	'invoice' === $row['id']
	&& 12 === ( $row['layoutId'] ?? null )
	&& 'Custom Invoice' === $row['layoutName']
	&& 'custom' === $row['layoutSource']
	&& false !== strpos( $row['sampleUrl'], 'action=alkamy_layout_sample' )
	&& false !== strpos( $row['sampleUrl'], '_wpnonce=' )
	&& false === strpos( $row['sampleUrl'], '&amp;' ),
	'document_type_row() returns custom layoutId, details, and raw unescaped sampleUrl nonce URL'
);

$house_row = Alkamy_Admin::document_type_row( 'quotation' );
tabs_assert(
	0 === ( $house_row['layoutId'] ?? null )
	&& 'house' === ( $house_row['layoutSource'] ?? '' ),
	'document_type_row() returns integer layoutId 0 for house layout'
);

$layout_editor_source = (string) file_get_contents( dirname( __DIR__ ) . '/modules/invoicing/includes/class-alkamy-layout-editor.php' );
$localize_match       = array();
$found_localize       = 1 === preg_match( '/wp_localize_script\s*\([^;]*alkamyLayoutEditor[^;]*;/s', $layout_editor_source, $localize_match );
tabs_assert(
	$found_localize
	&& false === strpos( $localize_match[0], 'wp_nonce_url(' )
	&& false !== strpos( $localize_match[0], 'wp_create_nonce' ),
	'class-alkamy-layout-editor.php does not use wp_nonce_url() for alkamyLayoutEditor.previewUrl'
);

tabs_assert(
	false !== strpos( $layout_editor_source, "'show_in_menu'=>false" )
	&& false === strpos( $layout_editor_source, "'show_in_menu'=>'woocommerce'" ),
	'class-alkamy-layout-editor.php hides alkamy_pdf_layout from standalone WooCommerce submenu'
);

$_GET['tab']   = 'branding';
$boot_branding = decode_boot_payload();
tabs_assert(
	1 === $GLOBALS['media_enqueued']
	&& 'Test Co' === ( $boot_branding['branding']['identity']['name'] ?? '' )
	&& 55 === ( $boot_branding['branding']['brand']['logo_id'] ?? 0 )
	&& 'data:image/png;base64,AAA=' === ( $boot_branding['branding']['logoUrl'] ?? '' )
	&& 'Store Logo' === ( $boot_branding['branding']['logoTitle'] ?? '' ),
	'branding tab calls wp_enqueue_media() and populates branding payload'
);

$_GET['tab']   = 'delivery';
$boot_delivery = decode_boot_payload();
tabs_assert(
	0 === $GLOBALS['media_enqueued']
	&& true === ( $boot_delivery['delivery']['wpCleverConflict'] ?? false )
	&& isset( $boot_delivery['delivery']['emailLabels']['customer_processing_order'] ),
	'delivery tab populates delivery payload including wpCleverConflict'
);

$_GET['tab']  = 'presets';
$boot_presets = decode_boot_payload();
tabs_assert(
	0 === $GLOBALS['media_enqueued']
	&& 'Bank Details' === ( $boot_presets['presets'][0]['heading'] ?? '' ),
	'presets tab populates presets payload'
);

// 7. Order mode WPDS upgrade.
class Alkamy_Rest {
	public static function documents_payload( $order ) {
		return array(
			'orderId'     => $order->get_id(),
			'orderNumber' => $order->get_order_number(),
			'numbers'     => array( 'invoice' => 'INV-42' ),
		);
	}
}
$order                 = new Stub_Order( 42 );
$GLOBALS['orders'][42] = $order;
$_GET['order_id']      = 42;
$_GET['tab']           = 'branding';
$boot_order            = decode_boot_payload();
tabs_assert( 0 === $GLOBALS['media_enqueued'], 'order mode does not call wp_enqueue_media() even if tab=branding' );
tabs_assert(
	is_array( $boot_order )
	&& 'order' === ( $boot_order['mode'] ?? '' )
	&& 42 === ( $boot_order['orderId'] ?? null )
	&& true === ( $boot_order['orderFound'] ?? null )
	&& '' === ( $boot_order['orderBuilderOrderUrl'] ?? null )
	&& 42 === ( $boot_order['initialDocuments']['orderId'] ?? null )
	&& 'INV-42' === ( $boot_order['initialDocuments']['numbers']['invoice'] ?? '' ),
	'order mode boot payload sets mode=order, orderId=42, orderFound=true, orderBuilderOrderUrl, and initialDocuments'
);

if ( ! class_exists( 'IOEFWP_Order_Builder_Admin', false ) ) {
	class IOEFWP_Order_Builder_Admin {
		public static function url( $order_id = 0, $tab = '' ) {
			return 'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&order_id=' . (int) $order_id . ( '' !== $tab ? '&tab=' . $tab : '' );
		}
	}
}
$boot_order_with_builder = decode_boot_payload();
tabs_assert(
	'https://store.test/wp-admin/admin.php?page=alkamy-order-builder&order_id=42&tab=order' === ( $boot_order_with_builder['orderBuilderOrderUrl'] ?? '' ),
	'order mode boot payload includes orderBuilderOrderUrl when IOEFWP_Order_Builder_Admin is available'
);

$GLOBALS['enqueued_styles']  = array();
$GLOBALS['enqueued_scripts'] = array();
ob_start();
Alkamy_Admin::page();
$order_page_html = ob_get_clean();
tabs_assert(
	false !== strpos( $order_page_html, 'alkamy-inv-workspace--order' )
	&& false !== strpos( $order_page_html, 'id="alkamy-invoicing-app"' )
	&& false !== strpos( $order_page_html, 'id="alkamy-invoicing-footer"' )
	&& false === strpos( $order_page_html, 'Connection and presets' )
	&& false === strpos( $order_page_html, '<h2>Order ' )
	&& false === strpos( $order_page_html, 'alkamy-columns' ),
	'order mode renders WPDS mount without legacy Alkamy_Workspace::page() columns'
);
tabs_assert(
	! in_array( 'alkamy-admin', $GLOBALS['enqueued_styles'], true )
	&& ! in_array( 'alkamy-admin', $GLOBALS['enqueued_scripts'], true ),
	'order mode does not enqueue legacy admin.css/admin.js'
);
tabs_assert(
	method_exists( 'Alkamy_Workspace', 'page' ),
	'Alkamy_Workspace::page() method remains intact'
);

$_GET['order_id'] = 999;
ob_start();
Alkamy_Admin::page();
$missing_order_html = ob_get_clean();
tabs_assert(
	false !== strpos( $missing_order_html, '<noscript><p>Order not found or inaccessible.</p></noscript>' ),
	'missing order mode wraps fallback error message in <noscript>'
);

// 8. Direct distribution class on US store shows payments tab and invokes render().
$GLOBALS['base_country'] = 'US';
unset( $_GET['order_id'] );
$_GET['tab'] = 'payments';
eval( 'class Alkamy_Direct_Distribution { public static function render() { $GLOBALS["direct_rendered"]++; echo "<section class=\"alkamy-direct-marker\">Direct</section>"; } }' );
$direct_slugs = array_column( Alkamy_Admin::available_tabs(), 'slug' );
tabs_assert( in_array( 'payments', $direct_slugs, true ), 'US store with Direct distribution class includes payments tab' );
ob_start();
Alkamy_Admin::page();
$direct_html = ob_get_clean();
tabs_assert( 1 === $GLOBALS['direct_rendered'] && false !== strpos( $direct_html, 'alkamy-direct-marker' ), 'payments tab invokes Alkamy_Direct_Distribution::render()' );

echo ( $failures ? "FAILED ($failures)\n" : "ALL PASSED\n" );
exit( $failures ? 1 : 0 );
