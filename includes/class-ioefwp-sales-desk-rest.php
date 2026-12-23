<?php
/**
 * Namespaced REST endpoints (alkamy-order-editor/v1) for the Order Builder block.
 *
 * Delegates all order editing, tax settlement, discount, and terms persistence to
 * IOEFW_Orders, IOEFWP_Discount, and IOEFW_Terms.
 *
 * @package Inline_Order_Editor_Pro
 */

defined( 'ABSPATH' ) || exit;

/**
 * REST controller for alkamy-order-editor/v1.
 */
final class IOEFWP_Sales_Desk_Rest {

	/**
	 * REST namespace.
	 */
	const NAMESPACE = 'alkamy-order-editor/v1';

	/**
	 * Maximum results returned for recent orders and search endpoints.
	 */
	const RECENT_ORDERS_LIMIT = 10;
	const SEARCH_LIMIT        = 8;

	/**
	 * Line item types editable through this API.
	 */
	const EDITABLE_ITEM_TYPES = array( 'line_item', 'fee', 'shipping' );

	/**
	 * Registers WordPress hooks.
	 */
	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_filter( 'rest_post_dispatch', array( __CLASS__, 'attach_no_store_header' ), 10, 3 );
	}

	/**
	 * Permission callback shared by all Order Builder routes.
	 *
	 * @return bool
	 */
	public static function can_edit_orders() {
		return current_user_can( 'edit_shop_orders' );
	}

	/**
	 * Ensures even framework-generated responses (such as 403 permission failures) carry no-store.
	 *
	 * @param mixed $response REST response object.
	 * @param mixed $server   REST server instance.
	 * @param mixed $request  REST request instance.
	 * @return mixed
	 */
	public static function attach_no_store_header( $response, $server = null, $request = null ) {
		if ( ! $response instanceof WP_REST_Response || ! $request || ! method_exists( $request, 'get_route' ) ) {
			return $response;
		}

		$route  = (string) $request->get_route();
		$prefix = '/' . self::NAMESPACE;

		if ( $route === $prefix || 0 === strpos( $route, $prefix . '/' ) ) {
			$response->header( 'Cache-Control', 'no-store' );
		}

		return $response;
	}

	/**
	 * Registers all alkamy-order-editor/v1 REST routes.
	 */
	public static function register_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/orders',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'list_orders' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'create_order' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_order' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'delete_order' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/customer',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'update_customer' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/items',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'add_item' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/items/(?P<item_id>\d+)',
			array(
				array(
					'methods'             => 'PATCH',
					'callback'            => array( __CLASS__, 'update_item' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
				array(
					'methods'             => 'DELETE',
					'callback'            => array( __CLASS__, 'delete_item' ),
					'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/discount',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'add_discount' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/terms',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'update_terms' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/send-invoice',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'send_invoice' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/products/search',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'search_products' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/customers/search',
			array(
				'methods'             => 'GET',
				'callback'            => array( __CLASS__, 'search_customers' ),
				'permission_callback' => array( __CLASS__, 'can_edit_orders' ),
			)
		);
	}

	/**
	 * Lists shop orders with optional scope, search, sorting, and pagination.
	 * Defaults to the 10 most recent pending Order Builder orders for backward compatibility.
	 *
	 * @param WP_REST_Request|null $request Optional REST request.
	 * @return WP_REST_Response
	 */
	public static function list_orders( $request = null ) {
		$has_param = $request && method_exists( $request, 'get_param' );

		$raw_scope = $has_param ? $request->get_param( 'scope' ) : null;
		$scope     = is_string( $raw_scope ) ? sanitize_key( $raw_scope ) : 'order_builder';
		if ( ! in_array( $scope, array( 'order_builder', 'pending', 'all' ), true ) ) {
			$scope = 'order_builder';
		}

		$raw_search = $has_param ? $request->get_param( 'search' ) : null;
		$search     = is_scalar( $raw_search ) ? sanitize_text_field( (string) $raw_search ) : '';
		if ( '' !== $search && 1 === preg_match( '/^#\d+$/', $search ) ) {
			$search = substr( $search, 1 );
		}

		$raw_page = $has_param ? $request->get_param( 'page' ) : null;
		$page     = is_scalar( $raw_page ) && is_numeric( $raw_page ) ? max( 1, (int) $raw_page ) : 1;

		$raw_per_page = $has_param ? $request->get_param( 'per_page' ) : null;
		$per_page     = is_scalar( $raw_per_page ) && is_numeric( $raw_per_page )
			? min( 50, max( 1, (int) $raw_per_page ) )
			: self::RECENT_ORDERS_LIMIT;

		$raw_orderby = $has_param ? $request->get_param( 'orderby' ) : null;
		$orderby     = is_string( $raw_orderby ) ? sanitize_key( $raw_orderby ) : 'date';
		if ( ! in_array( $orderby, array( 'date', 'total', 'id' ), true ) ) {
			$orderby = 'date';
		}

		$raw_order = $has_param ? $request->get_param( 'order' ) : null;
		$order_dir = is_string( $raw_order ) ? strtoupper( trim( $raw_order ) ) : 'DESC';
		if ( ! in_array( $order_dir, array( 'ASC', 'DESC' ), true ) ) {
			$order_dir = 'DESC';
		}

		$query_args = array(
			'limit'    => $per_page,
			'page'     => $page,
			'paginate' => true,
			'orderby'  => $orderby,
			'order'    => $order_dir,
			'type'     => 'shop_order',
		);

		if ( 'order_builder' === $scope ) {
			$query_args['status']      = array( 'pending' );
			$query_args['created_via'] = IOEFWP_Sales_Desk::CREATED_VIA;
		} elseif ( 'pending' === $scope ) {
			$query_args['status'] = array( 'pending' );
		} elseif ( function_exists( 'wc_get_order_statuses' ) ) {
			$query_args['status'] = array_keys( wc_get_order_statuses() );
		}

		if ( '' !== $search ) {
			$query_args['s'] = $search;
		}

		$result       = function_exists( 'wc_get_orders' ) ? wc_get_orders( $query_args ) : array();
		$is_paginated = is_object( $result ) && isset( $result->orders );
		$raw_orders   = $is_paginated ? (array) $result->orders : ( is_array( $result ) ? $result : array() );
		$matched      = array();

		foreach ( $raw_orders as $order ) {
			if ( ! $order instanceof WC_Order ) {
				continue;
			}

			$status      = (string) $order->get_status();
			$created_via = (string) $order->get_created_via();

			if ( 'order_builder' === $scope && ( 'pending' !== $status || IOEFWP_Sales_Desk::CREATED_VIA !== $created_via ) ) {
				continue;
			}
			if ( 'pending' === $scope && 'pending' !== $status ) {
				continue;
			}
			if ( 'all' === $scope && in_array( $status, array( 'trash', 'auto-draft', 'checkout-draft' ), true ) ) {
				continue;
			}
			if ( ! current_user_can( 'edit_shop_order', $order->get_id() ) ) {
				continue;
			}

			$customer_name = trim( $order->get_billing_first_name() . ' ' . $order->get_billing_last_name() );
			if ( '' === $customer_name ) {
				$customer_name = (string) $order->get_billing_email();
			}

			$date_created = $order->get_date_created();
			$payable      = 'pending' === $status && (bool) $order->needs_payment();
			$status_label = function_exists( 'wc_get_order_status_name' ) ? (string) wc_get_order_status_name( $status ) : $status;

			$matched[] = array(
				'id'           => (int) $order->get_id(),
				'number'       => (string) $order->get_order_number(),
				'status'       => $status,
				'statusLabel'  => $status_label,
				'customerName' => $customer_name,
				'email'        => (string) $order->get_billing_email(),
				'createdVia'   => $created_via,
				'itemCount'    => count( (array) $order->get_items( 'line_item' ) ),
				'total'        => IOEFW_Orders::plain_price( $order->get_total(), $order ),
				'totalRaw'     => (float) $order->get_total(),
				'currency'     => (string) $order->get_currency(),
				'created'      => $date_created && is_callable( array( $date_created, 'date' ) ) ? $date_created->date( 'c' ) : '',
				'editable'     => true === IOEFW_Orders::can_edit( $order ) && 'pending' === $status,
				'payUrl'       => $payable ? (string) $order->get_checkout_payment_url() : '',
				'editUrl'      => (string) $order->get_edit_order_url(),
			);
		}

		if ( $is_paginated ) {
			$total       = isset( $result->total ) ? (int) $result->total : count( $matched );
			$total_pages = isset( $result->max_num_pages )
				? (int) $result->max_num_pages
				: ( $total > 0 ? (int) ceil( $total / $per_page ) : 0 );
			$orders      = $matched;
		} else {
			$total       = count( $matched );
			$total_pages = $total > 0 ? (int) ceil( $total / $per_page ) : 0;
			$orders      = array_slice( $matched, 0, $per_page );
		}

		$response = self::respond(
			array(
				'orders'     => $orders,
				'total'      => $total,
				'totalPages' => $total_pages,
				'page'       => $page,
				'perPage'    => $per_page,
			),
			200
		);
		$response->header( 'X-WP-Total', (string) $total );
		$response->header( 'X-WP-TotalPages', (string) $total_pages );

		return $response;
	}

	/**
	 * Creates a new pending Order Builder order prefilled with default terms.
	 *
	 * @return WP_REST_Response
	 */
	public static function create_order() {
		$order = wc_create_order(
			array(
				'status'      => 'pending',
				'created_via' => IOEFWP_Sales_Desk::CREATED_VIA,
			)
		);

		if ( is_wp_error( $order ) || ! $order instanceof WC_Order ) {
			return self::error_response(
				'ioefw_create_failed',
				__( 'Could not create a new order.', 'inline-order-editor-pro' ),
				500
			);
		}

		$default_terms = IOEFW_Terms::default_terms();
		if ( '' !== $default_terms ) {
			IOEFW_Terms::set( $order, $default_terms );
		}

		$order = self::reload_order( $order );

		return self::respond( self::serialize_order( $order ), 201 );
	}

	/**
	 * Reads a single order in OrderDeskState shape.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function get_order( $request ) {
		$order = self::resolve_order( $request );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		return self::respond( self::serialize_order( $order ), 200 );
	}

	/**
	 * Trashes an unpaid pending order created via the Order Builder with no payments or refunds.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function delete_order( $request ) {
		$order = self::resolve_order( $request );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$is_paid            = ( is_callable( array( $order, 'is_paid' ) ) && $order->is_paid() )
			|| ( is_callable( array( $order, 'get_date_paid' ) ) && $order->get_date_paid() );
		$has_refund         = (float) $order->get_total_refunded() > 0 || count( (array) $order->get_refunds() ) > 0;
		$has_transaction_id = is_callable( array( $order, 'get_transaction_id' ) ) && '' !== (string) $order->get_transaction_id();

		if ( 'pending' !== $order->get_status() || IOEFWP_Sales_Desk::CREATED_VIA !== $order->get_created_via() || $is_paid || $has_refund || $has_transaction_id ) {
			return self::error_response(
				'ioefw_cannot_discard',
				__( 'Only unpaid Pending payment orders created in the Order Builder can be discarded.', 'inline-order-editor-pro' ),
				400
			);
		}

		$order_id = (int) $order->get_id();
		$deleted  = $order->delete( false );

		if ( ! $deleted ) {
			return self::error_response(
				'ioefw_delete_failed',
				__( 'Could not discard this order.', 'inline-order-editor-pro' ),
				500
			);
		}

		return self::respond(
			array(
				'deleted' => true,
				'id'      => $order_id,
			),
			200
		);
	}

	/**
	 * Updates customer linkage, billing address, shipping address, and settles taxes.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function update_customer( $request ) {
		$order = self::editable_order( $request, false );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$data          = self::request_data( $request );
		$link_customer = isset( $data['linkCustomer'] ) && true === $data['linkCustomer'];
		$customer_id   = isset( $data['customerId'] ) && is_scalar( $data['customerId'] ) && ! is_bool( $data['customerId'] )
			? absint( $data['customerId'] )
			: 0;

		if ( $link_customer ) {
			if ( $customer_id <= 0 || ! get_userdata( $customer_id ) ) {
				return self::error_response(
					'ioefw_invalid_customer',
					__( 'Choose a valid customer account to link.', 'inline-order-editor-pro' ),
					400
				);
			}
			$order->set_customer_id( $customer_id );
		} else {
			$order->set_customer_id( 0 );
		}

		$billing_in = array();
		if ( isset( $data['customer'] ) && is_array( $data['customer'] ) ) {
			$billing_in = $data['customer'];
		} elseif ( isset( $data['billing'] ) && is_array( $data['billing'] ) ) {
			$billing_in = $data['billing'];
		}

		$raw_email = isset( $billing_in['email'] ) && is_scalar( $billing_in['email'] )
			? trim( (string) $billing_in['email'] )
			: '';

		if ( '' !== $raw_email && ! is_email( $raw_email ) ) {
			return self::error_response(
				'ioefw_invalid_email',
				__( 'Enter a valid billing email address.', 'inline-order-editor-pro' ),
				400
			);
		}

		$billing = array(
			'first_name' => self::clean_text_field( $billing_in, 'firstName' ),
			'last_name'  => self::clean_text_field( $billing_in, 'lastName' ),
			'email'      => '' !== $raw_email ? sanitize_email( $raw_email ) : '',
			'phone'      => self::clean_text_field( $billing_in, 'phone' ),
			'address_1'  => self::clean_text_field( $billing_in, 'address1' ),
			'address_2'  => self::clean_text_field( $billing_in, 'address2' ),
			'city'       => self::clean_text_field( $billing_in, 'city' ),
			'state'      => self::clean_text_field( $billing_in, 'state' ),
			'postcode'   => self::clean_text_field( $billing_in, 'postcode' ),
			'country'    => wc_strtoupper( self::clean_text_field( $billing_in, 'country' ) ),
		);
		if ( array_key_exists( 'company', $billing_in ) ) {
			$billing['company'] = self::clean_text_field( $billing_in, 'company' );
		}

		$order->set_address( $billing, 'billing' );

		$has_shipping_flag = array_key_exists( 'shippingSameAsBilling', $data );
		$shipping_same     = null;

		if ( $has_shipping_flag ) {
			$shipping_same = self::parse_strict_bool( $data['shippingSameAsBilling'] );
			if ( null === $shipping_same ) {
				return self::error_response(
					'ioefw_invalid_shipping_flag',
					__( 'shippingSameAsBilling must be a boolean value.', 'inline-order-editor-pro' ),
					400
				);
			}
		}

		if ( true === $shipping_same ) {
			$shipping = array(
				'first_name' => $billing['first_name'],
				'last_name'  => $billing['last_name'],
				'company'    => (string) $order->get_billing_company(),
				'address_1'  => $billing['address_1'],
				'address_2'  => $billing['address_2'],
				'city'       => $billing['city'],
				'state'      => $billing['state'],
				'postcode'   => $billing['postcode'],
				'country'    => $billing['country'],
			);
			$order->set_address( $shipping, 'shipping' );
		} elseif ( isset( $data['shipping'] ) && is_array( $data['shipping'] ) ) {
			$shipping_in = $data['shipping'];
			$shipping    = array(
				'first_name' => self::clean_text_field( $shipping_in, 'firstName' ),
				'last_name'  => self::clean_text_field( $shipping_in, 'lastName' ),
				'address_1'  => self::clean_text_field( $shipping_in, 'address1' ),
				'address_2'  => self::clean_text_field( $shipping_in, 'address2' ),
				'city'       => self::clean_text_field( $shipping_in, 'city' ),
				'state'      => self::clean_text_field( $shipping_in, 'state' ),
				'postcode'   => self::clean_text_field( $shipping_in, 'postcode' ),
				'country'    => wc_strtoupper( self::clean_text_field( $shipping_in, 'country' ) ),
			);
			if ( array_key_exists( 'company', $shipping_in ) ) {
				$shipping['company'] = self::clean_text_field( $shipping_in, 'company' );
			}
			$order->set_address( $shipping, 'shipping' );
		}
		// When shippingSameAsBilling is omitted or false without a shipping payload, preserve existing shipping.
		$order->save();

		IOEFW_Orders::settle( $order, array(), self::tax_args_for_order( $order ) );
		$order = self::reload_order( $order );

		return self::respond( self::serialize_order( $order ), 200 );
	}

	/**
	 * Adds a catalogue product, custom typed item, or delivery line.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function add_item( $request ) {
		$order = self::editable_order( $request, true );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$data     = self::request_data( $request );
		$kind     = isset( $data['kind'] ) && is_string( $data['kind'] ) ? sanitize_key( $data['kind'] ) : '';
		$tax_args = self::tax_args_for_order( $order );

		switch ( $kind ) {
			case 'product':
				$product_id = isset( $data['productId'] ) && is_scalar( $data['productId'] ) && ! is_bool( $data['productId'] )
					? absint( $data['productId'] )
					: 0;
				$raw_qty    = array_key_exists( 'quantity', $data ) ? $data['quantity'] : 1;

				if ( is_bool( $raw_qty ) || ! is_numeric( $raw_qty ) ) {
					return self::error_response(
						'ioefw_quantity',
						__( 'Type a quantity above zero.', 'inline-order-editor-pro' ),
						400
					);
				}

				$quantity = wc_stock_amount( $raw_qty );
				if ( $quantity <= 0 ) {
					return self::error_response(
						'ioefw_quantity',
						__( 'Type a quantity above zero.', 'inline-order-editor-pro' ),
						400
					);
				}

				$product = $product_id > 0 ? wc_get_product( $product_id ) : false;
				if ( ! $product || ! wc_products_array_filter_readable( $product ) ) {
					return self::error_response(
						'ioefw_invalid_product',
						__( 'That product could not be found.', 'inline-order-editor-pro' ),
						400
					);
				}

				if ( $product->is_type( 'variable' ) ) {
					return self::error_response(
						'ioefw_variable_parent',
						__( 'Choose a specific variation rather than the parent variable product.', 'inline-order-editor-pro' ),
						400
					);
				}

				$item_id = $order->add_product( $product, $quantity );
				if ( ! $item_id ) {
					return self::error_response(
						'ioefw_add_product_failed',
						__( 'Could not add that product to the order.', 'inline-order-editor-pro' ),
						400
					);
				}

				$order->save();
				IOEFW_Orders::settle( $order, array(), $tax_args );
				$order = self::reload_order( $order );
				break;

			case 'custom':
				$result = IOEFW_Orders::add_custom_item(
					$order,
					array(
						'name'      => self::clean_text_field( $data, 'name' ),
						'quantity'  => array_key_exists( 'quantity', $data ) && is_scalar( $data['quantity'] ) ? sanitize_text_field( (string) $data['quantity'] ) : 1,
						'price'     => array_key_exists( 'price', $data ) && is_scalar( $data['price'] ) ? sanitize_text_field( (string) $data['price'] ) : 0,
						'note'      => self::clean_text_field( $data, 'note' ),
						'tax_class' => isset( $data['taxClass'] ) && is_scalar( $data['taxClass'] ) ? sanitize_text_field( (string) $data['taxClass'] ) : self::clean_text_field( $data, 'tax_class' ),
					),
					$tax_args
				);
				if ( is_wp_error( $result ) ) {
					return self::error_response( $result->get_error_code(), $result->get_error_message(), 400 );
				}
				$order = $result;
				break;

			case 'delivery':
				$result = IOEFW_Orders::add_delivery(
					$order,
					array(
						'name'   => self::clean_text_field( $data, 'name' ),
						'amount' => array_key_exists( 'amount', $data ) && is_scalar( $data['amount'] ) ? sanitize_text_field( (string) $data['amount'] ) : 0,
					),
					$tax_args
				);
				if ( is_wp_error( $result ) ) {
					return self::error_response( $result->get_error_code(), $result->get_error_message(), 400 );
				}
				$order = $result;
				break;

			default:
				return self::error_response(
					'ioefw_invalid_kind',
					__( 'Choose product, custom item, or delivery.', 'inline-order-editor-pro' ),
					400
				);
		}

		return self::respond( self::serialize_order( $order ), 200 );
	}

	/**
	 * Inline-updates a single field of an order line.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function update_item( $request ) {
		$order = self::editable_order( $request, true );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$data    = self::request_data( $request );
		$item_id = absint( $request->get_param( 'item_id' ) );
		$field   = isset( $data['field'] ) && is_string( $data['field'] ) ? sanitize_key( $data['field'] ) : '';
		$value   = isset( $data['value'] ) && is_scalar( $data['value'] ) ? sanitize_text_field( (string) $data['value'] ) : '';

		if ( ! function_exists( 'wc_save_order_items' ) && defined( 'WC_ABSPATH' ) && is_readable( WC_ABSPATH . 'includes/admin/wc-admin-functions.php' ) ) {
			require_once WC_ABSPATH . 'includes/admin/wc-admin-functions.php';
		}

		$result = IOEFW_Orders::update_item( $order, $item_id, $field, $value, self::tax_args_for_order( $order ) );
		if ( is_wp_error( $result ) ) {
			return self::error_response( $result->get_error_code(), $result->get_error_message(), 400 );
		}

		return self::respond( self::serialize_order( $result ), 200 );
	}

	/**
	 * Removes a line item from the order and settles taxes and totals.
	 * Accepts optimistic-locking hash from either the JSON body or query string.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function delete_item( $request ) {
		$order = self::editable_order( $request, true );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$item_id = absint( $request->get_param( 'item_id' ) );
		$item    = $item_id > 0 ? $order->get_item( $item_id, false ) : false;

		if ( ! $item || ! in_array( $item->get_type(), self::EDITABLE_ITEM_TYPES, true ) ) {
			return self::error_response(
				'ioefw_no_item',
				__( 'That line is no longer on this order.', 'inline-order-editor-pro' ),
				404
			);
		}

		$item_name = (string) $item->get_name();
		$order->remove_item( $item_id );
		$order->save();

		IOEFW_Orders::settle( $order, array(), self::tax_args_for_order( $order ) );

		/* translators: %s: removed line name. */
		$order->add_order_note( sprintf( __( 'Removed line: %s.', 'inline-order-editor-pro' ), $item_name ), false, true );

		$order = self::reload_order( $order );

		return self::respond( self::serialize_order( $order ), 200 );
	}

	/**
	 * Applies an order-level discount via IOEFWP_Discount::add().
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function add_discount( $request ) {
		$order = self::editable_order( $request, true );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$data   = self::request_data( $request );
		$amount = isset( $data['amount'] ) && is_scalar( $data['amount'] ) ? sanitize_text_field( (string) $data['amount'] ) : '';
		$label  = isset( $data['label'] ) && is_scalar( $data['label'] ) ? sanitize_text_field( (string) $data['label'] ) : '';

		$result = IOEFWP_Discount::add( $order, $amount, $label, self::tax_args_for_order( $order ) );
		if ( is_wp_error( $result ) ) {
			return self::error_response( $result->get_error_code(), $result->get_error_message(), 400 );
		}

		return self::respond( self::serialize_order( $result ), 200 );
	}

	/**
	 * Saves order terms via IOEFW_Terms::set().
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function update_terms( $request ) {
		$order = self::editable_order( $request, false );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$data  = self::request_data( $request );
		$terms = isset( $data['terms'] ) && is_scalar( $data['terms'] ) ? sanitize_textarea_field( (string) $data['terms'] ) : '';

		IOEFW_Terms::set( $order, $terms );
		$order = self::reload_order( $order );

		return self::respond( self::serialize_order( $order ), 200 );
	}

	/**
	 * Sends WooCommerce's native customer invoice / payment-link email.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function send_invoice( $request ) {
		$order = self::resolve_order( $request );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		if ( 'pending' !== $order->get_status() ) {
			return self::error_response(
				'ioefw_not_pending',
				__( 'Only Pending payment orders can send a payment link email.', 'inline-order-editor-pro' ),
				400
			);
		}

		if ( 0 === count( (array) $order->get_items() ) ) {
			return self::error_response(
				'ioefw_empty_order',
				__( 'Add at least one item before sending the payment link.', 'inline-order-editor-pro' ),
				400
			);
		}

		$is_paid = ( is_callable( array( $order, 'is_paid' ) ) && $order->is_paid() )
			|| ( is_callable( array( $order, 'get_date_paid' ) ) && $order->get_date_paid() );
		if ( $is_paid || ! $order->needs_payment() ) {
			return self::error_response(
				'ioefw_not_payable',
				__( 'This order does not need payment and cannot send a payment link email.', 'inline-order-editor-pro' ),
				400
			);
		}

		$billing_email = (string) $order->get_billing_email();
		if ( ! is_email( $billing_email ) ) {
			return self::error_response(
				'ioefw_invalid_email',
				__( 'Enter a valid billing email address before sending the payment link.', 'inline-order-editor-pro' ),
				400
			);
		}

		$mailer = function_exists( 'WC' ) && WC() ? WC()->mailer() : null;
		$emails = array();
		if ( $mailer ) {
			if ( method_exists( $mailer, 'get_emails' ) ) {
				$emails = (array) $mailer->get_emails();
			} elseif ( isset( $mailer->emails ) && is_array( $mailer->emails ) ) {
				$emails = $mailer->emails;
			}
		}

		if ( empty( $emails['WC_Email_Customer_Invoice'] ) || ! method_exists( $emails['WC_Email_Customer_Invoice'], 'trigger' ) ) {
			return self::error_response(
				'ioefw_email_unavailable',
				__( 'The WooCommerce customer invoice email is unavailable.', 'inline-order-editor-pro' ),
				500
			);
		}

		$emails['WC_Email_Customer_Invoice']->trigger( $order->get_id(), $order );

		/* translators: %s: billing email address. */
		$order->add_order_note( sprintf( __( 'Sent payment link and order details to %s from the Order Builder.', 'inline-order-editor-pro' ), $billing_email ), false, true );

		return self::respond(
			array(
				'sent'  => true,
				'email' => $billing_email,
			),
			200
		);
	}

	/**
	 * Searches readable simple products and variations (up to 8 results, skipping variable parents).
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function search_products( $request ) {
		$raw_term = $request->get_param( 'term' );
		$term     = is_scalar( $raw_term ) ? sanitize_text_field( (string) $raw_term ) : '';
		$length   = function_exists( 'mb_strlen' ) ? mb_strlen( $term ) : strlen( $term );

		if ( $length < 2 ) {
			return self::respond( array( 'products' => array() ), 200 );
		}

		$limit = min( self::SEARCH_LIMIT, max( 1, (int) apply_filters( 'ioefwp_order_builder_product_search_limit', self::SEARCH_LIMIT ) ) );
		$store = WC_Data_Store::load( 'product' );
		$ids   = is_callable( array( $store, 'search_products' ) ) ? (array) $store->search_products( $term, '', true, false, $limit * 2 ) : array();
		$found = array();

		foreach ( $ids as $id ) {
			$product = wc_get_product( $id );

			if ( ! $product || ! wc_products_array_filter_readable( $product ) || $product->is_type( 'variable' ) ) {
				continue;
			}

			$stock = '';
			if ( $product->managing_stock() ) {
				/* translators: %s: number of items in stock. */
				$stock = sprintf( __( '%s in stock', 'inline-order-editor-pro' ), wc_format_stock_quantity_for_display( $product->get_stock_quantity(), $product ) );
			} elseif ( ! $product->is_in_stock() ) {
				$stock = __( 'Out of stock', 'inline-order-editor-pro' );
			}

			$raw_price = (string) $product->get_price();

			$found[] = array(
				'id'     => (int) $product->get_id(),
				'name'   => html_entity_decode( wp_strip_all_tags( $product->get_name() ), ENT_QUOTES, 'UTF-8' ),
				'sku'    => (string) $product->get_sku(),
				'price'  => '' === $raw_price ? '' : html_entity_decode( wp_strip_all_tags( wc_price( (float) $raw_price ) ), ENT_QUOTES, 'UTF-8' ),
				'amount' => (float) $raw_price,
				'stock'  => $stock,
			);

			if ( count( $found ) >= $limit ) {
				break;
			}
		}

		return self::respond( array( 'products' => $found ), 200 );
	}

	/**
	 * Searches non-administrator customers returning minimal billing fields only (up to 8 results).
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WP_REST_Response
	 */
	public static function search_customers( $request ) {
		$raw_term = $request->get_param( 'term' );
		$term     = is_scalar( $raw_term ) ? sanitize_text_field( (string) $raw_term ) : '';
		$term     = trim( str_replace( '*', '', $term ) );
		$length   = function_exists( 'mb_strlen' ) ? mb_strlen( $term ) : strlen( $term );

		if ( $length < 2 ) {
			return self::respond( array( 'customers' => array() ), 200 );
		}

		$users = get_users(
			array(
				'search'         => '*' . $term . '*',
				'search_columns' => array( 'user_login', 'user_email', 'display_name' ),
				'role__not_in'   => array( 'administrator' ),
				'fields'         => array( 'ID', 'user_email', 'display_name' ),
				'number'         => self::SEARCH_LIMIT,
				'orderby'        => 'display_name',
				'order'          => 'ASC',
			)
		);

		$found = array();

		foreach ( (array) $users as $user ) {
			$user_id = isset( $user->ID ) ? absint( $user->ID ) : 0;
			if ( $user_id <= 0 ) {
				continue;
			}

			$first_name          = '';
			$last_name           = '';
			$company             = '';
			$email               = isset( $user->user_email ) ? (string) $user->user_email : '';
			$phone               = '';
			$address_1           = '';
			$address_2           = '';
			$city                = '';
			$state               = '';
			$postcode            = '';
			$country             = '';
			$shipping_first_name = '';
			$shipping_last_name  = '';
			$shipping_company    = '';
			$shipping_address_1  = '';
			$shipping_address_2  = '';
			$shipping_city       = '';
			$shipping_state      = '';
			$shipping_postcode   = '';
			$shipping_country    = '';

			if ( class_exists( 'WC_Customer' ) ) {
				$customer   = new WC_Customer( $user_id );
				$first_name = (string) $customer->get_billing_first_name();
				$last_name  = (string) $customer->get_billing_last_name();
				$company    = (string) $customer->get_billing_company();
				$cust_email = (string) $customer->get_billing_email();
				if ( '' !== $cust_email ) {
					$email = $cust_email;
				}
				$phone               = (string) $customer->get_billing_phone();
				$address_1           = (string) $customer->get_billing_address_1();
				$address_2           = (string) $customer->get_billing_address_2();
				$city                = (string) $customer->get_billing_city();
				$state               = (string) $customer->get_billing_state();
				$postcode            = (string) $customer->get_billing_postcode();
				$country             = (string) $customer->get_billing_country();
				$shipping_first_name = (string) $customer->get_shipping_first_name();
				$shipping_last_name  = (string) $customer->get_shipping_last_name();
				$shipping_company    = (string) $customer->get_shipping_company();
				$shipping_address_1  = (string) $customer->get_shipping_address_1();
				$shipping_address_2  = (string) $customer->get_shipping_address_2();
				$shipping_city       = (string) $customer->get_shipping_city();
				$shipping_state      = (string) $customer->get_shipping_state();
				$shipping_postcode   = (string) $customer->get_shipping_postcode();
				$shipping_country    = (string) $customer->get_shipping_country();
			}

			$name = trim( $first_name . ' ' . $last_name );
			if ( '' === $name && isset( $user->display_name ) ) {
				$name = (string) $user->display_name;
			}

			$found[] = array(
				'id'       => $user_id,
				'name'     => $name,
				'email'    => $email,
				'phone'    => $phone,
				'billing'  => array(
					'firstName' => $first_name,
					'lastName'  => $last_name,
					'company'   => $company,
					'email'     => $email,
					'phone'     => $phone,
					'address1'  => $address_1,
					'address2'  => $address_2,
					'city'      => $city,
					'state'     => $state,
					'postcode'  => $postcode,
					'country'   => $country,
				),
				'shipping' => array(
					'firstName' => $shipping_first_name,
					'lastName'  => $shipping_last_name,
					'company'   => $shipping_company,
					'address1'  => $shipping_address_1,
					'address2'  => $shipping_address_2,
					'city'      => $shipping_city,
					'state'     => $shipping_state,
					'postcode'  => $shipping_postcode,
					'country'   => $shipping_country,
				),
			);

			if ( count( $found ) >= self::SEARCH_LIMIT ) {
				break;
			}
		}

		return self::respond( array( 'customers' => $found ), 200 );
	}

	/**
	 * Serialises a WooCommerce order into the OrderDeskState contract.
	 *
	 * @param WC_Order $order The order.
	 * @return array
	 */
	public static function serialize_order( WC_Order $order ) {
		$status             = (string) $order->get_status();
		$can_edit           = IOEFW_Orders::can_edit( $order );
		$inclusive          = IOEFW_Orders::amounts_include_tax( $order );
		$state              = IOEFW_Orders::get_state( $order );
		$payable            = 'pending' === $status && (bool) $order->needs_payment();
		$editable           = true === $can_edit && 'pending' === $status;
		$is_paid            = ( is_callable( array( $order, 'is_paid' ) ) && $order->is_paid() )
			|| ( is_callable( array( $order, 'get_date_paid' ) ) && $order->get_date_paid() );
		$has_transaction_id = is_callable( array( $order, 'get_transaction_id' ) ) && '' !== trim( (string) $order->get_transaction_id() );
		$can_discard        = IOEFWP_Sales_Desk::CREATED_VIA === (string) $order->get_created_via()
			&& $editable
			&& ! $is_paid
			&& ! $has_transaction_id;
		$decimals           = wc_get_price_decimals();

		if ( is_wp_error( $can_edit ) ) {
			$locked_reason = $can_edit->get_error_message();
		} elseif ( 'pending' !== $status ) {
			$status_label = function_exists( 'wc_get_order_status_name' ) ? wc_get_order_status_name( $status ) : $status;
			/* translators: %s: order status label. */
			$locked_reason = sprintf( __( 'This order is currently %s. Only Pending payment orders can be edited or shared from the Order Builder.', 'inline-order-editor-pro' ), $status_label );
		} else {
			$locked_reason = '';
		}

		$customer_id = (int) $order->get_customer_id();
		$customer    = array(
			'customerId'   => $customer_id,
			'linkCustomer' => $customer_id > 0,
			'firstName'    => (string) $order->get_billing_first_name(),
			'lastName'     => (string) $order->get_billing_last_name(),
			'company'      => (string) $order->get_billing_company(),
			'email'        => (string) $order->get_billing_email(),
			'phone'        => (string) $order->get_billing_phone(),
			'address1'     => (string) $order->get_billing_address_1(),
			'address2'     => (string) $order->get_billing_address_2(),
			'city'         => (string) $order->get_billing_city(),
			'state'        => (string) $order->get_billing_state(),
			'postcode'     => (string) $order->get_billing_postcode(),
			'country'      => (string) $order->get_billing_country(),
		);

		$shipping = array(
			'firstName' => (string) $order->get_shipping_first_name(),
			'lastName'  => (string) $order->get_shipping_last_name(),
			'company'   => (string) $order->get_shipping_company(),
			'address1'  => (string) $order->get_shipping_address_1(),
			'address2'  => (string) $order->get_shipping_address_2(),
			'city'      => (string) $order->get_shipping_city(),
			'state'     => (string) $order->get_shipping_state(),
			'postcode'  => (string) $order->get_shipping_postcode(),
			'country'   => (string) $order->get_shipping_country(),
		);

		$shipping_empty   = true;
		$shipping_matches = true;
		foreach ( $shipping as $key => $value ) {
			if ( '' !== $value ) {
				$shipping_empty = false;
			}
			if ( $value !== $customer[ $key ] ) {
				$shipping_matches = false;
			}
		}

		$items = array();
		foreach ( (array) ( $state['items'] ?? array() ) as $item_id => $row ) {
			$item      = $order->get_item( $item_id, false );
			$price_num = 0.0;
			$total_num = 0.0;

			if ( $item ) {
				$total_num = (float) $item->get_total() + ( $inclusive ? (float) $item->get_total_tax() : 0.0 );
				if ( 'line_item' === $row['type'] ) {
					$qty       = (float) $item->get_quantity();
					$subtotal  = (float) $item->get_subtotal() + ( $inclusive ? (float) $item->get_subtotal_tax() : 0.0 );
					$price_num = $qty > 0 ? $subtotal / $qty : 0.0;
				} else {
					$price_num = $total_num;
				}
			}

			$items[] = array(
				'id'             => (int) $item_id,
				'type'           => (string) $row['type'],
				'name'           => (string) $row['name'],
				'quantity'       => (string) $row['quantity'],
				'price'          => (string) $row['price'],
				'total'          => (string) $row['total'],
				'formattedPrice' => IOEFW_Orders::plain_price( $price_num, $order ),
				'formattedTotal' => IOEFW_Orders::plain_price( $total_num, $order ),
				'fields'         => array_values( (array) $row['fields'] ),
			);
		}

		$subtotal   = IOEFWP_Discount::items_subtotal( $order, $inclusive );
		$discount   = (float) $order->get_discount_total() + ( $inclusive ? (float) $order->get_discount_tax() : 0.0 );
		$fees_total = 0.0;

		foreach ( $order->get_items( 'fee' ) as $fee ) {
			$fee_total = (float) $fee->get_total() + ( $inclusive ? (float) $fee->get_total_tax() : 0.0 );
			if ( $fee_total < 0 ) {
				$discount += abs( $fee_total );
			} elseif ( $fee_total > 0 ) {
				$fees_total += $fee_total;
			}
		}

		$shipping_total = (float) $order->get_shipping_total() + ( $inclusive ? (float) $order->get_shipping_tax() : 0.0 );
		$tax_total      = (float) $order->get_total_tax();
		$total          = (float) $order->get_total();

		$invoicing_url = '';
		if ( current_user_can( 'manage_woocommerce' )
			&& class_exists( 'Alkamy_Admin', false )
			&& class_exists( 'Alkamy_Local_Pdf', false )
			&& Alkamy_Local_Pdf::available() ) {
			$invoicing_url = esc_url_raw(
				add_query_arg(
					array(
						'page'     => 'alkamy-invoicing',
						'order_id' => $order->get_id(),
					),
					admin_url( 'admin.php' )
				)
			);
		}

		return array(
			'id'                    => (int) $order->get_id(),
			'number'                => (string) $order->get_order_number(),
			'status'                => $status,
			'payable'               => $payable,
			'editable'              => $editable,
			'canDiscard'            => $can_discard,
			'lockedReason'          => $locked_reason,
			'createdVia'            => (string) $order->get_created_via(),
			'hash'                  => IOEFW_Orders::items_hash( $order ),
			'customer'              => $customer,
			'shipping'              => $shipping,
			'shippingSameAsBilling' => $shipping_empty || $shipping_matches,
			'items'                 => $items,
			'totals'                => array(
				'subtotal'               => round( $subtotal, $decimals ),
				'discountTotal'          => round( $discount, $decimals ),
				'feesTotal'              => round( $fees_total, $decimals ),
				'shippingTotal'          => round( $shipping_total, $decimals ),
				'taxTotal'               => round( $tax_total, $decimals ),
				'total'                  => round( $total, $decimals ),
				'currency'               => (string) $order->get_currency(),
				'formattedSubtotal'      => IOEFW_Orders::plain_price( $subtotal, $order ),
				'formattedDiscountTotal' => IOEFW_Orders::plain_price( $discount, $order ),
				'formattedFeesTotal'     => IOEFW_Orders::plain_price( $fees_total, $order ),
				'formattedShippingTotal' => IOEFW_Orders::plain_price( $shipping_total, $order ),
				'formattedTaxTotal'      => IOEFW_Orders::plain_price( $tax_total, $order ),
				'formattedTotal'         => IOEFW_Orders::plain_price( $total, $order ),
			),
			'terms'                 => (string) IOEFW_Terms::get( $order ),
			'payUrl'                => $payable ? (string) $order->get_checkout_payment_url() : '',
			'adminEditUrl'          => (string) $order->get_edit_order_url(),
			'invoicingUrl'          => $invoicing_url,
		);
	}

	/**
	 * Builds tax calculation address arguments matching WooCommerce's tax-based-on setting.
	 *
	 * @param WC_Order $order The order.
	 * @return array
	 */
	private static function tax_args_for_order( WC_Order $order ) {
		$based_on = (string) get_option( 'woocommerce_tax_based_on', 'shipping' );

		if ( 'base' === $based_on ) {
			return array();
		}

		$use_shipping = 'shipping' === $based_on && '' !== (string) $order->get_shipping_country();

		if ( $use_shipping ) {
			return array(
				'country'  => wc_strtoupper( (string) $order->get_shipping_country() ),
				'state'    => wc_strtoupper( (string) $order->get_shipping_state() ),
				'postcode' => wc_strtoupper( (string) $order->get_shipping_postcode() ),
				'city'     => wc_strtoupper( (string) $order->get_shipping_city() ),
			);
		}

		if ( '' !== (string) $order->get_billing_country() ) {
			return array(
				'country'  => wc_strtoupper( (string) $order->get_billing_country() ),
				'state'    => wc_strtoupper( (string) $order->get_billing_state() ),
				'postcode' => wc_strtoupper( (string) $order->get_billing_postcode() ),
				'city'     => wc_strtoupper( (string) $order->get_billing_city() ),
			);
		}

		return array();
	}

	/**
	 * Verifies per-order edit capability and loads the order.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return WC_Order|WP_REST_Response
	 */
	private static function resolve_order( $request ) {
		$order_id = absint( $request->get_param( 'id' ) );

		if ( $order_id <= 0 ) {
			return self::error_response(
				'ioefw_no_order',
				__( 'This order could not be found.', 'inline-order-editor-pro' ),
				404
			);
		}

		if ( ! current_user_can( 'edit_shop_order', $order_id ) ) {
			return self::error_response(
				'ioefw_forbidden',
				__( 'You are not allowed to access this order.', 'inline-order-editor-pro' ),
				403
			);
		}

		$order = wc_get_order( $order_id );
		if ( ! $order instanceof WC_Order ) {
			return self::error_response(
				'ioefw_no_order',
				__( 'This order could not be found.', 'inline-order-editor-pro' ),
				404
			);
		}

		return $order;
	}

	/**
	 * Resolves an order and enforces pending status, IOEFW_Orders::can_edit(), and optional hash lock.
	 *
	 * @param WP_REST_Request $request      REST request.
	 * @param bool            $require_hash Whether to enforce items_hash optimistic locking.
	 * @return WC_Order|WP_REST_Response
	 */
	private static function editable_order( $request, $require_hash ) {
		$order = self::resolve_order( $request );
		if ( $order instanceof WP_REST_Response ) {
			return $order;
		}

		$can_edit = IOEFW_Orders::can_edit( $order );
		if ( is_wp_error( $can_edit ) ) {
			return self::error_response(
				$can_edit->get_error_code(),
				$can_edit->get_error_message(),
				400,
				array( 'order' => self::serialize_order( $order ) )
			);
		}

		if ( 'pending' !== $order->get_status() ) {
			return self::error_response(
				'ioefw_locked',
				__( 'Only Pending payment orders can be edited in the Order Builder.', 'inline-order-editor-pro' ),
				400,
				array( 'order' => self::serialize_order( $order ) )
			);
		}

		if ( $require_hash ) {
			$data = self::request_data( $request );
			$hash = '';

			if ( array_key_exists( 'hash', $data ) && is_string( $data['hash'] ) ) {
				$hash = $data['hash'];
			} elseif ( method_exists( $request, 'get_param' ) ) {
				$param_hash = $request->get_param( 'hash' );
				if ( is_string( $param_hash ) ) {
					$hash = $param_hash;
				}
			}

			if ( ! hash_equals( IOEFW_Orders::items_hash( $order ), $hash ) ) {
				return self::error_response(
					'ioefw_stale',
					__( 'This order was changed somewhere else, so nothing was saved. The lines below are now up to date. Please make your change again.', 'inline-order-editor-pro' ),
					409,
					array( 'order' => self::serialize_order( $order ) )
				);
			}
		}

		return $order;
	}

	/**
	 * Re-reads an order after persistence, falling back to the in-memory instance if unavailable.
	 *
	 * @param WC_Order $order The order.
	 * @return WC_Order
	 */
	private static function reload_order( WC_Order $order ) {
		$fresh = wc_get_order( $order->get_id() );
		return $fresh instanceof WC_Order ? $fresh : $order;
	}

	/**
	 * Reads JSON body params first, falling back to request params.
	 *
	 * @param WP_REST_Request $request REST request.
	 * @return array
	 */
	private static function request_data( $request ) {
		if ( method_exists( $request, 'get_json_params' ) ) {
			$json = $request->get_json_params();
			if ( is_array( $json ) && $json ) {
				return $json;
			}
		}
		if ( method_exists( $request, 'get_params' ) ) {
			$params = $request->get_params();
			if ( is_array( $params ) ) {
				return $params;
			}
		}
		return array();
	}

	/**
	 * Strictly parses a boolean flag from JSON/query payloads without PHP's (bool) "false" trap.
	 *
	 * @param mixed $value Raw input value.
	 * @return bool|null Boolean when valid, null otherwise.
	 */
	private static function parse_strict_bool( $value ) {
		if ( is_bool( $value ) ) {
			return $value;
		}
		if ( 1 === $value || 0 === $value ) {
			return 1 === $value;
		}
		if ( is_string( $value ) ) {
			$lower = strtolower( trim( $value ) );
			if ( 'true' === $lower || '1' === $lower ) {
				return true;
			}
			if ( 'false' === $lower || '0' === $lower ) {
				return false;
			}
		}
		return null;
	}

	/**
	 * Extracts and sanitises a scalar text field from an array.
	 *
	 * @param array  $source Input array.
	 * @param string $key    Field key.
	 * @return string
	 */
	private static function clean_text_field( array $source, $key ) {
		return isset( $source[ $key ] ) && is_scalar( $source[ $key ] )
			? sanitize_text_field( (string) $source[ $key ] )
			: '';
	}

	/**
	 * Builds a WP_REST_Response with Cache-Control: no-store attached.
	 *
	 * @param mixed $data   Response payload.
	 * @param int   $status HTTP status code.
	 * @return WP_REST_Response
	 */
	private static function respond( $data, $status = 200 ) {
		$response = new WP_REST_Response( $data, (int) $status );
		$response->header( 'Cache-Control', 'no-store' );
		return $response;
	}

	/**
	 * Builds an error WP_REST_Response with Cache-Control: no-store attached.
	 *
	 * @param string $code    Machine error code.
	 * @param string $message Human-readable error message.
	 * @param int    $status  HTTP status code.
	 * @param array  $extra   Optional extra keys (e.g. fresh 'order' state on 409).
	 * @return WP_REST_Response
	 */
	private static function error_response( $code, $message, $status = 400, array $extra = array() ) {
		$payload = array_merge(
			array(
				'code'    => (string) $code,
				'message' => (string) $message,
			),
			$extra
		);
		return self::respond( $payload, $status );
	}
}
