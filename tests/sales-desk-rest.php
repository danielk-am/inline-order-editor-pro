<?php
/**
 * CLI regression tests for alkamy-order-editor/v1 REST API (IOEFWP_Sales_Desk_Rest).
 */
if ( 'cli' !== PHP_SAPI ) {
	exit;
}

define( 'ABSPATH', dirname( __DIR__ ) . '/' );
define( 'IOEFWP_PLUGIN_FILE', dirname( __DIR__ ) . '/inline-order-editor-pro.php' );
define( 'IOEFWP_VERSION', '1.6.0' );

$GLOBALS['test_state'] = array(
	'caps'             => array( 'edit_shop_orders' => true ),
	'routes'           => array(),
	'actions'          => array(),
	'filters'          => array(),
	'options'          => array(
		'ioefw_default_terms'      => 'Payment due within 7 days.',
		'woocommerce_tax_based_on' => 'shipping',
	),
	'orders'           => array(),
	'next_order_id'    => 100,
	'next_item_id'     => 500,
	'products'         => array(),
	'users'            => array(),
	'customers'        => array(),
	'emails_sent'      => array(),
	'last_tax_args'    => array(),
	'last_user_query'  => array(),
	'last_order_query' => array(),
	'trashed_orders'   => array(),
	'deleted_orders'   => array(),
	'wc_admin_loaded'  => false,
	'wc_save_in_upd'   => false,
);

class WP_Error {
	private $code;
	private $message;
	private $data;
	public function __construct( $code = '', $message = '', $data = '' ) {
		$this->code    = (string) $code;
		$this->message = (string) $message;
		$this->data    = $data;
	}
	public function get_error_code() {
		return $this->code;
	}
	public function get_error_message() {
		return $this->message;
	}
	public function get_error_data() {
		return $this->data;
	}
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
	public function get_data() {
		return $this->data;
	}
	public function get_status() {
		return $this->status;
	}
	public function header( $key, $value, $replace = true ) {
		$name = strtolower( (string) $key );
		if ( $replace || ! isset( $this->headers[ $name ] ) ) {
			$this->headers[ $name ] = (string) $value;
		}
	}
	public function get_headers() {
		return $this->headers;
	}
}

class WP_REST_Request {
	private $json_params;
	private $params;
	private $route;
	public function __construct( $json_params = array(), $params = array(), $route = '' ) {
		$this->json_params = $json_params;
		$this->params      = $params;
		$this->route       = (string) $route;
	}
	public function get_json_params() {
		return $this->json_params;
	}
	public function get_params() {
		return $this->params;
	}
	public function get_param( $key ) {
		if ( is_array( $this->params ) && array_key_exists( $key, $this->params ) ) {
			return $this->params[ $key ];
		}
		if ( is_array( $this->json_params ) && array_key_exists( $key, $this->json_params ) ) {
			return $this->json_params[ $key ];
		}
		return null;
	}
	public function get_route() {
		return $this->route;
	}
}

function __( $s, $domain = '' ) {
	return (string) $s;
}
function absint( $n ) {
	return abs( (int) $n );
}
function sanitize_key( $k ) {
	return preg_replace( '/[^a-z0-9_\-]/', '', strtolower( (string) $k ) );
}
function sanitize_text_field( $s ) {
	return is_scalar( $s ) ? trim( preg_replace( '/\s+/', ' ', strip_tags( (string) $s ) ) ) : '';
}
function sanitize_textarea_field( $s ) {
	return is_scalar( $s ) ? trim( strip_tags( (string) $s ) ) : '';
}
function sanitize_email( $email ) {
	$clean = is_scalar( $email ) ? trim( strip_tags( (string) $email ) ) : '';
	return false !== filter_var( $clean, FILTER_VALIDATE_EMAIL ) ? $clean : '';
}
function is_email( $email ) {
	return is_string( $email ) && '' !== $email && false !== filter_var( $email, FILTER_VALIDATE_EMAIL );
}
function wp_strip_all_tags( $s ) {
	return strip_tags( (string) $s );
}
function wp_json_encode( $v ) {
	return json_encode( $v );
}
function esc_url_raw( $url ) {
	return (string) $url;
}
function admin_url( $path = '' ) {
	return 'https://store.test/wp-admin/' . ltrim( (string) $path, '/' );
}
function add_query_arg( $args, $url ) {
	$sep = false === strpos( $url, '?' ) ? '?' : '&';
	return $url . $sep . http_build_query( $args );
}
function add_action( $hook, $cb, $priority = 10, $args = 1 ) {
	$GLOBALS['test_state']['actions'][ $hook ][ $priority ][] = $cb;
}
function add_filter( $hook, $cb, $priority = 10, $args = 1 ) {
	$GLOBALS['test_state']['filters'][ $hook ][ $priority ][] = $cb;
}
function apply_filters( $hook, $value, ...$args ) {
	return $value;
}
function get_option( $key, $default = false ) {
	return array_key_exists( $key, $GLOBALS['test_state']['options'] ) ? $GLOBALS['test_state']['options'][ $key ] : $default;
}
function current_user_can( $cap, $object_id = null ) {
	$key = null === $object_id ? $cap : $cap . ':' . $object_id;
	if ( array_key_exists( $key, $GLOBALS['test_state']['caps'] ) ) {
		return (bool) $GLOBALS['test_state']['caps'][ $key ];
	}
	if ( 'edit_shop_order' === $cap && ! array_key_exists( $cap, $GLOBALS['test_state']['caps'] ) ) {
		return ! empty( $GLOBALS['test_state']['caps']['edit_shop_orders'] );
	}
	return ! empty( $GLOBALS['test_state']['caps'][ $cap ] );
}
function register_rest_route( $namespace, $route, $args = array() ) {
	$GLOBALS['test_state']['routes'][ $namespace . $route ] = $args;
}
function wc_strtoupper( $s ) {
	return strtoupper( (string) $s );
}
function wc_format_decimal( $number, $dp = '' ) {
	$num = (float) $number;
	if ( '' === $dp ) {
		return (string) round( $num, 4 );
	}
	return number_format( $num, (int) $dp, '.', '' );
}
function wc_get_price_decimals() {
	return 2;
}
function wc_stock_amount( $amount ) {
	return (float) $amount;
}
function wc_price( $price, $args = array() ) {
	$currency = isset( $args['currency'] ) ? $args['currency'] : 'SGD';
	return $currency . ' ' . number_format( (float) $price, 2, '.', ',' );
}
function wc_get_order_status_name( $status ) {
	$map = array(
		'pending'    => 'Pending payment',
		'on-hold'    => 'On hold',
		'processing' => 'Processing',
		'completed'  => 'Completed',
	);
	return isset( $map[ $status ] ) ? $map[ $status ] : ucfirst( $status );
}
function wc_products_array_filter_readable( $product ) {
	return $product instanceof Fake_Product && ! empty( $product->readable );
}
function wc_format_stock_quantity_for_display( $qty, $product ) {
	return (string) $qty;
}
function get_userdata( $user_id ) {
	return $GLOBALS['test_state']['users'][ (int) $user_id ] ?? false;
}
function get_users( $args = array() ) {
	$GLOBALS['test_state']['last_user_query'] = $args;
	$term                                     = isset( $args['search'] ) ? strtolower( trim( (string) $args['search'], '*' ) ) : '';
	$role_not_in                              = isset( $args['role__not_in'] ) ? (array) $args['role__not_in'] : array();
	$matches                                  = array();
	foreach ( $GLOBALS['test_state']['users'] as $user ) {
		if ( array_intersect( $role_not_in, (array) ( $user->roles ?? array() ) ) ) {
			continue;
		}
		$haystack = strtolower( $user->user_login . ' ' . $user->user_email . ' ' . $user->display_name );
		if ( '' === $term || false !== strpos( $haystack, $term ) ) {
			$matches[] = $user;
		}
	}
	return $matches;
}

class Fake_Order_Item {
	public $id;
	public $type;
	public $name;
	public $quantity;
	public $subtotal;
	public $total;
	public $subtotal_tax = 0.0;
	public $total_tax    = 0.0;
	public $product      = null;
	public $note         = '';
	public $tax_class    = '';
	public function __construct( $id, $type, $name, $quantity, $subtotal, $total, $product = null ) {
		$this->id       = (int) $id;
		$this->type     = (string) $type;
		$this->name     = (string) $name;
		$this->quantity = (float) $quantity;
		$this->subtotal = (float) $subtotal;
		$this->total    = (float) $total;
		$this->product  = $product;
	}
	public function get_id() {
		return $this->id;
	}
	public function get_type() {
		return $this->type;
	}
	public function get_name() {
		return $this->name;
	}
	public function get_quantity() {
		return $this->quantity;
	}
	public function get_subtotal() {
		return $this->subtotal;
	}
	public function get_total() {
		return $this->total;
	}
	public function get_subtotal_tax() {
		return $this->subtotal_tax;
	}
	public function get_total_tax() {
		return $this->total_tax;
	}
	public function get_product() {
		return $this->product;
	}
}

class WC_Order_Item_Product extends Fake_Order_Item {}
class WC_Order_Item_Fee extends Fake_Order_Item {}
class WC_Order_Item_Shipping extends Fake_Order_Item {}

class Fake_Product {
	public $id;
	public $name;
	public $sku;
	public $price;
	public $type;
	public $readable;
	public $managing_stock;
	public $stock_quantity;
	public $in_stock;
	public function __construct( $id, $name, $sku, $price, $type = 'simple', $readable = true, $managing_stock = false, $stock_quantity = null, $in_stock = true ) {
		$this->id             = (int) $id;
		$this->name           = (string) $name;
		$this->sku            = (string) $sku;
		$this->price          = (string) $price;
		$this->type           = (string) $type;
		$this->readable       = (bool) $readable;
		$this->managing_stock = (bool) $managing_stock;
		$this->stock_quantity = $stock_quantity;
		$this->in_stock       = (bool) $in_stock;
	}
	public function get_id() {
		return $this->id;
	}
	public function get_name() {
		return $this->name;
	}
	public function get_sku() {
		return $this->sku;
	}
	public function get_price() {
		return $this->price;
	}
	public function is_type( $type ) {
		return $this->type === $type;
	}
	public function managing_stock() {
		return $this->managing_stock;
	}
	public function get_stock_quantity() {
		return $this->stock_quantity;
	}
	public function is_in_stock() {
		return $this->in_stock;
	}
}

class Fake_Product_Data_Store {
	public function search_products( $term, $type = '', $include_variations = true, $all_statuses = false, $limit = 16 ) {
		$term = strtolower( (string) $term );
		$ids  = array();
		foreach ( $GLOBALS['test_state']['products'] as $product ) {
			if ( false !== strpos( strtolower( $product->name . ' ' . $product->sku ), $term ) ) {
				$ids[] = $product->id;
			}
			if ( count( $ids ) >= $limit ) {
				break;
			}
		}
		return $ids;
	}
}

class WC_Data_Store {
	public static function load( $object_type ) {
		return new Fake_Product_Data_Store();
	}
}

class WC_Customer {
	private $id;
	public function __construct( $id ) {
		$this->id = (int) $id;
	}
	private function data() {
		return $GLOBALS['test_state']['customers'][ $this->id ] ?? array();
	}
	public function get_billing_first_name() {
		return (string) ( $this->data()['first_name'] ?? '' );
	}
	public function get_billing_last_name() {
		return (string) ( $this->data()['last_name'] ?? '' );
	}
	public function get_billing_company() {
		return (string) ( $this->data()['company'] ?? '' );
	}
	public function get_billing_email() {
		return (string) ( $this->data()['email'] ?? '' );
	}
	public function get_billing_phone() {
		return (string) ( $this->data()['phone'] ?? '' );
	}
	public function get_billing_address_1() {
		return (string) ( $this->data()['address_1'] ?? '' );
	}
	public function get_billing_address_2() {
		return (string) ( $this->data()['address_2'] ?? '' );
	}
	public function get_billing_city() {
		return (string) ( $this->data()['city'] ?? '' );
	}
	public function get_billing_state() {
		return (string) ( $this->data()['state'] ?? '' );
	}
	public function get_billing_postcode() {
		return (string) ( $this->data()['postcode'] ?? '' );
	}
	public function get_billing_country() {
		return (string) ( $this->data()['country'] ?? '' );
	}
	public function get_shipping_first_name() {
		return (string) ( $this->data()['shipping_first_name'] ?? '' );
	}
	public function get_shipping_last_name() {
		return (string) ( $this->data()['shipping_last_name'] ?? '' );
	}
	public function get_shipping_company() {
		return (string) ( $this->data()['shipping_company'] ?? '' );
	}
	public function get_shipping_address_1() {
		return (string) ( $this->data()['shipping_address_1'] ?? '' );
	}
	public function get_shipping_address_2() {
		return (string) ( $this->data()['shipping_address_2'] ?? '' );
	}
	public function get_shipping_city() {
		return (string) ( $this->data()['shipping_city'] ?? '' );
	}
	public function get_shipping_state() {
		return (string) ( $this->data()['shipping_state'] ?? '' );
	}
	public function get_shipping_postcode() {
		return (string) ( $this->data()['shipping_postcode'] ?? '' );
	}
	public function get_shipping_country() {
		return (string) ( $this->data()['shipping_country'] ?? '' );
	}
}

class WC_Order {
	public $id;
	public $status;
	public $created_via;
	public $customer_id    = 0;
	public $currency       = 'SGD';
	public $paid           = false;
	public $date_paid      = null;
	public $total_refunded = 0.0;
	public $refunds        = array();
	public $transaction_id = '';
	public $items          = array();
	public $meta           = array();
	public $notes          = array();
	public $billing        = array(
		'first_name' => '',
		'last_name'  => '',
		'company'    => '',
		'email'      => '',
		'phone'      => '',
		'address_1'  => '',
		'address_2'  => '',
		'city'       => '',
		'state'      => '',
		'postcode'   => '',
		'country'    => '',
	);
	public $shipping       = array(
		'first_name' => '',
		'last_name'  => '',
		'company'    => '',
		'address_1'  => '',
		'address_2'  => '',
		'city'       => '',
		'state'      => '',
		'postcode'   => '',
		'country'    => '',
	);
	public $date_created;
	public function __construct( $id, $status = 'pending', $created_via = 'alkamy-order-builder' ) {
		$this->id           = (int) $id;
		$this->status       = (string) $status;
		$this->created_via  = (string) $created_via;
		$this->date_created = new DateTimeImmutable( '2026-12-23T09:00:00+00:00' );
	}
	public function get_id() {
		return $this->id;
	}
	public function get_order_number() {
		return (string) $this->id;
	}
	public function get_status() {
		return $this->status;
	}
	public function get_created_via() {
		return $this->created_via;
	}
	public function get_customer_id() {
		return $this->customer_id;
	}
	public function set_customer_id( $id ) {
		$this->customer_id = (int) $id;
	}
	public function get_currency() {
		return $this->currency;
	}
	public function get_date_created() {
		return $this->date_created;
	}
	public function is_editable() {
		return in_array( $this->status, array( 'pending', 'on-hold', 'auto-draft' ), true );
	}
	public function needs_payment() {
		return 'pending' === $this->status && ! $this->paid && $this->get_total() > 0;
	}
	public function is_paid() {
		return $this->paid;
	}
	public function get_date_paid() {
		return $this->date_paid;
	}
	public function get_total_refunded() {
		return $this->total_refunded;
	}
	public function get_refunds() {
		return $this->refunds;
	}
	public function get_transaction_id() {
		return $this->transaction_id;
	}
	public function get_discount_total() {
		return 0.0;
	}
	public function get_discount_tax() {
		return 0.0;
	}
	public function get_shipping_total() {
		$sum = 0.0;
		foreach ( $this->get_items( 'shipping' ) as $item ) {
			$sum += (float) $item->get_total();
		}
		return $sum;
	}
	public function get_shipping_tax() {
		$sum = 0.0;
		foreach ( $this->get_items( 'shipping' ) as $item ) {
			$sum += (float) $item->get_total_tax();
		}
		return $sum;
	}
	public function get_total_tax() {
		$sum = 0.0;
		foreach ( $this->items as $item ) {
			$sum += (float) $item->get_total_tax();
		}
		return $sum;
	}
	public function get_total() {
		$sum = 0.0;
		foreach ( $this->items as $item ) {
			$sum += (float) $item->get_total() + (float) $item->get_total_tax();
		}
		return max( 0.0, round( $sum, 2 ) );
	}
	public function get_items( $types = 'line_item' ) {
		$types = (array) $types;
		$out   = array();
		foreach ( $this->items as $id => $item ) {
			if ( in_array( $item->get_type(), $types, true ) ) {
				$out[ $id ] = $item;
			}
		}
		return $out;
	}
	public function get_item( $item_id, $load_from_db = true ) {
		return $this->items[ (int) $item_id ] ?? false;
	}
	public function add_product( Fake_Product $product, $qty = 1 ) {
		$id                 = $GLOBALS['test_state']['next_item_id']++;
		$line               = (float) $product->price * (float) $qty;
		$this->items[ $id ] = new WC_Order_Item_Product( $id, 'line_item', $product->name, $qty, $line, $line, $product );
		return $id;
	}
	public function remove_item( $item_id ) {
		unset( $this->items[ (int) $item_id ] );
	}
	public function set_address( array $address, $type = 'billing' ) {
		if ( 'shipping' === $type ) {
			foreach ( $this->shipping as $key => $val ) {
				if ( array_key_exists( $key, $address ) ) {
					$this->shipping[ $key ] = (string) $address[ $key ];
				}
			}
			return;
		}
		foreach ( $this->billing as $key => $val ) {
			if ( array_key_exists( $key, $address ) ) {
				$this->billing[ $key ] = (string) $address[ $key ];
			}
		}
	}
	public function get_billing_first_name() { return $this->billing['first_name']; }
	public function get_billing_last_name() { return $this->billing['last_name']; }
	public function get_billing_company() { return $this->billing['company']; }
	public function get_billing_email() { return $this->billing['email']; }
	public function get_billing_phone() { return $this->billing['phone']; }
	public function get_billing_address_1() { return $this->billing['address_1']; }
	public function get_billing_address_2() { return $this->billing['address_2']; }
	public function get_billing_city() { return $this->billing['city']; }
	public function get_billing_state() { return $this->billing['state']; }
	public function get_billing_postcode() { return $this->billing['postcode']; }
	public function get_billing_country() { return $this->billing['country']; }
	public function get_shipping_first_name() { return $this->shipping['first_name']; }
	public function get_shipping_last_name() { return $this->shipping['last_name']; }
	public function get_shipping_company() { return $this->shipping['company']; }
	public function get_shipping_address_1() { return $this->shipping['address_1']; }
	public function get_shipping_address_2() { return $this->shipping['address_2']; }
	public function get_shipping_city() { return $this->shipping['city']; }
	public function get_shipping_state() { return $this->shipping['state']; }
	public function get_shipping_postcode() { return $this->shipping['postcode']; }
	public function get_shipping_country() { return $this->shipping['country']; }
	public function get_meta( $key ) { return $this->meta[ $key ] ?? ''; }
	public function update_meta_data( $key, $value ) { $this->meta[ $key ] = $value; }
	public function delete_meta_data( $key ) { unset( $this->meta[ $key ] ); }
	public function add_order_note( $note, $is_customer_note = 0, $added_by_user = false ) { $this->notes[] = (string) $note; }
	public function save() { $GLOBALS['test_state']['orders'][ $this->id ] = $this; return $this->id; }
	public function delete( $force_delete = false ) {
		if ( $force_delete ) {
			$GLOBALS['test_state']['deleted_orders'][] = $this->id;
		} else {
			$GLOBALS['test_state']['trashed_orders'][] = $this->id;
		}
		unset( $GLOBALS['test_state']['orders'][ $this->id ] );
		return true;
	}
	public function get_checkout_payment_url() {
		return 'https://store.test/checkout/order-pay/' . $this->id . '/?pay_for_order=true&key=wc_order_' . $this->id;
	}
	public function get_edit_order_url() {
		return 'https://store.test/wp-admin/admin.php?page=wc-orders&action=edit&id=' . $this->id;
	}
}

function wc_create_order( $args = array() ) {
	$id    = $GLOBALS['test_state']['next_order_id']++;
	$order = new WC_Order( $id, $args['status'] ?? 'pending', $args['created_via'] ?? '' );
	$GLOBALS['test_state']['orders'][ $id ] = $order;
	return $order;
}

function wc_get_order( $id ) {
	return $GLOBALS['test_state']['orders'][ (int) $id ] ?? false;
}

function wc_get_order_statuses() {
	return array(
		'wc-pending'    => 'Pending payment',
		'wc-processing' => 'Processing',
		'wc-on-hold'    => 'On hold',
		'wc-completed'  => 'Completed',
		'wc-cancelled'  => 'Cancelled',
		'wc-refunded'   => 'Refunded',
		'wc-failed'     => 'Failed',
	);
}

function wc_get_orders( $args = array() ) {
	$GLOBALS['test_state']['last_order_query'] = $args;
	$statuses                                  = isset( $args['status'] ) ? array_map(
		static function ( $s ) {
			return 0 === strpos( $s, 'wc-' ) ? substr( $s, 3 ) : $s;
		},
		(array) $args['status']
	) : array();
	$created_via                               = $args['created_via'] ?? '';
	$search                                    = isset( $args['s'] ) ? strtolower( trim( (string) $args['s'] ) ) : '';
	$limit                                     = isset( $args['limit'] ) ? (int) $args['limit'] : 10;
	$page                                      = isset( $args['page'] ) ? max( 1, (int) $args['page'] ) : 1;
	$orderby                                   = $args['orderby'] ?? 'date';
	$order_dir                                 = strtoupper( (string) ( $args['order'] ?? 'DESC' ) );
	$matched                                   = array();
	foreach ( array_reverse( $GLOBALS['test_state']['orders'], true ) as $order ) {
		if ( $statuses && ! in_array( $order->get_status(), $statuses, true ) ) {
			continue;
		}
		if ( '' !== $created_via && $order->get_created_via() !== $created_via ) {
			continue;
		}
		if ( '' !== $search ) {
			$haystack = strtolower(
				$order->get_id() . ' ' .
				$order->get_order_number() . ' ' .
				$order->get_billing_first_name() . ' ' .
				$order->get_billing_last_name() . ' ' .
				$order->get_billing_company() . ' ' .
				$order->get_billing_email()
			);
			if ( false === strpos( $haystack, $search ) ) {
				continue;
			}
		}
		$matched[] = $order;
	}
	usort(
		$matched,
		static function ( $a, $b ) use ( $orderby, $order_dir ) {
			if ( 'total' === $orderby ) {
				$cmp = (float) $a->get_total() <=> (float) $b->get_total();
			} elseif ( 'id' === $orderby ) {
				$cmp = (int) $a->get_id() <=> (int) $b->get_id();
			} else {
				$at  = $a->get_date_created() ? $a->get_date_created()->getTimestamp() : 0;
				$bt  = $b->get_date_created() ? $b->get_date_created()->getTimestamp() : 0;
				$cmp = $at === $bt ? ( (int) $a->get_id() <=> (int) $b->get_id() ) : ( $at <=> $bt );
			}
			return 'ASC' === $order_dir ? $cmp : -$cmp;
		}
	);
	$total  = count( $matched );
	$offset = ( $page - 1 ) * max( 1, $limit );
	$slice  = $limit > 0 ? array_slice( $matched, $offset, $limit ) : $matched;
	if ( ! empty( $args['paginate'] ) ) {
		return (object) array(
			'orders'        => $slice,
			'total'         => $total,
			'max_num_pages' => $limit > 0 && $total > 0 ? (int) ceil( $total / $limit ) : 0,
		);
	}
	return $slice;
}

function wc_get_product( $id ) {
	return $GLOBALS['test_state']['products'][ (int) $id ] ?? false;
}

class Fake_Customer_Invoice_Email {
	public function trigger( $order_id, $order = false ) {
		$GLOBALS['test_state']['emails_sent'][] = array(
			'order_id' => (int) $order_id,
			'email'    => $order instanceof WC_Order ? $order->get_billing_email() : '',
		);
	}
}

class Fake_Mailer {
	public $emails = array();
	public function __construct() {
		$this->emails['WC_Email_Customer_Invoice'] = new Fake_Customer_Invoice_Email();
	}
	public function get_emails() {
		return $this->emails;
	}
}

class Fake_WC {
	private $mailer;
	public function __construct() {
		$this->mailer = new Fake_Mailer();
	}
	public function mailer() {
		return $this->mailer;
	}
}

function WC() {
	static $wc = null;
	if ( null === $wc ) {
		$wc = new Fake_WC();
	}
	return $wc;
}

// Companion Free plugin doubles matching exact signatures.
class IOEFW_Orders {
	public static function can_edit( $order ) {
		if ( ! $order instanceof WC_Order ) {
			return new WP_Error( 'ioefw_no_order', 'This order could not be found.' );
		}
		$editable = $order->is_editable();
		$refunded = $editable && ( (float) $order->get_total_refunded() > 0 || count( $order->get_refunds() ) > 0 );
		if ( $editable && ! $refunded ) {
			return true;
		}
		if ( $refunded ) {
			return new WP_Error( 'ioefw_locked', 'This order has a refund, so its lines can no longer be changed here.' );
		}
		return new WP_Error( 'ioefw_locked', 'This order can no longer be changed here.' );
	}
	public static function amounts_include_tax( WC_Order $order ) {
		return false;
	}
	public static function items_hash( WC_Order $order ) {
		$parts = array();
		foreach ( $order->get_items( array( 'line_item', 'fee', 'shipping' ) ) as $item_id => $item ) {
			$parts[] = array(
				(int) $item_id,
				(string) $item->get_name(),
				(string) $item->get_quantity(),
				wc_format_decimal( $item->get_total() ),
				wc_format_decimal( $item->get_subtotal() ),
			);
		}
		return md5( (string) wp_json_encode( $parts ) );
	}
	public static function get_state( WC_Order $order ) {
		$can_edit = self::can_edit( $order );
		$items    = array();
		foreach ( $order->get_items( array( 'line_item', 'fee', 'shipping' ) ) as $item_id => $item ) {
			$type   = $item->get_type();
			$total  = (float) $item->get_total();
			$qty    = 'line_item' === $type ? (float) $item->get_quantity() : 1;
			$price  = 'line_item' === $type && $qty > 0 ? (float) $item->get_subtotal() / $qty : $total;
			$fields = 'line_item' === $type
				? ( $item->get_product() ? array( 'price', 'quantity', 'total' ) : array( 'name', 'price', 'quantity', 'total' ) )
				: array( 'name', 'total' );
			$items[ (int) $item_id ] = array(
				'type'     => $type,
				'name'     => $item->get_name(),
				'quantity' => (string) $qty,
				'price'    => wc_format_decimal( $price, 2 ),
				'total'    => wc_format_decimal( $total, 2 ),
				'fields'   => $fields,
			);
		}
		return array(
			'orderId'      => $order->get_id(),
			'editable'     => true === $can_edit,
			'lockedReason' => is_wp_error( $can_edit ) ? $can_edit->get_error_message() : '',
			'isNew'        => false,
			'inclusive'    => false,
			'hash'         => self::items_hash( $order ),
			'total'        => self::plain_price( $order->get_total(), $order ),
			'items'        => $items,
		);
	}
	public static function add_custom_item( WC_Order $order, array $args, array $tax_args = array() ) {
		$GLOBALS['test_state']['last_tax_args'] = $tax_args;
		$name                                   = sanitize_text_field( (string) ( $args['name'] ?? '' ) );
		if ( '' === $name ) {
			return new WP_Error( 'ioefw_name', 'Type a name for the item.' );
		}
		$qty   = (float) ( $args['quantity'] ?? 1 );
		$price = (float) ( $args['price'] ?? 0 );
		$id    = $GLOBALS['test_state']['next_item_id']++;
		$line  = $qty * $price;
		$order->items[ $id ] = new WC_Order_Item_Product( $id, 'line_item', $name, $qty, $line, $line, null );
		$order->save();
		return $order;
	}
	public static function add_delivery( WC_Order $order, array $args, array $tax_args = array() ) {
		$GLOBALS['test_state']['last_tax_args'] = $tax_args;
		$name                                   = sanitize_text_field( (string) ( $args['name'] ?? 'Delivery' ) );
		if ( '' === $name ) {
			$name = 'Delivery';
		}
		$amount              = (float) ( $args['amount'] ?? 0 );
		$id                  = $GLOBALS['test_state']['next_item_id']++;
		$order->items[ $id ] = new WC_Order_Item_Shipping( $id, 'shipping', $name, 1, $amount, $amount, null );
		$order->save();
		return $order;
	}
	public static function update_item( WC_Order $order, $item_id, $field, $raw_value, array $tax_args = array() ) {
		$GLOBALS['test_state']['last_tax_args']  = $tax_args;
		$GLOBALS['test_state']['wc_save_in_upd'] = function_exists( 'wc_save_order_items' );
		$item                                   = $order->get_item( $item_id );
		if ( ! $item ) {
			return new WP_Error( 'ioefw_no_item', 'That line is no longer on this order.' );
		}
		if ( 'quantity' === $field ) {
			$new_qty        = (float) $raw_value;
			$ratio          = $item->quantity > 0 ? $new_qty / $item->quantity : 1;
			$item->quantity = $new_qty;
			$item->subtotal *= $ratio;
			$item->total    *= $ratio;
		} elseif ( 'name' === $field ) {
			$item->name = sanitize_text_field( (string) $raw_value );
		} elseif ( 'price' === $field ) {
			$item->subtotal = (float) $raw_value * $item->quantity;
			$item->total    = $item->subtotal;
		} elseif ( 'total' === $field ) {
			$item->total    = (float) $raw_value;
			$item->subtotal = (float) $raw_value;
		} else {
			return new WP_Error( 'ioefw_field', 'That part of the line cannot be changed here.' );
		}
		$order->save();
		return $order;
	}
	public static function settle( WC_Order $order, array $typed = array(), array $tax_args = array() ) {
		$GLOBALS['test_state']['last_tax_args'] = $tax_args;
		$order->save();
	}
	public static function plain_price( $amount, WC_Order $order ) {
		return html_entity_decode( wp_strip_all_tags( wc_price( (float) $amount, array( 'currency' => $order->get_currency() ) ) ), ENT_QUOTES, 'UTF-8' );
	}
}

class IOEFWP_Discount {
	public static function items_subtotal( WC_Order $order, $inclusive ) {
		$subtotal = 0.0;
		foreach ( $order->get_items() as $item ) {
			$subtotal += (float) $item->get_subtotal() + ( $inclusive ? (float) $item->get_subtotal_tax() : 0 );
		}
		return $subtotal;
	}
	public static function add( WC_Order $order, $typed, $label = '', array $tax_args = array() ) {
		$GLOBALS['test_state']['last_tax_args'] = $tax_args;
		$typed                                  = trim( (string) $typed );
		$is_percent                             = '%' === substr( $typed, -1 );
		$num                                    = (float) ( $is_percent ? substr( $typed, 0, -1 ) : $typed );
		if ( $num <= 0 ) {
			return new WP_Error( 'ioefwp_discount', 'Type a discount above zero, such as 10 or 10%.' );
		}
		$base                = self::items_subtotal( $order, false );
		$amount              = $is_percent ? round( $base * $num / 100, 2 ) : $num;
		$id                  = $GLOBALS['test_state']['next_item_id']++;
		$order->items[ $id ] = new WC_Order_Item_Fee( $id, 'fee', '' === $label ? 'Discount' : $label, 1, -$amount, -$amount, null );
		$order->save();
		return $order;
	}
}

class IOEFW_Terms {
	const META_KEY = '_ioefw_order_terms';
	public static function default_terms() {
		return (string) get_option( 'ioefw_default_terms', '' );
	}
	public static function get( $order, $context = 'view' ) {
		return $order instanceof WC_Order ? trim( (string) $order->get_meta( self::META_KEY ) ) : '';
	}
	public static function set( WC_Order $order, $terms ) {
		$terms = trim( sanitize_textarea_field( (string) $terms ) );
		if ( '' === $terms ) {
			$order->delete_meta_data( self::META_KEY );
		} else {
			$order->update_meta_data( self::META_KEY, $terms );
		}
		$order->save();
	}
}

$failures = 0;
function rest_assert( $ok, $label ) {
	if ( ! $ok ) {
		fwrite( STDERR, 'FAIL ' . $label . "\n" );
		$GLOBALS['failures']++;
		return;
	}
	echo 'PASS ' . $label . "\n";
}

function has_no_store( $response ) {
	if ( ! ( $response instanceof WP_REST_Response ) ) {
		return false;
	}
	$headers = $response->get_headers();
	return 'no-store' === ( $headers['cache-control'] ?? '' );
}

function dispatch( $route_key, $method, $json = array(), $params = array() ) {
	$entry = $GLOBALS['test_state']['routes'][ $route_key ] ?? null;
	if ( ! $entry ) {
		return new WP_REST_Response( array( 'code' => 'missing_route', 'message' => 'Missing ' . $route_key ), 404 );
	}
	$endpoints = isset( $entry['methods'] ) ? array( $entry ) : $entry;
	foreach ( $endpoints as $endpoint ) {
		if ( $method === $endpoint['methods'] ) {
			$request = new WP_REST_Request( $json, $params, '/' . $route_key );
			if ( ! call_user_func( $endpoint['permission_callback'] ) ) {
				$resp = new WP_REST_Response( array( 'code' => 'rest_forbidden', 'message' => 'Forbidden' ), 403 );
				foreach ( $GLOBALS['test_state']['filters']['rest_post_dispatch'][10] ?? array() as $cb ) {
					$resp = call_user_func( $cb, $resp, null, $request );
				}
				return $resp;
			}
			$resp = call_user_func( $endpoint['callback'], $request );
			foreach ( $GLOBALS['test_state']['filters']['rest_post_dispatch'][10] ?? array() as $cb ) {
				$resp = call_user_func( $cb, $resp, null, $request );
			}
			return $resp;
		}
	}
	return new WP_REST_Response( array( 'code' => 'method_not_allowed', 'message' => 'Method not allowed' ), 405 );
}

require_once dirname( __DIR__ ) . '/includes/class-ioefwp-sales-desk.php';
require_once dirname( __DIR__ ) . '/includes/class-ioefwp-sales-desk-rest.php';

// 1. Permission callback & route registration.
$GLOBALS['test_state']['caps'] = array();
rest_assert( false === IOEFWP_Sales_Desk_Rest::can_edit_orders(), 'can_edit_orders() returns false without edit_shop_orders' );
$GLOBALS['test_state']['caps'] = array( 'edit_shop_orders' => true );
rest_assert( true === IOEFWP_Sales_Desk_Rest::can_edit_orders(), 'can_edit_orders() returns true with edit_shop_orders' );

IOEFWP_Sales_Desk_Rest::init();
foreach ( $GLOBALS['test_state']['actions']['rest_api_init'][10] ?? array() as $cb ) {
	call_user_func( $cb );
}
foreach ( array(
	'/orders',
	'/orders/(?P<id>\d+)',
	'/orders/(?P<id>\d+)/customer',
	'/orders/(?P<id>\d+)/items',
	'/orders/(?P<id>\d+)/items/(?P<item_id>\d+)',
	'/orders/(?P<id>\d+)/discount',
	'/orders/(?P<id>\d+)/terms',
	'/orders/(?P<id>\d+)/send-invoice',
	'/products/search',
	'/customers/search',
) as $suffix ) {
	rest_assert( isset( $GLOBALS['test_state']['routes'][ 'alkamy-order-editor/v1' . $suffix ] ), 'Registered route alkamy-order-editor/v1' . $suffix );
}

// 2. Denied permission returns 403 with Cache-Control: no-store.
$GLOBALS['test_state']['caps'] = array();
$res = dispatch( 'alkamy-order-editor/v1/orders', 'GET' );
rest_assert( 403 === $res->get_status() && has_no_store( $res ), 'GET /orders without edit_shop_orders returns 403 with Cache-Control: no-store' );
$GLOBALS['test_state']['caps'] = array( 'edit_shop_orders' => true );

// 3. POST /orders creates pending alkamy-order-builder order with default terms; GET /orders filters properly.
$GLOBALS['test_state']['orders'][10] = new WC_Order( 10, 'pending', 'checkout' );
$GLOBALS['test_state']['orders'][11] = new WC_Order( 11, 'on-hold', 'alkamy-order-builder' );
$GLOBALS['test_state']['orders'][12] = new WC_Order( 12, 'completed', 'alkamy-order-builder' );

$res  = dispatch( 'alkamy-order-editor/v1/orders', 'POST' );
$data = $res->get_data();
rest_assert(
	201 === $res->get_status()
	&& has_no_store( $res )
	&& 'pending' === ( $data['status'] ?? '' )
	&& 'alkamy-order-builder' === ( $data['createdVia'] ?? '' )
	&& false === ( $data['payable'] ?? true )
	&& true === ( $data['editable'] ?? false )
	&& 'Payment due within 7 days.' === ( $data['terms'] ?? '' )
	&& isset( $data['hash'], $data['customer'], $data['shipping'], $data['shippingSameAsBilling'], $data['items'], $data['totals'], $data['payUrl'], $data['adminEditUrl'], $data['invoicingUrl'] ),
	'POST /orders creates pending alkamy-order-builder order with default terms and returns 201 OrderDeskState with no-store'
);
$order_id = (int) $data['id'];

$list_res     = dispatch( 'alkamy-order-editor/v1/orders', 'GET' );
$list_data    = $list_res->get_data();
$list_headers = $list_res->get_headers();
$list_orders  = $list_data['orders'] ?? array();
$list_ids     = array_column( $list_orders, 'id' );
$first_row    = $list_orders[0] ?? array();
rest_assert(
	200 === $list_res->get_status()
	&& has_no_store( $list_res )
	&& in_array( $order_id, $list_ids, true )
	&& ! in_array( 10, $list_ids, true )
	&& ! in_array( 11, $list_ids, true )
	&& ! in_array( 12, $list_ids, true )
	&& 'Pending payment' === ( $first_row['statusLabel'] ?? '' )
	&& '' === ( $first_row['email'] ?? null )
	&& 'alkamy-order-builder' === ( $first_row['createdVia'] ?? '' )
	&& 0 === ( $first_row['itemCount'] ?? -1 )
	&& 0.0 === ( $first_row['totalRaw'] ?? -1 )
	&& 'SGD' === ( $first_row['currency'] ?? '' )
	&& true === ( $first_row['editable'] ?? false )
	&& '' === ( $first_row['payUrl'] ?? null )
	&& false !== strpos( (string) ( $first_row['editUrl'] ?? '' ), 'id=' . $order_id )
	&& 1 === ( $list_data['total'] ?? -1 )
	&& 1 === ( $list_data['totalPages'] ?? -1 )
	&& 1 === ( $list_data['page'] ?? -1 )
	&& 10 === ( $list_data['perPage'] ?? -1 )
	&& '1' === ( $list_headers['x-wp-total'] ?? '' )
	&& '1' === ( $list_headers['x-wp-totalpages'] ?? '' ),
	'GET /orders includes only pending alkamy-order-builder orders with enriched list fields, pagination metadata, headers, and no-store'
);

// 4. GET /orders/{id} payable flag & edit_shop_order 403.
$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => 11 ) );
$data = $res->get_data();
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& false === ( $data['payable'] ?? true )
	&& false === ( $data['editable'] ?? true )
	&& '' === ( $data['payUrl'] ?? 'x' )
	&& '' !== ( $data['lockedReason'] ?? '' ),
	'GET /orders/{id} sets payable=false and editable=false on on-hold order'
);

$GLOBALS['test_state']['caps'][ 'edit_shop_order:' . $order_id ] = false;
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $order_id ) );
rest_assert( 403 === $res->get_status() && has_no_store( $res ), 'GET /orders/{id} returns 403 with no-store when edit_shop_order fails' );
unset( $GLOBALS['test_state']['caps'][ 'edit_shop_order:' . $order_id ] );

// 5. POST /orders/{id}/customer: linkCustomer & shippingSameAsBilling.
$GLOBALS['test_state']['users'][7] = (object) array(
	'ID'           => 7,
	'user_login'   => 'jane',
	'user_email'   => 'jane@example.test',
	'display_name' => 'Jane Tan',
	'user_pass'    => 'secret-hash-never-expose',
	'roles'        => array( 'customer' ),
);

$res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'            => 7,
		'linkCustomer'          => false,
		'shippingSameAsBilling' => true,
		'customer'              => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9123 4567',
			'address1'  => '10 Marina Blvd',
			'address2'  => '#05-01',
			'city'      => 'Singapore',
			'state'     => '',
			'postcode'  => '018983',
			'country'   => 'sg',
		),
	),
	array( 'id' => $order_id )
);
$data = $res->get_data();
$ord  = wc_get_order( $order_id );
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& 0 === $ord->get_customer_id()
	&& false === ( $data['customer']['linkCustomer'] ?? true )
	&& true === ( $data['shippingSameAsBilling'] ?? false )
	&& '10 Marina Blvd' === $ord->get_shipping_address_1()
	&& 'SG' === $ord->get_shipping_country()
	&& 'SG' === ( $GLOBALS['test_state']['last_tax_args']['country'] ?? '' ),
	'POST /customer keeps customer_id=0 when linkCustomer=false, mirrors billing->shipping, and passes tax args'
);

$res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'            => 7,
		'linkCustomer'          => true,
		'shippingSameAsBilling' => false,
		'customer'              => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9123 4567',
			'address1'  => '10 Marina Blvd',
			'city'      => 'Singapore',
			'postcode'  => '018983',
			'country'   => 'SG',
		),
		'shipping'              => array(
			'firstName' => 'Bob',
			'lastName'  => 'Lee',
			'address1'  => '88 Orchard Rd',
			'city'      => 'Singapore',
			'postcode'  => '238867',
			'country'   => 'MY',
		),
	),
	array( 'id' => $order_id )
);
$data = $res->get_data();
$ord  = wc_get_order( $order_id );
rest_assert(
	200 === $res->get_status()
	&& 7 === $ord->get_customer_id()
	&& true === ( $data['customer']['linkCustomer'] ?? false )
	&& false === ( $data['shippingSameAsBilling'] ?? true )
	&& '88 Orchard Rd' === $ord->get_shipping_address_1()
	&& 'MY' === $ord->get_shipping_country()
	&& 'MY' === ( $GLOBALS['test_state']['last_tax_args']['country'] ?? '' ),
	'POST /customer links customer_id when linkCustomer=true and preserves separate shipping address'
);

// String "false" for shippingSameAsBilling must NOT coerce to true or overwrite shipping.
$res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'            => 7,
		'linkCustomer'          => true,
		'shippingSameAsBilling' => 'false',
		'customer'              => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9123 4567',
			'address1'  => '10 Marina Blvd',
			'city'      => 'Singapore',
			'postcode'  => '018983',
			'country'   => 'SG',
		),
	),
	array( 'id' => $order_id )
);
$ord = wc_get_order( $order_id );
rest_assert(
	200 === $res->get_status()
	&& false === ( $res->get_data()['shippingSameAsBilling'] ?? true )
	&& '88 Orchard Rd' === $ord->get_shipping_address_1()
	&& 'MY' === $ord->get_shipping_country(),
	'POST /customer treats string "false" shippingSameAsBilling as false and preserves existing shipping'
);

// Omitting shippingSameAsBilling must preserve existing separate shipping address.
$res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'   => 7,
		'linkCustomer' => true,
		'customer'     => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9999 8888',
			'address1'  => '10 Marina Blvd',
			'city'      => 'Singapore',
			'postcode'  => '018983',
			'country'   => 'SG',
		),
	),
	array( 'id' => $order_id )
);
$ord = wc_get_order( $order_id );
rest_assert(
	200 === $res->get_status()
	&& '9999 8888' === $ord->get_billing_phone()
	&& false === ( $res->get_data()['shippingSameAsBilling'] ?? true )
	&& '88 Orchard Rd' === $ord->get_shipping_address_1()
	&& 'MY' === $ord->get_shipping_country(),
	'POST /customer preserves existing separate shipping address when shippingSameAsBilling is omitted'
);

// Invalid non-boolean shippingSameAsBilling returns 400 without mutating shipping.
$res = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'shippingSameAsBilling' => 'maybe',
		'customer'              => array(
			'email' => 'jane@example.test',
		),
	),
	array( 'id' => $order_id )
);
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /customer rejects non-boolean shippingSameAsBilling with 400' );

// Reject invalid email on customer save.
$res = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customer' => array(
			'email' => 'not-an-email',
		),
	),
	array( 'id' => $order_id )
);
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /customer rejects invalid non-empty email with 400' );

// Reject linking non-existent customer account.
$res = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'   => 999999,
		'linkCustomer' => true,
		'customer'     => array(
			'email' => 'jane@example.test',
		),
	),
	array( 'id' => $order_id )
);
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /customer rejects linkCustomer=true with non-existent customerId' );

// Verify tax_args_for_order honors billing and base modes.
$GLOBALS['test_state']['options']['woocommerce_tax_based_on'] = 'billing';
dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'            => 7,
		'linkCustomer'          => true,
		'shippingSameAsBilling' => false,
		'customer'              => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9123 4567',
			'address1'  => '10 Marina Blvd',
			'city'      => 'Singapore',
			'postcode'  => '018983',
			'country'   => 'SG',
		),
		'shipping'              => array(
			'firstName' => 'Bob',
			'lastName'  => 'Lee',
			'address1'  => '88 Orchard Rd',
			'city'      => 'Kuala Lumpur',
			'postcode'  => '50000',
			'country'   => 'MY',
		),
	),
	array( 'id' => $order_id )
);
rest_assert( 'SG' === ( $GLOBALS['test_state']['last_tax_args']['country'] ?? '' ), 'POST /customer forwards billing address when tax_based_on=billing' );
$GLOBALS['test_state']['options']['woocommerce_tax_based_on'] = 'base';
dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'customerId'            => 7,
		'linkCustomer'          => true,
		'shippingSameAsBilling' => false,
		'customer'              => array(
			'firstName' => 'Jane',
			'lastName'  => 'Tan',
			'email'     => 'jane@example.test',
			'phone'     => '9123 4567',
			'address1'  => '10 Marina Blvd',
			'city'      => 'Singapore',
			'postcode'  => '018983',
			'country'   => 'SG',
		),
		'shipping'              => array(
			'firstName' => 'Bob',
			'lastName'  => 'Lee',
			'address1'  => '88 Orchard Rd',
			'city'      => 'Kuala Lumpur',
			'postcode'  => '50000',
			'country'   => 'MY',
		),
	),
	array( 'id' => $order_id )
);
rest_assert( array() === $GLOBALS['test_state']['last_tax_args'], 'POST /customer forwards empty tax args when tax_based_on=base' );
$GLOBALS['test_state']['options']['woocommerce_tax_based_on'] = 'shipping';

// 6. Items, inline update, delete (body & query hash), discount, stale 409, variable parent 400.
$GLOBALS['test_state']['products'][201] = new Fake_Product( 201, 'Sunset Cruise', 'CRUISE-01', '100', 'simple', true, true, 5, true );
$GLOBALS['test_state']['products'][202] = new Fake_Product( 202, 'T-Shirt Parent', 'TSHIRT', '30', 'variable', true, false, null, true );
$GLOBALS['test_state']['products'][203] = new Fake_Product( 203, 'Hidden Product', 'HIDE', '50', 'simple', false, false, null, true );

$hash = $data['hash'];

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'product', 'productId' => 201, 'quantity' => 2, 'hash' => 'stale-hash' ), array( 'id' => $order_id ) );
rest_assert(
	409 === $res->get_status()
	&& has_no_store( $res )
	&& 'ioefw_stale' === ( $res->get_data()['code'] ?? '' )
	&& $hash === ( $res->get_data()['order']['hash'] ?? '' ),
	'POST /items returns 409 Conflict with fresh order state when hash is stale'
);

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'product', 'productId' => 202, 'quantity' => 1, 'hash' => $hash ), array( 'id' => $order_id ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /items rejects variable parent product with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'product', 'productId' => 203, 'quantity' => 1, 'hash' => $hash ), array( 'id' => $order_id ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /items rejects unreadable product with 400' );

// Add simple product.
$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'product', 'productId' => 201, 'quantity' => 2, 'hash' => $hash ), array( 'id' => $order_id ) );
$data = $res->get_data();
$hash = $data['hash'];
$product_item_id = (int) ( $data['items'][0]['id'] ?? 0 );
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& 1 === count( $data['items'] )
	&& 200.0 === (float) ( $data['totals']['total'] ?? 0 ),
	'POST /items adds simple catalogue product with valid hash'
);

// Add custom item.
$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'custom', 'name' => 'Custom Cake', 'quantity' => 1, 'price' => '50', 'hash' => $hash ), array( 'id' => $order_id ) );
$data = $res->get_data();
$hash = $data['hash'];
$custom_item_id = (int) ( $data['items'][1]['id'] ?? 0 );
rest_assert( 200 === $res->get_status() && 2 === count( $data['items'] ) && 250.0 === (float) ( $data['totals']['total'] ?? 0 ), 'POST /items adds custom item' );

// Add delivery.
$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'delivery', 'name' => 'Courier', 'amount' => '15', 'hash' => $hash ), array( 'id' => $order_id ) );
$data = $res->get_data();
$hash = $data['hash'];
rest_assert( 200 === $res->get_status() && 3 === count( $data['items'] ) && 15.0 === (float) ( $data['totals']['shippingTotal'] ?? 0 ), 'POST /items adds delivery line' );

// PATCH stale hash -> 409, then valid PATCH.
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'PATCH', array( 'field' => 'quantity', 'value' => '3', 'hash' => 'bad' ), array( 'id' => $order_id, 'item_id' => $product_item_id ) );
rest_assert( 409 === $res->get_status() && has_no_store( $res ) && $hash === ( $res->get_data()['order']['hash'] ?? '' ), 'PATCH /items/{item_id} returns 409 with fresh order on stale hash' );

$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'PATCH', array( 'field' => 'quantity', 'value' => '3', 'hash' => $hash ), array( 'id' => $order_id, 'item_id' => $product_item_id ) );
$data = $res->get_data();
$hash = $data['hash'];
rest_assert( 200 === $res->get_status() && has_no_store( $res ) && 365.0 === (float) ( $data['totals']['total'] ?? 0 ), 'PATCH /items/{item_id} updates quantity with valid hash' );

// Verify update_item() loads WC_ABSPATH/includes/admin/wc-admin-functions.php before IOEFW_Orders::update_item() when wc_save_order_items is absent.
$wc_stub_dir   = sys_get_temp_dir() . '/ioefwp-wc-stub-' . getmypid();
$wc_admin_dir  = $wc_stub_dir . '/includes/admin';
$wc_admin_file = $wc_admin_dir . '/wc-admin-functions.php';
mkdir( $wc_admin_dir, 0700, true );
file_put_contents( $wc_admin_file, "<?php\n\$GLOBALS['test_state']['wc_admin_loaded'] = true;\nfunction wc_save_order_items() {}\n" );
define( 'WC_ABSPATH', $wc_stub_dir . '/' );
rest_assert( ! function_exists( 'wc_save_order_items' ), 'wc_save_order_items is initially absent before PATCH /items/{item_id}' );
$res_wc = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'PATCH', array( 'field' => 'quantity', 'value' => '3', 'hash' => $hash ), array( 'id' => $order_id, 'item_id' => $product_item_id ) );
unlink( $wc_admin_file );
rmdir( $wc_admin_dir );
rmdir( $wc_stub_dir . '/includes' );
rmdir( $wc_stub_dir );
$hash = $res_wc->get_data()['hash'];
rest_assert(
	200 === $res_wc->get_status()
	&& true === $GLOBALS['test_state']['wc_admin_loaded']
	&& true === $GLOBALS['test_state']['wc_save_in_upd']
	&& function_exists( 'wc_save_order_items' ),
	'PATCH /items/{item_id} loads wc-admin-functions.php before IOEFW_Orders::update_item() when wc_save_order_items is absent'
);

// POST discount stale -> 409, then valid 10% discount.
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/discount', 'POST', array( 'amount' => '10%', 'label' => 'VIP', 'hash' => 'bad' ), array( 'id' => $order_id ) );
rest_assert( 409 === $res->get_status() && has_no_store( $res ), 'POST /discount returns 409 on stale hash' );

$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/discount', 'POST', array( 'amount' => '10%', 'label' => 'VIP', 'hash' => $hash ), array( 'id' => $order_id ) );
$data = $res->get_data();
$hash = $data['hash'];
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& 35.0 === (float) ( $data['totals']['discountTotal'] ?? 0 )
	&& 0.0 === (float) ( $data['totals']['feesTotal'] ?? -1 )
	&& 330.0 === (float) ( $data['totals']['total'] ?? 0 ),
	'POST /discount applies 10% discount and reports discountTotal without polluting feesTotal'
);

// Verify positive fee lines appear in totals.feesTotal and formattedFeesTotal (not discountTotal).
$fee_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$fee_ord->add_product( $GLOBALS['test_state']['products'][201], 1 );
$pos_fee_id                  = $GLOBALS['test_state']['next_item_id']++;
$fee_ord->items[ $pos_fee_id ] = new WC_Order_Item_Fee( $pos_fee_id, 'fee', 'Service Charge', 1, 25.0, 25.0, null );
$fee_ord->save();
$fee_res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $fee_ord->get_id() ) );
$fee_data = $fee_res->get_data();
rest_assert(
	200 === $fee_res->get_status()
	&& has_no_store( $fee_res )
	&& 25.0 === (float) ( $fee_data['totals']['feesTotal'] ?? -1 )
	&& false !== strpos( (string) ( $fee_data['totals']['formattedFeesTotal'] ?? '' ), '25.00' )
	&& 0.0 === (float) ( $fee_data['totals']['discountTotal'] ?? -1 )
	&& 125.0 === (float) ( $fee_data['totals']['total'] ?? 0 ),
	'GET /orders/{id} exposes positive fee lines in totals.feesTotal and formattedFeesTotal'
);

// DELETE item: stale hash -> 409, query-param hash fallback -> 200!
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'DELETE', array( 'hash' => 'stale' ), array( 'id' => $order_id, 'item_id' => $custom_item_id ) );
rest_assert( 409 === $res->get_status() && has_no_store( $res ), 'DELETE /items/{item_id} returns 409 on stale hash' );

$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'DELETE', array(), array( 'id' => $order_id, 'item_id' => $custom_item_id, 'hash' => $hash ) );
$data = $res->get_data();
$hash = $data['hash'];
rest_assert( 200 === $res->get_status() && has_no_store( $res ) && 3 === count( $data['items'] ), 'DELETE /items/{item_id} accepts hash from query parameter fallback' );

// Also verify DELETE accepts hash in JSON body.
$res_add = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items', 'POST', array( 'kind' => 'custom', 'name' => 'Temp Line', 'quantity' => 1, 'price' => '10', 'hash' => $hash ), array( 'id' => $order_id ) );
$temp_data = $res_add->get_data();
$temp_hash = $temp_data['hash'];
$temp_item_id = (int) end( $temp_data['items'] )['id'];
$res_del_body = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/items/(?P<item_id>\d+)', 'DELETE', array( 'hash' => $temp_hash ), array( 'id' => $order_id, 'item_id' => $temp_item_id ) );
$data = $res_del_body->get_data();
$hash = $data['hash'];
rest_assert( 200 === $res_del_body->get_status() && has_no_store( $res_del_body ) && 3 === count( $data['items'] ), 'DELETE /items/{item_id} accepts hash from JSON body' );

// POST terms.
$res  = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/terms', 'POST', array( 'terms' => 'Updated Net 14 terms.' ), array( 'id' => $order_id ) );
$data = $res->get_data();
rest_assert( 200 === $res->get_status() && has_no_store( $res ) && 'Updated Net 14 terms.' === ( $data['terms'] ?? '' ), 'POST /terms saves order terms' );

// 7. POST /send-invoice guards & success.
$empty_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$empty_ord->set_address( array( 'email' => 'buyer@example.test' ), 'billing' );
$empty_ord->save();
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => $empty_ord->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /send-invoice rejects 0-item order with 400' );

$no_email_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$no_email_ord->add_product( $GLOBALS['test_state']['products'][201], 1 );
$no_email_ord->save();
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => $no_email_ord->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /send-invoice rejects blank billing email with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => 11 ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /send-invoice rejects non-pending order with 400' );

// Fully-discounted $0.00 pending order does not need payment -> reject 400.
$zero_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$zero_ord->set_address( array( 'email' => 'zero@example.test' ), 'billing' );
$zero_ord->add_product( $GLOBALS['test_state']['products'][201], 1 );
IOEFWP_Discount::add( $zero_ord, '100%', 'Comp' );
$zero_ord->save();
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => $zero_ord->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /send-invoice rejects $0.00 fully-discounted pending order with 400' );

// Paid pending order does not need payment -> reject 400.
$paid_pending = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$paid_pending->set_address( array( 'email' => 'paid@example.test' ), 'billing' );
$paid_pending->add_product( $GLOBALS['test_state']['products'][201], 1 );
$paid_pending->paid = true;
$paid_pending->save();
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => $paid_pending->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'POST /send-invoice rejects paid pending order with 400' );

// Verify payable=true on non-empty unpaid pending order with total > 0.
$payable_res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $order_id ) );
rest_assert( true === ( $payable_res->get_data()['payable'] ?? false ), 'GET /orders/{id} sets payable=true on non-empty unpaid pending order' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)/send-invoice', 'POST', array(), array( 'id' => $order_id ) );
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& true === ( $res->get_data()['sent'] ?? false )
	&& 1 === count( $GLOBALS['test_state']['emails_sent'] )
	&& $order_id === ( $GLOBALS['test_state']['emails_sent'][0]['order_id'] ?? 0 ),
	'POST /send-invoice triggers WC_Email_Customer_Invoice on valid pending order'
);

// 8. DELETE /orders/{id} scope guards & trashing.
$paid_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$paid_ord->paid = true;
$paid_ord->save();

$refunded_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$refunded_ord->total_refunded = 10.0;
$refunded_ord->save();

$txn_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$txn_ord->transaction_id = 'pi_inflight_123';
$txn_ord->save();

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => 10 ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'DELETE /orders/{id} rejects non-order-builder order with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => 11 ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'DELETE /orders/{id} rejects on-hold order with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => 12 ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'DELETE /orders/{id} rejects completed order with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => $paid_ord->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'DELETE /orders/{id} rejects paid order with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => $refunded_ord->get_id() ) );
rest_assert( 400 === $res->get_status() && has_no_store( $res ), 'DELETE /orders/{id} rejects refunded order with 400' );

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => $txn_ord->get_id() ) );
rest_assert(
	400 === $res->get_status()
	&& has_no_store( $res )
	&& 'ioefw_cannot_discard' === ( $res->get_data()['code'] ?? '' )
	&& isset( $GLOBALS['test_state']['orders'][ $txn_ord->get_id() ] )
	&& ! in_array( $txn_ord->get_id(), $GLOBALS['test_state']['trashed_orders'], true )
	&& ! in_array( $txn_ord->get_id(), $GLOBALS['test_state']['deleted_orders'], true ),
	'DELETE /orders/{id} rejects pending order-builder order with non-empty transaction_id and does not delete it'
);

$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'DELETE', array(), array( 'id' => $empty_ord->get_id() ) );
rest_assert(
	200 === $res->get_status()
	&& has_no_store( $res )
	&& true === ( $res->get_data()['deleted'] ?? false )
	&& in_array( $empty_ord->get_id(), $GLOBALS['test_state']['trashed_orders'], true )
	&& empty( $GLOBALS['test_state']['deleted_orders'] ),
	'DELETE /orders/{id} trashes (not force-deletes) unpaid alkamy-order-builder pending order'
);

// 9. GET /products/search & GET /customers/search.
for ( $i = 1; $i <= 10; $i++ ) {
	$GLOBALS['test_state']['products'][ 300 + $i ] = new Fake_Product( 300 + $i, 'Alpha Item ' . $i, 'ALP-' . $i, (string) ( 10 * $i ), 'simple', true );
	$GLOBALS['test_state']['users'][ 400 + $i ]    = (object) array(
		'ID'           => 400 + $i,
		'user_login'   => 'alpha' . $i,
		'user_email'   => 'alpha' . $i . '@example.test',
		'display_name' => 'Alpha User ' . $i,
		'user_pass'    => 'hashed-pass-' . $i,
		'roles'        => array( 'customer' ),
	);
	$GLOBALS['test_state']['customers'][ 400 + $i ] = array(
		'first_name'         => 'Alpha',
		'last_name'          => 'User ' . $i,
		'company'            => 'Alpha Corp ' . $i,
		'email'              => 'alpha' . $i . '@example.test',
		'phone'              => '9000000' . $i,
		'country'            => 'SG',
		'shipping_first_name' => 'Alpha Ship',
		'shipping_last_name'  => 'User ' . $i,
		'shipping_company'    => 'Alpha Warehouse ' . $i,
		'shipping_address_1'  => $i . ' Logistics Way',
		'shipping_country'    => 'SG',
	);
}
$GLOBALS['test_state']['products'][399] = new Fake_Product( 399, 'Alpha Variable Parent', 'ALP-VAR', '10', 'variable', true );
$GLOBALS['test_state']['users'][499]    = (object) array(
	'ID'           => 499,
	'user_login'   => 'alphaadmin',
	'user_email'   => 'alphaadmin@example.test',
	'display_name' => 'Alpha Admin',
	'user_pass'    => 'super-secret-admin-pass',
	'roles'        => array( 'administrator' ),
);

$short_prod = dispatch( 'alkamy-order-editor/v1/products/search', 'GET', array(), array( 'term' => 'a' ) );
rest_assert( 200 === $short_prod->get_status() && has_no_store( $short_prod ) && array() === ( $short_prod->get_data()['products'] ?? null ), 'GET /products/search returns empty list for < 2 chars' );

$prod_res  = dispatch( 'alkamy-order-editor/v1/products/search', 'GET', array(), array( 'term' => 'Alpha' ) );
$prod_rows = $prod_res->get_data()['products'] ?? array();
$prod_ids  = array_column( $prod_rows, 'id' );
rest_assert(
	200 === $prod_res->get_status()
	&& has_no_store( $prod_res )
	&& 8 === count( $prod_rows )
	&& ! in_array( 399, $prod_ids, true ),
	'GET /products/search caps at 8 and skips variable parent products'
);

$wild_cust = dispatch( 'alkamy-order-editor/v1/customers/search', 'GET', array(), array( 'term' => '**' ) );
rest_assert( 200 === $wild_cust->get_status() && has_no_store( $wild_cust ) && array() === ( $wild_cust->get_data()['customers'] ?? null ), 'GET /customers/search returns empty list for wildcard-only term' );

$cust_res  = dispatch( 'alkamy-order-editor/v1/customers/search', 'GET', array(), array( 'term' => 'alpha' ) );
$cust_rows = $cust_res->get_data()['customers'] ?? array();
$cust_ids  = array_column( $cust_rows, 'id' );
$cust_json = json_encode( $cust_rows );
rest_assert(
	200 === $cust_res->get_status()
	&& has_no_store( $cust_res )
	&& 8 === count( $cust_rows )
	&& ! in_array( 499, $cust_ids, true )
	&& array( 'ID', 'user_email', 'display_name' ) === ( $GLOBALS['test_state']['last_user_query']['fields'] ?? null )
	&& false === strpos( $cust_json, 'user_pass' )
	&& false === strpos( $cust_json, 'hashed-pass' )
	&& isset( $cust_rows[0]['id'], $cust_rows[0]['name'], $cust_rows[0]['email'], $cust_rows[0]['phone'], $cust_rows[0]['billing']['country'] )
	&& 0 === strpos( (string) ( $cust_rows[0]['billing']['company'] ?? '' ), 'Alpha Corp ' )
	&& 0 === strpos( (string) ( $cust_rows[0]['shipping']['company'] ?? '' ), 'Alpha Warehouse ' ),
	'GET /customers/search caps at 8, requests minimal fields, skips admins, omits user_pass, and returns billing/shipping including company'
);

// 11. Scopes, search, pagination, sorting on GET /orders; company persistence & omission safety; canDiscard guards.
$admin_pending = new WC_Order( 901, 'pending', 'admin' );
$admin_pending->set_address( array( 'first_name' => 'Jamie', 'last_name' => 'Lim', 'email' => 'jamie.lim@example.test', 'company' => 'Lim Holdings' ), 'billing' );
$admin_pending->items[9001] = new WC_Order_Item_Product( 9001, 'line_item', 'Charter', 1, 200.0, 200.0, null );
$admin_pending->date_created = new DateTimeImmutable( '2026-12-23T11:00:00+00:00' );
$admin_pending->save();

$jamie_on_hold = new WC_Order( 902, 'on-hold', 'alkamy-order-builder' );
$jamie_on_hold->set_address( array( 'first_name' => 'Jamie', 'last_name' => 'Tan', 'email' => 'jamie.tan@example.test' ), 'billing' );
$jamie_on_hold->items[9002] = new WC_Order_Item_Product( 9002, 'line_item', 'Voucher', 1, 50.0, 50.0, null );
$jamie_on_hold->date_created = new DateTimeImmutable( '2026-12-23T10:00:00+00:00' );
$jamie_on_hold->save();

$pending_res  = dispatch( 'alkamy-order-editor/v1/orders', 'GET', array(), array( 'scope' => 'pending', 'per_page' => 50 ) );
$pending_rows = $pending_res->get_data()['orders'] ?? array();
$pending_ids  = array_column( $pending_rows, 'id' );
$pending_map  = array();
foreach ( $pending_rows as $r ) {
	$pending_map[ $r['id'] ] = $r;
}
rest_assert(
	200 === $pending_res->get_status()
	&& in_array( 901, $pending_ids, true )
	&& in_array( $order_id, $pending_ids, true )
	&& ! in_array( 902, $pending_ids, true )
	&& true === ( $pending_map[901]['editable'] ?? false )
	&& true === ( $pending_map[901]['payUrl'] !== '' )
	&& 1 === ( $pending_map[901]['itemCount'] ?? -1 ),
	'GET /orders?scope=pending includes both classic admin and Order Builder pending orders with editable=true'
);

$all_res  = dispatch( 'alkamy-order-editor/v1/orders', 'GET', array(), array( 'scope' => 'all', 'per_page' => 100 ) );
$all_rows = $all_res->get_data()['orders'] ?? array();
$all_map  = array();
foreach ( $all_rows as $r ) {
	$all_map[ $r['id'] ] = $r;
}
rest_assert(
	200 === $all_res->get_status()
	&& 50 === ( $all_res->get_data()['perPage'] ?? 0 )
	&& isset( $all_map[901], $all_map[902] )
	&& true === ( $all_map[901]['editable'] ?? false )
	&& false === ( $all_map[902]['editable'] ?? true )
	&& 'On hold' === ( $all_map[902]['statusLabel'] ?? '' ),
	'GET /orders?scope=all clamps per_page to 50 and marks on-hold editable=false'
);

$search_res     = dispatch( 'alkamy-order-editor/v1/orders', 'GET', array(), array( 'scope' => 'all', 'search' => 'Jamie', 'page' => 1, 'per_page' => 1 ) );
$search_data    = $search_res->get_data();
$search_headers = $search_res->get_headers();
rest_assert(
	200 === $search_res->get_status()
	&& 1 === count( $search_data['orders'] ?? array() )
	&& 901 === ( $search_data['orders'][0]['id'] ?? 0 )
	&& 2 === ( $search_data['total'] ?? -1 )
	&& 2 === ( $search_data['totalPages'] ?? -1 )
	&& 1 === ( $search_data['page'] ?? -1 )
	&& 1 === ( $search_data['perPage'] ?? -1 )
	&& '2' === ( $search_headers['x-wp-total'] ?? '' )
	&& '2' === ( $search_headers['x-wp-totalpages'] ?? '' ),
	'GET /orders?scope=all&search=Jamie&page=1&per_page=1 filters, paginates, and sets X-WP-Total headers'
);

// Company save, mirror when shippingSameAsBilling=true, and preservation when omitted (Review Focus #1).
$company_ord = wc_create_order( array( 'status' => 'pending', 'created_via' => 'alkamy-order-builder' ) );
$company_res = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'shippingSameAsBilling' => true,
		'billing'               => array(
			'firstName' => 'Alice',
			'lastName'  => 'Ng',
			'company'   => 'Acme Pte Ltd',
			'email'     => 'alice@acme.test',
			'country'   => 'SG',
		),
	),
	array( 'id' => $company_ord->get_id() )
);
$company_data = $company_res->get_data();
rest_assert(
	200 === $company_res->get_status()
	&& 'Acme Pte Ltd' === ( $company_data['customer']['company'] ?? '' )
	&& 'Acme Pte Ltd' === ( $company_data['shipping']['company'] ?? '' )
	&& 'Acme Pte Ltd' === $company_ord->get_billing_company()
	&& 'Acme Pte Ltd' === $company_ord->get_shipping_company(),
	'POST /customer persists billing company and mirrors it to shipping company when shippingSameAsBilling=true'
);

$omit_res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'shippingSameAsBilling' => true,
		'customer'              => array(
			'firstName' => 'Alice',
			'lastName'  => 'Ng',
			'email'     => 'alice@acme.test',
			'phone'     => '8111 2222',
			'country'   => 'SG',
		),
	),
	array( 'id' => $company_ord->get_id() )
);
$omit_data = $omit_res->get_data();
rest_assert(
	200 === $omit_res->get_status()
	&& '8111 2222' === $company_ord->get_billing_phone()
	&& 'Acme Pte Ltd' === ( $omit_data['customer']['company'] ?? '' )
	&& 'Acme Pte Ltd' === ( $omit_data['shipping']['company'] ?? '' ),
	'POST /customer preserves existing billing and shipping company when company key is omitted'
);

$sep_res  = dispatch(
	'alkamy-order-editor/v1/orders/(?P<id>\d+)/customer',
	'POST',
	array(
		'shippingSameAsBilling' => false,
		'customer'              => array(
			'firstName' => 'Alice',
			'lastName'  => 'Ng',
			'email'     => 'alice@acme.test',
			'country'   => 'SG',
		),
		'shipping'              => array(
			'firstName' => 'Warehouse',
			'lastName'  => 'Team',
			'country'   => 'SG',
		),
	),
	array( 'id' => $company_ord->get_id() )
);
$sep_data = $sep_res->get_data();
rest_assert(
	200 === $sep_res->get_status()
	&& 'Acme Pte Ltd' === ( $sep_data['customer']['company'] ?? '' )
	&& 'Acme Pte Ltd' === ( $sep_data['shipping']['company'] ?? '' ),
	'POST /customer preserves existing shipping company when shippingSameAsBilling=false and shipping.company is omitted'
);

// canDiscard guards (Review Focus #2).
$discard_ok = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $company_ord->get_id() ) );
$discard_tx = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $txn_ord->get_id() ) );
$discard_cl = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => 901 ) );
rest_assert(
	true === ( $discard_ok->get_data()['canDiscard'] ?? null )
	&& false === ( $discard_tx->get_data()['canDiscard'] ?? null )
	&& false === ( $discard_cl->get_data()['canDiscard'] ?? null ),
	'GET /orders/{id} sets canDiscard=true only for unpaid pending Order Builder order without transaction ID'
);

// 10. invoicingUrl capability gating.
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
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $order_id ) );
rest_assert( '' === ( $res->get_data()['invoicingUrl'] ?? 'x' ), 'invoicingUrl is empty without manage_woocommerce' );
$GLOBALS['test_state']['caps'] = array(
	'edit_shop_orders'   => true,
	'manage_woocommerce' => true,
);
$res = dispatch( 'alkamy-order-editor/v1/orders/(?P<id>\d+)', 'GET', array(), array( 'id' => $order_id ) );
rest_assert(
	false !== strpos( $res->get_data()['invoicingUrl'] ?? '', 'page=alkamy-invoicing' )
	&& false !== strpos( $res->get_data()['invoicingUrl'] ?? '', 'order_id=' . $order_id ),
	'invoicingUrl populated with manage_woocommerce and local PDF'
);

echo ( $failures ? "FAILED ($failures)\n" : "ALL PASSED\n" );
exit( $failures ? 1 : 0 );
