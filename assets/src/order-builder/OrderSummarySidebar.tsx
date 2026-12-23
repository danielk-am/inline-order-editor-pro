import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Button, Notice, TextareaControl } from '@wordpress/components';
import { Dashicon } from '../shared/Dashicon';
import type { InvoicingNotice } from '../types';
import {
	buildOrderUrl,
	canSharePayLink,
	copyToClipboard,
	countryToCallingCode,
	DEFAULT_WHATSAPP_TEMPLATE,
	formatWhatsAppMessage,
	formatWhatsAppUrl,
} from './orderBuilderHelpers';
import type { OrderBuilderBootPayload, OrderDeskState } from './types';

export interface OrderSummarySidebarProps {
	order: OrderDeskState;
	boot: OrderBuilderBootPayload;
	onNotice: ( notice: InvoicingNotice ) => void;
	onApiError: ( error: unknown ) => void;
}

export function OrderSummarySidebar( {
	order,
	boot,
	onNotice,
	onApiError,
}: OrderSummarySidebarProps ) {
	const autoMessage = useMemo(
		() => formatWhatsAppMessage( DEFAULT_WHATSAPP_TEMPLATE, order ),
		[ order ]
	);

	const [ waDraft, setWaDraft ] = useState( autoMessage );
	const [ waManuallyEdited, setWaManuallyEdited ] = useState( false );
	const [ copiedTarget, setCopiedTarget ] = useState<
		'pay' | 'whatsapp' | null
	>( null );
	const [ sendingEmail, setSendingEmail ] = useState( false );

	const lastOrderIdRef = useRef( order.id );
	const copiedTimerRef = useRef< number | null >( null );

	useEffect( () => {
		if ( lastOrderIdRef.current !== order.id ) {
			lastOrderIdRef.current = order.id;
			setWaManuallyEdited( false );
			setWaDraft( autoMessage );
			setCopiedTarget( null );
			return;
		}
		if ( ! waManuallyEdited ) {
			setWaDraft( autoMessage );
		}
	}, [ autoMessage, order.id, waManuallyEdited ] );

	useEffect( () => {
		return () => {
			if ( copiedTimerRef.current !== null ) {
				window.clearTimeout( copiedTimerRef.current );
			}
		};
	}, [] );

	const readiness = useMemo( () => canSharePayLink( order ), [ order ] );

	const effectiveCountryOrCode = useMemo( () => {
		const customerCountry = ( order.customer.country ?? '' )
			.trim()
			.toUpperCase();
		if ( customerCountry && countryToCallingCode( customerCountry ) ) {
			return customerCountry;
		}
		return boot.defaultCountryCode || boot.defaultCountry || '';
	}, [ boot.defaultCountry, boot.defaultCountryCode, order.customer.country ] );

	const whatsappUrl = useMemo(
		() =>
			readiness.ready
				? formatWhatsAppUrl(
						order.customer.phone,
						effectiveCountryOrCode,
						waDraft
					)
				: null,
		[ effectiveCountryOrCode, order.customer.phone, readiness.ready, waDraft ]
	);

	const missingLabels = useMemo(
		() =>
			readiness.missing.map( ( key ) => {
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
				return __( 'Select an order.', 'inline-order-editor-pro' );
			} ),
		[ order.status, readiness.missing ]
	);

	async function handleCopy( target: 'pay' | 'whatsapp', value: string ) {
		const ok = await copyToClipboard( value );
		if ( ! ok ) {
			onNotice( {
				status: 'error',
				message: __(
					'Could not copy automatically. Select the text and copy manually.',
					'inline-order-editor-pro'
				),
			} );
			return;
		}

		setCopiedTarget( target );
		if ( copiedTimerRef.current !== null ) {
			window.clearTimeout( copiedTimerRef.current );
		}
		copiedTimerRef.current = window.setTimeout( () => {
			setCopiedTarget( null );
		}, 2000 );

		onNotice( {
			status: 'success',
			message:
				target === 'pay'
					? __( 'Payment link copied.', 'inline-order-editor-pro' )
					: __( 'WhatsApp message copied.', 'inline-order-editor-pro' ),
		} );
	}

	async function handleSendInvoice() {
		if ( ! readiness.ready || sendingEmail ) {
			return;
		}

		setSendingEmail( true );
		try {
			const cleanNs = (
				boot.restOrderNamespace || 'alkamy-order-editor/v1'
			).replace( /^\/+|\/+$/g, '' );
			const response = await apiFetch< { sent: boolean; email: string } >( {
				path: `/${ cleanNs }/orders/${ order.id }/send-invoice`,
				method: 'POST',
			} );
			onNotice( {
				status: 'success',
				message: sprintf(
					/* translators: %s: Customer email address */
					__( 'Invoice payment link emailed to %s.', 'inline-order-editor-pro' ),
					response.email || order.customer.email
				),
			} );
		} catch ( error ) {
			onApiError( error );
		} finally {
			setSendingEmail( false );
		}
	}

	const documentsUrl = boot.canManageInvoicing
		? buildOrderUrl( boot.orderBuilderUrl, order.id, 'documents' )
		: '';

	return (
		<aside
			className="alkamy-ob-summary"
			aria-label={ __( 'Order summary and share actions', 'inline-order-editor-pro' ) }
		>
			<div className="alkamy-ob-summary__inner">
				<section className="alkamy-inv-section">
				<h2>{ __( 'Order summary', 'inline-order-editor-pro' ) }</h2>
				<dl className="alkamy-ob-totals">
					<div className="alkamy-ob-totals__row">
						<dt>{ __( 'Subtotal', 'inline-order-editor-pro' ) }</dt>
						<dd className="alkamy-ob-tabular">
							{ order.totals.formattedSubtotal }
						</dd>
					</div>
					{ order.totals.discountTotal > 0 && (
						<div className="alkamy-ob-totals__row is-discount">
							<dt>{ __( 'Discounts', 'inline-order-editor-pro' ) }</dt>
							<dd className="alkamy-ob-tabular">
								{ `−${ order.totals.formattedDiscountTotal }` }
							</dd>
						</div>
					) }
					{ order.totals.feesTotal > 0 && (
						<div className="alkamy-ob-totals__row">
							<dt>{ __( 'Fees', 'inline-order-editor-pro' ) }</dt>
							<dd className="alkamy-ob-tabular">
								{ order.totals.formattedFeesTotal }
							</dd>
						</div>
					) }
					{ order.totals.shippingTotal > 0 && (
						<div className="alkamy-ob-totals__row">
							<dt>{ __( 'Delivery', 'inline-order-editor-pro' ) }</dt>
							<dd className="alkamy-ob-tabular">
								{ order.totals.formattedShippingTotal }
							</dd>
						</div>
					) }
					{ ( boot.taxEnabled || order.totals.taxTotal > 0 ) && (
						<div className="alkamy-ob-totals__row">
							<dt>{ __( 'Tax', 'inline-order-editor-pro' ) }</dt>
							<dd className="alkamy-ob-tabular">
								{ order.totals.formattedTaxTotal }
							</dd>
						</div>
					) }
					<div className="alkamy-ob-totals__row is-total">
						<dt>{ __( 'Total', 'inline-order-editor-pro' ) }</dt>
						<dd className="alkamy-ob-tabular">
							{ order.totals.formattedTotal }
						</dd>
					</div>
				</dl>
			</section>

			<section className="alkamy-inv-section">
				<h2>{ __( 'Share & payment', 'inline-order-editor-pro' ) }</h2>

				{ ! readiness.ready && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="info" isDismissible={ false }>
							<p className="alkamy-ob-checklist-title">
								{ __(
									'Before sharing the payment link:',
									'inline-order-editor-pro'
								) }
							</p>
							<ul className="alkamy-ob-checklist">
								{ missingLabels.map( ( label ) => (
									<li key={ label }>{ label }</li>
								) ) }
							</ul>
						</Notice>
					</div>
				) }

				<div className="alkamy-ob-summary__actions">
					<Button
						size="compact"
						variant={ readiness.ready && order.payUrl ? 'primary' : 'secondary' }
						icon={ <Dashicon name="admin-links" /> }
						disabled={ ! readiness.ready || ! order.payUrl }
						onClick={ () => {
							void handleCopy( 'pay', order.payUrl );
						} }
					>
						{ copiedTarget === 'pay'
							? __( 'Copied payment link', 'inline-order-editor-pro' )
							: __( 'Copy payment link', 'inline-order-editor-pro' ) }
					</Button>

					{ whatsappUrl ? (
						<Button
							size="compact"
							variant="secondary"
							icon={ <Dashicon name="whatsapp" /> }
							href={ whatsappUrl }
							target="_blank"
							rel="noopener noreferrer"
						>
							{ __( 'Share via WhatsApp', 'inline-order-editor-pro' ) }
						</Button>
					) : (
						<Button
							size="compact"
							variant="secondary"
							icon={ <Dashicon name="whatsapp" /> }
							disabled
						>
							{ __( 'Share via WhatsApp', 'inline-order-editor-pro' ) }
						</Button>
					) }

					<Button
						size="compact"
						variant="secondary"
						icon={ <Dashicon name="email-alt" /> }
						disabled={ ! readiness.ready || sendingEmail }
						isBusy={ sendingEmail }
						onClick={ () => {
							void handleSendInvoice();
						} }
					>
						{ sendingEmail
							? __( 'Sending…', 'inline-order-editor-pro' )
							: __( 'Email invoice link', 'inline-order-editor-pro' ) }
					</Button>
				</div>

				<div className="alkamy-ob-whatsapp-box">
					<TextareaControl
						__nextHasNoMarginBottom
						label={ __( 'WhatsApp message', 'inline-order-editor-pro' ) }
						rows={ 4 }
						value={ waDraft }
						disabled={ ! readiness.ready }
						onChange={ ( next ) => {
							setWaManuallyEdited( true );
							setWaDraft( next );
						} }
					/>
					<div className="alkamy-ob-whatsapp-box__footer">
						<Button
							size="small"
							variant="tertiary"
							disabled={ ! readiness.ready }
							onClick={ () => {
								void handleCopy( 'whatsapp', waDraft );
							} }
						>
							{ copiedTarget === 'whatsapp'
								? __( 'Copied', 'inline-order-editor-pro' )
								: __( 'Copy message', 'inline-order-editor-pro' ) }
						</Button>
						{ waManuallyEdited && (
							<Button
								size="small"
								variant="tertiary"
								onClick={ () => {
									setWaManuallyEdited( false );
									setWaDraft( autoMessage );
								} }
							>
								{ __( 'Reset message', 'inline-order-editor-pro' ) }
							</Button>
						) }
					</div>
					{ readiness.ready && ! whatsappUrl && (
						<p className="alkamy-inv-help">
							{ __(
								'Save a valid billing phone number (for example +65 9123 4567) to launch WhatsApp directly.',
								'inline-order-editor-pro'
							) }
						</p>
					) }
				</div>
			</section>

			{ ( documentsUrl || order.adminEditUrl ) && (
				<section className="alkamy-inv-section">
					<h2>{ __( 'Quick links', 'inline-order-editor-pro' ) }</h2>
					<div className="alkamy-ob-quick-links">
						{ documentsUrl && (
							<a className="alkamy-ob-quick-link" href={ documentsUrl }>
								{ __( 'Open Documents & PDF →', 'inline-order-editor-pro' ) }
							</a>
						) }
						{ order.adminEditUrl && (
							<a className="alkamy-ob-quick-link" href={ order.adminEditUrl }>
								{ __(
									'Open in Classic WooCommerce →',
									'inline-order-editor-pro'
								) }
							</a>
						) }
					</div>
				</section>
			) }
			</div>
		</aside>
	);
}
