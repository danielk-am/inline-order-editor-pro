import { createRoot } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { SalesDeskBootPayload } from './types';

function SalesDeskStub( { boot }: { boot: SalesDeskBootPayload } ) {
	const heading =
		boot.blockConfig.heading.trim() ||
		__( 'Quick Order & Quote Desk', 'inline-order-editor-pro' );

	return (
		<div className="alkamy-desk-shell">
			<h2 className="alkamy-desk-shell__heading">{ heading }</h2>
		</div>
	);
}

function parseBootPayload( raw: string | null ): SalesDeskBootPayload | null {
	if ( ! raw ) {
		return null;
	}

	try {
		const parsed: unknown = JSON.parse( raw );
		if ( ! parsed || typeof parsed !== 'object' ) {
			return null;
		}
		return parsed as SalesDeskBootPayload;
	} catch {
		return null;
	}
}

function mountSalesDeskBlocks() {
	const nodes = document.querySelectorAll< HTMLElement >(
		'[data-alkamy-desk-boot]'
	);

	nodes.forEach( ( node ) => {
		if ( node.dataset.alkamyDeskMounted === '1' ) {
			return;
		}

		const boot = parseBootPayload(
			node.getAttribute( 'data-alkamy-desk-boot' )
		);
		if ( ! boot ) {
			return;
		}

		node.dataset.alkamyDeskMounted = '1';
		createRoot( node ).render( <SalesDeskStub boot={ boot } /> );
	} );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', mountSalesDeskBlocks );
} else {
	mountSalesDeskBlocks();
}
