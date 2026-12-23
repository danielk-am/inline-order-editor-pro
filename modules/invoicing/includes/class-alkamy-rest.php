<?php
/** Namespaced REST endpoints for the Alkamy Invoicing WPDS workspace. */
defined( 'ABSPATH' ) || exit;

final class Alkamy_Rest {
	const NAMESPACE = 'alkamy-invoicing/v1';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
		add_filter( 'rest_post_dispatch', array( __CLASS__, 'attach_no_store_header' ), 10, 3 );
	}

	public static function can_manage() {
		return current_user_can( 'manage_woocommerce' );
	}

	public static function can_manage_order( $request ) {
		if ( ! self::can_manage() ) {
			return false;
		}
		$order_id = self::request_order_id( $request );
		return $order_id > 0 && current_user_can( 'edit_shop_order', $order_id );
	}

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

	public static function register_routes() {
		register_rest_route(
			self::NAMESPACE,
			'/layouts/assign',
			array(
				'methods'             => 'POST',
				'callback'            => array( __CLASS__, 'assign_layout' ),
				'permission_callback' => array( __CLASS__, 'can_manage' ),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/branding',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_branding' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save_branding' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/delivery',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_delivery' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save_delivery' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/presets',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_presets' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save_presets' ),
					'permission_callback' => array( __CLASS__, 'can_manage' ),
				),
			)
		);

		register_rest_route(
			self::NAMESPACE,
			'/orders/(?P<id>\d+)/documents',
			array(
				array(
					'methods'             => 'GET',
					'callback'            => array( __CLASS__, 'get_order_documents' ),
					'permission_callback' => array( __CLASS__, 'can_manage_order' ),
				),
				array(
					'methods'             => 'POST',
					'callback'            => array( __CLASS__, 'save_order_documents' ),
					'permission_callback' => array( __CLASS__, 'can_manage_order' ),
				),
			)
		);
	}

	public static function assign_layout( $request ) {
		$data = self::request_data( $request );
		$type = $data['documentType'] ?? '';
		if ( ! is_string( $type ) || ! in_array( $type, Alkamy_Documents::TYPES, true ) ) {
			return new WP_Error(
				'alkamy_invalid_document_type',
				__( 'Choose a valid document type.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		if ( ! array_key_exists( 'layoutId', $data ) ) {
			return new WP_Error(
				'alkamy_invalid_layout',
				__( 'Choose a valid PDF layout.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		$layout_id = self::parse_non_negative_int( $data['layoutId'] );
		if ( null === $layout_id ) {
			return new WP_Error(
				'alkamy_invalid_layout',
				__( 'Choose a valid PDF layout.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		if ( $layout_id > 0 ) {
			$post = get_post( $layout_id );
			if ( ! $post || 'alkamy_pdf_layout' !== $post->post_type ) {
				return new WP_Error(
					'alkamy_invalid_layout',
					__( 'Choose a valid PDF layout.', 'inline-order-editor-pro' ),
					array( 'status' => 400 )
				);
			}
			if ( ! current_user_can( 'edit_post', $layout_id ) ) {
				return new WP_Error(
					'alkamy_layout_forbidden',
					__( 'You do not have permission to use this PDF layout.', 'inline-order-editor-pro' ),
					array( 'status' => 403 )
				);
			}
			if ( 'publish' !== $post->post_status ) {
				return new WP_Error(
					'alkamy_layout_not_published',
					__( 'Choose a published PDF layout you can edit.', 'inline-order-editor-pro' ),
					array( 'status' => 400 )
				);
			}
			$missing = Alkamy_Layout::validation_errors( $type, Alkamy_Layout::preset( $type, $layout_id ) );
			if ( $missing ) {
				return new WP_Error(
					'alkamy_layout_incomplete',
					sprintf(
						/* translators: 1: document type label, 2: comma-separated list of missing layout areas. */
						__( 'This layout is missing required order areas for %1$s: %2$s.', 'inline-order-editor-pro' ),
						str_replace( '_', ' ', $type ),
						implode( ', ', $missing )
					),
					array(
						'status'  => 400,
						'missing' => array_values( $missing ),
					)
				);
			}
		}

		$map          = get_option( 'alkamy_layout_templates', array() );
		$map          = is_array( $map ) ? $map : array();
		$map[ $type ] = $layout_id;
		update_option( 'alkamy_layout_templates', $map, false );

		return rest_ensure_response( Alkamy_Admin::document_type_row( $type ) );
	}

	public static function get_branding() {
		return rest_ensure_response( self::branding_payload() );
	}

	public static function save_branding( $request ) {
		$data            = self::request_data( $request );
		$update_identity = array_key_exists( 'identity', $data );
		$update_brand    = array_key_exists( 'brand', $data );

		if ( $update_identity && ! is_array( $data['identity'] ) ) {
			return new WP_Error(
				'alkamy_invalid_identity',
				__( 'Invalid company identity details.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}
		if ( $update_brand && ! is_array( $data['brand'] ) ) {
			return new WP_Error(
				'alkamy_invalid_brand',
				__( 'Invalid document branding settings.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		$brand = null;
		if ( $update_brand ) {
			$raw_brand = $data['brand'];
			if ( array_key_exists( 'logo_id', $raw_brand ) && null !== $raw_brand['logo_id'] && '' !== $raw_brand['logo_id'] ) {
				$logo_id = self::parse_non_negative_int( $raw_brand['logo_id'] );
				if ( null === $logo_id ) {
					return new WP_Error(
						'alkamy_invalid_logo',
						__( 'Choose a PNG or JPEG logo within the displayed limits.', 'inline-order-editor-pro' ),
						array( 'status' => 400 )
					);
				}
				$raw_brand['logo_id'] = $logo_id;
			}
			foreach ( array( 'phone', 'email', 'website', 'prepared_by', 'footer', 'paper', 'density', 'footer_type' ) as $key ) {
				if ( array_key_exists( $key, $raw_brand ) && ! is_scalar( $raw_brand[ $key ] ) ) {
					$raw_brand[ $key ] = '';
				}
			}
			$brand = Alkamy_Layout::clean_brand( $raw_brand );

			// Validate logo before persisting either option so invalid logos never partially overwrite saved data.
			if ( $brand['logo_id'] > 0 && '' === (string) Alkamy_Layout::raster( $brand['logo_id'] ) ) {
				return new WP_Error(
					'alkamy_invalid_logo',
					__( 'Choose a PNG or JPEG logo within the displayed limits.', 'inline-order-editor-pro' ),
					array( 'status' => 400 )
				);
			}
		}

		if ( $update_identity ) {
			$raw_identity = $data['identity'];
			$identity     = Alkamy_Layout::identity();
			$is_sg        = class_exists( 'Alkamy_Workspace', false ) && Alkamy_Workspace::singapore_store();
			foreach ( array( 'name', 'address', 'uen', 'gst', 'peppolId' ) as $key ) {
				if ( ! array_key_exists( $key, $raw_identity ) ) {
					continue;
				}
				if ( in_array( $key, array( 'uen', 'peppolId' ), true ) && ! $is_sg ) {
					continue;
				}
				$value            = is_scalar( $raw_identity[ $key ] ) ? (string) $raw_identity[ $key ] : '';
				$identity[ $key ] = 'address' === $key ? sanitize_textarea_field( $value ) : sanitize_text_field( $value );
			}
			update_option( 'alkamy_identity', $identity, false );
		}

		if ( $update_brand ) {
			update_option( 'alkamy_document_brand', $brand, false );
		}

		return rest_ensure_response( self::branding_payload() );
	}

	public static function get_delivery() {
		return rest_ensure_response( self::delivery_payload() );
	}

	public static function save_delivery( $request ) {
		$data = self::request_data( $request );
		try {
			$clean = Alkamy_Invoice_Settings::clean( $data );
		} catch ( InvalidArgumentException $error ) {
			return new WP_Error(
				'alkamy_invalid_delivery',
				$error->getMessage(),
				array( 'status' => 400 )
			);
		}
		update_option( 'alkamy_invoice_delivery', $clean, false );

		return rest_ensure_response( self::delivery_payload() );
	}

	public static function get_presets() {
		$presets = Alkamy_Documents::clean_sections( get_option( 'alkamy_presets', array() ) );
		return rest_ensure_response(
			array(
				'presets'     => $presets,
				'presetCount' => count( $presets ),
			)
		);
	}

	public static function save_presets( $request ) {
		$data = self::request_data( $request );
		if ( ! array_key_exists( 'presets', $data ) || ! is_array( $data['presets'] ) ) {
			return new WP_Error(
				'alkamy_invalid_presets',
				__( 'Presets must be sent as a list.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		$rows = $data['presets'];
		if ( $rows && array_keys( $rows ) !== range( 0, count( $rows ) - 1 ) ) {
			return new WP_Error(
				'alkamy_invalid_presets',
				__( 'Presets must be sent as a list.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}
		if ( count( $rows ) > 31 ) {
			return new WP_Error(
				'alkamy_too_many_presets',
				__( 'You can save up to 31 presets.', 'inline-order-editor-pro' ),
				array( 'status' => 400 )
			);
		}

		foreach ( $rows as $row ) {
			if ( ! is_array( $row ) ) {
				return new WP_Error(
					'alkamy_invalid_preset',
					__( 'Each preset must be an object.', 'inline-order-editor-pro' ),
					array( 'status' => 400 )
				);
			}
			$heading = array_key_exists( 'heading', $row ) && is_scalar( $row['heading'] ) ? sanitize_text_field( (string) $row['heading'] ) : '';
			$body    = array_key_exists( 'body', $row ) && is_scalar( $row['body'] ) ? sanitize_textarea_field( (string) $row['body'] ) : '';
			if ( '' === trim( $heading ) && '' === trim( $body ) ) {
				return new WP_Error(
					'alkamy_empty_preset',
					__( 'Each preset needs a heading or content.', 'inline-order-editor-pro' ),
					array( 'status' => 400 )
				);
			}
		}

		$clean = Alkamy_Documents::clean_sections( $rows );
		update_option( 'alkamy_presets', $clean, false );

		return rest_ensure_response(
			array(
				'presets'     => $clean,
				'presetCount' => count( $clean ),
			)
		);
	}

	public static function get_order_documents( $request ) {
		$order = self::find_order( self::request_order_id( $request ) );
		if ( is_wp_error( $order ) ) {
			return $order;
		}
		return rest_ensure_response( self::documents_payload( $order ) );
	}

	public static function save_order_documents( $request ) {
		$order_id = self::request_order_id( $request );
		$order    = self::find_order( $order_id );
		if ( is_wp_error( $order ) ) {
			return $order;
		}

		$data = self::request_data( $request );

		// Validate document numbers first so any invalid/locked/duplicate number aborts without mutating the order.
		if ( array_key_exists( 'numbers', $data ) ) {
			try {
				Alkamy_Document_Numbers::apply( $order, $data['numbers'] );
			} catch ( InvalidArgumentException $error ) {
				return new WP_Error(
					'alkamy_invalid_document_number',
					$error->getMessage(),
					array( 'status' => 400 )
				);
			}
		}

		if ( isset( $data['buyerIdentifiers'] ) && is_array( $data['buyerIdentifiers'] ) ) {
			foreach ( array( 'uen', 'peppol' ) as $key ) {
				if ( array_key_exists( $key, $data['buyerIdentifiers'] ) ) {
					$raw = is_scalar( $data['buyerIdentifiers'][ $key ] ) ? (string) $data['buyerIdentifiers'][ $key ] : '';
					$order->update_meta_data( '_alkamy_buyer_' . $key, sanitize_text_field( $raw ) );
				}
			}
		}

		if ( isset( $data['customFields'] ) && is_array( $data['customFields'] ) ) {
			$order->update_meta_data( '_alkamy_custom_fields', Alkamy_Order_Enhancements::clean_fields( $data['customFields'] ) );
		}

		if ( isset( $data['sections'] ) && is_array( $data['sections'] ) ) {
			Alkamy_Documents::save_sections( $order, $data['sections'] );
		}

		$order->save();

		try {
			Alkamy_Document_Numbers::auto_assign( $order );
		} catch ( RuntimeException $error ) {
			return new WP_Error(
				'alkamy_number_assign_busy',
				$error->getMessage(),
				array( 'status' => 409 )
			);
		}

		$reloaded = function_exists( 'wc_get_order' ) ? wc_get_order( $order_id ) : $order;
		if ( ! $reloaded ) {
			$reloaded = $order;
		}

		return rest_ensure_response( self::documents_payload( $reloaded ) );
	}

	/**
	 * Builds the canonical OrderDocumentsPayload shared by REST responses and server boot hydration.
	 *
	 * @param WC_Order $order Order instance.
	 * @return array
	 */
	public static function documents_payload( $order ) {
		$order_id     = (int) $order->get_id();
		$status       = (string) $order->get_status();
		$status_label = function_exists( 'wc_get_order_status_name' ) ? (string) wc_get_order_status_name( $status ) : $status;
		$is_sg        = class_exists( 'Alkamy_Workspace', false ) && Alkamy_Workspace::singapore_store();

		$issued       = class_exists( 'Alkamy_Invoice_Delivery', false ) ? Alkamy_Invoice_Delivery::get_issued( $order_id ) : null;
		$reserved     = get_option( 'alkamy_invoice_reservation_' . $order_id, '' );
		$has_reserved = is_string( $reserved ) && '' !== $reserved;
		$locked       = (bool) $issued || $has_reserved;
		$lock_reason  = '';
		if ( $issued ) {
			$lock_reason = __( 'An issued invoice number cannot be changed or cleared.', 'inline-order-editor-pro' );
		} elseif ( $has_reserved ) {
			$lock_reason = __( 'This invoice number has already been reserved and cannot be changed.', 'inline-order-editor-pro' );
		}

		$raw_error      = $order->get_meta( '_alkamy_invoice_delivery_error' );
		$delivery_error = $raw_error ? __( 'The last invoice attachment failed. Review WooCommerce logs for alkamy-invoice-delivery, correct the invoice issue and resend the customer email.', 'inline-order-editor-pro' ) : '';

		$uen    = $order->get_meta( '_alkamy_buyer_uen' );
		$peppol = $order->get_meta( '_alkamy_buyer_peppol' );

		$sections = array();
		foreach ( Alkamy_Documents::editor_sections( $order ) as $row ) {
			if ( ! is_array( $row ) ) {
				continue;
			}
			$sections[] = array(
				'kind'      => 'order_terms' === ( $row['kind'] ?? '' ) ? 'order_terms' : 'text',
				'position'  => is_string( $row['position'] ?? null ) ? $row['position'] : 'footer',
				'heading'   => is_scalar( $row['heading'] ?? null ) ? (string) $row['heading'] : '',
				'body'      => is_scalar( $row['body'] ?? null ) ? (string) $row['body'] : '',
				'documents' => isset( $row['documents'] ) && is_array( $row['documents'] ) ? array_values( $row['documents'] ) : array(),
			);
		}

		$available_layouts = array(
			array(
				'id'    => 0,
				'title' => __( 'Default for this document', 'inline-order-editor-pro' ),
			),
		);
		if ( function_exists( 'get_posts' ) ) {
			$layout_posts = get_posts(
				array(
					'post_type'   => 'alkamy_pdf_layout',
					'post_status' => 'publish',
					'numberposts' => 100,
					'orderby'     => 'title',
					'order'       => 'ASC',
				)
			);
			if ( is_array( $layout_posts ) ) {
				foreach ( $layout_posts as $layout_post ) {
					if ( ! is_object( $layout_post ) || ! isset( $layout_post->ID ) ) {
						continue;
					}
					if ( isset( $layout_post->post_type ) && 'alkamy_pdf_layout' !== $layout_post->post_type ) {
						continue;
					}
					if ( isset( $layout_post->post_status ) && 'publish' !== $layout_post->post_status ) {
						continue;
					}
					if ( ! current_user_can( 'edit_post', $layout_post->ID ) ) {
						continue;
					}
					$available_layouts[] = array(
						'id'    => (int) $layout_post->ID,
						'title' => (string) ( $layout_post->post_title ?? '' ),
					);
				}
			}
		}

		$brand         = class_exists( 'Alkamy_Layout', false ) ? Alkamy_Layout::brand() : get_option( 'alkamy_document_brand', array() );
		$default_paper = 'letter' === ( $brand['paper'] ?? '' ) ? 'letter' : 'a4';

		$refunds = array();
		if ( method_exists( $order, 'get_refunds' ) ) {
			foreach ( (array) $order->get_refunds() as $refund ) {
				if ( ! is_object( $refund ) || ! method_exists( $refund, 'get_id' ) ) {
					continue;
				}
				$refund_id     = (int) $refund->get_id();
				$refund_amount = method_exists( $refund, 'get_amount' ) ? $refund->get_amount() : 0;
				if ( class_exists( 'IOEFW_Orders', false ) && method_exists( 'IOEFW_Orders', 'plain_price' ) ) {
					$amount_label = IOEFW_Orders::plain_price( $refund_amount, $order );
				} elseif ( function_exists( 'wc_price' ) ) {
					$currency     = method_exists( $order, 'get_currency' ) ? $order->get_currency() : '';
					$amount_label = html_entity_decode( wp_strip_all_tags( wc_price( $refund_amount, array( 'currency' => $currency ) ) ), ENT_QUOTES, 'UTF-8' );
				} else {
					$currency     = method_exists( $order, 'get_currency' ) ? $order->get_currency() : '';
					$amount_label = trim( $currency . ' ' . number_format( (float) $refund_amount, 2, '.', '' ) );
				}
				$refunds[] = array(
					'id'     => $refund_id,
					/* translators: %s: Existing WooCommerce refund ID. */
					'label'  => sprintf( __( 'Credit note for refund #%s', 'inline-order-editor-pro' ), $refund_id ),
					'amount' => (string) $amount_label,
				);
			}
		}

		$issued_records = array();
		foreach ( Alkamy_Documents::records( $order ) as $doc ) {
			if ( ! is_array( $doc ) || empty( $doc['id'] ) ) {
				continue;
			}
			$doc_type         = (string) ( $doc['snapshot']['type'] ?? '' );
			$doc_status       = (string) ( $doc['status'] ?? '' );
			$issued_records[] = array(
				'id'           => (string) $doc['id'],
				'number'       => (string) ( $doc['number'] ?? __( 'Issuing document', 'inline-order-editor-pro' ) ),
				'type'         => $doc_type,
				'status'       => $doc_status,
				'created'      => (string) ( $doc['created'] ?? '' ),
				'paymentUrl'   => ! empty( $doc['paymentUrl'] ) ? ( function_exists( 'esc_url_raw' ) ? esc_url_raw( (string) $doc['paymentUrl'], array( 'http', 'https' ) ) : (string) $doc['paymentUrl'] ) : '',
				'refundStatus' => (string) ( $doc['refundStatus'] ?? '' ),
				'canSync'      => ! empty( $doc['stripeId'] ),
				'canCredit'    => 'invoice' === $doc_type && empty( $doc['creditId'] ) && in_array( $doc_status, array( 'open', 'paid' ), true ),
			);
		}

		return array(
			'orderId'                 => $order_id,
			'orderNumber'             => (string) $order->get_order_number(),
			'orderStatus'             => $status,
			'orderStatusLabel'        => $status_label,
			'isSingaporeStore'        => $is_sg,
			'numbers'                 => Alkamy_Document_Numbers::read( $order ),
			'invoiceNumberLocked'     => $locked,
			'invoiceNumberLockReason' => $lock_reason,
			'archivedInvoice'         => array(
				'issued' => (bool) $issued,
				'number' => $issued ? (string) ( $issued['number'] ?? '' ) : '',
			),
			'deliveryError'           => $delivery_error,
			'buyerIdentifiers'        => array(
				'uen'    => is_scalar( $uen ) ? (string) $uen : '',
				'peppol' => is_scalar( $peppol ) ? (string) $peppol : '',
			),
			'customFields'            => Alkamy_Order_Enhancements::clean_fields( $order->get_meta( '_alkamy_custom_fields' ) ),
			'sections'                => $sections,
			'presets'                 => Alkamy_Documents::clean_sections( get_option( 'alkamy_presets', array() ) ),
			'availableLayouts'        => $available_layouts,
			'defaultPaper'            => $default_paper,
			'localPdfAvailable'       => class_exists( 'Alkamy_Local_Pdf', false ) && Alkamy_Local_Pdf::available(),
			'serviceConfigured'       => class_exists( 'Alkamy_Service', false ) && Alkamy_Service::configured(),
			'refunds'                 => $refunds,
			'issuedRecords'           => $issued_records,
			'adminPostUrl'            => admin_url( 'admin-post.php' ),
			'actionNonce'             => wp_create_nonce( 'alkamy_action' ),
			'presetsUrl'              => Alkamy_Admin::url( 0, 'presets' ),
			'settingsUrl'             => Alkamy_Admin::url(),
		);
	}

	private static function find_order( $order_id ) {
		$order = $order_id > 0 && function_exists( 'wc_get_order' ) ? wc_get_order( $order_id ) : false;
		if ( ! $order ) {
			return new WP_Error(
				'alkamy_order_not_found',
				__( 'Order not found.', 'inline-order-editor-pro' ),
				array( 'status' => 404 )
			);
		}
		return $order;
	}

	private static function request_order_id( $request ) {
		if ( is_object( $request ) && method_exists( $request, 'get_url_params' ) ) {
			$url_params = $request->get_url_params();
			if ( is_array( $url_params ) && array_key_exists( 'id', $url_params ) ) {
				return absint( $url_params['id'] );
			}
		}
		if ( is_object( $request ) && method_exists( $request, 'get_param' ) ) {
			return absint( $request->get_param( 'id' ) );
		}
		if ( is_array( $request ) && isset( $request['id'] ) ) {
			return absint( $request['id'] );
		}
		return 0;
	}

	private static function branding_payload() {
		$brand      = Alkamy_Layout::brand();
		$logo_id    = absint( $brand['logo_id'] ?? 0 );
		$logo_url   = $logo_id > 0 ? (string) Alkamy_Layout::raster( $logo_id ) : '';
		$logo_title = $logo_id > 0 && function_exists( 'get_the_title' ) ? (string) get_the_title( $logo_id ) : '';

		return array(
			'identity'  => Alkamy_Layout::identity(),
			'brand'     => $brand,
			'logoUrl'   => $logo_url,
			'logoTitle' => $logo_title,
		);
	}

	private static function delivery_payload() {
		$defaults        = Alkamy_Invoice_Settings::defaults();
		$delivery_values = array_merge( $defaults, Alkamy_Invoice_Delivery::settings() );
		$email_ids       = isset( $delivery_values['email_ids'] ) && is_array( $delivery_values['email_ids'] ) ? array_values( $delivery_values['email_ids'] ) : array();
		$wpc             = 'wpc-pdf-invoices-premium/wpc-pdf-invoices.php';
		$wpc_conflict    = in_array( $wpc, (array) get_option( 'active_plugins', array() ), true ) || ( function_exists( 'get_site_option' ) && array_key_exists( $wpc, (array) get_site_option( 'active_sitewide_plugins', array() ) ) );
		$enabled         = ! empty( $delivery_values['enabled'] );

		return array(
			'delivery' => array(
				'enabled'          => $enabled,
				'email_ids'        => $email_ids,
				'numbering_prefix' => (string) ( $delivery_values['numbering_prefix'] ?? '{year}{month}-' ),
				'number_padding'   => (int) ( $delivery_values['number_padding'] ?? 6 ),
				'emailLabels'      => Alkamy_Invoice_Settings::email_labels(),
				'wpCleverConflict' => $wpc_conflict,
			),
			'status'   => array(
				'autoDeliveryEnabled'    => $enabled,
				'autoDeliveryEmailCount' => count( $email_ids ),
			),
		);
	}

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

	private static function parse_non_negative_int( $value ) {
		if ( is_bool( $value ) || is_float( $value ) || ! is_scalar( $value ) ) {
			return null;
		}
		$parsed = filter_var( $value, FILTER_VALIDATE_INT );
		if ( false === $parsed || $parsed < 0 ) {
			return null;
		}
		return (int) $parsed;
	}
}
