<?php
/** Namespaced REST endpoints for the Alkamy Invoicing WPDS workspace. */
defined( 'ABSPATH' ) || exit;

final class Alkamy_Rest {
	const NAMESPACE = 'alkamy-invoicing/v1';

	public static function init() {
		add_action( 'rest_api_init', array( __CLASS__, 'register_routes' ) );
	}

	public static function can_manage() {
		return current_user_can( 'manage_woocommerce' );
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
