import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	CustomSelectControl,
	Notice,
} from '@wordpress/components';
import { Dashicon } from '../shared/Dashicon';
import {
	buildAdminPostFields,
	EXPORTABLE_DOCUMENT_TYPES,
	submitHiddenAdminPostForm,
} from './documentsHelpers';
import type {
	DocumentNumberKey,
	DocumentType,
	IssuedDocumentRecord,
	OrderDocumentsDraft,
	OrderDocumentsPayload,
} from './types';

export interface DocumentPreviewPaneProps {
	payload: OrderDocumentsPayload;
	draft: OrderDocumentsDraft;
	numbersDirty: boolean;
	refreshToken: number;
	returnTarget: 'invoicing' | 'order_builder';
}

interface SelectOption< T extends string = string > {
	key: T;
	name: string;
}

const DOC_TYPE_OPTIONS: ReadonlyArray< SelectOption< DocumentNumberKey > > = [
	{ key: 'invoice', name: __( 'Invoice', 'inline-order-editor-pro' ) },
	{ key: 'quotation', name: __( 'Quotation', 'inline-order-editor-pro' ) },
	{
		key: 'packing_slip',
		name: __( 'Packing slip', 'inline-order-editor-pro' ),
	},
	{
		key: 'delivery_order',
		name: __( 'Delivery order', 'inline-order-editor-pro' ),
	},
];

const PAPER_OPTIONS: ReadonlyArray< SelectOption< 'a4' | 'letter' > > = [
	{ key: 'a4', name: __( 'A4', 'inline-order-editor-pro' ) },
	{ key: 'letter', name: __( 'US Letter', 'inline-order-editor-pro' ) },
];

export function DocumentPreviewPane( {
	payload,
	draft,
	numbersDirty,
	refreshToken,
	returnTarget,
}: DocumentPreviewPaneProps ) {
	const [ previewType, setPreviewType ] =
		useState< DocumentNumberKey >( 'invoice' );
	const [ layoutId, setLayoutId ] = useState< number >( 0 );
	const [ previewFormat, setPreviewFormat ] = useState< 'layout' | 'pdf' >(
		'layout'
	);
	const [ paper, setPaper ] = useState< 'a4' | 'letter' >( () =>
		payload.defaultPaper === 'letter' ? 'letter' : 'a4'
	);

	const draftRef = useRef( draft );
	const payloadRef = useRef( payload );
	draftRef.current = draft;
	payloadRef.current = payload;

	const frameName = `alkamy_preview_${ payload.orderId }`;

	const layoutOptions = useMemo< SelectOption[] >( () => {
		const list =
			Array.isArray( payload.availableLayouts ) &&
			payload.availableLayouts.length > 0
				? payload.availableLayouts
				: [
					{
						id: 0,
						title: __(
							'Default for this document',
							'inline-order-editor-pro'
						),
					},
				];
		return list.map( ( option ) => ( {
			key: String( option.id ),
			name:
				option.title ||
				sprintf(
					/* translators: %d: PDF layout post ID */
					__( 'Untitled layout (#%d)', 'inline-order-editor-pro' ),
					option.id
				),
		} ) );
	}, [ payload.availableLayouts ] );

	const formatOptions = useMemo< SelectOption< 'layout' | 'pdf' >[] >( () => {
		const items: SelectOption< 'layout' | 'pdf' >[] = [
			{ key: 'layout', name: __( 'Layout', 'inline-order-editor-pro' ) },
		];
		if ( payload.localPdfAvailable ) {
			items.push( { key: 'pdf', name: __( 'PDF', 'inline-order-editor-pro' ) } );
		}
		return items;
	}, [ payload.localPdfAvailable ] );

	const effectiveLayoutId = useMemo( () => {
		if ( layoutId === 0 ) {
			return 0;
		}
		return layoutOptions.some( ( option ) => option.key === String( layoutId ) )
			? layoutId
			: 0;
	}, [ layoutId, layoutOptions ] );

	useEffect( () => {
		if ( layoutId !== effectiveLayoutId ) {
			setLayoutId( effectiveLayoutId );
		}
	}, [ effectiveLayoutId, layoutId ] );

	const submitPreview = useCallback( () => {
		const currentPayload = payloadRef.current;
		const effectiveFormat =
			previewFormat === 'pdf' && ! currentPayload.localPdfAvailable
				? 'layout'
				: previewFormat;
		const fields = buildAdminPostFields( {
			actionNonce: currentPayload.actionNonce,
			orderId: currentPayload.orderId,
			draft: draftRef.current,
			mode: 'preview',
			previewFormat: effectiveFormat,
			previewType,
			layoutId: effectiveLayoutId,
			paper,
			returnTo: returnTarget,
		} );
		submitHiddenAdminPostForm( currentPayload.adminPostUrl, fields, frameName );
	}, [
		effectiveLayoutId,
		frameName,
		paper,
		previewFormat,
		previewType,
		returnTarget,
	] );

	// Auto-submit on mount, selector changes, and post-save refresh token increments.
	useEffect( () => {
		submitPreview();
	}, [ submitPreview, refreshToken ] );

	const handleLocalExport = useCallback(
		(
			operation: 'local_view_pdf' | 'local_pdf',
			docType: DocumentType,
			refundId?: number
		) => {
			if ( ! payload.localPdfAvailable || numbersDirty ) {
				return;
			}
			const fields = buildAdminPostFields( {
				actionNonce: payload.actionNonce,
				orderId: payload.orderId,
				draft,
				mode: 'export',
				operation,
				docType,
				refundId,
				layoutId: effectiveLayoutId,
				paper,
				returnTo: returnTarget,
			} );
			submitHiddenAdminPostForm(
				payload.adminPostUrl,
				fields,
				operation === 'local_view_pdf' ? '_blank' : undefined
			);
		},
		[
			draft,
			effectiveLayoutId,
			numbersDirty,
			paper,
			payload.actionNonce,
			payload.adminPostUrl,
			payload.localPdfAvailable,
			payload.orderId,
			returnTarget,
		]
	);

	const handleServiceAction = useCallback(
		(
			operation: 'preview_pdf' | 'pdf' | 'sync' | 'credit',
			record: IssuedDocumentRecord
		) => {
			if ( ! payload.serviceConfigured ) {
				return;
			}
			if (
				operation === 'credit' &&
				// eslint-disable-next-line no-alert -- Explicit confirmation before issuing a full credit note and refund.
				! window.confirm(
					__(
						'Create a full credit note and refund the full payment if paid?',
						'inline-order-editor-pro'
					)
				)
			) {
				return;
			}
			const fields = buildAdminPostFields( {
				actionNonce: payload.actionNonce,
				orderId: payload.orderId,
				draft,
				mode: 'service',
				operation,
				documentId: record.id,
				returnTo: returnTarget,
			} );
			submitHiddenAdminPostForm(
				payload.adminPostUrl,
				fields,
				operation === 'preview_pdf' ? '_blank' : undefined
			);
		},
		[
			draft,
			payload.actionNonce,
			payload.adminPostUrl,
			payload.orderId,
			payload.serviceConfigured,
			returnTarget,
		]
	);

	const selectedType =
		DOC_TYPE_OPTIONS.find( ( opt ) => opt.key === previewType ) ??
		DOC_TYPE_OPTIONS[ 0 ];
	const selectedLayout =
		layoutOptions.find( ( opt ) => opt.key === String( effectiveLayoutId ) ) ??
		layoutOptions[ 0 ];
	const selectedFormat =
		formatOptions.find( ( opt ) => opt.key === previewFormat ) ??
		formatOptions[ 0 ];
	const selectedPaper =
		PAPER_OPTIONS.find( ( opt ) => opt.key === paper ) ?? PAPER_OPTIONS[ 0 ];

	const exportsDisabled = ! payload.localPdfAvailable || numbersDirty;

	return (
		<aside className="alkamy-doc-preview">
			<div className="alkamy-doc-preview__inner">
				<section className="alkamy-inv-section">
				<div className="alkamy-doc-section-header">
					<h2>{ __( 'Live draft preview', 'inline-order-editor-pro' ) }</h2>
					<Button
						size="compact"
						variant="secondary"
						icon={ <Dashicon name="update" /> }
						onClick={ submitPreview }
					>
						{ __( 'Refresh preview', 'inline-order-editor-pro' ) }
					</Button>
				</div>

				<div className="alkamy-doc-preview__controls">
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'Document type', 'inline-order-editor-pro' ) }
						options={ [ ...DOC_TYPE_OPTIONS ] }
						value={ selectedType }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem ) {
								setPreviewType( selectedItem.key as DocumentNumberKey );
							}
						} }
					/>
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'PDF layout', 'inline-order-editor-pro' ) }
						options={ layoutOptions }
						value={ selectedLayout }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem ) {
								const nextId = Number.parseInt( selectedItem.key, 10 );
								setLayoutId(
									Number.isInteger( nextId ) && nextId >= 0 ? nextId : 0
								);
							}
						} }
					/>
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'Format', 'inline-order-editor-pro' ) }
						options={ formatOptions }
						value={ selectedFormat }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem ) {
								setPreviewFormat( selectedItem.key as 'layout' | 'pdf' );
							}
						} }
					/>
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'Paper', 'inline-order-editor-pro' ) }
						options={ [ ...PAPER_OPTIONS ] }
						value={ selectedPaper }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem ) {
								setPaper( selectedItem.key as 'a4' | 'letter' );
							}
						} }
					/>
				</div>

				<iframe
					name={ frameName }
					title={ __( 'Document preview', 'inline-order-editor-pro' ) }
					className="alkamy-doc-preview__frame"
					src="about:blank"
				/>

				<p className="alkamy-inv-help">
					{ __(
						'Draft preview. Nothing is issued or sent.',
						'inline-order-editor-pro'
					) }
				</p>
			</section>

			<section className="alkamy-inv-section alkamy-doc-exports">
				<h2>{ __( 'Documents & exports', 'inline-order-editor-pro' ) }</h2>

				{ ! payload.localPdfAvailable && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'Local PDF renderer is unavailable. Please reinstall the complete Pro package.',
								'inline-order-editor-pro'
							) }
						</Notice>
					</div>
				) }

				{ numbersDirty && (
					<div className="alkamy-inv-inline-notice">
						<Notice status="warning" isDismissible={ false }>
							{ __(
								'Save document numbers before exporting PDFs.',
								'inline-order-editor-pro'
							) }
						</Notice>
					</div>
				) }

				<div className="alkamy-doc-export-list">
					{ EXPORTABLE_DOCUMENT_TYPES.map( ( docType ) => {
						const label =
							DOC_TYPE_OPTIONS.find( ( opt ) => opt.key === docType )?.name ??
							docType;
						return (
							<div key={ docType } className="alkamy-doc-export-row">
								<span className="alkamy-doc-export-row__label">{ label }</span>
								<div className="alkamy-doc-export-row__actions">
									<Button
										size="compact"
										variant="secondary"
										icon={ <Dashicon name="external" /> }
										disabled={ exportsDisabled }
										aria-label={ sprintf(
											/* translators: %s: Document type name */
											__( 'Preview %s PDF', 'inline-order-editor-pro' ),
											label
										) }
										onClick={ () => handleLocalExport( 'local_view_pdf', docType ) }
									>
										{ __( 'Preview', 'inline-order-editor-pro' ) }
									</Button>
									<Button
										size="compact"
										variant="secondary"
										icon={ <Dashicon name="download" /> }
										disabled={ exportsDisabled }
										aria-label={ sprintf(
											/* translators: %s: Document type name */
											__( 'Download %s PDF', 'inline-order-editor-pro' ),
											label
										) }
										onClick={ () => handleLocalExport( 'local_pdf', docType ) }
									>
										{ __( 'PDF', 'inline-order-editor-pro' ) }
									</Button>
								</div>
							</div>
						);
					} ) }
				</div>

				{ payload.refunds.length > 0 && (
					<div className="alkamy-doc-exports__group">
						<h3>{ __( 'Refund credit notes', 'inline-order-editor-pro' ) }</h3>
						<div className="alkamy-doc-export-list">
							{ payload.refunds.map( ( refund ) => (
								<div key={ refund.id } className="alkamy-doc-export-row">
									<div className="alkamy-doc-export-row__meta">
										<span className="alkamy-doc-export-row__label">
											{ refund.label }
										</span>
										{ refund.amount && (
											<span className="alkamy-doc-export-row__sub">
												{ refund.amount }
											</span>
										) }
									</div>
									<div className="alkamy-doc-export-row__actions">
										<Button
											size="compact"
											variant="secondary"
											icon={ <Dashicon name="external" /> }
											disabled={ exportsDisabled }
											aria-label={ sprintf(
												/* translators: %s: Refund credit note label */
												__( 'Preview %s PDF', 'inline-order-editor-pro' ),
												refund.label
											) }
											onClick={ () =>
												handleLocalExport(
													'local_view_pdf',
													'credit_note',
													refund.id
												)
											}
										>
											{ __( 'Preview', 'inline-order-editor-pro' ) }
										</Button>
										<Button
											size="compact"
											variant="secondary"
											icon={ <Dashicon name="download" /> }
											disabled={ exportsDisabled }
											aria-label={ sprintf(
												/* translators: %s: Refund credit note label */
												__( 'Download %s PDF', 'inline-order-editor-pro' ),
												refund.label
											) }
											onClick={ () =>
												handleLocalExport(
													'local_pdf',
													'credit_note',
													refund.id
												)
											}
										>
											{ __( 'PDF', 'inline-order-editor-pro' ) }
										</Button>
									</div>
								</div>
							) ) }
						</div>
					</div>
				) }

				{ payload.issuedRecords.length > 0 && (
					<div className="alkamy-doc-exports__group">
						<h3>
							{ __(
								'Previously issued service documents',
								'inline-order-editor-pro'
							) }
						</h3>
						<div className="alkamy-doc-export-list">
							{ payload.issuedRecords.map( ( record ) => (
								<div key={ record.id } className="alkamy-doc-issued-row">
									<div className="alkamy-doc-issued-row__header">
										<span className="alkamy-doc-export-row__label">
											{ record.number }
										</span>
										<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
											{ record.status }
										</span>
									</div>
									<p className="alkamy-doc-export-row__sub">
										{ [ record.type, record.created ]
											.filter( Boolean )
											.join( ' · ' ) }
									</p>
									{ record.refundStatus && (
										<p className="alkamy-doc-export-row__sub">
											{ sprintf(
												/* translators: %s: Provider refund status */
												__( 'Refund: %s', 'inline-order-editor-pro' ),
												record.refundStatus
											) }
										</p>
									) }
									<div className="alkamy-doc-issued-row__actions">
										<Button
											size="compact"
											variant="secondary"
											disabled={ ! payload.serviceConfigured }
											onClick={ () => handleServiceAction( 'preview_pdf', record ) }
										>
											{ __( 'View PDF', 'inline-order-editor-pro' ) }
										</Button>
										<Button
											size="compact"
											variant="secondary"
											disabled={ ! payload.serviceConfigured }
											onClick={ () => handleServiceAction( 'pdf', record ) }
										>
											{ __( 'Download PDF', 'inline-order-editor-pro' ) }
										</Button>
										{ record.canSync && (
											<Button
												size="compact"
												variant="secondary"
												disabled={ ! payload.serviceConfigured }
												onClick={ () => handleServiceAction( 'sync', record ) }
											>
												{ __( 'Refresh status', 'inline-order-editor-pro' ) }
											</Button>
										) }
										{ record.canCredit && (
											<Button
												size="compact"
												variant="secondary"
												isDestructive
												disabled={ ! payload.serviceConfigured }
												onClick={ () => handleServiceAction( 'credit', record ) }
											>
												{ __(
													'Create full credit note',
													'inline-order-editor-pro'
												) }
											</Button>
										) }
										{ record.paymentUrl && (
											<a
												href={ record.paymentUrl }
												target="_blank"
												rel="noopener noreferrer"
												className="alkamy-doc-issued-row__link"
											>
												{ __( 'View payment page', 'inline-order-editor-pro' ) }
											</a>
										) }
									</div>
								</div>
							) ) }
						</div>
					</div>
				) }
			</section>
			</div>
		</aside>
	);
}
