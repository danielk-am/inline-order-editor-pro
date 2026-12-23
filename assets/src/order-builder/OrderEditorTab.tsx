import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import type { FormEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	CustomSelectControl,
	Notice,
	TextareaControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { trash } from '@wordpress/icons';
import type { InvoicingNotice } from '../types';
import { extractApiError } from '../shared/apiError';
import {
	createCustomerFormSnapshot,
	isCustomerFormDirty,
} from './orderBuilderHelpers';
import { OrderSummarySidebar } from './OrderSummarySidebar';
import type {
	CustomerBillingDraft,
	CustomerFormSnapshot,
	CustomerSearchHit,
	CustomerShippingDraft,
	OrderBuilderBootPayload,
	OrderDeskLineItem,
	OrderDeskState,
	ProductSearchHit,
} from './types';

export interface OrderEditorTabProps {
	order: OrderDeskState;
	boot: OrderBuilderBootPayload;
	onOrderUpdated: ( order: OrderDeskState, notice?: string ) => void;
	onNotice: ( notice: InvoicingNotice ) => void;
	onApiError: ( error: unknown ) => void;
	onDirtyChange: ( dirty: boolean ) => void;
}

type EditableField = 'name' | 'quantity' | 'price' | 'total';

interface EditingCell {
	itemId: number;
	field: EditableField;
	value: string;
	originalValue: string;
}

interface SelectOption {
	key: string;
	name: string;
}

function itemTypeLabel( type: OrderDeskLineItem[ 'type' ] ): string {
	if ( type === 'fee' ) {
		return __( 'Fee / Discount', 'inline-order-editor-pro' );
	}
	if ( type === 'shipping' ) {
		return __( 'Delivery', 'inline-order-editor-pro' );
	}
	return '';
}

export function OrderEditorTab( {
	order,
	boot,
	onOrderUpdated,
	onNotice,
	onApiError,
	onDirtyChange,
}: OrderEditorTabProps ) {
	const cleanNs = ( boot.restOrderNamespace || 'alkamy-order-editor/v1' ).replace(
		/^\/+|\/+$/g,
		''
	);

	const [ savedCustomer, setSavedCustomer ] = useState< CustomerFormSnapshot >(
		() => createCustomerFormSnapshot( order, boot.defaultCountry )
	);
	const [ customerDraft, setCustomerDraft ] = useState< CustomerFormSnapshot >(
		() => createCustomerFormSnapshot( order, boot.defaultCountry )
	);
	const [ candidateLabel, setCandidateLabel ] = useState( '' );
	const [ savingCustomer, setSavingCustomer ] = useState( false );

	const [ customerTerm, setCustomerTerm ] = useState( '' );
	const [ customerResults, setCustomerResults ] = useState< CustomerSearchHit[] >(
		[]
	);
	const [ searchingCustomers, setSearchingCustomers ] = useState( false );
	const [ customerSearchOpen, setCustomerSearchOpen ] = useState( false );
	const [ customerSearchError, setCustomerSearchError ] = useState( '' );

	const [ busyItems, setBusyItems ] = useState( false );
	const [ productTerm, setProductTerm ] = useState( '' );
	const [ productResults, setProductResults ] = useState< ProductSearchHit[] >(
		[]
	);
	const [ searchingProducts, setSearchingProducts ] = useState( false );
	const [ productSearchOpen, setProductSearchOpen ] = useState( false );
	const [ productSearchError, setProductSearchError ] = useState( '' );

	const [ activeSubform, setActiveSubform ] = useState<
		'none' | 'custom' | 'delivery' | 'discount'
	>( 'none' );
	const [ customName, setCustomName ] = useState( '' );
	const [ customQty, setCustomQty ] = useState( '1' );
	const [ customPrice, setCustomPrice ] = useState( '' );
	const [ customNote, setCustomNote ] = useState( '' );
	const [ customTaxClass, setCustomTaxClass ] = useState( '' );

	const [ deliveryName, setDeliveryName ] = useState< string >(
		__( 'Delivery', 'inline-order-editor-pro' )
	);
	const [ deliveryAmount, setDeliveryAmount ] = useState( '' );

	const [ discountAmount, setDiscountAmount ] = useState( '' );
	const [ discountLabel, setDiscountLabel ] = useState( '' );

	const [ editingCell, setEditingCell ] = useState< EditingCell | null >(
		null
	);
	const committedCellRef = useRef( false );

	const [ termsDraft, setTermsDraft ] = useState( order.terms );
	const [ savingTerms, setSavingTerms ] = useState( false );

	const lastOrderIdRef = useRef( order.id );
	const customerDirtyRef = useRef( false );
	const termsDirtyRef = useRef( false );
	const customerSeqRef = useRef( 0 );
	const productSeqRef = useRef( 0 );
	const customerBoxRef = useRef< HTMLDivElement | null >( null );
	const productBoxRef = useRef< HTMLDivElement | null >( null );

	const customerDirty = useMemo(
		() => isCustomerFormDirty( savedCustomer, customerDraft ),
		[ customerDraft, savedCustomer ]
	);
	const termsDirty = termsDraft !== order.terms;
	customerDirtyRef.current = customerDirty;
	termsDirtyRef.current = termsDirty;

	useEffect( () => {
		onDirtyChange( customerDirty || termsDirty );
	}, [ customerDirty, onDirtyChange, termsDirty ] );

	useEffect( () => {
		return () => {
			onDirtyChange( false );
		};
	}, [ onDirtyChange ] );

	useEffect( () => {
		const switchedOrder = lastOrderIdRef.current !== order.id;
		const freshSnapshot = createCustomerFormSnapshot(
			order,
			boot.defaultCountry
		);
		if ( switchedOrder ) {
			lastOrderIdRef.current = order.id;
			setSavedCustomer( freshSnapshot );
			setCustomerDraft( freshSnapshot );
			setCandidateLabel( '' );
			setCustomerTerm( '' );
			setCustomerResults( [] );
			setCustomerSearchOpen( false );
			setCustomerSearchError( '' );
			setProductTerm( '' );
			setProductResults( [] );
			setProductSearchOpen( false );
			setProductSearchError( '' );
			setActiveSubform( 'none' );
			setEditingCell( null );
			setTermsDraft( order.terms );
			return;
		}
		setSavedCustomer( freshSnapshot );
		if ( ! customerDirtyRef.current ) {
			setCustomerDraft( freshSnapshot );
		}
	}, [ boot.defaultCountry, order ] );

	useEffect( () => {
		if ( ! termsDirtyRef.current ) {
			setTermsDraft( order.terms );
		}
	}, [ order.terms ] );

	useEffect( () => {
		function handleMouseDown( event: MouseEvent ) {
			const target = event.target as Node;
			if (
				customerBoxRef.current &&
				! customerBoxRef.current.contains( target )
			) {
				setCustomerSearchOpen( false );
			}
			if (
				productBoxRef.current &&
				! productBoxRef.current.contains( target )
			) {
				setProductSearchOpen( false );
			}
		}

		document.addEventListener( 'mousedown', handleMouseDown );
		return () => document.removeEventListener( 'mousedown', handleMouseDown );
	}, [] );

	const disabled = ! order.editable;

	useEffect( () => {
		const trimmed = customerTerm.trim();
		if ( disabled || trimmed.length < 2 ) {
			customerSeqRef.current += 1;
			setCustomerResults( [] );
			setSearchingCustomers( false );
			setCustomerSearchError( '' );
			return;
		}

		const seq = ++customerSeqRef.current;
		setSearchingCustomers( true );
		setCustomerSearchError( '' );

		const timer = window.setTimeout( () => {
			apiFetch< { customers: CustomerSearchHit[] } >( {
				path: `/${ cleanNs }/customers/search?term=${ encodeURIComponent( trimmed ) }`,
				method: 'GET',
			} )
				.then( ( res ) => {
					if ( customerSeqRef.current !== seq ) {
						return;
					}
					setCustomerResults(
						Array.isArray( res.customers ) ? res.customers : []
					);
					setCustomerSearchOpen( true );
				} )
				.catch( ( error ) => {
					if ( customerSeqRef.current !== seq ) {
						return;
					}
					setCustomerResults( [] );
					setCustomerSearchError(
						extractApiError(
							error,
							__(
								'Could not search customers.',
								'inline-order-editor-pro'
							)
						)
					);
				} )
				.finally( () => {
					if ( customerSeqRef.current === seq ) {
						setSearchingCustomers( false );
					}
				} );
		}, 250 );

		return () => window.clearTimeout( timer );
	}, [ cleanNs, customerTerm, disabled ] );

	useEffect( () => {
		const trimmed = productTerm.trim();
		if ( disabled || trimmed.length < 2 ) {
			productSeqRef.current += 1;
			setProductResults( [] );
			setSearchingProducts( false );
			setProductSearchError( '' );
			return;
		}

		const seq = ++productSeqRef.current;
		setSearchingProducts( true );
		setProductSearchError( '' );

		const timer = window.setTimeout( () => {
			apiFetch< { products: ProductSearchHit[] } >( {
				path: `/${ cleanNs }/products/search?term=${ encodeURIComponent( trimmed ) }`,
				method: 'GET',
			} )
				.then( ( res ) => {
					if ( productSeqRef.current !== seq ) {
						return;
					}
					setProductResults(
						Array.isArray( res.products ) ? res.products : []
					);
					setProductSearchOpen( true );
				} )
				.catch( ( error ) => {
					if ( productSeqRef.current !== seq ) {
						return;
					}
					setProductResults( [] );
					setProductSearchError(
						extractApiError(
							error,
							__(
								'Could not search products.',
								'inline-order-editor-pro'
							)
						)
					);
				} )
				.finally( () => {
					if ( productSeqRef.current === seq ) {
						setSearchingProducts( false );
					}
				} );
		}, 250 );

		return () => window.clearTimeout( timer );
	}, [ cleanNs, disabled, productTerm ] );

	const countryOptions = useMemo(
		() =>
			Object.entries( boot.countries || {} ).sort( ( a, b ) =>
				a[ 1 ].localeCompare( b[ 1 ] )
			),
		[ boot.countries ]
	);

	const taxClassOptions = useMemo< SelectOption[] >(
		() =>
			( boot.taxClasses || [] ).map( ( item ) => ( {
				key: item.slug,
				name: item.label,
			} ) ),
		[ boot.taxClasses ]
	);

	const termsPresetOptions = useMemo< SelectOption[] >( () => {
		const options: SelectOption[] = [
			{
				key: '__placeholder__',
				name: __( 'Apply preset…', 'inline-order-editor-pro' ),
			},
		];
		if ( boot.defaultTerms && boot.defaultTerms.trim() !== '' ) {
			options.push( {
				key: '__default__',
				name: __( 'Default terms', 'inline-order-editor-pro' ),
			} );
		}
		( boot.savedTerms || [] ).forEach( ( preset, index ) => {
			if ( preset.name && preset.text ) {
				options.push( {
					key: `saved:${ index }`,
					name: preset.name,
				} );
			}
		} );
		return options;
	}, [ boot.defaultTerms, boot.savedTerms ] );

	const updateBilling = useCallback(
		( field: keyof CustomerBillingDraft, value: string ) => {
			setCustomerDraft( ( prev ) => ( {
				...prev,
				billing: { ...prev.billing, [ field ]: value },
			} ) );
		},
		[]
	);

	const updateShipping = useCallback(
		( field: keyof CustomerShippingDraft, value: string ) => {
			setCustomerDraft( ( prev ) => ( {
				...prev,
				shipping: { ...prev.shipping, [ field ]: value },
			} ) );
		},
		[]
	);

	function handleSelectCustomer( hit: CustomerSearchHit ) {
		const hasShipping = Boolean(
			hit.shipping &&
				Object.values( hit.shipping ).some(
					( value ) => typeof value === 'string' && value.trim() !== ''
				)
		);
		const nextShipping: CustomerShippingDraft =
			hasShipping && hit.shipping
				? {
						firstName: hit.shipping.firstName || '',
						lastName: hit.shipping.lastName || '',
						company: hit.shipping.company || '',
						address1: hit.shipping.address1 || '',
						address2: hit.shipping.address2 || '',
						city: hit.shipping.city || '',
						state: hit.shipping.state || '',
						postcode: hit.shipping.postcode || '',
						country: hit.shipping.country || boot.defaultCountry || '',
					}
				: { ...customerDraft.shipping };

		const nextBilling: CustomerBillingDraft = {
			firstName: hit.billing.firstName || '',
			lastName: hit.billing.lastName || '',
			company: hit.billing.company || '',
			email: hit.billing.email || hit.email || '',
			phone: hit.billing.phone || hit.phone || '',
			address1: hit.billing.address1 || '',
			address2: hit.billing.address2 || '',
			city: hit.billing.city || '',
			state: hit.billing.state || '',
			postcode: hit.billing.postcode || '',
			country: hit.billing.country || boot.defaultCountry || '',
		};

		const shippingMatchesBilling =
			hasShipping &&
			nextShipping.firstName === nextBilling.firstName &&
			nextShipping.lastName === nextBilling.lastName &&
			nextShipping.company === nextBilling.company &&
			nextShipping.address1 === nextBilling.address1 &&
			nextShipping.address2 === nextBilling.address2 &&
			nextShipping.city === nextBilling.city &&
			nextShipping.state === nextBilling.state &&
			nextShipping.postcode === nextBilling.postcode &&
			nextShipping.country === nextBilling.country;

		setCustomerDraft( {
			customerId: hit.id,
			// Keep account link opt-in so Pay Links remain guest-accessible by default.
			linkCustomer: false,
			shippingSameAsBilling: ! hasShipping || shippingMatchesBilling,
			billing: nextBilling,
			shipping: nextShipping,
		} );
		setCandidateLabel( [ hit.name, hit.email ].filter( Boolean ).join( ' · ' ) );
		setCustomerTerm( '' );
		setCustomerResults( [] );
		setCustomerSearchOpen( false );
	}

	async function handleSaveCustomer( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || savingCustomer ) {
			return;
		}

		setSavingCustomer( true );
		try {
			const shouldLink =
				customerDraft.linkCustomer && customerDraft.customerId > 0;
			const data: Record< string, unknown > = {
				linkCustomer: shouldLink,
				customerId: shouldLink ? customerDraft.customerId : 0,
				customer: customerDraft.billing,
				shippingSameAsBilling: customerDraft.shippingSameAsBilling,
			};
			if ( ! customerDraft.shippingSameAsBilling ) {
				data.shipping = customerDraft.shipping;
			}

			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/customer`,
				method: 'POST',
				data,
			} );
			const freshSnapshot = createCustomerFormSnapshot(
				updated,
				boot.defaultCountry
			);
			setSavedCustomer( freshSnapshot );
			setCustomerDraft( freshSnapshot );
			if ( updated.customer.customerId === 0 ) {
				setCandidateLabel( '' );
			}
			onOrderUpdated(
				updated,
				__( 'Customer details saved.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setSavingCustomer( false );
		}
	}

	async function handleAddProduct( hit: ProductSearchHit ) {
		if ( disabled || busyItems ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/items`,
				method: 'POST',
				data: {
					kind: 'product',
					productId: hit.id,
					quantity: 1,
					hash: order.hash,
				},
			} );
			setProductTerm( '' );
			setProductResults( [] );
			setProductSearchOpen( false );
			onOrderUpdated(
				updated,
				sprintf(
					/* translators: %s: Product name */
					__( 'Added %s.', 'inline-order-editor-pro' ),
					hit.name
				)
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	async function handleAddCustomItem( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busyItems ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/items`,
				method: 'POST',
				data: {
					kind: 'custom',
					name: customName.trim(),
					quantity: customQty.trim() || '1',
					price: customPrice.trim() || '0',
					note: customNote.trim(),
					taxClass: customTaxClass,
					hash: order.hash,
				},
			} );
			setCustomName( '' );
			setCustomQty( '1' );
			setCustomPrice( '' );
			setCustomNote( '' );
			setCustomTaxClass( '' );
			setActiveSubform( 'none' );
			onOrderUpdated(
				updated,
				__( 'Custom item added.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	async function handleAddDelivery( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busyItems ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/items`,
				method: 'POST',
				data: {
					kind: 'delivery',
					name:
						deliveryName.trim() || __( 'Delivery', 'inline-order-editor-pro' ),
					amount: deliveryAmount.trim() || '0',
					hash: order.hash,
				},
			} );
			setDeliveryName( __( 'Delivery', 'inline-order-editor-pro' ) );
			setDeliveryAmount( '' );
			setActiveSubform( 'none' );
			onOrderUpdated(
				updated,
				__( 'Delivery fee added.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	async function handleAddDiscount( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busyItems || ! discountAmount.trim() ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/discount`,
				method: 'POST',
				data: {
					amount: discountAmount.trim(),
					label: discountLabel.trim(),
					hash: order.hash,
				},
			} );
			setDiscountAmount( '' );
			setDiscountLabel( '' );
			setActiveSubform( 'none' );
			onOrderUpdated(
				updated,
				__( 'Discount applied.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	function startEdit(
		item: OrderDeskLineItem,
		field: EditableField,
		value: string
	) {
		if ( disabled || busyItems || ! item.fields.includes( field ) ) {
			return;
		}
		committedCellRef.current = false;
		setEditingCell( {
			itemId: item.id,
			field,
			value,
			originalValue: value,
		} );
	}

	async function commitEdit() {
		if ( committedCellRef.current || ! editingCell ) {
			return;
		}
		committedCellRef.current = true;
		const cell = editingCell;
		setEditingCell( null );

		const nextValue = cell.value.trim();
		if ( nextValue === cell.originalValue.trim() ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/items/${ cell.itemId }`,
				method: 'PATCH',
				data: {
					field: cell.field,
					value: nextValue,
					hash: order.hash,
				},
			} );
			onOrderUpdated(
				updated,
				__( 'Line item updated.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	async function handleRemoveItem( item: OrderDeskLineItem ) {
		if ( disabled || busyItems ) {
			return;
		}

		setBusyItems( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/items/${ item.id }?hash=${ encodeURIComponent( order.hash ) }`,
				method: 'DELETE',
				data: { hash: order.hash },
			} );
			onOrderUpdated(
				updated,
				sprintf(
					/* translators: %s: Removed line name */
					__( 'Removed %s.', 'inline-order-editor-pro' ),
					item.name
				)
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setBusyItems( false );
		}
	}

	async function handleSaveTerms() {
		if ( disabled || savingTerms ) {
			return;
		}

		setSavingTerms( true );
		try {
			const updated = await apiFetch< OrderDeskState >( {
				path: `/${ cleanNs }/orders/${ order.id }/terms`,
				method: 'POST',
				data: { terms: termsDraft },
			} );
			setTermsDraft( updated.terms );
			onOrderUpdated(
				updated,
				__( 'Order terms saved.', 'inline-order-editor-pro' )
			);
		} catch ( error ) {
			onApiError( error );
		} finally {
			setSavingTerms( false );
		}
	}

	function handleApplyTermsPreset( key: string ) {
		if ( key === '__default__' ) {
			setTermsDraft( boot.defaultTerms );
			onNotice( {
				status: 'info',
				message: __(
					'Default terms applied. Click Save terms to update this order.',
					'inline-order-editor-pro'
				),
			} );
			return;
		}
		if ( key.startsWith( 'saved:' ) ) {
			const index = Number.parseInt( key.slice( 6 ), 10 );
			const preset = boot.savedTerms[ index ];
			if ( preset?.text ) {
				setTermsDraft( preset.text );
				onNotice( {
					status: 'info',
					message: sprintf(
						/* translators: %s: Saved terms preset name */
						__(
							'Applied "%s". Click Save terms to update this order.',
							'inline-order-editor-pro'
						),
						preset.name
					),
				} );
			}
		}
	}

	function renderEditableCell(
		item: OrderDeskLineItem,
		field: EditableField,
		rawValue: string,
		displayValue: string,
		numeric = false
	) {
		const isEditing =
			editingCell?.itemId === item.id && editingCell.field === field;
		const canEdit = ! disabled && item.fields.includes( field );

		if ( isEditing ) {
			return (
				<input
					type="text"
					inputMode={ numeric ? 'decimal' : 'text' }
					className="alkamy-ob-inline-input"
					value={ editingCell.value }
					autoFocus
					aria-label={ sprintf(
						/* translators: 1: Field name, 2: Item name */
						__( 'Edit %1$s for %2$s', 'inline-order-editor-pro' ),
						field,
						item.name
					) }
					onFocus={ ( event ) => event.currentTarget.select() }
					onChange={ ( event ) =>
						setEditingCell( ( prev ) =>
							prev ? { ...prev, value: event.target.value } : null
						)
					}
					onBlur={ () => {
						void commitEdit();
					} }
					onKeyDown={ ( event ) => {
						if ( event.key === 'Enter' ) {
							event.preventDefault();
							void commitEdit();
						} else if ( event.key === 'Escape' ) {
							event.preventDefault();
							committedCellRef.current = true;
							setEditingCell( null );
						}
					} }
				/>
			);
		}

		if ( ! canEdit ) {
			return <span>{ displayValue || '—' }</span>;
		}

		return (
			<button
				type="button"
				className="alkamy-ob-cell-btn"
				disabled={ busyItems }
				title={ __( 'Click to edit', 'inline-order-editor-pro' ) }
				onClick={ () => startEdit( item, field, rawValue ) }
			>
				{ displayValue || '—' }
			</button>
		);
	}

	const fieldPrefix = `alkamy-ob-${ order.id }`;
	const customerDisabled = disabled || savingCustomer;
	const itemsDisabled = disabled || busyItems;
	const selectedTaxOption =
		taxClassOptions.find( ( opt ) => opt.key === customTaxClass ) ??
		taxClassOptions[ 0 ];

	return (
		<div className="alkamy-ob-workspace">
			<div className="alkamy-ob-editor">
				{ ! order.editable && order.lockedReason && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="info" isDismissible={ false }>
							{ order.lockedReason }
						</Notice>
					</div>
				) }

				<section className="alkamy-inv-section">
					<div className="alkamy-doc-section-header">
						<div>
							<h2>{ __( 'Customer & shipping', 'inline-order-editor-pro' ) }</h2>
						</div>
						{ customerDirty && (
							<span className="alkamy-inv-unsaved" role="status">
								{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
							</span>
						) }
					</div>

					<div className="alkamy-ob-search" ref={ customerBoxRef }>
						<div className="alkamy-ob-field-group">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-customer-search` }
								>
									{ __(
										'Find existing customer',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-customer-search` }
									type="search"
									className="alkamy-ob-field-cell__input"
									value={ customerTerm }
									disabled={ customerDisabled }
									autoComplete="off"
									placeholder={ __(
										'Search by name, email, or username…',
										'inline-order-editor-pro'
									) }
									onChange={ ( event ) =>
										setCustomerTerm( event.target.value )
									}
									onFocus={ () => {
										if ( customerResults.length > 0 ) {
											setCustomerSearchOpen( true );
										}
									} }
									onKeyDown={ ( event ) => {
										if ( event.key === 'Escape' ) {
											setCustomerSearchOpen( false );
										}
									} }
								/>
							</div>
						</div>

						{ customerSearchOpen &&
							! searchingCustomers &&
							customerTerm.trim().length >= 2 && (
								<ul
									className="alkamy-ob-dropdown"
									aria-label={ __(
										'Matching customers',
										'inline-order-editor-pro'
									) }
								>
									{ customerResults.length === 0 ? (
										<li className="alkamy-ob-dropdown__empty">
											{ __(
												'No matching customers found.',
												'inline-order-editor-pro'
											) }
										</li>
									) : (
										customerResults.map( ( hit ) => (
											<li key={ hit.id } className="alkamy-ob-dropdown__item">
												<button
													type="button"
													className="alkamy-ob-dropdown__btn"
													onClick={ () => handleSelectCustomer( hit ) }
												>
													<span className="alkamy-ob-dropdown__primary">
														{ hit.name || hit.email }
													</span>
													<span className="alkamy-ob-dropdown__meta">
														{ [
															hit.billing.company,
															hit.email,
															hit.phone,
														]
															.filter( Boolean )
															.join( ' · ' ) }
													</span>
												</button>
											</li>
										) )
									) }
								</ul>
							) }
						{ searchingCustomers && (
							<p className="alkamy-inv-help">
								{ __( 'Searching customers…', 'inline-order-editor-pro' ) }
							</p>
						) }
						{ customerSearchError && (
							<p className="alkamy-inv-help alkamy-ob-error-text">
								{ customerSearchError }
							</p>
						) }
					</div>

					<form onSubmit={ handleSaveCustomer } noValidate>
						{ customerDraft.customerId > 0 && (
							<div className="alkamy-ob-account-link">
								<ToggleControl
									__nextHasNoMarginBottom
									label={ __(
										'Link to customer account (customer must log in to pay)',
										'inline-order-editor-pro'
									) }
									checked={ customerDraft.linkCustomer }
									disabled={ customerDisabled }
									onChange={ ( checked ) =>
										setCustomerDraft( ( prev ) => ( {
											...prev,
											linkCustomer: checked,
										} ) )
									}
								/>
								<div className="alkamy-ob-account-link__meta">
									<span>
										{ candidateLabel ||
											sprintf(
												/* translators: %d: WooCommerce customer user ID */
												__( 'Account ID #%d', 'inline-order-editor-pro' ),
												customerDraft.customerId
											) }
									</span>
									<Button
										size="small"
										variant="tertiary"
										disabled={ customerDisabled }
										onClick={ () => {
											setCustomerDraft( ( prev ) => ( {
												...prev,
												customerId: 0,
												linkCustomer: false,
											} ) );
											setCandidateLabel( '' );
										} }
									>
										{ __( 'Clear', 'inline-order-editor-pro' ) }
									</Button>
								</div>
							</div>
						) }

						{ order.customer.customerId > 0 &&
							customerDraft.customerId === 0 && (
								<div className="alkamy-ob-account-link">
									<div className="alkamy-ob-account-link__meta">
										<span>
											{ __(
												'Customer account link will be removed when you save.',
												'inline-order-editor-pro'
											) }
										</span>
										<Button
											size="small"
											variant="tertiary"
											disabled={ customerDisabled }
											onClick={ () =>
												setCustomerDraft( ( prev ) => ( {
													...prev,
													customerId: order.customer.customerId,
													linkCustomer: order.customer.linkCustomer,
												} ) )
											}
										>
											{ __( 'Undo', 'inline-order-editor-pro' ) }
										</Button>
									</div>
								</div>
							) }

						<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-2">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-first-name` }
								>
									{ __( 'First name', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-first-name` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.firstName }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'firstName', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-last-name` }
								>
									{ __( 'Last name', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-last-name` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.lastName }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'lastName', event.target.value )
									}
								/>
							</div>
						</div>

						<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-2">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-email` }
								>
									{ __( 'Email *', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-email` }
									type="email"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.email }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'email', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-phone` }
								>
									{ __( 'Phone', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-phone` }
									type="tel"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.phone }
									disabled={ customerDisabled }
									placeholder="+65 9123 4567"
									onChange={ ( event ) =>
										updateBilling( 'phone', event.target.value )
									}
								/>
							</div>
						</div>

						<div className="alkamy-ob-field-group">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-company` }
								>
									{ __( 'Company', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-company` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.company }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'company', event.target.value )
									}
								/>
							</div>
						</div>

						<div className="alkamy-ob-field-group">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-address1` }
								>
									{ __( 'Street address', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-address1` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.address1 }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'address1', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-address2` }
								>
									{ __(
										'Apartment, suite, etc. (optional)',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-address2` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.address2 }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'address2', event.target.value )
									}
								/>
							</div>
						</div>

						<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-4">
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-city` }
								>
									{ __( 'City', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-city` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.city }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'city', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-state` }
								>
									{ __( 'State', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-state` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.state }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'state', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-postcode` }
								>
									{ __( 'Postcode', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-postcode` }
									type="text"
									className="alkamy-ob-field-cell__input"
									value={ customerDraft.billing.postcode }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'postcode', event.target.value )
									}
								/>
							</div>
							<div
								className={ `alkamy-ob-field-cell${
									customerDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-country` }
								>
									{ __( 'Country', 'inline-order-editor-pro' ) }
								</label>
								<select
									id={ `${ fieldPrefix }-country` }
									className="alkamy-ob-field-cell__input alkamy-ob-field-cell__select"
									value={ customerDraft.billing.country }
									disabled={ customerDisabled }
									onChange={ ( event ) =>
										updateBilling( 'country', event.target.value )
									}
								>
									<option value="">
										{ __( 'Select…', 'inline-order-editor-pro' ) }
									</option>
									{ countryOptions.map( ( [ code, label ] ) => (
										<option key={ code } value={ code }>
											{ label }
										</option>
									) ) }
								</select>
							</div>
						</div>

						<div className="alkamy-ob-section-actions">
							<ToggleControl
								__nextHasNoMarginBottom
								label={ __(
									'Shipping same as billing',
									'inline-order-editor-pro'
								) }
								checked={ customerDraft.shippingSameAsBilling }
								disabled={ customerDisabled }
								onChange={ ( checked ) =>
									setCustomerDraft( ( prev ) => ( {
										...prev,
										shippingSameAsBilling: checked,
									} ) )
								}
							/>
							<Button
								size="compact"
								variant={ customerDirty ? 'primary' : 'secondary' }
								type="submit"
								disabled={ customerDisabled || ! customerDirty }
								isBusy={ savingCustomer }
							>
								{ __( 'Save customer', 'inline-order-editor-pro' ) }
							</Button>
						</div>

						{ ! customerDraft.shippingSameAsBilling && (
							<div className="alkamy-ob-shipping-block">
								<h3>{ __( 'Shipping address', 'inline-order-editor-pro' ) }</h3>
								<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-2">
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-first` }
										>
											{ __( 'First name', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-first` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.firstName }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'firstName', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-last` }
										>
											{ __( 'Last name', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-last` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.lastName }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'lastName', event.target.value )
											}
										/>
									</div>
								</div>

								<div className="alkamy-ob-field-group">
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-company` }
										>
											{ __( 'Company', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-company` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.company }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'company', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-address1` }
										>
											{ __( 'Street address', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-address1` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.address1 }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'address1', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-address2` }
										>
											{ __(
												'Apartment, suite, etc. (optional)',
												'inline-order-editor-pro'
											) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-address2` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.address2 }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'address2', event.target.value )
											}
										/>
									</div>
								</div>

								<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-4">
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-city` }
										>
											{ __( 'City', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-city` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.city }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'city', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-state` }
										>
											{ __( 'State', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-state` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.state }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'state', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-postcode` }
										>
											{ __( 'Postcode', 'inline-order-editor-pro' ) }
										</label>
										<input
											id={ `${ fieldPrefix }-ship-postcode` }
											type="text"
											className="alkamy-ob-field-cell__input"
											value={ customerDraft.shipping.postcode }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'postcode', event.target.value )
											}
										/>
									</div>
									<div
										className={ `alkamy-ob-field-cell${
											customerDisabled ? ' is-disabled' : ''
										}` }
									>
										<label
											className="alkamy-ob-field-cell__label"
											htmlFor={ `${ fieldPrefix }-ship-country` }
										>
											{ __( 'Country', 'inline-order-editor-pro' ) }
										</label>
										<select
											id={ `${ fieldPrefix }-ship-country` }
											className="alkamy-ob-field-cell__input alkamy-ob-field-cell__select"
											value={ customerDraft.shipping.country }
											disabled={ customerDisabled }
											onChange={ ( event ) =>
												updateShipping( 'country', event.target.value )
											}
										>
											<option value="">
												{ __( 'Select…', 'inline-order-editor-pro' ) }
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
						) }
					</form>
				</section>

				<section className="alkamy-inv-section">
					<div className="alkamy-doc-section-header">
						<h2>{ __( 'Items & discounts', 'inline-order-editor-pro' ) }</h2>
						<div className="alkamy-ob-toolbar">
							<Button
								size="compact"
								variant={ activeSubform === 'custom' ? 'primary' : 'secondary' }
								disabled={ itemsDisabled }
								aria-expanded={ activeSubform === 'custom' }
								onClick={ () =>
									setActiveSubform( ( prev ) =>
										prev === 'custom' ? 'none' : 'custom'
									)
								}
							>
								{ __( 'Custom item', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								size="compact"
								variant={
									activeSubform === 'delivery' ? 'primary' : 'secondary'
								}
								disabled={ itemsDisabled }
								aria-expanded={ activeSubform === 'delivery' }
								onClick={ () =>
									setActiveSubform( ( prev ) =>
										prev === 'delivery' ? 'none' : 'delivery'
									)
								}
							>
								{ __( 'Delivery fee', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								size="compact"
								variant={
									activeSubform === 'discount' ? 'primary' : 'secondary'
								}
								disabled={ itemsDisabled }
								aria-expanded={ activeSubform === 'discount' }
								onClick={ () =>
									setActiveSubform( ( prev ) =>
										prev === 'discount' ? 'none' : 'discount'
									)
								}
							>
								{ __( 'Discount', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</div>

					<div className="alkamy-ob-search" ref={ productBoxRef }>
						<div className="alkamy-ob-field-group">
							<div
								className={ `alkamy-ob-field-cell${
									itemsDisabled ? ' is-disabled' : ''
								}` }
							>
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `${ fieldPrefix }-product-search` }
								>
									{ __(
										'Add catalogue product or variation',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-product-search` }
									type="search"
									className="alkamy-ob-field-cell__input"
									value={ productTerm }
									disabled={ itemsDisabled }
									autoComplete="off"
									placeholder={ __(
										'Search by product name or SKU…',
										'inline-order-editor-pro'
									) }
									onChange={ ( event ) =>
										setProductTerm( event.target.value )
									}
									onFocus={ () => {
										if ( productResults.length > 0 ) {
											setProductSearchOpen( true );
										}
									} }
									onKeyDown={ ( event ) => {
										if ( event.key === 'Escape' ) {
											setProductSearchOpen( false );
										}
									} }
								/>
							</div>
						</div>

						{ productSearchOpen &&
							! searchingProducts &&
							productTerm.trim().length >= 2 && (
								<ul
									className="alkamy-ob-dropdown"
									aria-label={ __(
										'Matching products',
										'inline-order-editor-pro'
									) }
								>
									{ productResults.length === 0 ? (
										<li className="alkamy-ob-dropdown__empty">
											{ __(
												'No matching products found.',
												'inline-order-editor-pro'
											) }
										</li>
									) : (
										productResults.map( ( hit ) => (
											<li
												key={ hit.id }
												className="alkamy-ob-dropdown__item alkamy-ob-dropdown__item--row"
											>
												<div className="alkamy-ob-dropdown__info">
													<span className="alkamy-ob-dropdown__primary">
														{ hit.name }
													</span>
													<span className="alkamy-ob-dropdown__meta">
														{ [
															hit.sku ? `SKU: ${ hit.sku }` : '',
															hit.price,
															hit.stock,
														]
															.filter( Boolean )
															.join( ' · ' ) }
													</span>
												</div>
												<Button
													size="compact"
													variant="primary"
													disabled={ itemsDisabled }
													onClick={ () => {
														void handleAddProduct( hit );
													} }
												>
													{ __( 'Add', 'inline-order-editor-pro' ) }
												</Button>
											</li>
										) )
									) }
								</ul>
							) }
						{ searchingProducts && (
							<p className="alkamy-inv-help">
								{ __( 'Searching products…', 'inline-order-editor-pro' ) }
							</p>
						) }
						{ productSearchError && (
							<p className="alkamy-inv-help alkamy-ob-error-text">
								{ productSearchError }
							</p>
						) }
					</div>

					{ activeSubform === 'custom' && (
						<form className="alkamy-ob-subform" onSubmit={ handleAddCustomItem }>
							<h3>{ __( 'Add custom item', 'inline-order-editor-pro' ) }</h3>
							<div className="alkamy-ob-subform__grid">
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'Item name', 'inline-order-editor-pro' ) }
									value={ customName }
									disabled={ itemsDisabled }
									required
									onChange={ setCustomName }
								/>
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'Quantity', 'inline-order-editor-pro' ) }
									value={ customQty }
									disabled={ itemsDisabled }
									required
									onChange={ setCustomQty }
								/>
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ sprintf(
										/* translators: %s: Currency symbol */
										__( 'Unit price (%s)', 'inline-order-editor-pro' ),
										boot.currencySymbol
									) }
									value={ customPrice }
									disabled={ itemsDisabled }
									required
									placeholder="0.00"
									onChange={ setCustomPrice }
								/>
								{ taxClassOptions.length > 0 && (
									<fieldset
										className="alkamy-ob-select-fieldset"
										disabled={ itemsDisabled }
									>
										<CustomSelectControl
											__next40pxDefaultSize
											label={ __( 'Tax class', 'inline-order-editor-pro' ) }
											options={ taxClassOptions }
											value={ selectedTaxOption }
											onChange={ ( { selectedItem } ) => {
												if ( itemsDisabled ) {
													return;
												}
												if ( selectedItem ) {
													setCustomTaxClass( selectedItem.key );
												}
											} }
										/>
									</fieldset>
								) }
							</div>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Note (optional)', 'inline-order-editor-pro' ) }
								value={ customNote }
								disabled={ itemsDisabled }
								onChange={ setCustomNote }
							/>
							<div className="alkamy-ob-subform__actions">
								<Button
									size="compact"
									variant="tertiary"
									disabled={ busyItems }
									onClick={ () => setActiveSubform( 'none' ) }
								>
									{ __( 'Cancel', 'inline-order-editor-pro' ) }
								</Button>
								<Button
									size="compact"
									variant="primary"
									type="submit"
									disabled={ itemsDisabled || ! customName.trim() }
									isBusy={ busyItems }
								>
									{ __( 'Add custom item', 'inline-order-editor-pro' ) }
								</Button>
							</div>
						</form>
					) }

					{ activeSubform === 'delivery' && (
						<form className="alkamy-ob-subform" onSubmit={ handleAddDelivery }>
							<h3>{ __( 'Add delivery fee', 'inline-order-editor-pro' ) }</h3>
							<div className="alkamy-ob-subform__grid">
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'Label', 'inline-order-editor-pro' ) }
									value={ deliveryName }
									disabled={ itemsDisabled }
									onChange={ setDeliveryName }
								/>
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ sprintf(
										/* translators: %s: Currency symbol */
										__( 'Amount (%s)', 'inline-order-editor-pro' ),
										boot.currencySymbol
									) }
									value={ deliveryAmount }
									disabled={ itemsDisabled }
									required
									placeholder="0.00"
									onChange={ setDeliveryAmount }
								/>
							</div>
							<div className="alkamy-ob-subform__actions">
								<Button
									size="compact"
									variant="tertiary"
									disabled={ busyItems }
									onClick={ () => setActiveSubform( 'none' ) }
								>
									{ __( 'Cancel', 'inline-order-editor-pro' ) }
								</Button>
								<Button
									size="compact"
									variant="primary"
									type="submit"
									disabled={ itemsDisabled || ! deliveryAmount.trim() }
									isBusy={ busyItems }
								>
									{ __( 'Add delivery fee', 'inline-order-editor-pro' ) }
								</Button>
							</div>
						</form>
					) }

					{ activeSubform === 'discount' && (
						<form className="alkamy-ob-subform" onSubmit={ handleAddDiscount }>
							<h3>{ __( 'Apply discount', 'inline-order-editor-pro' ) }</h3>
							<div className="alkamy-ob-subform__grid">
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __(
										'Amount or % (e.g. 10% or 25)',
										'inline-order-editor-pro'
									) }
									value={ discountAmount }
									disabled={ itemsDisabled }
									required
									placeholder="10%"
									onChange={ setDiscountAmount }
								/>
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'Label (optional)', 'inline-order-editor-pro' ) }
									value={ discountLabel }
									disabled={ itemsDisabled }
									placeholder={ __(
										'Courtesy discount',
										'inline-order-editor-pro'
									) }
									onChange={ setDiscountLabel }
								/>
							</div>
							<div className="alkamy-ob-subform__actions">
								<Button
									size="compact"
									variant="tertiary"
									disabled={ busyItems }
									onClick={ () => setActiveSubform( 'none' ) }
								>
									{ __( 'Cancel', 'inline-order-editor-pro' ) }
								</Button>
								<Button
									size="compact"
									variant="primary"
									type="submit"
									disabled={ itemsDisabled || ! discountAmount.trim() }
									isBusy={ busyItems }
								>
									{ __( 'Apply discount', 'inline-order-editor-pro' ) }
								</Button>
							</div>
						</form>
					) }

					{ order.items.length === 0 ? (
						<p className="alkamy-doc-empty-hint">
							{ __(
								'No items on this order yet. Search catalogue products above or add a custom item.',
								'inline-order-editor-pro'
							) }
						</p>
					) : (
						<div className="alkamy-ob-table-wrap">
							<table className="alkamy-ob-items-table">
								<thead>
									<tr>
										<th>{ __( 'Item', 'inline-order-editor-pro' ) }</th>
										<th className="is-num">
											{ __( 'Qty', 'inline-order-editor-pro' ) }
										</th>
										<th className="is-num">
											{ __( 'Unit price', 'inline-order-editor-pro' ) }
										</th>
										<th className="is-num">
											{ __( 'Total', 'inline-order-editor-pro' ) }
										</th>
										<th className="is-action">
											<span className="screen-reader-text">
												{ __( 'Actions', 'inline-order-editor-pro' ) }
											</span>
										</th>
									</tr>
								</thead>
								<tbody>
									{ order.items.map( ( item ) => {
										const badge = itemTypeLabel( item.type );
										return (
											<tr key={ item.id }>
												<td>
													<div className="alkamy-ob-item-name">
														{ renderEditableCell(
															item,
															'name',
															item.name,
															item.name
														) }
														{ badge && (
															<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
																{ badge }
															</span>
														) }
													</div>
												</td>
												<td className="is-num alkamy-ob-tabular">
													{ item.type === 'line_item'
														? renderEditableCell(
																item,
																'quantity',
																item.quantity,
																item.quantity,
																true
															)
														: '—' }
												</td>
												<td className="is-num alkamy-ob-tabular">
													{ item.type === 'line_item'
														? renderEditableCell(
																item,
																'price',
																item.price,
																item.formattedPrice,
																true
															)
														: '—' }
												</td>
												<td className="is-num alkamy-ob-tabular">
													{ item.fields.includes( 'total' )
														? renderEditableCell(
																item,
																'total',
																item.total,
																item.formattedTotal,
																true
															)
														: item.formattedTotal }
												</td>
												<td className="is-action">
													<Button
														size="small"
														icon={ trash }
														isDestructive
														disabled={ itemsDisabled }
														label={ sprintf(
															/* translators: %s: Line item name */
															__( 'Remove %s', 'inline-order-editor-pro' ),
															item.name
														) }
														onClick={ () => {
															void handleRemoveItem( item );
														} }
													/>
												</td>
											</tr>
										);
									} ) }
								</tbody>
							</table>
						</div>
					) }
				</section>

				<section className="alkamy-inv-section">
					<div className="alkamy-doc-section-header">
						<h2>{ __( 'Order terms', 'inline-order-editor-pro' ) }</h2>
						<div className="alkamy-ob-toolbar">
							{ termsDirty && (
								<span className="alkamy-inv-unsaved" role="status">
									{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
								</span>
							) }
							<Button
								size="compact"
								variant={ termsDirty ? 'primary' : 'secondary' }
								disabled={ disabled || savingTerms || ! termsDirty }
								isBusy={ savingTerms }
								onClick={ () => {
									void handleSaveTerms();
								} }
							>
								{ __( 'Save terms', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</div>

					{ ! disabled && termsPresetOptions.length > 1 && (
						<div className="alkamy-ob-terms-preset">
							<fieldset
								className="alkamy-ob-select-fieldset"
								disabled={ disabled || savingTerms }
							>
								<CustomSelectControl
									__next40pxDefaultSize
									label={ __( 'Apply saved preset', 'inline-order-editor-pro' ) }
									options={ termsPresetOptions }
									value={ termsPresetOptions[ 0 ] }
									onChange={ ( { selectedItem } ) => {
										if ( disabled || savingTerms ) {
											return;
										}
										if (
											selectedItem &&
											selectedItem.key !== '__placeholder__'
										) {
											handleApplyTermsPreset( selectedItem.key );
										}
									} }
								/>
							</fieldset>
						</div>
					) }

					<TextareaControl
						__nextHasNoMarginBottom
						label={ __( 'Terms shown on order and payment page', 'inline-order-editor-pro' ) }
						rows={ 5 }
						value={ termsDraft }
						disabled={ disabled || savingTerms }
						onChange={ setTermsDraft }
					/>
				</section>
			</div>

			<OrderSummarySidebar
				order={ order }
				boot={ boot }
				onNotice={ onNotice }
				onApiError={ onApiError }
			/>
		</div>
	);
}
