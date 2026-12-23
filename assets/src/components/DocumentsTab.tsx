import { useCallback, useMemo, useState } from '@wordpress/element';
import type { FormEvent } from 'react';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import {
	Button,
	CustomSelectControl,
	Modal,
	Notice,
} from '@wordpress/components';
import type {
	DocumentTypeRow,
	InvoicingTabShellProps,
	LayoutOption,
} from '../types';

type DocumentsTabProps = Pick< InvoicingTabShellProps, 'boot' | 'onNotice' >;

interface LayoutSelectOption {
	key: string;
	name: string;
}

function resolveInitialLayoutKey(
	doc: DocumentTypeRow,
	availableLayouts: LayoutOption[]
): string {
	if (
		typeof doc.layoutId === 'number' &&
		Number.isInteger( doc.layoutId ) &&
		doc.layoutId >= 0
	) {
		return String( doc.layoutId );
	}
	if ( doc.layoutSource !== 'custom' ) {
		return '0';
	}
	if ( doc.layoutEditUrl ) {
		const byUrl = availableLayouts.find(
			( layout ) => layout.editUrl === doc.layoutEditUrl
		);
		return byUrl ? String( byUrl.id ) : '0';
	}
	const byTitle = availableLayouts.find(
		( layout ) => layout.title === doc.layoutName
	);
	return byTitle ? String( byTitle.id ) : '0';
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
		'Unable to assign layout. Please try again.',
		'inline-order-editor-pro'
	);
}

export function DocumentsTab( { boot, onNotice }: DocumentsTabProps ) {
	const availableLayouts = useMemo(
		() => boot.availableLayouts ?? [],
		[ boot.availableLayouts ]
	);

	const [ rows, setRows ] = useState< DocumentTypeRow[] >(
		() => boot.documentTypes ?? []
	);
	const [ selectedDoc, setSelectedDoc ] = useState< DocumentTypeRow | null >(
		null
	);
	const [ selectedLayoutKey, setSelectedLayoutKey ] = useState( '0' );
	const [ modalError, setModalError ] = useState< string | null >( null );
	const [ isSubmitting, setIsSubmitting ] = useState( false );

	const [ view, setView ] = useState( {
		type: 'table' as const,
		perPage: 10,
		page: 1,
		search: '',
		filters: [] as Array< { field: string; operator: string; value: string } >,
		titleField: 'label',
		fields: [ 'layoutName', 'layoutSource', 'deliveryStatus', 'format' ],
		layout: {},
	} );

	const layoutOptions = useMemo< LayoutSelectOption[] >(
		() => [
			{
				key: '0',
				name: __( 'Folio house layout', 'inline-order-editor-pro' ),
			},
			...availableLayouts.map( ( layout ) => ( {
				key: String( layout.id ),
				name:
					layout.title ||
					sprintf(
						/* translators: %d: PDF layout post ID */
						__( 'Untitled layout (#%d)', 'inline-order-editor-pro' ),
						layout.id
					),
			} ) ),
		],
		[ availableLayouts ]
	);

	const fields = useMemo(
		() => [
			{
				id: 'label',
				label: __( 'Document Type', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: DocumentTypeRow } ) => item.label,
				render: ( { item }: { item: DocumentTypeRow } ) => (
					<div className="alkamy-inv-doc-title">
						<span className="alkamy-inv-doc-title__label">
							{ item.label }
						</span>
						<span className="alkamy-inv-doc-title__meta">{ item.id }</span>
					</div>
				),
			},
			{
				id: 'layoutName',
				label: __( 'Assigned PDF Layout', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: DocumentTypeRow } ) =>
					item.layoutName,
			},
			{
				id: 'layoutSource',
				label: __( 'Layout Source', 'inline-order-editor-pro' ),
				elements: [
					{
						value: 'house',
						label: __( 'House layout', 'inline-order-editor-pro' ),
					},
					{
						value: 'custom',
						label: __( 'Custom block layout', 'inline-order-editor-pro' ),
					},
				],
				getValue: ( { item }: { item: DocumentTypeRow } ) =>
					item.layoutSource,
				render: ( { item }: { item: DocumentTypeRow } ) => (
					<span
						className={ `alkamy-inv-badge alkamy-inv-badge--${
							item.layoutSource === 'custom' ? 'enabled' : 'neutral'
						}` }
					>
						{ item.layoutSource === 'custom'
							? __( 'Custom block layout', 'inline-order-editor-pro' )
							: __( 'House layout', 'inline-order-editor-pro' ) }
					</span>
				),
			},
			{
				id: 'deliveryStatus',
				label: __( 'Delivery', 'inline-order-editor-pro' ),
				elements: [
					{
						value: 'auto',
						label: __( 'Auto-attach', 'inline-order-editor-pro' ),
					},
					{
						value: 'manual',
						label: __( 'Manual export', 'inline-order-editor-pro' ),
					},
					{
						value: 'on_demand',
						label: __( 'On-demand PDF', 'inline-order-editor-pro' ),
					},
				],
				getValue: ( { item }: { item: DocumentTypeRow } ) =>
					item.deliveryStatus,
				render: ( { item }: { item: DocumentTypeRow } ) => {
					const variant =
						item.deliveryStatus === 'auto' ? 'enabled' : 'neutral';
					const text =
						item.deliveryStatus === 'auto'
							? __( 'Auto-attach', 'inline-order-editor-pro' )
							: item.deliveryStatus === 'manual'
								? __( 'Manual export', 'inline-order-editor-pro' )
								: __( 'On-demand PDF', 'inline-order-editor-pro' );
					return (
						<span className={ `alkamy-inv-badge alkamy-inv-badge--${ variant }` }>
							{ text }
						</span>
					);
				},
			},
			{
				id: 'format',
				label: __( 'Paper & Spacing', 'inline-order-editor-pro' ),
				getValue: ( { item }: { item: DocumentTypeRow } ) =>
					`${ item.paper } · ${ item.density }`,
			},
		],
		[]
	);

	const { data: processedDocs, paginationInfo } = useMemo(
		() => filterSortAndPaginate( rows, view as never, fields as never ),
		[ rows, view, fields ]
	);

	const openAssignModal = useCallback(
		( doc: DocumentTypeRow ) => {
			setSelectedDoc( doc );
			setSelectedLayoutKey( resolveInitialLayoutKey( doc, availableLayouts ) );
			setModalError( null );
		},
		[ availableLayouts ]
	);

	const closeModal = useCallback( () => {
		if ( isSubmitting ) {
			return;
		}
		setSelectedDoc( null );
		setModalError( null );
	}, [ isSubmitting ] );

	const handleAssignSubmit = useCallback(
		async ( event: FormEvent< HTMLFormElement > ) => {
			event.preventDefault();
			if ( ! selectedDoc || isSubmitting ) {
				return;
			}

			const layoutId = Number.parseInt( selectedLayoutKey, 10 );
			if ( ! Number.isInteger( layoutId ) || layoutId < 0 ) {
				setModalError(
					__( 'Choose a valid PDF layout.', 'inline-order-editor-pro' )
				);
				return;
			}

			setIsSubmitting( true );
			setModalError( null );

			try {
				const updated = await apiFetch< DocumentTypeRow >( {
					path: '/alkamy-invoicing/v1/layouts/assign',
					method: 'POST',
					data: {
						documentType: selectedDoc.id,
						layoutId,
					},
				} );
				setRows( ( prev ) =>
					prev.map( ( row ) => ( row.id === updated.id ? updated : row ) )
				);
				setSelectedDoc( null );
				onNotice( {
					status: 'success',
					message: sprintf(
						/* translators: 1: Document type label, 2: Assigned PDF layout name */
						__( 'Updated %1$s layout to %2$s.', 'inline-order-editor-pro' ),
						updated.label,
						updated.layoutName
					),
				} );
			} catch ( error ) {
				setModalError( extractErrorMessage( error ) );
			} finally {
				setIsSubmitting( false );
			}
		},
		[ isSubmitting, onNotice, selectedDoc, selectedLayoutKey ]
	);

	const docActions = useMemo(
		() => [
			{
				id: 'preview-sample',
				label: __( 'Preview sample', 'inline-order-editor-pro' ),
				isPrimary: true,
				isEligible: ( item: DocumentTypeRow ) => Boolean( item.sampleUrl ),
				callback: ( items: DocumentTypeRow[] ) => {
					const target = items[ 0 ];
					if ( target?.sampleUrl ) {
						window.open( target.sampleUrl, '_blank', 'noopener,noreferrer' );
					}
				},
			},
			{
				id: 'assign-layout',
				label: __( 'Assign layout', 'inline-order-editor-pro' ),
				callback: ( items: DocumentTypeRow[] ) => {
					const target = items[ 0 ];
					if ( target ) {
						openAssignModal( target );
					}
				},
			},
			{
				id: 'edit-layout',
				label: __( 'Edit block layout', 'inline-order-editor-pro' ),
				isEligible: ( item: DocumentTypeRow ) => Boolean( item.layoutEditUrl ),
				callback: ( items: DocumentTypeRow[] ) => {
					const target = items[ 0 ];
					if ( target?.layoutEditUrl ) {
						window.location.assign( target.layoutEditUrl );
					}
				},
			},
		],
		[ openAssignModal ]
	);

	const selectedOption =
		layoutOptions.find( ( option ) => option.key === selectedLayoutKey ) ??
		layoutOptions[ 0 ];

	return (
		<>
			{ rows.length > 0 && (
				<div className="alkamy-inv-overview">
					<DataViews
						data={ processedDocs as never }
						fields={ fields as never }
						view={ view as never }
						onChangeView={ setView as never }
						actions={ docActions as never }
						paginationInfo={ paginationInfo }
						getItemId={ ( item: DocumentTypeRow ) => item.id }
						defaultLayouts={ { table: {} } }
					/>
				</div>
			) }

			{ selectedDoc && (
				<Modal
					className="alkamy-inv-modal"
					title={ sprintf(
						/* translators: %s: Document type label (e.g. Invoice) */
						__( 'Assign layout · %s', 'inline-order-editor-pro' ),
						selectedDoc.label
					) }
					onRequestClose={ closeModal }
					isDismissible={ ! isSubmitting }
					shouldCloseOnClickOutside={ ! isSubmitting }
					shouldCloseOnEsc={ ! isSubmitting }
				>
					<form onSubmit={ handleAssignSubmit }>
						{ modalError && (
							<Notice status="error" isDismissible={ false }>
								{ modalError }
							</Notice>
						) }

						<CustomSelectControl
							__next40pxDefaultSize
							label={ __( 'PDF layout', 'inline-order-editor-pro' ) }
							options={ layoutOptions }
							value={ selectedOption }
							onChange={ ( { selectedItem } ) => {
								if ( selectedItem ) {
									setSelectedLayoutKey( selectedItem.key );
									setModalError( null );
								}
							} }
						/>

						{ boot.newLayoutUrl && (
							<p>
								<a href={ boot.newLayoutUrl }>
									{ __(
										'Create a custom block layout',
										'inline-order-editor-pro'
									) }
								</a>
							</p>
						) }

						<div className="alkamy-inv-modal__actions">
							<Button
								variant="tertiary"
								onClick={ closeModal }
								disabled={ isSubmitting }
							>
								{ __( 'Cancel', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								variant="primary"
								type="submit"
								isBusy={ isSubmitting }
								disabled={ isSubmitting }
							>
								{ __( 'Assign layout', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</form>
				</Modal>
			) }
		</>
	);
}
