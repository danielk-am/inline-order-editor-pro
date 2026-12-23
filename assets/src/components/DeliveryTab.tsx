import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	CheckboxControl,
	Notice,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import type { DeliverySettings, InvoicingTabShellProps } from '../types';
import {
	formatInvoicePreviewNumber,
	isDeliveryDirty,
} from '../utils/invoicingHelpers';

type DeliveryTabProps = Pick<
	InvoicingTabShellProps,
	| 'boot'
	| 'onNotice'
	| 'onClearNotices'
	| 'onDirtyChange'
	| 'onRegisterSave'
	| 'onStatusChange'
>;

interface DeliverySaveResponse {
	delivery: DeliverySettings;
	status?: {
		autoDeliveryEnabled?: boolean;
		autoDeliveryEmailCount?: number;
	};
}

function normaliseDeliveryState( input?: DeliverySettings ): DeliverySettings {
	const rawPadding = Number( input?.number_padding ?? 6 );
	const padding =
		Number.isInteger( rawPadding ) && rawPadding >= 2 && rawPadding <= 10
			? rawPadding
			: 6;

	return {
		enabled: Boolean( input?.enabled ),
		email_ids: Array.isArray( input?.email_ids ) ? [ ...input.email_ids ] : [],
		numbering_prefix:
			typeof input?.numbering_prefix === 'string'
				? input.numbering_prefix
				: '{year}{month}-',
		number_padding: padding,
		emailLabels:
			input?.emailLabels && typeof input.emailLabels === 'object'
				? { ...input.emailLabels }
				: {},
		wpCleverConflict: Boolean( input?.wpCleverConflict ),
	};
}

function extractErrorMessage( error: unknown ): string {
	if (
		error &&
		typeof error === 'object' &&
		'message' in error &&
		typeof ( error as { message?: unknown } ).message === 'string'
	) {
		const message = ( error as { message: string } ).message.trim();
		if ( message ) {
			return message;
		}
	}
	return __(
		'Unable to save invoice delivery settings. Please try again.',
		'inline-order-editor-pro'
	);
}

export function DeliveryTab( {
	boot,
	onNotice,
	onClearNotices,
	onDirtyChange,
	onRegisterSave,
	onStatusChange,
}: DeliveryTabProps ) {
	const initialState = useMemo(
		() => normaliseDeliveryState( boot.delivery ),
		[ boot.delivery ]
	);

	const [ saved, setSaved ] = useState< DeliverySettings >( initialState );
	const [ draft, setDraft ] = useState< DeliverySettings >( initialState );
	const [ paddingInput, setPaddingInput ] = useState< string >( () =>
		String( initialState.number_padding )
	);

	const isSavingRef = useRef( false );

	const dirty = useMemo(
		() => isDeliveryDirty( saved, draft ),
		[ saved, draft ]
	);

	useEffect( () => {
		onDirtyChange( dirty );
	}, [ dirty, onDirtyChange ] );

	useEffect( () => {
		return () => {
			onDirtyChange( false );
		};
	}, [ onDirtyChange ] );

	const handleToggleEmail = useCallback( ( emailId: string, checked: boolean ) => {
		setDraft( ( prev ) => {
			const nextSet = new Set( prev.email_ids );
			if ( checked ) {
				nextSet.add( emailId );
			} else {
				nextSet.delete( emailId );
			}
			return {
				...prev,
				email_ids: Array.from( nextSet ),
			};
		} );
	}, [] );

	const handlePaddingChange = useCallback( ( value: string ) => {
		setPaddingInput( value );
		const trimmed = value.trim();
		const parsed = /^\d+$/.test( trimmed ) ? Number.parseInt( trimmed, 10 ) : 0;
		setDraft( ( prev ) => ( {
			...prev,
			number_padding: parsed,
		} ) );
	}, [] );

	const handleSave = useCallback( async () => {
		if ( isSavingRef.current ) {
			return;
		}

		onClearNotices();

		const trimmedPadding = paddingInput.trim();
		const parsedPadding = /^\d+$/.test( trimmedPadding )
			? Number.parseInt( trimmedPadding, 10 )
			: NaN;
		if (
			! Number.isInteger( parsedPadding ) ||
			parsedPadding < 2 ||
			parsedPadding > 10
		) {
			onNotice( {
				status: 'error',
				message: __(
					'Enter a whole-number digit count between 2 and 10.',
					'inline-order-editor-pro'
				),
			} );
			return;
		}

		isSavingRef.current = true;
		try {
			const response = await apiFetch< DeliverySaveResponse >( {
				path: '/alkamy-invoicing/v1/delivery',
				method: 'POST',
				data: {
					enabled: draft.enabled,
					email_ids: draft.email_ids,
					numbering_prefix: draft.numbering_prefix,
					number_padding: parsedPadding,
				},
			} );
			const next = normaliseDeliveryState( response.delivery );
			setSaved( next );
			setDraft( next );
			setPaddingInput( String( next.number_padding ) );
			onStatusChange( {
				autoDeliveryEnabled: Boolean(
					response.status?.autoDeliveryEnabled ?? next.enabled
				),
				autoDeliveryEmailCount: Number(
					response.status?.autoDeliveryEmailCount ?? next.email_ids.length
				),
			} );
			onNotice( {
				status: 'success',
				message: __(
					'Invoice delivery settings saved.',
					'inline-order-editor-pro'
				),
			} );
		} catch ( error ) {
			onNotice( {
				status: 'error',
				message: extractErrorMessage( error ),
			} );
		} finally {
			isSavingRef.current = false;
		}
	}, [ draft, onClearNotices, onNotice, onStatusChange, paddingInput ] );

	useEffect( () => {
		onRegisterSave( handleSave );
		return () => {
			onRegisterSave( null );
		};
	}, [ handleSave, onRegisterSave ] );

	const emailEntries = useMemo(
		() => Object.entries( draft.emailLabels ),
		[ draft.emailLabels ]
	);

	const previewPadding =
		draft.number_padding >= 2 && draft.number_padding <= 10
			? draft.number_padding
			: saved.number_padding;

	const previewNumber = useMemo(
		() =>
			formatInvoicePreviewNumber(
				draft.numbering_prefix,
				previewPadding,
				boot.currentYear,
				boot.currentMonth
			),
		[
			boot.currentMonth,
			boot.currentYear,
			draft.numbering_prefix,
			previewPadding,
		]
	);

	return (
		<div className="alkamy-inv-settings">
			<div className="alkamy-inv-measure">
				<section className="alkamy-inv-section">
					<h2>{ __( 'Automatic attachments', 'inline-order-editor-pro' ) }</h2>
					<p>
						{ __(
							'Attach one archived invoice PDF to selected WooCommerce emails. Customers can download their issued invoice from My Account. Resends keep the same number and PDF; later order or layout edits do not alter it.',
							'inline-order-editor-pro'
						) }
					</p>

					{ draft.wpCleverConflict && (
						<div className="alkamy-inv-inline-notice">
							<Notice status="warning" isDismissible={ false }>
								{ __(
									'WP Clever PDF Invoices is active. Alkamy skips automatic PDF attachments to avoid duplicate emails.',
									'inline-order-editor-pro'
								) }
							</Notice>
						</div>
					) }

					<div className="alkamy-inv-field-stack">
						<ToggleControl
							__nextHasNoMarginBottom
							label={ __(
								'Attach PDF invoices automatically',
								'inline-order-editor-pro'
							) }
							checked={ draft.enabled }
							onChange={ ( checked ) =>
								setDraft( ( prev ) => ( {
									...prev,
									enabled: checked,
								} ) )
							}
						/>

						<fieldset className="alkamy-inv-fieldset">
							<legend className="alkamy-inv-field-label">
								{ __( 'Customer emails', 'inline-order-editor-pro' ) }
							</legend>
							<div className="alkamy-inv-checkbox-stack">
								{ emailEntries.map( ( [ emailId, label ] ) => (
									<CheckboxControl
										key={ emailId }
										__nextHasNoMarginBottom
										label={ label }
										checked={ draft.email_ids.includes( emailId ) }
										onChange={ ( checked ) =>
											handleToggleEmail( emailId, checked )
										}
									/>
								) ) }
							</div>
						</fieldset>

						<p className="alkamy-inv-help">
							{ __(
								'Delivery errors appear in WooCommerce logs under alkamy-invoice-delivery.',
								'inline-order-editor-pro'
							) }
						</p>
					</div>
				</section>

				<section className="alkamy-inv-section">
					<h2>{ __( 'Invoice numbering', 'inline-order-editor-pro' ) }</h2>
					<p>
						{ __(
							'New invoices use a monthly sequence. Include {year} and {month} in the prefix. Existing assigned and imported invoice numbers are preserved; changes apply only to future invoices.',
							'inline-order-editor-pro'
						) }
					</p>

					<div className="alkamy-inv-field-stack">
						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							label={ __( 'Invoice number prefix', 'inline-order-editor-pro' ) }
							maxLength={ 60 }
							value={ draft.numbering_prefix }
							onChange={ ( value ) =>
								setDraft( ( prev ) => ( {
									...prev,
									numbering_prefix: value,
								} ) )
							}
							help={ __(
								'Allowed characters: letters, digits, slash (/), dash (-), underscore (_), {year}, and {month}.',
								'inline-order-editor-pro'
							) }
						/>

						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							type="number"
							min={ 2 }
							max={ 10 }
							step={ 1 }
							label={ __( 'Number of digits', 'inline-order-editor-pro' ) }
							value={ paddingInput }
							onChange={ handlePaddingChange }
						/>

						<div className="alkamy-inv-number-preview" aria-live="polite">
							<span className="alkamy-inv-number-preview__label">
								{ __( 'Next invoice preview', 'inline-order-editor-pro' ) }
							</span>
							<code className="alkamy-inv-number-preview__value">
								{ previewNumber }
							</code>
						</div>
					</div>
				</section>
			</div>
		</div>
	);
}
