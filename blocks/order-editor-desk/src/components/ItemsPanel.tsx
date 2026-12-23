import { useEffect, useMemo, useRef, useState } from '@wordpress/element';
import type { FormEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import type {
	OrderDeskLineItem,
	OrderDeskState,
	ProductSearchHit,
	SalesDeskBootPayload,
} from '../types';
import type { DeskRequestFn } from './CustomerPanel';

interface ItemsPanelProps {
	order: OrderDeskState;
	boot: SalesDeskBootPayload;
	request: DeskRequestFn;
	disabled: boolean;
	onOrderUpdated: ( order: OrderDeskState, notice?: string ) => void;
	onApiError: ( err: unknown ) => void;
}

type EditableField = 'name' | 'quantity' | 'price' | 'total';

interface EditingCell {
	itemId: number;
	field: EditableField;
	value: string;
	originalValue: string;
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

export default function ItemsPanel( {
	order,
	boot,
	request,
	disabled,
	onOrderUpdated,
	onApiError,
}: ItemsPanelProps ) {
	const [ busy, setBusy ] = useState( false );
	const [ productTerm, setProductTerm ] = useState( '' );
	const [ productResults, setProductResults ] = useState< ProductSearchHit[] >(
		[]
	);
	const [ searchingProducts, setSearchingProducts ] = useState( false );
	const [ productSearchOpen, setProductSearchOpen ] = useState( false );
	const [ productSearchError, setProductSearchError ] = useState( '' );

	const [ activeForm, setActiveForm ] = useState<
		'none' | 'custom' | 'delivery'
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

	const [ editingCell, setEditingCell ] = useState< EditingCell | null >(
		null
	);
	const committedCellRef = useRef( false );

	const [ discountAmount, setDiscountAmount ] = useState( '' );
	const [ discountLabel, setDiscountLabel ] = useState( '' );

	const [ termsDraft, setTermsDraft ] = useState( order.terms );
	const [ termsDirty, setTermsDirty ] = useState( false );
	const [ savingTerms, setSavingTerms ] = useState( false );

	const lastOrderIdRef = useRef< number >( order.id );
	const searchSeqRef = useRef< number >( 0 );
	const searchBoxRef = useRef< HTMLDivElement | null >( null );

	const termsPresets = useMemo( () => {
		const presets: Array< { label: string; text: string } > = [];
		if ( boot.defaultTerms && boot.defaultTerms.trim() !== '' ) {
			presets.push( {
				label: __( 'Default terms', 'inline-order-editor-pro' ),
				text: boot.defaultTerms,
			} );
		}
		( boot.savedTerms || [] ).forEach( ( item ) => {
			if ( item.name && item.text ) {
				presets.push( { label: item.name, text: item.text } );
			}
		} );
		return presets;
	}, [ boot.defaultTerms, boot.savedTerms ] );

	useEffect( () => {
		const switchedOrder = lastOrderIdRef.current !== order.id;
		if ( switchedOrder || ! termsDirty ) {
			lastOrderIdRef.current = order.id;
			setTermsDraft( order.terms );
			setTermsDirty( false );
		}
		if ( switchedOrder ) {
			setEditingCell( null );
			setActiveForm( 'none' );
			setProductTerm( '' );
			setProductResults( [] );
			setProductSearchOpen( false );
			setProductSearchError( '' );
			setDiscountAmount( '' );
			setDiscountLabel( '' );
		}
	}, [ order.id, order.terms, termsDirty ] );

	useEffect( () => {
		function handleClickOutside( event: MouseEvent ) {
			if (
				searchBoxRef.current &&
				! searchBoxRef.current.contains( event.target as Node )
			) {
				setProductSearchOpen( false );
			}
		}

		document.addEventListener( 'mousedown', handleClickOutside );
		return () =>
			document.removeEventListener( 'mousedown', handleClickOutside );
	}, [] );

	useEffect( () => {
		const trimmed = productTerm.trim();
		if ( disabled || trimmed.length < 2 ) {
			searchSeqRef.current += 1;
			setProductResults( [] );
			setSearchingProducts( false );
			setProductSearchError( '' );
			return;
		}

		const seq = ++searchSeqRef.current;
		setSearchingProducts( true );
		setProductSearchError( '' );

		const timer = window.setTimeout( () => {
			request< { products: ProductSearchHit[] } >( '/products/search', {
				method: 'GET',
				query: { term: trimmed },
			} )
				.then( ( res ) => {
					if ( searchSeqRef.current !== seq ) {
						return;
					}
					setProductResults(
						Array.isArray( res.products ) ? res.products : []
					);
					setProductSearchOpen( true );
				} )
				.catch( ( err ) => {
					if ( searchSeqRef.current !== seq ) {
						return;
					}
					setProductResults( [] );
					setProductSearchError(
						err instanceof Error
							? err.message
							: __(
									'Could not search products.',
									'inline-order-editor-pro'
							  )
					);
				} )
				.finally( () => {
					if ( searchSeqRef.current === seq ) {
						setSearchingProducts( false );
					}
				} );
		}, 300 );

		return () => window.clearTimeout( timer );
	}, [ productTerm, disabled, request ] );

	async function handleAddProduct( hit: ProductSearchHit ) {
		if ( disabled || busy ) {
			return;
		}

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/items`,
				{
					method: 'POST',
					data: {
						kind: 'product',
						productId: hit.id,
						quantity: 1,
						hash: order.hash,
					},
				}
			);
			setProductTerm( '' );
			setProductResults( [] );
			setProductSearchOpen( false );
			onOrderUpdated(
				updated,
				sprintf(
					/* translators: %s: product name. */
					__( 'Added %s.', 'inline-order-editor-pro' ),
					hit.name
				)
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	async function handleAddCustomItem( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busy ) {
			return;
		}

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/items`,
				{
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
				}
			);
			setCustomName( '' );
			setCustomQty( '1' );
			setCustomPrice( '' );
			setCustomNote( '' );
			setCustomTaxClass( '' );
			setActiveForm( 'none' );
			onOrderUpdated(
				updated,
				__( 'Custom item added.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	async function handleAddDelivery( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busy ) {
			return;
		}

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/items`,
				{
					method: 'POST',
					data: {
						kind: 'delivery',
						name:
							deliveryName.trim() ||
							__( 'Delivery', 'inline-order-editor-pro' ),
						amount: deliveryAmount.trim() || '0',
						hash: order.hash,
					},
				}
			);
			setDeliveryName( __( 'Delivery', 'inline-order-editor-pro' ) );
			setDeliveryAmount( '' );
			setActiveForm( 'none' );
			onOrderUpdated(
				updated,
				__( 'Delivery charge added.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	function startEdit(
		item: OrderDeskLineItem,
		field: EditableField,
		value: string
	) {
		if ( disabled || busy || ! item.fields.includes( field ) ) {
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

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/items/${ cell.itemId }`,
				{
					method: 'PATCH',
					data: {
						field: cell.field,
						value: nextValue,
						hash: order.hash,
					},
				}
			);
			onOrderUpdated(
				updated,
				__( 'Line item updated.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	async function handleRemoveItem( item: OrderDeskLineItem ) {
		if ( disabled || busy ) {
			return;
		}

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/items/${ item.id }`,
				{
					method: 'DELETE',
					query: { hash: order.hash },
					data: { hash: order.hash },
				}
			);
			onOrderUpdated(
				updated,
				sprintf(
					/* translators: %s: removed line name. */
					__( 'Removed %s.', 'inline-order-editor-pro' ),
					item.name
				)
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	async function handleAddDiscount( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || busy || ! discountAmount.trim() ) {
			return;
		}

		setBusy( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/discount`,
				{
					method: 'POST',
					data: {
						amount: discountAmount.trim(),
						label: discountLabel.trim(),
						hash: order.hash,
					},
				}
			);
			setDiscountAmount( '' );
			setDiscountLabel( '' );
			onOrderUpdated(
				updated,
				__( 'Discount applied.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setBusy( false );
		}
	}

	async function handleSaveTerms( event: FormEvent ) {
		event.preventDefault();
		if ( disabled || savingTerms ) {
			return;
		}

		setSavingTerms( true );
		try {
			const updated = await request< OrderDeskState >(
				`/orders/${ order.id }/terms`,
				{
					method: 'POST',
					data: { terms: termsDraft },
				}
			);
			setTermsDirty( false );
			onOrderUpdated(
				updated,
				__( 'Order terms saved.', 'inline-order-editor-pro' )
			);
		} catch ( err ) {
			onApiError( err );
		} finally {
			setSavingTerms( false );
		}
	}

	function renderEditableCell(
		item: OrderDeskLineItem,
		field: EditableField,
		rawValue: string,
		displayValue: string,
		numeric?: boolean
	) {
		const isEditing =
			editingCell?.itemId === item.id && editingCell.field === field;
		const canEdit = ! disabled && item.fields.includes( field );

		if ( isEditing ) {
			return (
				<input
					type="text"
					inputMode={ numeric ? 'decimal' : 'text' }
					className="alkamy-desk-inline-input"
					value={ editingCell.value }
					autoFocus
					aria-label={ sprintf(
						/* translators: 1: field name, 2: item name. */
						__( 'Edit %1$s for %2$s', 'inline-order-editor-pro' ),
						field,
						item.name
					) }
					onFocus={ ( e ) => e.currentTarget.select() }
					onChange={ ( e ) =>
						setEditingCell( ( prev ) =>
							prev ? { ...prev, value: e.target.value } : null
						)
					}
					onBlur={ () => {
						void commitEdit();
					} }
					onKeyDown={ ( e ) => {
						if ( e.key === 'Enter' ) {
							e.preventDefault();
							void commitEdit();
						} else if ( e.key === 'Escape' ) {
							e.preventDefault();
							committedCellRef.current = true;
							setEditingCell( null );
						}
					} }
				/>
			);
		}

		if ( ! canEdit ) {
			return <span>{ displayValue }</span>;
		}

		return (
			<button
				type="button"
				className="alkamy-desk-cell-btn"
				disabled={ busy }
				onClick={ () => startEdit( item, field, rawValue ) }
				title={ __( 'Click to edit', 'inline-order-editor-pro' ) }
			>
				{ displayValue || '—' }
			</button>
		);
	}

	const fieldPrefix = `alkamy-desk-items-${ order.id }`;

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
					{ __( 'Items', 'inline-order-editor-pro' ) }
				</h3>
				<div className="alkamy-desk-card__actions">
					<button
						type="button"
						className="alkamy-desk-btn alkamy-desk-btn--sm"
						disabled={ disabled || busy }
						aria-expanded={ activeForm === 'custom' }
						onClick={ () =>
							setActiveForm( ( prev ) =>
								prev === 'custom' ? 'none' : 'custom'
							)
						}
					>
						{ __( '+ Custom item', 'inline-order-editor-pro' ) }
					</button>
					{ boot.blockConfig.showDelivery && (
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--sm"
							disabled={ disabled || busy }
							aria-expanded={ activeForm === 'delivery' }
							onClick={ () =>
								setActiveForm( ( prev ) =>
									prev === 'delivery' ? 'none' : 'delivery'
								)
							}
						>
							{ __(
								'+ Delivery charge',
								'inline-order-editor-pro'
							) }
						</button>
					) }
				</div>
			</div>

			<div className="alkamy-desk-search" ref={ searchBoxRef }>
				<div className="alkamy-desk-search__anchor">
					<div className="alkamy-desk-field-group">
						<div className="alkamy-desk-field-row">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-product-search` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Add catalogue product or variation',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-product-search` }
									type="search"
									className="alkamy-desk-field-cell__control"
									value={ productTerm }
									disabled={ disabled || busy }
									placeholder={ __(
										'Search by product name or SKU…',
										'inline-order-editor-pro'
									) }
									onChange={ ( e ) =>
										setProductTerm( e.target.value )
									}
									onFocus={ () => {
										if ( productResults.length > 0 ) {
											setProductSearchOpen( true );
										}
									} }
									onKeyDown={ ( e ) => {
										if ( e.key === 'Escape' ) {
											setProductSearchOpen( false );
										}
									} }
									autoComplete="off"
								/>
							</div>
						</div>
					</div>
					{ productSearchOpen &&
						! searchingProducts &&
						productTerm.trim().length >= 2 && (
							<ul
								className="alkamy-desk-dropdown"
								aria-label={ __(
									'Matching products',
									'inline-order-editor-pro'
								) }
							>
								{ productResults.length === 0 ? (
									<li className="alkamy-desk-dropdown__empty">
										{ __(
											'No matching products found.',
											'inline-order-editor-pro'
										) }
									</li>
								) : (
									productResults.map( ( hit ) => (
										<li
											key={ hit.id }
											className="alkamy-desk-dropdown__item alkamy-desk-dropdown__item--row"
										>
											<div className="alkamy-desk-dropdown__info">
												<span className="alkamy-desk-dropdown__primary">
													{ hit.name }
												</span>
												<span className="alkamy-desk-dropdown__meta">
													{ [
														hit.sku
															? `SKU: ${ hit.sku }`
															: '',
														hit.price,
														hit.stock,
													]
														.filter( Boolean )
														.join( ' · ' ) }
												</span>
											</div>
											<button
												type="button"
												className="alkamy-desk-btn alkamy-desk-btn--primary alkamy-desk-btn--sm"
												disabled={ disabled || busy }
												onClick={ () => {
													void handleAddProduct( hit );
												} }
											>
												{ __(
													'Add',
													'inline-order-editor-pro'
												) }
											</button>
										</li>
									) )
								) }
							</ul>
						) }
				</div>
				{ searchingProducts && (
					<p className="alkamy-desk-hint">
						{ __( 'Searching products…', 'inline-order-editor-pro' ) }
					</p>
				) }
				{ productSearchError && (
					<p className="alkamy-desk-hint alkamy-desk-hint--error">
						{ productSearchError }
					</p>
				) }
			</div>

			{ activeForm === 'custom' && (
				<form
					className="alkamy-desk-subform"
					onSubmit={ handleAddCustomItem }
				>
					<h4 className="alkamy-desk-subform__title">
						{ __( 'Add custom item', 'inline-order-editor-pro' ) }
					</h4>
					<div className="alkamy-desk-field-group">
						<div className="alkamy-desk-field-row">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-custom-name` }
									className="alkamy-desk-field-cell__label"
								>
									{ __( 'Item name', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-custom-name` }
									type="text"
									className="alkamy-desk-field-cell__control"
									value={ customName }
									disabled={ disabled || busy }
									required
									onChange={ ( e ) =>
										setCustomName( e.target.value )
									}
								/>
							</div>
						</div>

						<div
							className={ `alkamy-desk-field-row ${
								boot.taxClasses.length > 0
									? 'alkamy-desk-field-row--cols-3'
									: 'alkamy-desk-field-row--cols-2'
							}` }
						>
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-custom-qty` }
									className="alkamy-desk-field-cell__label"
								>
									{ __( 'Qty', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-custom-qty` }
									type="text"
									inputMode="decimal"
									className="alkamy-desk-field-cell__control"
									value={ customQty }
									disabled={ disabled || busy }
									required
									onChange={ ( e ) =>
										setCustomQty( e.target.value )
									}
								/>
							</div>

							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-custom-price` }
									className="alkamy-desk-field-cell__label"
								>
									{ sprintf(
										/* translators: %s: currency symbol. */
										__(
											'Price (%s)',
											'inline-order-editor-pro'
										),
										boot.currency.symbol
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-custom-price` }
									type="text"
									inputMode="decimal"
									className="alkamy-desk-field-cell__control"
									value={ customPrice }
									disabled={ disabled || busy }
									placeholder="0.00"
									required
									onChange={ ( e ) =>
										setCustomPrice( e.target.value )
									}
								/>
							</div>

							{ boot.taxClasses.length > 0 && (
								<div
									className={ `alkamy-desk-field-cell${
										disabled || busy
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-custom-tax` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Tax class',
											'inline-order-editor-pro'
										) }
									</label>
									<select
										id={ `${ fieldPrefix }-custom-tax` }
										className="alkamy-desk-field-cell__control"
										value={ customTaxClass }
										disabled={ disabled || busy }
										onChange={ ( e ) =>
											setCustomTaxClass( e.target.value )
										}
									>
										{ boot.taxClasses.map( ( tc ) => (
											<option
												key={ tc.slug || 'standard' }
												value={ tc.slug }
											>
												{ tc.label }
											</option>
										) ) }
									</select>
								</div>
							) }
						</div>

						<div className="alkamy-desk-field-row">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-custom-note` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Note (optional)',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-custom-note` }
									type="text"
									className="alkamy-desk-field-cell__control"
									value={ customNote }
									disabled={ disabled || busy }
									onChange={ ( e ) =>
										setCustomNote( e.target.value )
									}
								/>
							</div>
						</div>
					</div>
					<div className="alkamy-desk-subform__actions">
						<button
							type="submit"
							className="alkamy-desk-btn alkamy-desk-btn--primary alkamy-desk-btn--sm"
							disabled={ disabled || busy || ! customName.trim() }
						>
							{ __( 'Add item', 'inline-order-editor-pro' ) }
						</button>
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--sm"
							onClick={ () => setActiveForm( 'none' ) }
						>
							{ __( 'Cancel', 'inline-order-editor-pro' ) }
						</button>
					</div>
				</form>
			) }

			{ boot.blockConfig.showDelivery && activeForm === 'delivery' && (
				<form
					className="alkamy-desk-subform"
					onSubmit={ handleAddDelivery }
				>
					<h4 className="alkamy-desk-subform__title">
						{ __(
							'Add delivery charge',
							'inline-order-editor-pro'
						) }
					</h4>
					<div className="alkamy-desk-field-group">
						<div className="alkamy-desk-field-row alkamy-desk-field-row--cols-2">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-del-name` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Delivery label',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-del-name` }
									type="text"
									className="alkamy-desk-field-cell__control"
									value={ deliveryName }
									disabled={ disabled || busy }
									required
									onChange={ ( e ) =>
										setDeliveryName( e.target.value )
									}
								/>
							</div>

							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-del-amount` }
									className="alkamy-desk-field-cell__label"
								>
									{ sprintf(
										/* translators: %s: currency symbol. */
										__(
											'Amount (%s)',
											'inline-order-editor-pro'
										),
										boot.currency.symbol
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-del-amount` }
									type="text"
									inputMode="decimal"
									className="alkamy-desk-field-cell__control"
									value={ deliveryAmount }
									disabled={ disabled || busy }
									placeholder="0.00"
									required
									onChange={ ( e ) =>
										setDeliveryAmount( e.target.value )
									}
								/>
							</div>
						</div>
					</div>
					<div className="alkamy-desk-subform__actions">
						<button
							type="submit"
							className="alkamy-desk-btn alkamy-desk-btn--primary alkamy-desk-btn--sm"
							disabled={
								disabled || busy || ! deliveryAmount.trim()
							}
						>
							{ __( 'Add delivery', 'inline-order-editor-pro' ) }
						</button>
						<button
							type="button"
							className="alkamy-desk-btn alkamy-desk-btn--sm"
							onClick={ () => setActiveForm( 'none' ) }
						>
							{ __( 'Cancel', 'inline-order-editor-pro' ) }
						</button>
					</div>
				</form>
			) }

			<div className="alkamy-desk-table-wrap">
				<table className="alkamy-desk-table">
					<thead>
						<tr>
							<th>{ __( 'Item', 'inline-order-editor-pro' ) }</th>
							<th className="alkamy-desk-num">
								{ __( 'Qty', 'inline-order-editor-pro' ) }
							</th>
							<th className="alkamy-desk-num">
								{ __( 'Price', 'inline-order-editor-pro' ) }
							</th>
							<th className="alkamy-desk-num">
								{ __( 'Total', 'inline-order-editor-pro' ) }
							</th>
							<th className="alkamy-desk-action-col">
								<span className="alkamy-desk-sr-only">
									{ __(
										'Actions',
										'inline-order-editor-pro'
									) }
								</span>
							</th>
						</tr>
					</thead>
					<tbody>
						{ order.items.length === 0 ? (
							<tr>
								<td
									colSpan={ 5 }
									className="alkamy-desk-table__empty"
								>
									{ __(
										'No items yet. Search a product above or add a custom item.',
										'inline-order-editor-pro'
									) }
								</td>
							</tr>
						) : (
							order.items.map( ( item ) => {
								const badge = itemTypeLabel( item.type );
								return (
									<tr key={ item.id }>
										<td>
											<div className="alkamy-desk-item-name">
												{ renderEditableCell(
													item,
													'name',
													item.name,
													item.name
												) }
												{ badge && (
													<span className="alkamy-desk-type-tag">
														{ badge }
													</span>
												) }
											</div>
										</td>
										<td className="alkamy-desk-num">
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
										<td className="alkamy-desk-num">
											{ renderEditableCell(
												item,
												'price',
												item.price,
												item.formattedPrice ||
													item.price,
												true
											) }
										</td>
										<td className="alkamy-desk-num">
											{ renderEditableCell(
												item,
												'total',
												item.total,
												item.formattedTotal ||
													item.total,
												true
											) }
										</td>
										<td className="alkamy-desk-action-col">
											{ ! disabled && (
												<button
													type="button"
													className="alkamy-desk-link-btn alkamy-desk-link-btn--danger"
													disabled={ busy }
													aria-label={ sprintf(
														/* translators: %s: line item name. */
														__(
															'Remove %s',
															'inline-order-editor-pro'
														),
														item.name
													) }
													onClick={ () => {
														void handleRemoveItem(
															item
														);
													} }
												>
													{ __(
														'Remove',
														'inline-order-editor-pro'
													) }
												</button>
											) }
										</td>
									</tr>
								);
							} )
						) }
					</tbody>
				</table>
			</div>

			{ ! disabled && order.items.length > 0 && (
				<p className="alkamy-desk-hint">
					{ __(
						'Click an item name, quantity, price, or total to edit inline. Press Enter or click outside to save.',
						'inline-order-editor-pro'
					) }
				</p>
			) }

			{ boot.blockConfig.showDiscounts && (
				<form
					className="alkamy-desk-section-divider alkamy-desk-discount-form"
					onSubmit={ handleAddDiscount }
				>
					<h4 className="alkamy-desk-subform__title">
						{ __( 'Discount', 'inline-order-editor-pro' ) }
					</h4>
					<div className="alkamy-desk-field-group">
						<div className="alkamy-desk-field-row alkamy-desk-field-row--with-action">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-disc-amount` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Discount amount (10 or 10%)',
										'inline-order-editor-pro'
									) }
								</label>
								<input
									id={ `${ fieldPrefix }-disc-amount` }
									type="text"
									className="alkamy-desk-field-cell__control"
									value={ discountAmount }
									disabled={ disabled || busy }
									placeholder="10%"
									onChange={ ( e ) =>
										setDiscountAmount( e.target.value )
									}
								/>
							</div>

							<div
								className={ `alkamy-desk-field-cell${
									disabled || busy
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-disc-label` }
									className="alkamy-desk-field-cell__label"
								>
									{ __( 'Label', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `${ fieldPrefix }-disc-label` }
									type="text"
									className="alkamy-desk-field-cell__control"
									value={ discountLabel }
									disabled={ disabled || busy }
									placeholder={ __(
										'Loyalty discount',
										'inline-order-editor-pro'
									) }
									onChange={ ( e ) =>
										setDiscountLabel( e.target.value )
									}
								/>
							</div>

							<div className="alkamy-desk-field-action">
								<button
									type="submit"
									className="alkamy-desk-btn alkamy-desk-btn--sm"
									disabled={
										disabled ||
										busy ||
										! discountAmount.trim()
									}
								>
									{ __( 'Apply', 'inline-order-editor-pro' ) }
								</button>
							</div>
						</div>
					</div>
				</form>
			) }

			{ boot.blockConfig.showTerms && (
				<form
					className="alkamy-desk-section-divider alkamy-desk-terms-form"
					onSubmit={ handleSaveTerms }
				>
					<div className="alkamy-desk-card__header">
						<h4 className="alkamy-desk-subform__title">
							{ __( 'Order terms', 'inline-order-editor-pro' ) }
						</h4>
						{ termsDirty && (
							<span className="alkamy-desk-badge alkamy-desk-badge--unsaved">
								{ __(
									'Unsaved changes',
									'inline-order-editor-pro'
								) }
							</span>
						) }
					</div>

					<div className="alkamy-desk-field-group">
						{ termsPresets.length > 0 && (
							<div className="alkamy-desk-field-row">
								<div
									className={ `alkamy-desk-field-cell${
										disabled || savingTerms
											? ' alkamy-desk-field-cell--disabled'
											: ''
									}` }
								>
									<label
										htmlFor={ `${ fieldPrefix }-terms-preset` }
										className="alkamy-desk-field-cell__label"
									>
										{ __(
											'Saved terms preset',
											'inline-order-editor-pro'
										) }
									</label>
									<select
										id={ `${ fieldPrefix }-terms-preset` }
										className="alkamy-desk-field-cell__control"
										defaultValue=""
										disabled={ disabled || savingTerms }
										onChange={ ( e ) => {
											const idx = Number(
												e.target.value
											);
											if (
												e.target.value !== '' &&
												termsPresets[ idx ]
											) {
												setTermsDraft(
													termsPresets[ idx ].text
												);
												setTermsDirty( true );
												e.target.value = '';
											}
										} }
									>
										<option value="">
											{ __(
												'Choose a saved preset…',
												'inline-order-editor-pro'
											) }
										</option>
										{ termsPresets.map(
											( preset, idx ) => (
												<option
													key={ `${ idx }-${ preset.label }` }
													value={ idx }
												>
													{ preset.label }
												</option>
											)
										) }
									</select>
								</div>
							</div>
						) }

						<div className="alkamy-desk-field-row">
							<div
								className={ `alkamy-desk-field-cell${
									disabled || savingTerms
										? ' alkamy-desk-field-cell--disabled'
										: ''
								}` }
							>
								<label
									htmlFor={ `${ fieldPrefix }-terms-text` }
									className="alkamy-desk-field-cell__label"
								>
									{ __(
										'Order terms',
										'inline-order-editor-pro'
									) }
								</label>
								<textarea
									id={ `${ fieldPrefix }-terms-text` }
									className="alkamy-desk-field-cell__control"
									rows={ 4 }
									value={ termsDraft }
									disabled={ disabled || savingTerms }
									onChange={ ( e ) => {
										setTermsDraft( e.target.value );
										setTermsDirty( true );
									} }
								/>
							</div>
						</div>
					</div>

					<div className="alkamy-desk-form__actions">
						<button
							type="submit"
							className="alkamy-desk-btn alkamy-desk-btn--sm"
							disabled={ disabled || savingTerms }
						>
							{ savingTerms
								? __( 'Saving…', 'inline-order-editor-pro' )
								: __(
										'Save terms',
										'inline-order-editor-pro'
								  ) }
						</button>
					</div>
				</form>
			) }
		</section>
	);
}
