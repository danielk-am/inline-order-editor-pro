<?php
/**
 * WPDS Order Builder admin screen under WooCommerce -> Order Builder.
 *
 * Keeps Order Editor decoupled from Invoicing by guarding all Alkamy_* calls
 * with class_exists( ..., false ) and capability checks.
 *
 * @package Inline_Order_Editor_Pro
 */

defined( 'ABSPATH' ) || exit;

/**
 * Registers and renders the server-routed Order Builder wp-admin workspace.
 */
final class IOEFWP_Order_Builder_Admin {

	/**
	 * Submenu slug and shared WPDS asset handles.
	 */
	const PAGE_SLUG     = 'alkamy-order-builder';
	const SCRIPT_HANDLE = 'alkamy-order-builder-wpds';
	const STYLE_HANDLE  = 'alkamy-order-builder-wpds-style';

	/**
	 * Screen hook suffix returned by add_submenu_page().
	 *
	 * @var string
	 */
	private static $screen_hook = '';

	/**
	 * Registers admin menu, asset enqueueing, and classic Edit Order link fallback.
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'register_menu' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'enqueue_assets' ) );
		add_action( 'woocommerce_admin_order_data_after_order_details', array( __CLASS__, 'render_classic_order_link' ) );
	}

	/**
	 * Registers the WooCommerce -> Order Builder submenu.
	 */
	public static function register_menu() {
		$hook = add_submenu_page(
			'woocommerce',
			__( 'Order Builder', 'inline-order-editor-pro' ),
			__( 'Order Builder', 'inline-order-editor-pro' ),
			'edit_shop_orders',
			self::PAGE_SLUG,
			array( __CLASS__, 'page' )
		);

		if ( is_string( $hook ) ) {
			self::$screen_hook = $hook;
		}
	}

	/**
	 * Builds a canonical server-routed URL for the Order Builder admin screen.
	 *
	 * @param int    $order_id Optional order ID to open directly.
	 * @param string $tab      Optional tab slug ('order' or 'documents') when opening an order.
	 * @return string
	 */
	public static function url( int $order_id = 0, string $tab = '' ): string {
		$args      = array( 'page' => self::PAGE_SLUG );
		$clean_tab = function_exists( 'sanitize_key' )
			? sanitize_key( $tab )
			: (string) preg_replace( '/[^a-z0-9_\-]/', '', strtolower( $tab ) );

		if ( $order_id > 0 ) {
			$args['order_id'] = $order_id;
			if ( in_array( $clean_tab, array( 'order', 'documents' ), true ) ) {
				$args['tab'] = $clean_tab;
			}
		} elseif ( 'layouts' === $clean_tab ) {
			$args['tab'] = 'layouts';
		}

		return add_query_arg( $args, admin_url( 'admin.php' ) );
	}

	/**
	 * Whether the Invoicing module is loaded and the current user can manage it.
	 *
	 * @return bool
	 */
	public static function invoicing_available(): bool {
		return self::invoicing_active()
			&& function_exists( 'current_user_can' )
			&& current_user_can( 'manage_woocommerce' );
	}

	/**
	 * Resolves the active server-routed tab for an order view.
	 *
	 * Falls back to 'order' when Documents & PDF is unavailable or unauthorised.
	 *
	 * @param int $order_id Order ID (0 in list mode).
	 * @return string 'order' or 'documents'.
	 */
	public static function active_tab( int $order_id ): string {
		if ( $order_id <= 0 ) {
			return 'order';
		}

		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only tab navigation; no state is changed.
		$raw_tab = isset( $_GET['tab'] ) && is_scalar( $_GET['tab'] ) ? sanitize_key( wp_unslash( (string) $_GET['tab'] ) ) : '';

		if ( 'documents' === $raw_tab && self::invoicing_available() ) {
			return 'documents';
		}

		return 'order';
	}

	/**
	 * Resolves the active server-routed tab for the list view.
	 *
	 * Falls back to 'orders' when PDF Layouts is unavailable or unauthorised.
	 *
	 * @return string 'orders' or 'layouts'.
	 */
	public static function active_list_tab(): string {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only tab navigation; no state is changed.
		$raw_tab = isset( $_GET['tab'] ) && is_scalar( $_GET['tab'] ) ? sanitize_key( wp_unslash( (string) $_GET['tab'] ) ) : '';

		if ( 'layouts' === $raw_tab && self::invoicing_available() ) {
			return 'layouts';
		}

		return 'orders';
	}

	/**
	 * Builds the window.alkamyOrderBuilderBoot payload for list and order modes.
	 *
	 * @return array
	 */
	public static function boot_payload(): array {
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended -- Read-only order selection; access is verified via edit_shop_order below.
		$order_id = isset( $_GET['order_id'] ) && is_scalar( $_GET['order_id'] ) ? absint( wp_unslash( $_GET['order_id'] ) ) : 0;
		$mode     = $order_id > 0 ? 'order' : 'list';

		$order       = false;
		$order_found = true;

		if ( $order_id > 0 ) {
			$candidate   = function_exists( 'wc_get_order' ) ? wc_get_order( $order_id ) : false;
			$order_found = $candidate instanceof WC_Order
				&& function_exists( 'current_user_can' )
				&& current_user_can( 'edit_shop_order', $order_id );
			if ( $order_found ) {
				$order = $candidate;
			}
		}

		$invoicing_active     = self::invoicing_active();
		$can_manage_invoicing = self::invoicing_available();
		$active_tab           = self::active_tab( $order_found ? $order_id : 0 );
		$list_tab             = 'list' === $mode ? self::active_list_tab() : 'orders';

		$list_tabs = array();
		if ( 'list' === $mode && $can_manage_invoicing ) {
			$list_tabs[] = array(
				'slug'  => 'orders',
				'label' => __( 'Orders', 'inline-order-editor-pro' ),
				'href'  => self::url(),
			);
			$list_tabs[] = array(
				'slug'  => 'layouts',
				'label' => __( 'PDF Layouts', 'inline-order-editor-pro' ),
				'href'  => self::url( 0, 'layouts' ),
			);
		}

		$pdf_layouts = 'list' === $mode && 'layouts' === $list_tab && $can_manage_invoicing
			? self::pdf_layouts_payload()
			: array();

		$tabs = array();
		if ( $order_id > 0 && $order_found ) {
			$tabs[] = array(
				'slug'  => 'order',
				'label' => __( 'Order', 'inline-order-editor-pro' ),
				'href'  => self::url( $order_id, 'order' ),
			);
			if ( $can_manage_invoicing ) {
				$tabs[] = array(
					'slug'  => 'documents',
					'label' => __( 'Documents & PDF', 'inline-order-editor-pro' ),
					'href'  => self::url( $order_id, 'documents' ),
				);
			}
		}

		$context = class_exists( 'IOEFWP_Sales_Desk', false )
			? IOEFWP_Sales_Desk::store_context()
			: array(
				'currencySymbol'     => '$',
				'currencyCode'       => 'USD',
				'priceDecimals'      => 2,
				'pricesIncludeTax'   => false,
				'taxEnabled'         => false,
				'defaultCountry'     => '',
				'defaultCountryCode' => '',
				'countries'          => array(),
				'taxClasses'         => array(),
				'defaultTerms'       => '',
				'savedTerms'         => array(),
			);

		$initial_order = $order_id > 0
			&& $order_found
			&& $order instanceof WC_Order
			&& class_exists( 'IOEFWP_Sales_Desk_Rest', false )
			? IOEFWP_Sales_Desk_Rest::serialize_order( $order )
			: null;

		$initial_documents = $order_id > 0
			&& $order_found
			&& $order instanceof WC_Order
			&& $can_manage_invoicing
			&& 'documents' === $active_tab
			&& method_exists( 'Alkamy_Rest', 'documents_payload' )
			? Alkamy_Rest::documents_payload( $order )
			: null;

		return array(
			'version'                => defined( 'IOEFWP_VERSION' ) ? IOEFWP_VERSION : '1.8.1',
			'mode'                   => $mode,
			'orderId'                => $order_id,
			'orderFound'             => $order_found,
			'orderNumber'            => $order_id > 0 && $order_found && $order instanceof WC_Order ? (string) $order->get_order_number() : '',
			'activeTab'              => $active_tab,
			'tabs'                   => $tabs,
			'listTab'                => $list_tab,
			'listTabs'               => $list_tabs,
			'canManageInvoicing'     => $can_manage_invoicing,
			'invoicingActive'        => $invoicing_active,
			'orderBuilderUrl'        => self::url(),
			'invoicingSettingsUrl'   => $can_manage_invoicing && method_exists( 'Alkamy_Admin', 'url' ) ? Alkamy_Admin::url() : '',
			'newLayoutUrl'           => $can_manage_invoicing ? admin_url( 'post-new.php?post_type=alkamy_pdf_layout' ) : '',
			'classicLayoutsUrl'      => $can_manage_invoicing ? admin_url( 'edit.php?post_type=alkamy_pdf_layout' ) : '',
			'pdfLayouts'             => $pdf_layouts,
			'classicOrdersUrl'       => self::classic_orders_url(),
			'classicOrderEditUrl'    => $order_id > 0 && $order_found && $order instanceof WC_Order ? (string) $order->get_edit_order_url() : '',
			'restOrderNamespace'     => 'alkamy-order-editor/v1',
			'restInvoicingNamespace' => 'alkamy-invoicing/v1',
			'currencySymbol'         => $context['currencySymbol'],
			'currencyCode'           => $context['currencyCode'],
			'priceDecimals'          => $context['priceDecimals'],
			'pricesIncludeTax'       => $context['pricesIncludeTax'],
			'taxEnabled'             => $context['taxEnabled'],
			'defaultCountry'         => $context['defaultCountry'],
			'defaultCountryCode'     => $context['defaultCountryCode'],
			'countries'              => $context['countries'],
			'taxClasses'             => $context['taxClasses'],
			'savedTerms'             => $context['savedTerms'],
			'defaultTerms'           => $context['defaultTerms'],
			'initialOrder'           => $initial_order,
			'initialDocuments'       => $initial_documents,
		);
	}

	/**
	 * Enqueues the shared WPDS admin bundle strictly on the Order Builder screen.
	 *
	 * @param string $hook_suffix Current wp-admin hook suffix.
	 */
	public static function enqueue_assets( string $hook_suffix ) {
		$expected = '' !== self::$screen_hook ? self::$screen_hook : 'woocommerce_page_' . self::PAGE_SLUG;

		if ( $hook_suffix !== $expected || ! current_user_can( 'edit_shop_orders' ) ) {
			return;
		}

		$plugin_dir       = plugin_dir_path( IOEFWP_PLUGIN_FILE );
		$plugin_url       = plugin_dir_url( IOEFWP_PLUGIN_FILE );
		$fallback_version = defined( 'IOEFWP_VERSION' ) ? IOEFWP_VERSION : '1.8.1';
		$asset_file       = $plugin_dir . 'build/index.asset.php';
		$asset            = is_readable( $asset_file )
			? include $asset_file
			: array(
				'dependencies' => array( 'wp-element', 'wp-components', 'wp-i18n' ),
				'version'      => $fallback_version,
			);
		$deps             = isset( $asset['dependencies'] ) && is_array( $asset['dependencies'] ) ? $asset['dependencies'] : array();
		$version          = isset( $asset['version'] ) ? (string) $asset['version'] : $fallback_version;

		if ( is_readable( $plugin_dir . 'build/index.js' ) ) {
			wp_enqueue_script( self::SCRIPT_HANDLE, $plugin_url . 'build/index.js', $deps, $version, true );
			wp_add_inline_script(
				self::SCRIPT_HANDLE,
				'window.alkamyOrderBuilderBoot = ' . wp_json_encode( self::boot_payload(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';',
				'before'
			);
		}

		$style_deps = array( 'wp-components' );
		if ( wp_style_is( 'wp-theme', 'registered' ) ) {
			$style_deps[] = 'wp-theme';
		}
		if ( is_readable( $plugin_dir . 'build/index.css' ) ) {
			wp_enqueue_style( self::STYLE_HANDLE . '-tokens', $plugin_url . 'build/index.css', $style_deps, $version );
			$style_deps[] = self::STYLE_HANDLE . '-tokens';
		}
		if ( is_readable( $plugin_dir . 'build/style-index.css' ) ) {
			wp_enqueue_style( self::STYLE_HANDLE, $plugin_url . 'build/style-index.css', $style_deps, $version );
		}
	}

	/**
	 * Renders the WPDS root containers and server fallback markup.
	 */
	public static function page() {
		if ( ! current_user_can( 'edit_shop_orders' ) ) {
			wp_die( esc_html__( 'Access denied.', 'inline-order-editor-pro' ), '', array( 'response' => 403 ) );
		}

		echo '<div class="alkamy-inv-root alkamy-ob-root"><div class="alkamy-inv-shell alkamy-ob-shell">';
		echo '<div id="alkamy-order-builder-app" class="alkamy-ob-app"><header class="alkamy-inv-fallback-header"><h1>' . esc_html__( 'Order Builder', 'inline-order-editor-pro' ) . '</h1><p>' . esc_html__( 'Build quotes and editable orders for phone, WhatsApp, and walk-in customers.', 'inline-order-editor-pro' ) . '</p></header><noscript><p>' . esc_html__( 'Enable JavaScript to use the Order Builder workspace.', 'inline-order-editor-pro' ) . '</p></noscript></div>';

		$notice_key = 'alkamy_notice_' . get_current_user_id();
		$notice     = get_transient( $notice_key );
		if ( $notice ) {
			delete_transient( $notice_key );
			echo '<div class="wrap alkamy-ob-notice-wrap"><div class="notice notice-info alkamy-inv-server-notice"><p>' . esc_html( $notice ) . '</p></div></div>';
		}

		echo '<div id="alkamy-order-builder-footer" class="alkamy-inv-footer-mount alkamy-ob-footer-mount"></div></div></div>';
	}

	/**
	 * Renders the classic Edit Order link-through only when Invoicing is inactive.
	 *
	 * Prevents duplicate links because Alkamy_Order_Enhancements::header() owns
	 * the link when Invoicing is active.
	 *
	 * @param mixed $order WooCommerce order object.
	 */
	public static function render_classic_order_link( $order ) {
		if ( class_exists( 'Alkamy_Order_Enhancements', false ) || ! current_user_can( 'edit_shop_orders' ) || ! ( $order instanceof WC_Order ) ) {
			return;
		}

		$order_id = (int) $order->get_id();
		if ( $order_id <= 0 ) {
			return;
		}

		$brand = '<span class="alkamy-mode-controls__brand" aria-hidden="true">'
			. '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="12" height="12" focusable="false">'
			. '<circle cx="14" cy="14" r="9" fill="currentColor" />'
			. '<circle cx="50" cy="14" r="9" fill="currentColor" />'
			. '<circle cx="86" cy="14" r="9" fill="currentColor" />'
			. '<circle cx="14" cy="50" r="9" fill="currentColor" />'
			. '<circle cx="50" cy="50" r="12.5" fill="#9A6F1E" />'
			. '<circle cx="86" cy="50" r="9" fill="currentColor" />'
			. '<circle cx="14" cy="86" r="9" fill="currentColor" />'
			. '<circle cx="50" cy="86" r="9" fill="currentColor" />'
			. '<circle cx="86" cy="86" r="9" fill="currentColor" />'
			. '</svg>'
			. '<span class="alkamy-mode-controls__brand-name">Alkamy</span>'
			. '<span class="alkamy-mode-controls__divider"></span>'
			. '</span>';

		echo '<nav class="alkamy-mode-controls alkamy-order-builder-link" aria-label="' . esc_attr__( 'Order workspace links', 'inline-order-editor-pro' ) . '">' . $brand . '<a class="alkamy-mode-controls__link alkamy-mode-controls__link--primary" href="' . esc_url( self::url( $order_id, 'order' ) ) . '">' . esc_html__( 'Open in Order Builder', 'inline-order-editor-pro' ) . '</a></nav>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Static decorative SVG and escaped URL/labels.
	}

	/**
	 * Hydrates custom PDF layouts for the Order Builder -> PDF Layouts tab.
	 *
	 * @return array
	 */
	private static function pdf_layouts_payload(): array {
		if ( ! function_exists( 'get_posts' ) || ! self::invoicing_available() ) {
			return array();
		}

		$type_labels = array(
			'invoice'        => __( 'Invoice', 'inline-order-editor-pro' ),
			'quotation'      => __( 'Quotation', 'inline-order-editor-pro' ),
			'packing_slip'   => __( 'Packing slip', 'inline-order-editor-pro' ),
			'delivery_order' => __( 'Delivery order', 'inline-order-editor-pro' ),
			'credit_note'    => __( 'Credit note', 'inline-order-editor-pro' ),
		);

		$layout_map = function_exists( 'get_option' ) ? get_option( 'alkamy_layout_templates', array() ) : array();
		$layout_map = is_array( $layout_map ) ? $layout_map : array();

		$assigned_by_id   = array();
		$first_type_by_id = array();
		foreach ( $type_labels as $type_key => $type_label ) {
			$assigned_id = absint( $layout_map[ $type_key ] ?? 0 );
			if ( $assigned_id <= 0 ) {
				continue;
			}
			$assigned_by_id[ $assigned_id ][] = $type_label;
			if ( ! isset( $first_type_by_id[ $assigned_id ] ) ) {
				$first_type_by_id[ $assigned_id ] = $type_key;
			}
		}

		$posts = get_posts(
			array(
				'post_type'   => 'alkamy_pdf_layout',
				'post_status' => array( 'publish', 'draft', 'pending' ),
				'numberposts' => 100,
				'orderby'     => 'modified',
				'order'       => 'DESC',
			)
		);

		if ( ! is_array( $posts ) ) {
			return array();
		}

		$sample_nonce = function_exists( 'wp_create_nonce' ) ? wp_create_nonce( 'alkamy_layout_sample' ) : '';
		$items        = array();

		foreach ( $posts as $post ) {
			if ( ! is_object( $post ) || ! isset( $post->ID ) ) {
				continue;
			}
			$post_id = (int) $post->ID;
			if ( $post_id <= 0 || ! current_user_can( 'edit_post', $post_id ) ) {
				continue;
			}

			$status       = isset( $post->post_status ) ? sanitize_key( (string) $post->post_status ) : 'draft';
			$preview_type = 'publish' === $status ? ( $first_type_by_id[ $post_id ] ?? 'invoice' ) : 'invoice';
			$sample_url   = add_query_arg(
				array(
					'action'    => 'alkamy_layout_sample',
					'type'      => $preview_type,
					'layout_id' => $post_id,
					'_wpnonce'  => $sample_nonce,
				),
				admin_url( 'admin-post.php' )
			);

			$items[] = array(
				'id'         => $post_id,
				'title'      => isset( $post->post_title ) && '' !== trim( (string) $post->post_title )
					? (string) $post->post_title
					: __( '(Untitled layout)', 'inline-order-editor-pro' ),
				'status'     => $status,
				'modified'   => isset( $post->post_modified ) ? (string) $post->post_modified : '',
				'editUrl'    => function_exists( 'get_edit_post_link' ) ? (string) get_edit_post_link( $post_id, 'raw' ) : '',
				'sampleUrl'  => $sample_url,
				'assignedTo' => 'publish' === $status ? ( $assigned_by_id[ $post_id ] ?? array() ) : array(),
			);
		}

		return $items;
	}

	/**
	 * Whether both Invoicing admin and REST classes are loaded.
	 *
	 * @return bool
	 */
	private static function invoicing_active(): bool {
		return class_exists( 'Alkamy_Rest', false ) && class_exists( 'Alkamy_Admin', false );
	}

	/**
	 * Returns the HPOS-aware WooCommerce Orders list URL.
	 *
	 * @return string
	 */
	private static function classic_orders_url(): string {
		$hpos = class_exists( 'Automattic\\WooCommerce\\Utilities\\OrderUtil' )
			&& \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled();

		return $hpos
			? admin_url( 'admin.php?page=wc-orders' )
			: admin_url( 'edit.php?post_type=shop_order' );
	}
}
