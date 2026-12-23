import { createPortal, createRoot } from '@wordpress/element';
import { ThemeProvider } from '@wordpress/theme';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/dataviews/build-style/style.css';
import { InvoicingScreen } from './components/InvoicingScreen';
import { InvoicingFooter } from './components/InvoicingFooter';
import { OrderBuilderAdminScreen } from './order-builder/OrderBuilderAdminScreen';
import './style.scss';

function InvoicingApp( { footerMount }: { footerMount: HTMLElement | null } ) {
	const boot = window.alkamyInvoicingBoot;
	if ( ! boot ) {
		return null;
	}

	return (
		<ThemeProvider>
			<InvoicingScreen boot={ boot } />
			{ footerMount &&
				createPortal(
					<ThemeProvider>
						<InvoicingFooter version={ boot.version } />
					</ThemeProvider>,
					footerMount
				) }
		</ThemeProvider>
	);
}

function OrderBuilderApp( {
	footerMount,
}: {
	footerMount: HTMLElement | null;
} ) {
	const boot = window.alkamyOrderBuilderBoot;
	if ( ! boot ) {
		return null;
	}

	return (
		<ThemeProvider>
			<OrderBuilderAdminScreen boot={ boot } />
			{ footerMount &&
				createPortal(
					<ThemeProvider>
						<InvoicingFooter version={ boot.version } />
					</ThemeProvider>,
					footerMount
				) }
		</ThemeProvider>
	);
}

const invoicingMount = document.getElementById( 'alkamy-invoicing-app' );
if ( invoicingMount ) {
	const footerMount = document.getElementById( 'alkamy-invoicing-footer' );
	createRoot( invoicingMount ).render(
		<InvoicingApp footerMount={ footerMount } />
	);
}

const orderBuilderMount = document.getElementById( 'alkamy-order-builder-app' );
if ( orderBuilderMount ) {
	const footerMount = document.getElementById( 'alkamy-order-builder-footer' );
	createRoot( orderBuilderMount ).render(
		<OrderBuilderApp footerMount={ footerMount } />
	);
}
