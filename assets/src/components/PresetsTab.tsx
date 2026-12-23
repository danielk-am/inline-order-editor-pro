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
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import {
	Button,
	CheckboxControl,
	CustomSelectControl,
	Modal,
	Notice,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import type { InvoicingTabShellProps, PresetRow } from '../types';
import {
	reorderPresets,
	validatePresetDraft,
} from '../utils/invoicingHelpers';
import type { PresetValidationError } from '../utils/invoicingHelpers';

type PresetsTabProps = Pick<
	InvoicingTabShellProps,
	| 'boot'
	| 'onNotice'
	| 'onClearNotices'
	| 'onStatusChange'
	| 'onHeaderActionsChange'
>;

interface PresetsSaveResponse {
	presets: PresetRow[];
	presetCount: number;
}

interface PresetViewItem {
	id: string;
	index: number;
	row: PresetRow;
}

interface PositionOption {
	key: PresetRow[ 'position' ];
	name: string;
}

const MAX_PRESETS = 31;

const DOCUMENT_TYPE_OPTIONS: ReadonlyArray< { id: string; label: string } > = [
	{ id: 'invoice', label: __( 'Invoice', 'inline-order-editor-pro' ) },
	{ id: 'quotation', label: __( 'Quotation', 'inline-order-editor-pro' ) },
	{ id: 'packing_slip', label: __( 'Packing slip', 'inline-order-editor-pro' ) },
	{
		id: 'delivery_order',
		label: __( 'Delivery order', 'inline-order-editor-pro' ),
	},
	{ id: 'credit_note', label: __( 'Credit note', 'inline-order-editor-pro' ) },
];

const ALL_DOCUMENT_IDS = DOCUMENT_TYPE_OPTIONS.map( ( doc ) => doc.id );

const DOCUMENT_LABELS: Record< string, string > = Object.fromEntries(
	DOCUMENT_TYPE_OPTIONS.map( ( doc ) => [ doc.id, doc.label ] )
);

const POSITION_OPTIONS: ReadonlyArray< PositionOption > = [
	{
		key: 'before_items',
		name: __( 'Before item table', 'inline-order-editor-pro' ),
	},
	{
		key: 'after_items',
		name: __( 'After item table', 'inline-order-editor-pro' ),
	},
	{
		key: 'footer',
		name: __( 'Footer (after totals & payment)', 'inline-order-editor-pro' ),
	},
];

const POSITION_BADGE_LABELS: Record< PresetRow[ 'position' ], string > = {
	before_items: __( 'Before items', 'inline-order-editor-pro' ),
	after_items: __( 'After items', 'inline-order-editor-pro' ),
	footer: __( 'Footer', 'inline-order-editor-pro' ),
};

function normalisePresetRow( row?: Partial< PresetRow > ): PresetRow {
	const position: PresetRow[ 'position' ] =
		row?.position === 'before_items' ||
		row?.position === 'after_items' ||
		row?.position === 'footer'
			? row.position
			: 'after_items';

	return {
		kind: row?.kind === 'order_terms' ? 'order_terms' : 'text',
		position,
		heading: typeof row?.heading === 'string' ? row.heading : '',
		body: typeof row?.body === 'string' ? row.body : '',
		documents: Array.isArray( row?.documents )
			? row.documents.filter( ( doc ) => doc in DOCUMENT_LABELS )
			: [],
	};
}

function translatePresetValidationError(
	error: PresetValidationError
): string {
	switch ( error ) {
		case 'Enter a heading for this preset.':
			return __(
				'Enter a heading for this preset.',
				'inline-order-editor-pro'
			);
		case 'Enter content for this preset.':
			return __(
				'Enter content for this preset.',
				'inline-order-editor-pro'
			);
	}
}

function makeBlankPresetDraft(): PresetRow {
	return {
		kind: 'text',
		position: 'after_items',
		heading: '',
		body: '',
		documents: [ ...ALL_DOCUMENT_IDS ],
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
		'Unable to save presets. Please try again.',
		'inline-order-editor-pro'
	);
}

function formatExcerpt( body: string ): string {
	const collapsed = body.replace( /\s+/g, ' ' ).trim();
	if ( ! collapsed ) {
		return '—';
	}
	return collapsed;
}

function getPresetDisplayTitle( row: PresetRow ): string {
	const trimmed = row.heading.trim();
	if ( trimmed ) {
		return trimmed;
	}
	return row.kind === 'order_terms'
		? __( 'Order terms', 'inline-order-editor-pro' )
		: __( 'Untitled preset', 'inline-order-editor-pro' );
}

export function PresetsTab( {
	boot,
	onNotice,
	onClearNotices,
	onStatusChange,
	onHeaderActionsChange,
}: PresetsTabProps ) {
	const [ presets, setPresets ] = useState< PresetRow[] >( () =>
		( boot.presets ?? [] ).map( normalisePresetRow )
	);
	const [ isPersisting, setIsPersisting ] = useState( false );
	const [ editorOpen, setEditorOpen ] = useState( false );
	const [ editingIndex, setEditingIndex ] = useState< number | null >( null );
	const [ draft, setDraft ] = useState< PresetRow >( makeBlankPresetDraft );
	const [ modalError, setModalError ] = useState< string | null >( null );
	const [ deleteIndex, setDeleteIndex ] = useState< number | null >( null );
	const [ deleteError, setDeleteError ] = useState< string | null >( null );

	const [ view, setView ] = useState( {
		type: 'table' as const,
		perPage: 50,
		page: 1,
		search: '',
		filters: [] as Array< { field: string; operator: string; value: string } >,
		titleField: 'heading',
		fields: [ 'position', 'documents', 'excerpt' ],
		layout: {},
	} );

	const isPersistingRef = useRef( false );

	const openAddModal = useCallback( () => {
		if ( isPersistingRef.current ) {
			return;
		}
		setEditingIndex( null );
		setDraft( makeBlankPresetDraft() );
		setModalError( null );
		setEditorOpen( true );
	}, [] );

	const openEditModal = useCallback( ( index: number, row: PresetRow ) => {
		if ( isPersistingRef.current ) {
			return;
		}
		setEditingIndex( index );
		setDraft( normalisePresetRow( row ) );
		setModalError( null );
		setEditorOpen( true );
	}, [] );

	const closeEditorModal = useCallback( () => {
		if ( isPersistingRef.current ) {
			return;
		}
		setEditorOpen( false );
		setEditingIndex( null );
		setModalError( null );
	}, [] );

	const closeDeleteModal = useCallback( () => {
		if ( isPersistingRef.current ) {
			return;
		}
		setDeleteIndex( null );
		setDeleteError( null );
	}, [] );

	useEffect( () => {
		onHeaderActionsChange(
			<div className="alkamy-inv-header-actions">
				<Button
					size="compact"
					variant="primary"
					onClick={ openAddModal }
					disabled={ isPersisting || presets.length >= MAX_PRESETS }
				>
					{ __( 'Add preset', 'inline-order-editor-pro' ) }
				</Button>
			</div>
		);
	}, [ isPersisting, onHeaderActionsChange, openAddModal, presets.length ] );

	useEffect( () => {
		return () => {
			onHeaderActionsChange( null );
		};
	}, [ onHeaderActionsChange ] );

	const persistPresets = useCallback(
		async (
			nextPresets: PresetRow[],
			successMessage: string,
			onFailure?: ( message: string ) => void
		): Promise< boolean > => {
			if ( isPersistingRef.current ) {
				return false;
			}
			isPersistingRef.current = true;
			setIsPersisting( true );
			onClearNotices();

			try {
				const response = await apiFetch< PresetsSaveResponse >( {
					path: '/alkamy-invoicing/v1/presets',
					method: 'POST',
					data: {
						presets: nextPresets,
					},
				} );
				const savedRows = Array.isArray( response.presets )
					? response.presets.map( normalisePresetRow )
					: [];
				const nextCount =
					typeof response.presetCount === 'number'
						? response.presetCount
						: savedRows.length;
				setPresets( savedRows );
				onStatusChange( { presetCount: nextCount } );
				onNotice( { status: 'success', message: successMessage } );
				return true;
			} catch ( error ) {
				const message = extractErrorMessage( error );
				if ( onFailure ) {
					onFailure( message );
				} else {
					onNotice( { status: 'error', message } );
				}
				return false;
			} finally {
				isPersistingRef.current = false;
				setIsPersisting( false );
			}
		},
		[ onClearNotices, onNotice, onStatusChange ]
	);

	const handleEditorSubmit = useCallback(
		async ( event: FormEvent< HTMLFormElement > ) => {
			event.preventDefault();
			if ( isPersistingRef.current ) {
				return;
			}

			const validationError = validatePresetDraft( draft );
			if ( validationError ) {
				setModalError( translatePresetValidationError( validationError ) );
				return;
			}

			setModalError( null );
			const isEdit = editingIndex !== null;
			const nextRow = normalisePresetRow( {
				...draft,
				heading: draft.heading.trim(),
			} );
			const nextPresets = isEdit
				? presets.map( ( row, index ) =>
					index === editingIndex ? nextRow : row
				)
				: [ ...presets, nextRow ];

			const ok = await persistPresets(
				nextPresets,
				isEdit
					? __( 'Preset updated.', 'inline-order-editor-pro' )
					: __( 'Preset added.', 'inline-order-editor-pro' ),
				setModalError
			);
			if ( ok ) {
				setEditorOpen( false );
				setEditingIndex( null );
			}
		},
		[ draft, editingIndex, persistPresets, presets ]
	);

	const handleDeleteConfirm = useCallback( async () => {
		if ( deleteIndex === null || isPersistingRef.current ) {
			return;
		}
		setDeleteError( null );
		const nextPresets = presets.filter( ( _, index ) => index !== deleteIndex );
		const ok = await persistPresets(
			nextPresets,
			__( 'Preset deleted.', 'inline-order-editor-pro' ),
			setDeleteError
		);
		if ( ok ) {
			setDeleteIndex( null );
		}
	}, [ deleteIndex, persistPresets, presets ] );

	const handleToggleDocument = useCallback( ( docId: string, checked: boolean ) => {
		setDraft( ( prev ) => {
			const nextSet = new Set( prev.documents );
			if ( checked ) {
				nextSet.add( docId );
			} else {
				nextSet.delete( docId );
			}
			return {
				...prev,
				documents: ALL_DOCUMENT_IDS.filter( ( id ) => nextSet.has( id ) ),
			};
		} );
	}, [] );

	const viewItems = useMemo< PresetViewItem[] >(
		() =>
			presets.map( ( row, index ) => ( {
				id: String( index ),
				index,
				row,
			} ) ),
		[ presets ]
	);

	const fields = useMemo(
		() => [
			{
				id: 'heading',
				label: __( 'Heading', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: PresetViewItem } ) =>
					getPresetDisplayTitle( item.row ),
				render: ( { item }: { item: PresetViewItem } ) => (
					<div className="alkamy-inv-doc-title">
						<span className="alkamy-inv-doc-title__label">
							{ getPresetDisplayTitle( item.row ) }
						</span>
						{ item.row.kind === 'order_terms' && (
							<span className="alkamy-inv-doc-title__meta">
								{ __( 'Order terms', 'inline-order-editor-pro' ) }
							</span>
						) }
					</div>
				),
			},
			{
				id: 'position',
				label: __( 'Position', 'inline-order-editor-pro' ),
				elements: [
					{
						value: 'before_items',
						label: POSITION_BADGE_LABELS.before_items,
					},
					{
						value: 'after_items',
						label: POSITION_BADGE_LABELS.after_items,
					},
					{
						value: 'footer',
						label: POSITION_BADGE_LABELS.footer,
					},
				],
				getValue: ( { item }: { item: PresetViewItem } ) => item.row.position,
				render: ( { item }: { item: PresetViewItem } ) => (
					<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
						{ POSITION_BADGE_LABELS[ item.row.position ] }
					</span>
				),
			},
			{
				id: 'documents',
				label: __( 'Documents', 'inline-order-editor-pro' ),
				getValue: ( { item }: { item: PresetViewItem } ) =>
					item.row.documents
						.map( ( docId ) => DOCUMENT_LABELS[ docId ] ?? docId )
						.join( ', ' ),
				render: ( { item }: { item: PresetViewItem } ) =>
					item.row.documents.length > 0 ? (
						<div className="alkamy-inv-doc-tags">
							{ item.row.documents.map( ( docId ) => (
								<span
									key={ docId }
									className="alkamy-inv-badge alkamy-inv-badge--neutral"
								>
									{ DOCUMENT_LABELS[ docId ] ?? docId }
								</span>
							) ) }
						</div>
					) : (
						<span className="alkamy-inv-doc-title__meta">
							{ __( 'None selected', 'inline-order-editor-pro' ) }
						</span>
					),
			},
			{
				id: 'excerpt',
				label: __( 'Content', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: PresetViewItem } ) =>
					formatExcerpt( item.row.body ),
				render: ( { item }: { item: PresetViewItem } ) => (
					<span className="alkamy-inv-preset-excerpt">
						{ formatExcerpt( item.row.body ) }
					</span>
				),
			},
		],
		[]
	);

	const { data: processedItems, paginationInfo } = useMemo(
		() => filterSortAndPaginate( viewItems, view as never, fields as never ),
		[ viewItems, view, fields ]
	);

	const presetActions = useMemo(
		() => [
			{
				id: 'edit-preset',
				label: __( 'Edit', 'inline-order-editor-pro' ),
				isPrimary: true,
				callback: ( items: PresetViewItem[] ) => {
					const target = items[ 0 ];
					if ( target ) {
						openEditModal( target.index, target.row );
					}
				},
			},
			{
				id: 'move-up',
				label: __( 'Move up', 'inline-order-editor-pro' ),
				isEligible: ( item: PresetViewItem ) =>
					! isPersisting && item.index > 0,
				callback: ( items: PresetViewItem[] ) => {
					const target = items[ 0 ];
					if ( ! target || target.index <= 0 ) {
						return;
					}
					void persistPresets(
						reorderPresets( presets, target.index, target.index - 1 ),
						__( 'Preset order updated.', 'inline-order-editor-pro' )
					);
				},
			},
			{
				id: 'move-down',
				label: __( 'Move down', 'inline-order-editor-pro' ),
				isEligible: ( item: PresetViewItem ) =>
					! isPersisting && item.index < presets.length - 1,
				callback: ( items: PresetViewItem[] ) => {
					const target = items[ 0 ];
					if ( ! target || target.index >= presets.length - 1 ) {
						return;
					}
					void persistPresets(
						reorderPresets( presets, target.index, target.index + 1 ),
						__( 'Preset order updated.', 'inline-order-editor-pro' )
					);
				},
			},
			{
				id: 'delete-preset',
				label: __( 'Delete', 'inline-order-editor-pro' ),
				isDestructive: true,
				isEligible: () => ! isPersisting,
				callback: ( items: PresetViewItem[] ) => {
					const target = items[ 0 ];
					if ( target ) {
						setDeleteError( null );
						setDeleteIndex( target.index );
					}
				},
			},
		],
		[ isPersisting, openEditModal, persistPresets, presets ]
	);

	const selectedPositionOption =
		POSITION_OPTIONS.find( ( option ) => option.key === draft.position ) ??
		POSITION_OPTIONS[ 1 ];

	const deleteTarget = deleteIndex !== null ? presets[ deleteIndex ] : null;

	const positionStripZones: ReadonlyArray< {
		id: string;
		label: string;
		selectablePosition?: PresetRow[ 'position' ];
	} > = [
		{
			id: 'before_items',
			label: __( 'Before items', 'inline-order-editor-pro' ),
			selectablePosition: 'before_items',
		},
		{
			id: 'item_table',
			label: __( 'Item table', 'inline-order-editor-pro' ),
		},
		{
			id: 'after_items',
			label: __( 'After items', 'inline-order-editor-pro' ),
			selectablePosition: 'after_items',
		},
		{
			id: 'totals',
			label: __( 'Totals / payment', 'inline-order-editor-pro' ),
		},
		{
			id: 'footer',
			label: __( 'Footer', 'inline-order-editor-pro' ),
			selectablePosition: 'footer',
		},
	];

	return (
		<>
			{ presets.length === 0 ? (
				<div className="alkamy-inv-settings">
					<section className="alkamy-inv-section alkamy-inv-empty-state alkamy-inv-measure">
						<h2>{ __( 'No presets yet', 'inline-order-editor-pro' ) }</h2>
						<p>
							{ __(
								'Save reusable payment terms, delivery notes, or warranty clauses to insert quickly across invoices, quotations, and other documents.',
								'inline-order-editor-pro'
							) }
						</p>
						<Button variant="primary" size="compact" onClick={ openAddModal }>
							{ __( 'Add preset', 'inline-order-editor-pro' ) }
						</Button>
					</section>
				</div>
			) : (
				<div className="alkamy-inv-overview">
					<DataViews
						data={ processedItems as never }
						fields={ fields as never }
						view={ view as never }
						onChangeView={ setView as never }
						actions={ presetActions as never }
						paginationInfo={ paginationInfo }
						getItemId={ ( item: PresetViewItem ) => item.id }
						defaultLayouts={ { table: {} } }
						isLoading={ isPersisting }
					/>
				</div>
			) }

			{ editorOpen && (
				<Modal
					className="alkamy-inv-modal"
					title={
						editingIndex !== null
							? __( 'Edit preset', 'inline-order-editor-pro' )
							: __( 'Add preset', 'inline-order-editor-pro' )
					}
					onRequestClose={ closeEditorModal }
					isDismissible={ ! isPersisting }
					shouldCloseOnClickOutside={ ! isPersisting }
					shouldCloseOnEsc={ ! isPersisting }
				>
					<form noValidate onSubmit={ handleEditorSubmit }>
						{ modalError && (
							<Notice status="error" isDismissible={ false }>
								{ modalError }
							</Notice>
						) }

						<TextControl
							__next40pxDefaultSize
							__nextHasNoMarginBottom
							required
							maxLength={ 120 }
							label={ __( 'Heading', 'inline-order-editor-pro' ) }
							value={ draft.heading }
							onChange={ ( value ) => {
								setDraft( ( prev ) => ( { ...prev, heading: value } ) );
								setModalError( null );
							} }
						/>

						<div className="alkamy-inv-position-field">
							<CustomSelectControl
								__next40pxDefaultSize
								label={ __( 'Position', 'inline-order-editor-pro' ) }
								options={ [ ...POSITION_OPTIONS ] }
								value={ selectedPositionOption }
								onChange={ ( { selectedItem } ) => {
									if ( selectedItem ) {
										setDraft( ( prev ) => ( {
											...prev,
											position: selectedItem.key as PresetRow[ 'position' ],
										} ) );
									}
								} }
							/>
							<div
								className="alkamy-inv-position-strip"
								role="img"
								aria-label={ sprintf(
									/* translators: %s: Selected document position name */
									__( 'Document placement: %s', 'inline-order-editor-pro' ),
									selectedPositionOption.name
								) }
							>
								{ positionStripZones.map( ( zone ) => {
									const isActive =
										zone.selectablePosition === draft.position;
									const isFixed = ! zone.selectablePosition;
									return (
										<span
											key={ zone.id }
											className={ [
												'alkamy-inv-position-strip__zone',
												isActive
													? 'alkamy-inv-position-strip__zone--active'
													: '',
												isFixed
													? 'alkamy-inv-position-strip__zone--fixed'
													: '',
											]
												.filter( Boolean )
												.join( ' ' ) }
										>
											{ zone.label }
										</span>
									);
								} ) }
							</div>
						</div>

						<TextareaControl
							__nextHasNoMarginBottom
							required
							maxLength={ 10000 }
							rows={ 6 }
							label={ __( 'Markdown content', 'inline-order-editor-pro' ) }
							value={ draft.body }
							onChange={ ( value ) => {
								setDraft( ( prev ) => ( { ...prev, body: value } ) );
								setModalError( null );
							} }
							help={ __(
								'Markdown: **bold**, *italic*, headings, lists and [links](https://example.com).',
								'inline-order-editor-pro'
							) }
						/>

						<fieldset className="alkamy-inv-fieldset">
							<legend className="alkamy-inv-field-label">
								{ __( 'Documents', 'inline-order-editor-pro' ) }
							</legend>
							<div className="alkamy-inv-checkbox-stack">
								{ DOCUMENT_TYPE_OPTIONS.map( ( doc ) => (
									<CheckboxControl
										key={ doc.id }
										__nextHasNoMarginBottom
										label={ doc.label }
										checked={ draft.documents.includes( doc.id ) }
										onChange={ ( checked ) =>
											handleToggleDocument( doc.id, checked )
										}
									/>
								) ) }
							</div>
							{ draft.documents.length === 0 && (
								<p className="alkamy-inv-help">
									{ __(
										'No document types selected. This preset stays saved and can still be chosen manually when editing an order.',
										'inline-order-editor-pro'
									) }
								</p>
							) }
						</fieldset>

						<div className="alkamy-inv-modal__actions">
							<Button
								variant="tertiary"
								onClick={ closeEditorModal }
								disabled={ isPersisting }
							>
								{ __( 'Cancel', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								variant="primary"
								type="submit"
								isBusy={ isPersisting }
								disabled={ isPersisting }
							>
								{ editingIndex !== null
									? __( 'Save preset', 'inline-order-editor-pro' )
									: __( 'Add preset', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</form>
				</Modal>
			) }

			{ deleteTarget && (
				<Modal
					className="alkamy-inv-modal"
					title={ __( 'Delete preset', 'inline-order-editor-pro' ) }
					onRequestClose={ closeDeleteModal }
					isDismissible={ ! isPersisting }
					shouldCloseOnClickOutside={ ! isPersisting }
					shouldCloseOnEsc={ ! isPersisting }
				>
					<div className="alkamy-inv-modal__body">
						{ deleteError && (
							<Notice status="error" isDismissible={ false }>
								{ deleteError }
							</Notice>
						) }
						<p>
							{ sprintf(
								/* translators: %s: Preset heading */
								__(
									'Remove "%s" from saved presets? Already issued documents keep their archived snapshots.',
									'inline-order-editor-pro'
								),
								getPresetDisplayTitle( deleteTarget )
							) }
						</p>
						<div className="alkamy-inv-modal__actions">
							<Button
								variant="tertiary"
								onClick={ closeDeleteModal }
								disabled={ isPersisting }
							>
								{ __( 'Cancel', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								variant="primary"
								isDestructive
								isBusy={ isPersisting }
								disabled={ isPersisting }
								onClick={ () => void handleDeleteConfirm() }
							>
								{ __( 'Delete preset', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</div>
				</Modal>
			) }
		</>
	);
}
