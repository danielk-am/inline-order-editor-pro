import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import type { OrderDeskState, SalesDeskBootPayload } from '../types';
import {
	buildWhatsAppUrl,
	canSharePayLink,
	countryToCallingCode,
	formatWhatsAppMessage,
	normaliseWhatsAppPhone,
} from '../utils/deskHelpers';
import type { DeskRequestFn } from './CustomerPanel';

interface SharePayPanelProps {
	order: OrderDeskState;
	boot: SalesDeskBootPayload;
	request: DeskRequestFn;
	onOrderDiscarded: ( discardedId: number ) => void;
	onNotice: ( message: string, tone?: 'success' | 'info' | 'error' ) => void;
	onApiError: ( err: unknown ) => void;
}

async function copyText( value: string ): Promise< boolean > {
	if ( navigator.clipboard?.writeText ) {
		try {
			await navigator.clipboard.writeText( value );
			return true;
		} catch {
			// Fall back to execCommand below for restricted/non-HTTPS contexts.
		}
	}

	const area = document.createElement( 'textarea' );
	area.value = value;
	area.setAttribute( 'readonly', 'readonly' );
	area.style.position = 'fixed';
	area.style.opacity = '0';
	document.body.appendChild( area );
	area.select();
	let ok = false;
	try {
		ok = document.execCommand( 'copy' );
	} catch {
		ok = false;
	}
	document.body.removeChild( area );
	return ok;
}

function statusBadgeLabel( status: string ): string {
	switch ( status ) {
		case 'pending':
			return __( 'Pending payment', 'inline-order-editor-pro' );
		case 'on-hold':
			return __( 'On hold', 'inline-order-editor-pro' );
		case 'processing':
			return __( 'Processing', 'inline-order-editor-pro' );
		case 'completed':
			return __( 'Completed', 'inline-order-editor-pro' );
		case 'cancelled':
			return __( 'Cancelled', 'inline-order-editor-pro' );
		case 'refunded':
			return __( 'Refunded', 'inline-order-editor-pro' );
		case 'failed':
			return __( 'Failed', 'inline-order-editor-pro' );
		default:
			return status.replace( /-/g, ' ' );
	}
}

export default function SharePayPanel( {
	order,
	boot,
	request,
	onOrderDiscarded,
	onNotice,
	onApiError,
}: SharePayPanelProps ) {
	const autoMessage = useMemo(
		() => formatWhatsAppMessage( boot.blockConfig.whatsappTemplate, order ),
		[ boot.blockConfig.whatsappTemplate, order ]
	);

	const [ waDraft, setWaDraft ] = useState( autoMessage );
	const [ waManuallyEdited, setWaManuallyEdited ] = useState( false );
	const [ copiedTarget, setCopiedTarget ] = useState<
		'pay' | 'whatsapp' | null
	>( null );
	const [ confirmDiscard, setConfirmDiscard ] = useState( false );
	const [ discarding, setDiscarding ] = useState( false );
	const [ sendingEmail, setSendingEmail ] = useState( false );

	const lastOrderIdRef = useRef< number >( order.id );
	const copiedTimerRef = useRef< number | null >( null );

	useEffect( () => {
		const switchedOrder = lastOrderIdRef.current !== order.id;
		if ( switchedOrder ) {
			lastOrderIdRef.current = order.id;
			setWaManuallyEdited( false );
			setWaDraft( autoMessage );
			setConfirmDiscard( false );
			setCopiedTarget( null );
			return;
		}
		if ( ! waManuallyEdited ) {
			setWaDraft( autoMessage );
		}
	}, [ order.id, autoMessage, waManuallyEdited ] );

	useEffect( () => {
		return () => {
			if ( copiedTimerRef.current !== null ) {
				window.clearTimeout( copiedTimerRef.current );
			}
		};
	}, [] );

	const readiness = useMemo( () => canSharePayLink( order ), [ order ] );

	const effectiveCallingCode = useMemo( () => {
		const customerCountry = ( order.customer.country ?? '' )
			.trim()
			.toUpperCase();
		const baseCountry = ( boot.defaultCountry ?? '' ).trim().toUpperCase();
		const configuredCode = ( boot.blockConfig.defaultCountryCode ?? '' )
			.replace( /\D+/g, '' );
		const customerCode = countryToCallingCode( customerCountry );
		const fallbackCode =
			configuredCode ||
			boot.defaultCountryCode ||
			countryToCallingCode( baseCountry );

		if ( configuredCode ) {
			if ( customerCountry && customerCountry !== baseCountry ) {
				return customerCode || fallbackCode;
			}
			return configuredCode;
		}

		return customerCode || fallbackCode;
	}, [
		order.customer.country,
		boot.defaultCountry,
		boot.blockConfig.defaultCountryCode,
		boot.defaultCountryCode,
	] );

	const phoneDigits = useMemo(
		() =>
			normaliseWhatsAppPhone(
				order.customer.phone,
				effectiveCallingCode
			),
		[ order.customer.phone, effectiveCallingCode ]
	);

	const whatsappUrl = useMemo(
		() =>
			readiness.ready ? buildWhatsAppUrl( phoneDigits, waDraft ) : null,
		[ readiness.ready, phoneDigits, waDraft ]
	);

	const canDiscard =
		order.status === 'pending' &&
		order.editable &&
		order.createdVia === 'alkamy-order-builder';

	async function handleCopy( target: 'pay' | 'whatsapp', value: string ) {
		if ( ! value ) {
			return;
		}
		const ok = await copyText( value );
		if ( ! ok ) {
			onNotice(
				__(
					'Could not copy automatically. Select the text and copy manually.',
					'inline-order-editor-pro'
				),
				'error'
			);
			return;
		}

		setCopiedTarget( target );
		if ( copiedTimerRef.current !== null ) {
			window.clearTimeout( copiedTimerRef.current );
		}
		copiedTimerRef.current = window.setTimeout( () => {
			setCopiedTarget( null );
		}, 2000 );
	}

	async function handleSendInvoice() {
		if ( ! readiness.ready || sendingEmail ) {
			return;
		}

		setSendingEmail( true );
		try {
			const res = await request< { sent: boolean; email: string } >(
				`/orders/${ order.id }/send-invoice`,
				{ method: 'POST' }
			);
			onNotice(
				sprintf(
					/* translators: %s: customer email address. */
					__( 'Payment link emailed to %s.', 'inline-order-editor-pro' ),
					res.email || order.customer.email
				),
				'success'
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setSendingEmail( false );
		}
	}

	async function handleConfirmDiscard() {
		if ( ! canDiscard || discarding ) {
			return;
		}

		setDiscarding( true );
		try {
			await request< { deleted: boolean; id: number } >(
				`/orders/${ order.id }`,
				{ method: 'DELETE' }
			);
			setConfirmDiscard( false );
			onOrderDiscarded( order.id );
		} catch ( err ) {
			onApiError( err );
		} finally {
			setDiscarding( false );
		}
	}

	const missingLabels = readiness.missing.map( ( key ) => {
		if ( key === 'status' ) {
			return order.status !== 'pending'
				? __(
						'Order is no longer Pending payment.',
						'inline-order-editor-pro'
				  )
				: __(
						'Order total must be above zero to accept payment.',
						'inline-order-editor-pro'
				  );
		}
		if ( key === 'items' ) {
			return __(
				'Add at least one item to this order.',
				'inline-order-editor-pro'
			);
		}
		if ( key === 'email' ) {
			return __(
				'Save a valid billing email address.',
				'inline-order-editor-pro'
			);
		}
		return __( 'Create or select an order.', 'inline-order-editor-pro' );
	} );

	const fieldPrefix = `alkamy-desk-share-${ order.id }`;

	return (
		<aside
			className="alkamy-desk-card alkamy-desk-summary"
			aria-labelledby={ `${ fieldPrefix }-title` }
		>
			<div className="alkamy-desk-card__header">
				<div>
					<h3
						id={ `${ fieldPrefix }-title` }
						className="alkamy-desk-card__title"
					>
						{ sprintf(
							/* translators: %s: order number. */
							__( 'Order #%s', 'inline-order-editor-pro' ),
							order.number || String( order.id )
						) }
					</h3>
				</div>
				<span
					className={ `alkamy-desk-badge ${
						order.status === 'pending'
							? 'alkamy-desk-badge--pending'
							: 'alkamy-desk-badge--locked'
					}` }
				>
					{ statusBadgeLabel( order.status ) }
				</span>
			</div>

			<div className="alkamy-desk-summary__links">
				{ order.adminEditUrl && (
					<a
						className="alkamy-desk-link-btn"
						href={ order.adminEditUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'Edit in WooCommerce', 'inline-order-editor-pro' ) }
					</a>
				) }
				{ boot.invoicingAvailable && order.invoicingUrl && (
					<a
						className="alkamy-desk-link-btn"
						href={ order.invoicingUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						{ __( 'PDF / Invoicing', 'inline-order-editor-pro' ) }
					</a>
				) }
				{ canDiscard && ! confirmDiscard && (
					<button
						type="button"
						className="alkamy-desk-link-btn alkamy-desk-link-btn--danger"
						disabled={ discarding }
						onClick={ () => setConfirmDiscard( true ) }
					>
						{ __( 'Discard draft', 'inline-order-editor-pro' ) }
					</button>
				) }
			</div>

			{ canDiscard && confirmDiscard && (
				<div
					className="alkamy-desk-confirm-bar"
					role="alertdialog"
					aria-label={ __(
						'Confirm discard draft',
						'inline-order-editor-pro'
					) }
				>
					<p className="alkamy-desk-confirm-bar__text">
						{ sprintf(
							/* translators: %s: order number. */
							__(
								'Move Order #%s to Trash?',
								'inline-order-editor-pro'
							),
							order.number || String( order.id )
						) }
					</p>
					<div className="alkamy-desk-confirm-bar__actions">
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--danger alkamy-desk-btn--sm"
							disabled={ discarding }
							onClick={ () => {
								void handleConfirmDiscard();
							} }
						>
							{ discarding
								? __( 'Discarding…', 'inline-order-editor-pro' )
								: __(
										'Confirm discard',
										'inline-order-editor-pro'
								  ) }
						</button>
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--sm"
							disabled={ discarding }
							onClick={ () => setConfirmDiscard( false ) }
						>
							{ __( 'Cancel', 'inline-order-editor-pro' ) }
						</button>
					</div>
				</div>
			) }

			<dl className="alkamy-desk-totals">
				<div className="alkamy-desk-totals__row">
					<dt>{ __( 'Subtotal', 'inline-order-editor-pro' ) }</dt>
					<dd>{ order.totals.formattedSubtotal }</dd>
				</div>
				{ order.totals.discountTotal > 0 && (
					<div className="alkamy-desk-totals__row alkamy-desk-totals__row--discount">
						<dt>{ __( 'Discounts', 'inline-order-editor-pro' ) }</dt>
						<dd>{ `−${ order.totals.formattedDiscountTotal }` }</dd>
					</div>
				) }
				{ order.totals.feesTotal > 0 && (
					<div className="alkamy-desk-totals__row">
						<dt>{ __( 'Fees', 'inline-order-editor-pro' ) }</dt>
						<dd>{ order.totals.formattedFeesTotal }</dd>
					</div>
				) }
				{ ( order.totals.shippingTotal > 0 ||
					boot.blockConfig.showDelivery ) && (
					<div className="alkamy-desk-totals__row">
						<dt>{ __( 'Shipping', 'inline-order-editor-pro' ) }</dt>
						<dd>{ order.totals.formattedShippingTotal }</dd>
					</div>
				) }
				{ ( boot.taxEnabled || order.totals.taxTotal > 0 ) && (
					<div className="alkamy-desk-totals__row">
						<dt>{ __( 'Tax', 'inline-order-editor-pro' ) }</dt>
						<dd>{ order.totals.formattedTaxTotal }</dd>
					</div>
				) }
				<div className="alkamy-desk-totals__row alkamy-desk-totals__row--grand">
					<dt>{ __( 'Total', 'inline-order-editor-pro' ) }</dt>
					<dd>{ order.totals.formattedTotal }</dd>
				</div>
			</dl>

			<div className="alkamy-desk-section-divider">
				<h4 className="alkamy-desk-subform__title">
					{ __( 'Share & Pay', 'inline-order-editor-pro' ) }
				</h4>

				{ ! readiness.ready && (
					<div className="alkamy-desk-checklist" role="status">
						<p className="alkamy-desk-checklist__title">
							{ __(
								'Before sharing the Pay Link:',
								'inline-order-editor-pro'
							) }
						</p>
						<ul className="alkamy-desk-checklist__list">
							{ missingLabels.map( ( label ) => (
								<li key={ label }>{ label }</li>
							) ) }
						</ul>
					</div>
				) }

				<div className="alkamy-desk-field-group">
					<div className="alkamy-desk-field-row">
						<div
							className={ `alkamy-desk-field-cell alkamy-desk-field-cell--with-action${
								! readiness.ready
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<div className="alkamy-desk-field-cell__body">
								<label
									htmlFor={ `${ fieldPrefix }-pay-url` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Customer payment link',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-pay-url` }
									type="url"
									className="alkamy-desk-field-cell__control"
									value={
										readiness.ready ? order.payUrl : ''
									}
									placeholder={ __(
										'Available once ready',
										'inline-order-editor-pro'
									) }
									readOnly
									disabled={ ! readiness.ready }
									onFocus={ ( e ) =>
										e.currentTarget.select()
									}
								/>
							</div>
							<button
								type="button"
								className="alkamy-desk-btn alkamy-desk-btn--sm alkamy-desk-field-cell__btn"
								disabled={ ! readiness.ready || ! order.payUrl }
								onClick={ () => {
									void handleCopy( 'pay', order.payUrl );
								} }
							>
								{ copiedTarget === 'pay'
									? __( 'Copied', 'inline-order-editor-pro' )
									: __(
											'Copy Pay Link',
											'inline-order-editor-pro'
									  ) }
							</button>
						</div>
					</div>
				</div>

				<div className="alkamy-desk-field-group">
					<div className="alkamy-desk-field-row">
						<div
							className={ `alkamy-desk-field-cell${
								! readiness.ready
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<div className="alkamy-desk-field-cell__label alkamy-desk-field-cell__label--row">
								<label
									htmlFor={ `${ fieldPrefix }-wa-message` }
									className="alkamy-desk-field-cell__label-text"
								>
									{ __(
										'WhatsApp message',
										'inline-order-editor-pro'
									) }
								</label>
								{ waManuallyEdited && (
									<button
										type="button"
										className="alkamy-desk-link-btn alkamy-desk-field-cell__inline-btn"
										onClick={ () => {
											setWaManuallyEdited( false );
											setWaDraft( autoMessage );
										} }
									>
										{ __(
											'Reset',
											'inline-order-editor-pro'
										) }
									</button>
								) }
							</div>
							<textarea
								id={ `${ fieldPrefix }-wa-message` }
								className="alkamy-desk-field-cell__control"
								rows={ 6 }
								value={ waDraft }
								disabled={ ! readiness.ready }
								onChange={ ( e ) => {
									setWaManuallyEdited( true );
									setWaDraft( e.target.value );
								} }
							/>
						</div>
					</div>
				</div>

				<div className="alkamy-desk-share-actions">
					<button
						type="button"
						className="alkamy-desk-btn alkamy-desk-btn--sm"
						disabled={ ! readiness.ready }
						onClick={ () => {
							void handleCopy( 'whatsapp', waDraft );
						} }
					>
						{ copiedTarget === 'whatsapp'
							? __( 'Copied', 'inline-order-editor-pro' )
							: __(
									'Copy WhatsApp Message',
									'inline-order-editor-pro'
							  ) }
					</button>

					{ whatsappUrl ? (
						<a
							className="alkamy-desk-btn alkamy-desk-btn--whatsapp alkamy-desk-btn--sm"
							href={ whatsappUrl }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __(
								'Open in WhatsApp',
								'inline-order-editor-pro'
							) }
						</a>
					) : (
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--whatsapp alkamy-desk-btn--sm"
							disabled
						>
							{ __(
								'Open in WhatsApp',
								'inline-order-editor-pro'
							) }
						</button>
					) }

					<button
						type="button"
						className="alkamy-desk-btn alkamy-desk-btn--primary alkamy-desk-btn--sm"
						disabled={ ! readiness.ready || sendingEmail }
						onClick={ () => {
							void handleSendInvoice();
						} }
					>
						{ sendingEmail
							? __( 'Sending…', 'inline-order-editor-pro' )
							: __(
									'Email Pay Link',
									'inline-order-editor-pro'
							  ) }
					</button>
				</div>

				{ readiness.ready && ! phoneDigits && (
					<p className="alkamy-desk-hint">
						{ __(
							'Save a billing phone number with country code (for example +65 9123 4567) to launch WhatsApp directly.',
							'inline-order-editor-pro'
						) }
					</p>
				) }
			</div>
		</aside>
	);
}
