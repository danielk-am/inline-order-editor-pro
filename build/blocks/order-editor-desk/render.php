<?php
/**
 * Server-side render and access gate for the Alkamy Order Editor Sales Desk block.
 *
 * @package Inline_Order_Editor_Pro
 *
 * @var array    $attributes Block attributes.
 * @var string   $content    Block content.
 * @var WP_Block $block      Block instance.
 */

defined( 'ABSPATH' ) || exit;

if ( ! is_admin() && ( ! defined( 'REST_REQUEST' ) || ! REST_REQUEST ) && ( ! function_exists( 'wp_is_json_request' ) || ! wp_is_json_request() ) ) {
	nocache_headers();
}

$ioefwp_attributes = isset( $attributes ) && is_array( $attributes ) ? $attributes : array();

if ( ! is_user_logged_in() ) {
	$ioefwp_redirect  = function_exists( 'get_permalink' ) ? get_permalink() : '';
	$ioefwp_login_url = wp_login_url( is_string( $ioefwp_redirect ) ? $ioefwp_redirect : '' );
	?>
	<div <?php echo get_block_wrapper_attributes( array( 'class' => 'alkamy-desk-root alkamy-desk-gate' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes wrapper attribute names and values. ?>>
		<p><?php esc_html_e( 'Sign in with a staff account to use the Sales Desk.', 'inline-order-editor-pro' ); ?></p>
		<p><a class="alkamy-desk-btn alkamy-desk-btn--primary" href="<?php echo esc_url( $ioefwp_login_url ); ?>"><?php esc_html_e( 'Sign in', 'inline-order-editor-pro' ); ?></a></p>
	</div>
	<?php
	return;
}

if ( ! current_user_can( 'edit_shop_orders' ) ) {
	?>
	<div <?php echo get_block_wrapper_attributes( array( 'class' => 'alkamy-desk-root alkamy-desk-gate' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes wrapper attribute names and values. ?>>
		<p><?php esc_html_e( 'You do not have permission to create or edit orders.', 'inline-order-editor-pro' ); ?></p>
	</div>
	<?php
	return;
}

if ( ! class_exists( 'IOEFWP_Sales_Desk' ) ) {
	?>
	<div <?php echo get_block_wrapper_attributes( array( 'class' => 'alkamy-desk-root alkamy-desk-gate' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes wrapper attribute names and values. ?>>
		<p><?php esc_html_e( 'Alkamy Order Editor Pro requires the Free Alkamy Order Editor for WooCommerce plugin.', 'inline-order-editor-pro' ); ?></p>
	</div>
	<?php
	return;
}

$ioefwp_boot = IOEFWP_Sales_Desk::boot_payload( $ioefwp_attributes );
?>
<div <?php echo get_block_wrapper_attributes( array( 'class' => 'alkamy-desk-root' ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Core escapes wrapper attribute names and values. ?> data-alkamy-desk-boot="<?php echo esc_attr( (string) wp_json_encode( $ioefwp_boot ) ); ?>">
	<p class="alkamy-desk-loading"><?php esc_html_e( 'Loading Sales Desk…', 'inline-order-editor-pro' ); ?></p>
</div>
