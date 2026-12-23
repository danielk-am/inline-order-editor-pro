import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Notice, Spinner } from '@wordpress/components';
import type { InvoicingNotice } from '../types';
import {
	extractApiError,
	getApiErrorCode,
	getApiErrorStatus,
} from '../shared/apiError';
import { DocumentCustomFieldsEditor } from './DocumentCustomFieldsEditor';
import { DocumentPreviewPane } from './DocumentPreviewPane';
import { DocumentSectionsEditor } from './DocumentSectionsEditor';
import {
	areNumbersDirty,
	createDocumentsDraft,
	isDocumentsDraftDirty,
} from './documentsHelpers';
import type {
	DocumentNumberKey,
	OrderDocumentsDraft,
	OrderDocumentsPayload,
} from './types';

export interface OrderDocumentsWorkspaceProps {
	orderId: number;
	initialData: OrderDocumentsPayload | null;
	restNamespace: string;
	returnTarget: 'invoicing' | 'order_builder';
	onNotice: ( notice: InvoicingNotice ) => void;
	onDirtyChange: ( dirty: boolean ) => void;
	onRegisterSave: ( handler: ( () => Promise< void > | void ) | null ) => void;
}

const NUMBER_FIELDS: ReadonlyArray< { key: DocumentNumberKey; label: string } > =
	[
		{ key: 'invoice', label: __( 'Invoice #', 'inline-order-editor-pro' ) },
		{
			key: 'quotation',
			label: __( 'Quotation #', 'inline-order-editor-pro' ),
		},
		{
			key: 'delivery_order',
			label: __( 'Delivery order #', 'inline-order-editor-pro' ),
		},
		{
			key: 'packing_slip',
			label: __( 'Packing slip #', 'inline-order-editor-pro' ),
		},
	];

export function OrderDocumentsWorkspace( {
	orderId,
	initialData,
	restNamespace,
	returnTarget,
	onNotice,
	onDirtyChange,
	onRegisterSave,
}: OrderDocumentsWorkspaceProps ) {
	const [ payload, setPayload ] = useState< OrderDocumentsPayload | null >(
		initialData
	);
	const [ savedDraft, setSavedDraft ] = useState< OrderDocumentsDraft | null >(
		() => ( initialData ? createDocumentsDraft( initialData ) : null )
	);
	const [ draft, setDraft ] = useState< OrderDocumentsDraft | null >( () =>
		initialData ? createDocumentsDraft( initialData ) : null
	);
	const [ isLoading, setIsLoading ] = useState< boolean >(
		() => ! initialData && orderId > 0
	);
	const [ loadError, setLoadError ] = useState< string | null >( null );
	const [ isSaving, setIsSaving ] = useState< boolean >( false );
	const [ refreshToken, setRefreshToken ] = useState< number >( 0 );

	const draftRef = useRef< OrderDocumentsDraft | null >( draft );
	const isSavingRef = useRef( false );
	draftRef.current = draft;

	const cleanNamespace = ( restNamespace || 'alkamy-invoicing/v1' ).replace(
		/^\/+|\/+$/g,
		''
	);
	const endpoint = `/${ cleanNamespace }/orders/${ orderId }/documents`;

	const applyServerPayload = useCallback( ( next: OrderDocumentsPayload ) => {
		const normalised = createDocumentsDraft( next );
		setPayload( next );
		setSavedDraft( normalised );
		setDraft( normalised );
		setLoadError( null );
	}, [] );

	useEffect( () => {
		if ( initialData || orderId <= 0 ) {
			return;
		}
		let active = true;
		setIsLoading( true );
		setLoadError( null );

		apiFetch< OrderDocumentsPayload >( {
			path: endpoint,
			method: 'GET',
		} )
			.then( ( response ) => {
				if ( ! active ) {
					return;
				}
				applyServerPayload( response );
			} )
			.catch( ( error ) => {
				if ( ! active ) {
					return;
				}
				setLoadError(
					extractApiError(
						error,
						__(
							'Unable to load order documents. Please reload the page.',
							'inline-order-editor-pro'
						)
					)
				);
			} )
			.finally( () => {
				if ( active ) {
					setIsLoading( false );
				}
			} );

		return () => {
			active = false;
		};
	}, [ applyServerPayload, endpoint, initialData, orderId ] );

	const dirty = useMemo(
		() =>
			savedDraft && draft ? isDocumentsDraftDirty( savedDraft, draft ) : false,
		[ savedDraft, draft ]
	);

	const numbersDirty = useMemo(
		() => ( savedDraft && draft ? areNumbersDirty( savedDraft, draft ) : false ),
		[ savedDraft, draft ]
	);

	useEffect( () => {
		onDirtyChange( dirty );
	}, [ dirty, onDirtyChange ] );

	useEffect( () => {
		return () => {
			onDirtyChange( false );
		};
	}, [ onDirtyChange ] );

	const handleSave = useCallback( async () => {
		const currentDraft = draftRef.current;
		if ( ! currentDraft || isSavingRef.current || orderId <= 0 ) {
			return;
		}

		isSavingRef.current = true;
		setIsSaving( true );

		try {
			const response = await apiFetch< OrderDocumentsPayload >( {
				path: endpoint,
				method: 'POST',
				data: {
					numbers: currentDraft.numbers,
					buyerIdentifiers: currentDraft.buyerIdentifiers,
					customFields: currentDraft.customFields,
					sections: currentDraft.sections,
				},
			} );
			applyServerPayload( response );
			setRefreshToken( ( value ) => value + 1 );
			onNotice( {
				status: 'success',
				message: __( 'Documents saved.', 'inline-order-editor-pro' ),
			} );
		} catch ( error ) {
			onNotice( {
				status: 'error',
				message: extractApiError(
					error,
					__(
						'Unable to save documents. Please try again.',
						'inline-order-editor-pro'
					)
				),
			} );

			// If auto_assign() returned 409 after saving validated edits, reload actual server state.
			const status = getApiErrorStatus( error );
			const code = getApiErrorCode( error );
			if ( status === 409 || code === 'alkamy_number_assign_busy' ) {
				try {
					const fresh = await apiFetch< OrderDocumentsPayload >( {
						path: endpoint,
						method: 'GET',
					} );
					applyServerPayload( fresh );
					setRefreshToken( ( value ) => value + 1 );
				} catch {
					// Preserve original 409 error notice if refetch fails.
				}
			}
		} finally {
			isSavingRef.current = false;
			setIsSaving( false );
		}
	}, [ applyServerPayload, endpoint, onNotice, orderId ] );

	useEffect( () => {
		onRegisterSave( handleSave );
		return () => {
			onRegisterSave( null );
		};
	}, [ handleSave, onRegisterSave ] );

	const handleNumberChange = useCallback(
		( key: DocumentNumberKey, value: string ) => {
			setDraft( ( prev ) =>
				prev
					? {
							...prev,
							numbers: {
								...prev.numbers,
								[ key ]: value,
							},
						}
					: prev
			);
		},
		[]
	);

	const handleBuyerIdChange = useCallback(
		( key: 'uen' | 'peppol', value: string ) => {
			setDraft( ( prev ) =>
				prev
					? {
							...prev,
							buyerIdentifiers: {
								...prev.buyerIdentifiers,
								[ key ]: value,
							},
						}
					: prev
			);
		},
		[]
	);

	if ( isLoading ) {
		return (
			<div className="alkamy-doc-loading">
				<Spinner />
				<span>{ __( 'Loading order documents…', 'inline-order-editor-pro' ) }</span>
			</div>
		);
	}

	if ( loadError ) {
		return (
			<div className="alkamy-inv-settings">
				<div className="alkamy-inv-inline-notice">
					<Notice status="error" isDismissible={ false }>
						{ loadError }
					</Notice>
				</div>
			</div>
		);
	}

	if ( ! payload || ! draft ) {
		return null;
	}

	return (
		<div className="alkamy-doc-workspace">
			<div className="alkamy-doc-editor">
				{ payload.archivedInvoice.issued && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="info" isDismissible={ false }>
							{ payload.archivedInvoice.number
								? sprintf(
									/* translators: %s: Archived invoice number */
									__(
										'This order has an archived invoice (%s). Its number and PDF are fixed; invoice downloads use the archived copy.',
										'inline-order-editor-pro'
									),
									payload.archivedInvoice.number
								)
								: __(
									'This order has an archived invoice. Its number and PDF are fixed; invoice downloads use the archived copy.',
									'inline-order-editor-pro'
								) }
						</Notice>
					</div>
				) }

				{ payload.deliveryError && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="error" isDismissible={ false }>
							{ payload.deliveryError }
						</Notice>
					</div>
				) }

				<section className="alkamy-inv-section">
					<h2>{ __( 'Assigned document numbers', 'inline-order-editor-pro' ) }</h2>
					<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-2">
						{ NUMBER_FIELDS.map( ( field ) => {
							const isLocked =
								field.key === 'invoice' && payload.invoiceNumberLocked;
							const inputId = `alkamy-doc-number-${ payload.orderId }-${ field.key }`;
							return (
								<div
									key={ field.key }
									className={ `alkamy-ob-field-cell${
										isLocked ? ' is-disabled' : ''
									}` }
								>
									<label
										className="alkamy-ob-field-cell__label"
										htmlFor={ inputId }
									>
										{ field.label }
									</label>
									<input
										id={ inputId }
										className="alkamy-ob-field-cell__input"
										type="text"
										maxLength={ 100 }
										value={ draft.numbers[ field.key ] }
										disabled={ isSaving || isLocked }
										placeholder={ __(
											'Auto-assigned on save',
											'inline-order-editor-pro'
										) }
										onChange={ ( event ) =>
											handleNumberChange( field.key, event.target.value )
										}
									/>
								</div>
							);
						} ) }
					</div>
					<p className="alkamy-inv-help">
						{ payload.invoiceNumberLocked && payload.invoiceNumberLockReason
							? payload.invoiceNumberLockReason
							: __(
								'Blank numbers are auto-assigned when you save. Existing numbers are preserved and kept separate from the WooCommerce order number.',
								'inline-order-editor-pro'
							) }
					</p>
				</section>

				{ payload.isSingaporeStore && (
					<section className="alkamy-inv-section">
						<h2>
							{ __(
								'InvoiceNow identifiers (optional)',
								'inline-order-editor-pro'
							) }
						</h2>
						<div className="alkamy-ob-field-group alkamy-ob-field-group--cols-2">
							<div className="alkamy-ob-field-cell">
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `alkamy-buyer-uen-${ payload.orderId }` }
								>
									{ __( 'Buyer UEN', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `alkamy-buyer-uen-${ payload.orderId }` }
									className="alkamy-ob-field-cell__input"
									type="text"
									maxLength={ 100 }
									value={ draft.buyerIdentifiers.uen }
									disabled={ isSaving }
									placeholder={ __( 'e.g. 202012345A', 'inline-order-editor-pro' ) }
									onChange={ ( event ) =>
										handleBuyerIdChange( 'uen', event.target.value )
									}
								/>
							</div>
							<div className="alkamy-ob-field-cell">
								<label
									className="alkamy-ob-field-cell__label"
									htmlFor={ `alkamy-buyer-peppol-${ payload.orderId }` }
								>
									{ __( 'Buyer Peppol ID', 'inline-order-editor-pro' ) }
								</label>
								<input
									id={ `alkamy-buyer-peppol-${ payload.orderId }` }
									className="alkamy-ob-field-cell__input"
									type="text"
									maxLength={ 120 }
									value={ draft.buyerIdentifiers.peppol }
									disabled={ isSaving }
									placeholder={ __(
										'e.g. 0195:SGUEN202012345A',
										'inline-order-editor-pro'
									) }
									onChange={ ( event ) =>
										handleBuyerIdChange( 'peppol', event.target.value )
									}
								/>
							</div>
						</div>
						<p className="alkamy-inv-help">
							{ __(
								'UEN identifies the customer’s registered business. Peppol ID is their electronic invoicing address. These fields do not transmit invoices automatically.',
								'inline-order-editor-pro'
							) }
						</p>
					</section>
				) }

				<DocumentCustomFieldsEditor
					fields={ draft.customFields }
					disabled={ isSaving }
					onChange={ ( customFields ) =>
						setDraft( ( prev ) => ( prev ? { ...prev, customFields } : prev ) )
					}
				/>

				<DocumentSectionsEditor
					sections={ draft.sections }
					presets={ payload.presets }
					presetsUrl={ payload.presetsUrl }
					disabled={ isSaving }
					onChange={ ( sections ) =>
						setDraft( ( prev ) => ( prev ? { ...prev, sections } : prev ) )
					}
				/>
			</div>

			<DocumentPreviewPane
				payload={ payload }
				draft={ draft }
				numbersDirty={ numbersDirty }
				refreshToken={ refreshToken }
				returnTarget={ returnTarget }
			/>
		</div>
	);
}
