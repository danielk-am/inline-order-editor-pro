import { __ } from '@wordpress/i18n';
import { AlkamyWordmark } from './AlkamyWordmark';

export function InvoicingFooter( { version }: { version: string } ) {
	return (
		<footer className="alkamy-inv-footer">
			<div className="alkamy-inv-footer__brand">
				<AlkamyWordmark />
				<span className="alkamy-inv-footer__divider" aria-hidden="true" />
				<span className="alkamy-inv-footer__plugin">
					{ __( 'Order Editor Pro for WooCommerce', 'inline-order-editor-pro' ) }
				</span>
			</div>
			{ version && (
				<span className="alkamy-inv-footer__version">
					{ `v${ version }` }
				</span>
			) }
		</footer>
	);
}
