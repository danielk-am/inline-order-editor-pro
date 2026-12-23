<?php
/**
 * Order Builder Gutenberg block registration, frontend boot payload, and order-pay terms.
 *
 * @package Inline_Order_Editor_Pro
 */

defined( 'ABSPATH' ) || exit;

/**
 * Coordinates the alkamy/order-builder block and WooCommerce order-pay terms output.
 */
final class IOEFWP_Sales_Desk {

	/**
	 * Block name registered from build/blocks/order-editor-desk.
	 */
	const BLOCK_NAME = 'alkamy/order-builder';

	/**
	 * Marker stored on WooCommerce orders created from the Order Builder.
	 */
	const CREATED_VIA = 'alkamy-order-builder';

	/**
	 * Hooks.
	 */
	public static function init() {
		add_action( 'init', array( __CLASS__, 'register_block' ) );
		add_action( 'template_redirect', array( __CLASS__, 'maybe_send_nocache_headers' ) );
		add_action( 'woocommerce_pay_order_before_submit', array( __CLASS__, 'render_order_pay_terms' ) );
	}

	/**
	 * Sends nocache headers before template output on singular pages containing the block.
	 *
	 * On classic themes header.php flushes output before the_content() runs, so calling
	 * nocache_headers() only inside render.php can be too late.
	 */
	public static function maybe_send_nocache_headers() {
		if ( is_admin() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) || ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) ) {
			return;
		}

		if ( function_exists( 'is_singular' ) && is_singular() && function_exists( 'has_block' ) && has_block( self::BLOCK_NAME ) ) {
			nocache_headers();
		}
	}

	/**
	 * Registers the dynamic block when compiled metadata is present.
	 */
	public static function register_block() {
		$block_dir = dirname( IOEFWP_PLUGIN_FILE ) . '/build/blocks/order-editor-desk';

		if ( ! is_readable( $block_dir . '/block.json' ) || ! function_exists( 'register_block_type' ) ) {
			return;
		}

		register_block_type( $block_dir );
	}

	/**
	 * Builds shared store commerce, locale, tax, and terms context for Order Builder screens.
	 *
	 * @param string $country_code_override Optional explicit E.164 calling code override.
	 * @return array
	 */
	public static function store_context( string $country_code_override = '' ): array {
		$countries       = array();
		$default_country = '';

		if ( function_exists( 'WC' ) && WC() && isset( WC()->countries ) && WC()->countries ) {
			if ( method_exists( WC()->countries, 'get_base_country' ) ) {
				$default_country = strtoupper( trim( (string) WC()->countries->get_base_country() ) );
			}
			if ( method_exists( WC()->countries, 'get_allowed_countries' ) ) {
				$raw_countries = WC()->countries->get_allowed_countries();
				if ( is_array( $raw_countries ) ) {
					$countries = $raw_countries;
				}
			} elseif ( method_exists( WC()->countries, 'get_countries' ) ) {
				$raw_countries = WC()->countries->get_countries();
				if ( is_array( $raw_countries ) ) {
					$countries = $raw_countries;
				}
			}
		}

		$default_country_code = '' !== $country_code_override
			? $country_code_override
			: self::calling_code_for_country( $default_country );

		$tax_enabled = function_exists( 'wc_tax_enabled' ) ? (bool) wc_tax_enabled() : false;
		$tax_classes = array();

		if ( $tax_enabled ) {
			$tax_classes[] = array(
				'slug'  => '',
				'label' => __( 'Standard', 'inline-order-editor-pro' ),
			);
			if ( class_exists( 'WC_Tax' ) && method_exists( 'WC_Tax', 'get_tax_classes' ) ) {
				foreach ( (array) WC_Tax::get_tax_classes() as $class_name ) {
					$label = sanitize_text_field( (string) $class_name );
					$slug  = sanitize_title( $label );
					if ( '' !== $label && '' !== $slug ) {
						$tax_classes[] = array(
							'slug'  => $slug,
							'label' => $label,
						);
					}
				}
			}
		}

		$currency_symbol = function_exists( 'get_woocommerce_currency_symbol' )
			? html_entity_decode( (string) get_woocommerce_currency_symbol(), ENT_QUOTES, 'UTF-8' )
			: '$';

		return array(
			'currencyCode'       => function_exists( 'get_woocommerce_currency' ) ? (string) get_woocommerce_currency() : 'USD',
			'currencySymbol'     => $currency_symbol,
			'priceDecimals'      => function_exists( 'wc_get_price_decimals' ) ? (int) wc_get_price_decimals() : 2,
			'decimalPoint'       => function_exists( 'wc_get_price_decimal_separator' ) ? (string) wc_get_price_decimal_separator() : '.',
			'pricesIncludeTax'   => function_exists( 'wc_prices_include_tax' ) ? (bool) wc_prices_include_tax() : false,
			'taxEnabled'         => $tax_enabled,
			'taxClasses'         => $tax_classes,
			'defaultCountry'     => $default_country,
			'defaultCountryCode' => $default_country_code,
			'countries'          => $countries,
			'defaultTerms'       => class_exists( 'IOEFW_Terms' ) ? (string) IOEFW_Terms::default_terms() : '',
			'savedTerms'         => class_exists( 'IOEFWP_Saved_Terms' ) ? IOEFWP_Saved_Terms::get_all() : array(),
		);
	}

	/**
	 * Builds the sanitised frontend boot payload for authorised staff.
	 *
	 * @param array $attributes Raw block attributes.
	 * @return array
	 */
	public static function boot_payload( array $attributes = array() ): array {
		$block_config = self::sanitize_attributes( $attributes );
		$context      = self::store_context( $block_config['defaultCountryCode'] );

		$invoicing_available = function_exists( 'current_user_can' )
			&& current_user_can( 'manage_woocommerce' )
			&& class_exists( 'Alkamy_Admin', false )
			&& class_exists( 'Alkamy_Local_Pdf', false )
			&& Alkamy_Local_Pdf::available();

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- order_id only selects which order the authenticated staff desk loads via REST.
		$requested_order_id = isset( $_GET['order_id'] ) && is_scalar( $_GET['order_id'] ) ? absint( wp_unslash( $_GET['order_id'] ) ) : 0;
		$initial_order_id   = 0;

		if ( $requested_order_id > 0 && function_exists( 'wc_get_order' ) ) {
			$order = wc_get_order( $requested_order_id );
			if ( $order instanceof WC_Order && function_exists( 'current_user_can' ) && current_user_can( 'edit_shop_order', $requested_order_id ) ) {
				$initial_order_id = $requested_order_id;
			}
		}

		return array(
			'restUrl'            => esc_url_raw( rest_url( 'alkamy-order-editor/v1' ) ),
			'nonce'              => wp_create_nonce( 'wp_rest' ),
			'blockConfig'        => $block_config,
			'currency'           => array(
				'code'         => $context['currencyCode'],
				'symbol'       => $context['currencySymbol'],
				'decimals'     => $context['priceDecimals'],
				'decimalPoint' => $context['decimalPoint'],
			),
			'taxEnabled'         => $context['taxEnabled'],
			'taxClasses'         => $context['taxClasses'],
			'defaultCountry'     => $context['defaultCountry'],
			'defaultCountryCode' => $context['defaultCountryCode'],
			'countries'          => $context['countries'],
			'defaultTerms'       => $context['defaultTerms'],
			'savedTerms'         => $context['savedTerms'],
			'invoicingAvailable' => $invoicing_available,
			'invoicingBaseUrl'   => $invoicing_available ? esc_url_raw( admin_url( 'admin.php?page=alkamy-invoicing' ) ) : '',
			'initialOrderId'     => $initial_order_id,
		);
	}

	/**
	 * Maps an ISO 3166-1 alpha-2 country code to its E.164 calling code digits.
	 *
	 * @param string $country Two-letter country code.
	 * @return string Digits without leading "+", or empty string if unknown.
	 */
	public static function calling_code_for_country( string $country ): string {
		$code = strtoupper( trim( $country ) );

		$map = array(
			'AE' => '971',
			'AT' => '43',
			'AU' => '61',
			'BE' => '32',
			'BN' => '673',
			'BR' => '55',
			'CA' => '1',
			'CH' => '41',
			'CN' => '86',
			'CZ' => '420',
			'DE' => '49',
			'DK' => '45',
			'ES' => '34',
			'FI' => '358',
			'FR' => '33',
			'GB' => '44',
			'HK' => '852',
			'ID' => '62',
			'IE' => '353',
			'IL' => '972',
			'IN' => '91',
			'IT' => '39',
			'JP' => '81',
			'KR' => '82',
			'LK' => '94',
			'MO' => '853',
			'MX' => '52',
			'MY' => '60',
			'NL' => '31',
			'NO' => '47',
			'NZ' => '64',
			'PH' => '63',
			'PK' => '92',
			'PL' => '48',
			'PT' => '351',
			'QA' => '974',
			'SA' => '966',
			'SE' => '46',
			'SG' => '65',
			'TH' => '66',
			'TR' => '90',
			'TW' => '886',
			'US' => '1',
			'VN' => '84',
			'ZA' => '27',
		);

		return isset( $map[ $code ] ) ? $map[ $code ] : '';
	}

	/**
	 * Renders saved order terms on WooCommerce's order-pay screen after verifying the order key.
	 */
	public static function render_order_pay_terms() {
		if ( 'yes' !== get_option( 'ioefw_terms_on_order_page', 'yes' ) ) {
			return;
		}

		$raw_order_id = function_exists( 'get_query_var' ) ? get_query_var( 'order-pay' ) : 0;
		$order_id     = is_scalar( $raw_order_id ) ? absint( $raw_order_id ) : 0;

		if ( ! $order_id || ! function_exists( 'wc_get_order' ) ) {
			return;
		}

		$order = wc_get_order( $order_id );

		if ( ! $order instanceof WC_Order ) {
			return;
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- WooCommerce order-pay access is verified via hash_equals against the order key.
		$key          = isset( $_GET['key'] ) && is_string( $_GET['key'] ) ? sanitize_text_field( wp_unslash( $_GET['key'] ) ) : '';
		$expected_key = (string) $order->get_order_key();

		if ( '' === $key || '' === $expected_key || ! hash_equals( $expected_key, $key ) ) {
			return;
		}

		if ( ! class_exists( 'IOEFW_Terms' ) ) {
			return;
		}

		// Delegate to the Free plugin's public order_page() renderer so private IOEFW_Terms::html() is never invoked directly.
		IOEFW_Terms::order_page( $order );
	}

	/**
	 * Default WhatsApp message template matching block.json.
	 *
	 * @return string
	 */
	public static function default_whatsapp_template(): string {
		return "Hi {customer_name}, here is your order summary (#{order_number}):\n{items}\nTotal: {total}\nPay securely here: {pay_url}";
	}

	/**
	 * Sanitises block attributes against defaults.
	 *
	 * @param array $attributes Raw block attributes.
	 * @return array
	 */
	private static function sanitize_attributes( array $attributes ): array {
		$heading = isset( $attributes['heading'] ) && is_string( $attributes['heading'] )
			? sanitize_text_field( $attributes['heading'] )
			: '';

		$template = isset( $attributes['whatsappTemplate'] ) && is_string( $attributes['whatsappTemplate'] )
			? sanitize_textarea_field( $attributes['whatsappTemplate'] )
			: '';

		$raw_country_code = isset( $attributes['defaultCountryCode'] ) && is_scalar( $attributes['defaultCountryCode'] )
			? (string) $attributes['defaultCountryCode']
			: '';
		$country_code     = substr( (string) preg_replace( '/\D+/', '', $raw_country_code ), 0, 4 );

		return array(
			'heading'            => '' !== $heading ? $heading : __( 'Order Builder', 'inline-order-editor-pro' ),
			'whatsappTemplate'   => '' !== $template ? $template : self::default_whatsapp_template(),
			'defaultCountryCode' => $country_code,
			'showDiscounts'      => array_key_exists( 'showDiscounts', $attributes ) ? (bool) $attributes['showDiscounts'] : true,
			'showTerms'          => array_key_exists( 'showTerms', $attributes ) ? (bool) $attributes['showTerms'] : true,
			'showDelivery'       => array_key_exists( 'showDelivery', $attributes ) ? (bool) $attributes['showDelivery'] : true,
		);
	}
}
