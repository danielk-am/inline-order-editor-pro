import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import type { FormEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import type {
	CustomerSearchHit,
	OrderDeskAddress,
	OrderDeskState,
	SalesDeskBootPayload,
} from '../types';

export type DeskRequestFn = < T >(
	endpoint: string,
	options?: {
		method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
		data?: Record< string, unknown >;
		query?: Record< string, string | number | undefined >;
	}
) => Promise< T >;

interface CustomerPanelProps {
	order: OrderDeskState;
	boot: SalesDeskBootPayload;
	request: DeskRequestFn;
	disabled: boolean;
	onOrderUpdated: ( order: OrderDeskState, notice?: string ) => void;
	onApiError: ( err: unknown ) => void;
}

interface BillingFormState {
	firstName: string;
	lastName: string;
	email: string;
	phone: string;
	address1: string;
	address2: string;
	city: string;
	state: string;
	postcode: string;
	country: string;
}

function billingFromOrder(
	order: OrderDeskState,
	fallbackCountry: string
): BillingFormState {
	return {
		firstName: order.customer.firstName,
		lastName: order.customer.lastName,
		email: order.customer.email,
		phone: order.customer.phone,
		address1: order.customer.address1,
		address2: order.customer.address2,
		city: order.customer.city,
		state: order.customer.state,
		postcode: order.customer.postcode,
		country: order.customer.country || fallbackCountry || '',
	};
}

function shippingFromOrder(
	order: OrderDeskState,
	fallbackCountry: string
): OrderDeskAddress {
	return {
		firstName: order.shipping.firstName,
		lastName: order.shipping.lastName,
		address1: order.shipping.address1,
		address2: order.shipping.address2,
		city: order.shipping.city,
		state: order.shipping.state,
		postcode: order.shipping.postcode,
		country: order.shipping.country || fallbackCountry || '',
	};
}

export default function CustomerPanel( {
	order,
	boot,
	request,
	disabled,
	onOrderUpdated,
	onApiError,
}: CustomerPanelProps ) {
	const [ billing, setBilling ] = useState< BillingFormState >( () =>
		billingFromOrder( order, boot.defaultCountry )
	);
	const [ shipping, setShipping ] = useState< OrderDeskAddress >( () =>
		shippingFromOrder( order, boot.defaultCountry )
	);
	const [ shippingSameAsBilling, setShippingSameAsBilling ] = useState(
		order.shippingSameAsBilling
	);
	const [ candidateCustomerId, setCandidateCustomerId ] = useState(
		order.customer.customerId
	);
	const [ candidateCustomerLabel, setCandidateCustomerLabel ] = useState( '' );
	const [ linkCustomer, setLinkCustomer ] = useState(
		order.customer.linkCustomer
	);
	const [ dirty, setDirty ] = useState( false );
	const [ saving, setSaving ] = useState( false );

	const [ searchTerm, setSearchTerm ] = useState( '' );
	const [ searchResults, setSearchResults ] = useState< CustomerSearchHit[] >(
		[]
	);
	const [ searching, setSearching ] = useState( false );
	const [ searchOpen, setSearchOpen ] = useState( false );
	const [ searchError, setSearchError ] = useState( '' );

	const lastOrderIdRef = useRef< number >( order.id );
	const searchSeqRef = useRef< number >( 0 );
	const searchBoxRef = useRef< HTMLDivElement | null >( null );

	const countryOptions = useMemo( () => {
		const entries = Object.entries( boot.countries || {} );
		return entries.sort( ( a, b ) => a[ 1 ].localeCompare( b[ 1 ] ) );
	}, [ boot.countries ] );

	useEffect( () => {
		const switchedOrder = lastOrderIdRef.current !== order.id;
		if ( switchedOrder || ! dirty ) {
			lastOrderIdRef.current = order.id;
			setBilling( billingFromOrder( order, boot.defaultCountry ) );
			setShipping( shippingFromOrder( order, boot.defaultCountry ) );
			setShippingSameAsBilling( order.shippingSameAsBilling );
			setCandidateCustomerId( order.customer.customerId );
			if ( switchedOrder ) {
				setCandidateCustomerLabel( '' );
				setSearchTerm( '' );
				setSearchResults( [] );
				setSearchOpen( false );
				setSearchError( '' );
			}
			setLinkCustomer( order.customer.linkCustomer );
			setDirty( false );
		}
	}, [
		order,
		order.id,
		order.customer,
		order.shipping,
		order.shippingSameAsBilling,
		boot.defaultCountry,
		dirty,
	] );

	useEffect( () => {
		function handleClickOutside( event: MouseEvent ) {
			if (
				searchBoxRef.current &&
				! searchBoxRef.current.contains( event.target as Node )
			) {
				setSearchOpen( false );
			}
		}

		document.addEventListener( 'mousedown', handleClickOutside );
		return () =>
			document.removeEventListener( 'mousedown', handleClickOutside );
	}, [] );

	useEffect( () => {
		const trimmed = searchTerm.trim();
		if ( disabled || trimmed.length < 2 ) {
			searchSeqRef.current += 1;
			setSearchResults( [] );
			setSearching( false );
			setSearchError( '' );
			return;
		}

		const seq = ++searchSeqRef.current;
		setSearching( true );
		setSearchError( '' );

		const timer = window.setTimeout( () => {
			request< { customers: CustomerSearchHit[] } >(
				'/customers/search',
				{
					method: 'GET',
					query: { term: trimmed },
				}
			)
				.then( ( res ) => {
					if ( searchSeqRef.current !== seq ) {
						return;
					}
					setSearchResults(
						Array.isArray( res.customers ) ? res.customers : []
					);
					setSearchOpen( true );
				} )
				.catch( ( err ) => {
					if ( searchSeqRef.current !== seq ) {
						return;
					}
					setSearchResults( [] );
					setSearchError(
						err instanceof Error
							? err.message
							: __(
									'Could not search customers.',
									'inline-order-editor-pro'
							  )
					);
				} )
				.finally( () => {
					if ( searchSeqRef.current === seq ) {
						setSearching( false );
					}
				} );
		}, 300 );

		return () => window.clearTimeout( timer );
	}, [ searchTerm, disabled, request ] );

	function updateBillingField(
		field: keyof BillingFormState,
		value: string
	) {
		setBilling( ( prev ) => ( { ...prev, [ field ]: value } ) );
		setDirty( true );
	}

	function updateShippingField(
		field: keyof OrderDeskAddress,
		value: string
	) {
		setShipping( ( prev ) => ( { ...prev, [ field ]: value } ) );
		setDirty( true );
	}

	function handleSelectCustomer( hit: CustomerSearchHit ) {
		setBilling( {
			firstName: hit.billing.firstName || '',
			lastName: hit.billing.lastName || '',
			email: hit.billing.email || hit.email || '',
			phone: hit.billing.phone || hit.phone || '',
			address1: hit.billing.address1 || '',
			address2: hit.billing.address2 || '',
			city: hit.billing.city || '',
			state: hit.billing.state || '',
			postcode: hit.billing.postcode || '',
			country: hit.billing.country || boot.defaultCountry || '',
		} );
		setCandidateCustomerId( hit.id );
		setCandidateCustomerLabel(
			[ hit.name, hit.email ].filter( Boolean ).join( ' · ' )
		);
		// Intentionally keep linkCustomer unchecked so Pay Link stays guest-accessible unless staff opt in.
		setLinkCustomer( false );
		setSearchTerm( '' );
		setSearchResults( [] );
		setSearchOpen( false );
		setDirty( true );
	}

	function handleClearMatch() {
		setCandidateCustomerId( 0 );
		setCandidateCustomerLabel( '' );
		setLinkCustomer( false );
		setDirty( true );
	}

	async function handleSaveCustomer( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || saving ) {
			return;
		}

		setSaving( true );
		try {
			const shouldLink = linkCustomer && candidateCustomerId > 0;
			const payload: Record< string, unknown > = {
				linkCustomer: Boolean( shouldLink ),
				customerId: shouldLink ? candidateCustomerId : 0,
				customer: billing,
				shippingSameAsBilling: Boolean( shippingSameAsBilling ),
			};

			if ( ! shippingSameAsBilling ) {
				payload.shipping = shipping;
			}

			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/customer`,
				{
					method: 'POST',
					data: payload,
				}
			);
			setDirty( false );
			setCandidateCustomerId( updated.customer.customerId );
			setLinkCustomer( updated.customer.linkCustomer );
			if ( updated.customer.customerId === 0 ) {
				setCandidateCustomerLabel( '' );
			}
			onOrderUpdated(
				updated,
				__( 'Customer details saved.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setSaving( false );
		}
	}

	const showLinkOption = candidateCustomerId > 0;
	const pendingUnlink =
		order.customer.customerId > 0 && candidateCustomerId === 0;
	const fieldPrefix = `alkamy-desk-cust-${ order.id }`;

	return (
		<section
			className="alkamy-desk-card"
			aria-labelledby={ `${ fieldPrefix }-title` }
		>
			<div className="alkamy-desk-card__header">
				<h3
					id={ `${ fieldPrefix }-title` }
					className="alkamy-desk-card__title"
				>
					{ __( 'Customer', 'inline-order-editor-pro' ) }
				</h3>
				{ dirty && (
					<span className="alkamy-desk-badge alkamy-desk-badge--unsaved">
						{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
					</span>
				) }
			</div>

			<div className="alkamy-desk-search" ref={ searchBoxRef }>
				<div className="alkamy-desk-search__anchor">
					<div className="alkamy-desk-field-group">
						<div className="alkamy-desk-field-row">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || saving
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-search` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Find existing customer',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-search` }
									type="search"
									className="alkamy-desk-field-cell__control"
									value={ searchTerm }
									disabled={ disabled || saving }
									placeholder={ __(
										'Search by name, email, or username…',
										'inline-order-editor-pro'
									) }
									onChange={ ( e ) =>
										setSearchTerm( e.target.value )
									}
									onFocus={ () => {
										if ( searchResults.length > 0 ) {
											setSearchOpen( true );
										}
									} }
									onKeyDown={ ( e ) => {
										if ( e.key === 'Escape' ) {
											setSearchOpen( false );
										}
									} }
									autoComplete="off"
								/>
							</div>
						</div>
					</div>
					{ searchOpen && ! searching && searchTerm.trim().length >= 2 && (
						<ul
							className="alkamy-desk-dropdown"
							aria-label={ __(
								'Matching customers',
								'inline-order-editor-pro'
							) }
						>
							{ searchResults.length === 0 ? (
								<li className="alkamy-desk-dropdown__empty">
									{ __(
										'No matching customers found.',
										'inline-order-editor-pro'
									) }
								</li>
							) : (
								searchResults.map( ( hit ) => (
									<li
										key={ hit.id }
										className="alkamy-desk-dropdown__item"
									>
										<button
											type="button"
											className="alkamy-desk-dropdown__btn"
											onClick={ () =>
												handleSelectCustomer( hit )
											}
										>
											<span className="alkamy-desk-dropdown__primary">
												{ hit.name || hit.email }
											</span>
											<span className="alkamy-desk-dropdown__meta">
												{ [ hit.email, hit.phone ]
													.filter( Boolean )
													.join( ' · ' ) }
											</span>
										</button>
									</li>
								) )
							) }
						</ul>
					) }
				</div>
				{ searching && (
					<p className="alkamy-desk-hint">
						{ __( 'Searching customers…', 'inline-order-editor-pro' ) }
					</p>
				) }
				{ searchError && (
					<p className="alkamy-desk-hint alkamy-desk-hint--error">
						{ searchError }
					</p>
				) }
			</div>

			<form
				className="alkamy-desk-form"
				onSubmit={ handleSaveCustomer }
				noValidate
			>
				{ showLinkOption && (
					<div className="alkamy-desk-account-link">
						<label className="alkamy-desk-checkbox">
							<input
								type="checkbox"
								checked={ linkCustomer }
								disabled={ disabled || saving }
								onChange={ ( e ) => {
									setLinkCustomer( e.target.checked );
									setDirty( true );
								} }
							/>
							<span>
								{ __(
									'Link to customer account (customer must log in to pay)',
									'inline-order-editor-pro'
								) }
							</span>
						</label>
						<div className="alkamy-desk-account-link__meta">
							<span>
								{ candidateCustomerLabel ||
									sprintf(
										/* translators: %d: WooCommerce customer user ID. */
										__(
											'Account ID #%d',
											'inline-order-editor-pro'
										),
										candidateCustomerId
									) }
							</span>
							{ ! disabled && (
								<button
									type="button"
									className="alkamy-desk-link-btn"
									disabled={ saving }
									onClick={ handleClearMatch }
								>
									{ __( 'Clear', 'inline-order-editor-pro' ) }
								</button>
							) }
						</div>
					</div>
				) }

				{ pendingUnlink && (
					<div className="alkamy-desk-account-link">
						<div className="alkamy-desk-account-link__meta">
							<span>
								{ __(
									'Customer account link will be removed when you save.',
									'inline-order-editor-pro'
								) }
							</span>
							{ ! disabled && (
								<button
									type="button"
									className="alkamy-desk-link-btn"
									disabled={ saving }
									onClick={ () => {
										setCandidateCustomerId(
											order.customer.customerId
										);
										setLinkCustomer(
											order.customer.linkCustomer
										);
										setDirty( true );
									} }
								>
									{ __( 'Undo', 'inline-order-editor-pro' ) }
								</button>
							) }
						</div>
					</div>
				) }

				<div className="alkamy-desk-field-group">
					<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-first-name` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'First name', 'inline-order-editor-pro' ) }
							</label>
							<input
								id={ `${ fieldPrefix }-first-name` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.firstName }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'firstName',
										e.target.value
									)
								}
							/>
						</div>

						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-last-name` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'Last name', 'inline-order-editor-pro' ) }
							</label>
							<input
								id={ `${ fieldPrefix }-last-name` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.lastName }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'lastName',
										e.target.value
									)
								}
							/>
						</div>
					</div>

					<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-email` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'Email', 'inline-order-editor-pro' ) }{ ' ' }
								<span className="alkamy-desk-required">*</span>{ ' ' }
								<span
									id={ `${ fieldPrefix }-email-hint` }
									className="alkamy-desk-field-cell__meta"
								>
									{ __(
										'(Required for Pay Link)',
										'inline-order-editor-pro'
									) }
								</span>
							</label>
							<input
								id={ `${ fieldPrefix }-email` }
								type="email"
								className="alkamy-desk-field-cell__control"
								value={ billing.email }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField( 'email', e.target.value )
								}
								aria-describedby={ `${ fieldPrefix }-email-hint` }
							/>
						</div>

						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-phone` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'Phone', 'inline-order-editor-pro' ) }
							</label>
							<input
								id={ `${ fieldPrefix }-phone` }
								type="tel"
								className="alkamy-desk-field-cell__control"
								value={ billing.phone }
								disabled={ disabled || saving }
								placeholder="+65 9123 4567"
								onChange={ ( e ) =>
									updateBillingField( 'phone', e.target.value )
								}
							/>
						</div>
					</div>
				</div>

				<div className="alkamy-desk-field-group">
					<div className="alkamy-desk-field-row">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-address1` }
								className="alkamy-desk-field-cell__label"
							>
								{ __(
									'Address line 1',
									'inline-order-editor-pro'
								) }
							</label>
							<input
								id={ `${ fieldPrefix }-address1` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.address1 }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'address1',
										e.target.value
									)
								}
							/>
						</div>
					</div>

					<div className="alkamy-desk-field-row">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-address2` }
								className="alkamy-desk-field-cell__label"
							>
								{ __(
									'Address line 2 (optional)',
									'inline-order-editor-pro'
								) }
							</label>
							<input
								id={ `${ fieldPrefix }-address2` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.address2 }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'address2',
										e.target.value
									)
								}
							/>
						</div>
					</div>

					<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-city` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'City', 'inline-order-editor-pro' ) }
							</label>
							<input
								id={ `${ fieldPrefix }-city` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.city }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField( 'city', e.target.value )
								}
							/>
						</div>

						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-state` }
								className="alkamy-desk-field-cell__label"
							>
								{ __(
									'State / Region',
									'inline-order-editor-pro'
								) }
							</label>
							<input
								id={ `${ fieldPrefix }-state` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.state }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField( 'state', e.target.value )
								}
							/>
						</div>
					</div>

					<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-postcode` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'Postcode', 'inline-order-editor-pro' ) }
							</label>
							<input
								id={ `${ fieldPrefix }-postcode` }
								type="text"
								className="alkamy-desk-field-cell__control"
								value={ billing.postcode }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'postcode',
										e.target.value
									)
								}
							/>
						</div>

						<div
							className={ `alkamy-desk-field-cell${
								disabled || saving
									? ' alkamy-desk-field-cell--disabled'
									: ''
							}` }
						>
							<label
								htmlFor={ `${ fieldPrefix }-country` }
								className="alkamy-desk-field-cell__label"
							>
								{ __( 'Country', 'inline-order-editor-pro' ) }
							</label>
							<select
								id={ `${ fieldPrefix }-country` }
								className="alkamy-desk-field-cell__control"
								value={ billing.country }
								disabled={ disabled || saving }
								onChange={ ( e ) =>
									updateBillingField(
										'country',
										e.target.value
									)
								}
							>
								<option value="">
									{ __(
										'Select country…',
										'inline-order-editor-pro'
									) }
								</option>
								{ countryOptions.map( ( [ code, label ] ) => (
									<option key={ code } value={ code }>
										{ label }
									</option>
								) ) }
							</select>
						</div>
					</div>
				</div>

				<label className="alkamy-desk-checkbox">
					<input
						type="checkbox"
						checked={ shippingSameAsBilling }
						disabled={ disabled || saving }
						onChange={ ( e ) => {
							setShippingSameAsBilling( e.target.checked );
							setDirty( true );
						} }
					/>
					<span>
						{ __(
							'Shipping address same as billing',
							'inline-order-editor-pro'
						) }
					</span>
				</label>

				{ ! shippingSameAsBilling && (
					<fieldset className="alkamy-desk-fieldset">
						<legend className="alkamy-desk-fieldset__legend">
							{ __(
								'Shipping address',
								'inline-order-editor-pro'
							) }
						</legend>
						<div className="alkamy-desk-field-group">
							<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-first` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'First name',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-first` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.firstName }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'firstName',
												e.target.value
											)
										}
									/>
								</div>

								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-last` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Last name',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-last` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.lastName }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'lastName',
												e.target.value
											)
										}
									/>
								</div>
							</div>

							<div className="alkamy-desk-field-row">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-addr1` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Address line 1',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-addr1` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.address1 }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'address1',
												e.target.value
											)
										}
									/>
								</div>
							</div>

							<div className="alkamy-desk-field-row">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-addr2` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Address line 2 (optional)',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-addr2` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.address2 }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'address2',
												e.target.value
											)
										}
									/>
								</div>
							</div>

							<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-city` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'City',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-city` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.city }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'city',
												e.target.value
											)
										}
									/>
								</div>

								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-state` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'State / Region',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-state` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.state }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'state',
												e.target.value
											)
										}
									/>
								</div>
							</div>

							<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-postcode` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Postcode',
											'inline-order-editor-pro'
										) }
									</label>
									<input
										id={ `${ fieldPrefix }-ship-postcode` }
										type="text"
										className="alkamy-desk-field-cell__control"
										value={ shipping.postcode }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'postcode',
												e.target.value
											)
										}
									/>
								</div>

								<div
									className={ `alkamy-desk-field-cell${
										disabled || saving
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-ship-country` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Country',
											'inline-order-editor-pro'
										) }
									</label>
									<select
										id={ `${ fieldPrefix }-ship-country` }
										className="alkamy-desk-field-cell__control"
										value={ shipping.country }
										disabled={ disabled || saving }
										onChange={ ( e ) =>
											updateShippingField(
												'country',
												e.target.value
											)
										}
									>
										<option value="">
											{ __(
												'Select country…',
												'inline-order-editor-pro'
											) }
										</option>
										{ countryOptions.map(
											( [ code, label ] ) => (
												<option
													key={ code }
													value={ code }
												>
													{ label }
												</option>
											)
										) }
									</select>
								</div>
							</div>
						</div>
					</fieldset>
				) }

				<div className="alkamy-desk-form__actions">
					<button
						type="submit"
						className="alkamy-desk-btn alkamy-desk-btn--primary"
						disabled={ disabled || saving }
					>
						{ saving
							? __( 'Saving…', 'inline-order-editor-pro' )
							: __( 'Save customer', 'inline-order-editor-pro' ) }
					</button>
				</div>
			</form>
		</section>
	);
}
