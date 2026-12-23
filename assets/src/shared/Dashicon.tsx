export type AlkamyDashiconName =
	| 'plus-alt2'
	| 'update'
	| 'external'
	| 'download'
	| 'clipboard'
	| 'admin-links'
	| 'whatsapp'
	| 'email-alt'
	| 'arrow-up-alt2'
	| 'arrow-down-alt2'
	| 'no-alt';

/**
 * Renders a native 16px WordPress Dashicon for consistent compact Admin UI buttons.
 */
export function Dashicon( { name }: { name: AlkamyDashiconName } ) {
	return (
		<span
			className={ `dashicons dashicons-${ name } alkamy-dashicon` }
			aria-hidden="true"
		/>
	);
}
