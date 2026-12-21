import { createPortal, createRoot } from '@wordpress/element';
import { ThemeProvider } from '@wordpress/theme';
import '@wordpress/theme/design-tokens.css';
import '@wordpress/dataviews/build-style/style.css';
import { InvoicingScreen } from './components/InvoicingScreen';
import { InvoicingFooter } from './components/InvoicingFooter';
import './style.scss';

function App( { footerMount }: { footerMount: HTMLElement | null } ) {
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

const mount = document.getElementById( 'alkamy-invoicing-app' );
if ( mount ) {
	const footerMount = document.getElementById( 'alkamy-invoicing-footer' );
	createRoot( mount ).render( <App footerMount={ footerMount } /> );
}
