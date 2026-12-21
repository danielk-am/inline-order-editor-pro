import { useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Page } from '@wordpress/admin-ui';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
} from '@wordpress/components';
import type { DocumentTypeRow, InvoicingBootPayload } from '../types';

function MoreVerticalIcon() {
	return (
		<svg
			xmlns="http://www.w3.org/2000/svg"
			viewBox="0 0 24 24"
			width="20"
			height="20"
			fill="currentColor"
			aria-hidden="true"
			focusable="false"
		>
			<circle cx="12" cy="6" r="1.5" />
			<circle cx="12" cy="12" r="1.5" />
			<circle cx="12" cy="18" r="1.5" />
		</svg>
	);
}

function scrollToSection( id: string ) {
	const target = document.getElementById( id );
	if ( target ) {
		target.scrollIntoView( { behavior: 'smooth', block: 'start' } );
	}
}

export function InvoicingScreen( { boot }: { boot: InvoicingBootPayload } ) {
	const documentTypes = useMemo( () => boot.documentTypes ?? [], [ boot.documentTypes ] );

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

	const fields = useMemo(
		() => [
			{
				id: 'label',
				label: __( 'Document Type', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: DocumentTypeRow } ) => item.label,
				render: ( { item }: { item: DocumentTypeRow } ) => (
					<div className="alkamy-inv-doc-title">
						<span className="alkamy-inv-doc-title__label">{ item.label }</span>
						<span className="alkamy-inv-doc-title__meta">{ item.id }</span>
					</div>
				),
			},
			{
				id: 'layoutName',
				label: __( 'Assigned PDF Layout', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				getValue: ( { item }: { item: DocumentTypeRow } ) => item.layoutName,
			},
			{
				id: 'layoutSource',
				label: __( 'Layout Source', 'inline-order-editor-pro' ),
				elements: [
					{ value: 'house', label: __( 'House layout', 'inline-order-editor-pro' ) },
					{ value: 'custom', label: __( 'Custom block layout', 'inline-order-editor-pro' ) },
				],
				getValue: ( { item }: { item: DocumentTypeRow } ) => item.layoutSource,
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
					{ value: 'auto', label: __( 'Auto-attach', 'inline-order-editor-pro' ) },
					{ value: 'manual', label: __( 'Manual export', 'inline-order-editor-pro' ) },
					{ value: 'on_demand', label: __( 'On-demand PDF', 'inline-order-editor-pro' ) },
				],
				getValue: ( { item }: { item: DocumentTypeRow } ) => item.deliveryStatus,
				render: ( { item }: { item: DocumentTypeRow } ) => {
					const variant = item.deliveryStatus === 'auto' ? 'enabled' : 'neutral';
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
		() => filterSortAndPaginate( documentTypes, view as never, fields as never ),
		[ documentTypes, view, fields ]
	);

	const actions = useMemo(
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
			{
				id: 'configure-branding',
				label: __( 'Configure branding', 'inline-order-editor-pro' ),
				callback: () => {
					scrollToSection( 'document-design' );
				},
			},
		],
		[]
	);

	const badges = (
		<div className="alkamy-inv-badges">
			<span
				className={ `alkamy-inv-badge alkamy-inv-badge--${
					boot.status.localPdfAvailable ? 'enabled' : 'warning'
				}` }
			>
				{ boot.status.localPdfAvailable
					? __( 'Local PDF ready', 'inline-order-editor-pro' )
					: __( 'PDF renderer unavailable', 'inline-order-editor-pro' ) }
			</span>
			<span
				className={ `alkamy-inv-badge alkamy-inv-badge--${
					boot.status.autoDeliveryEnabled ? 'enabled' : 'neutral'
				}` }
			>
				{ boot.status.autoDeliveryEnabled
					? sprintf(
						/* translators: %d: Number of enabled customer emails for automatic PDF attachment */
						_n(
							'Auto-attach (%d email)',
							'Auto-attach (%d emails)',
							boot.status.autoDeliveryEmailCount,
							'inline-order-editor-pro'
						),
						boot.status.autoDeliveryEmailCount
					)
					: __( 'Auto-attach off', 'inline-order-editor-pro' ) }
			</span>
			{ boot.status.serviceConfigured && (
				<span className="alkamy-inv-badge alkamy-inv-badge--enabled">
					{ boot.status.connectionType === 'oauth'
						? __( 'Stripe OAuth connected', 'inline-order-editor-pro' )
						: __( 'Service connected', 'inline-order-editor-pro' ) }
				</span>
			) }
		</div>
	);

	const pageTitle =
		boot.mode === 'order' && boot.orderNumber
			? sprintf(
				/* translators: %s: WooCommerce order number */
				__( 'Invoicing · Order %s', 'inline-order-editor-pro' ),
				boot.orderNumber
			)
			: __( 'Invoicing', 'inline-order-editor-pro' );

	const pageSubTitle =
		boot.mode === 'order'
			? __(
				'Preview, edit document sections, and export PDFs for this order without altering saved items.',
				'inline-order-editor-pro'
			)
			: __(
				'Configure document branding, block PDF layouts, automatic invoice email attachments, and reusable section presets.',
				'inline-order-editor-pro'
			);

	const headerActions =
		boot.mode === 'order' ? (
			<div className="alkamy-inv-header-actions">
				<Button size="compact" variant="secondary" href={ boot.settingsUrl }>
					{ __( 'Invoicing Settings', 'inline-order-editor-pro' ) }
				</Button>
				{ boot.orderEditUrl && (
					<Button size="compact" variant="primary" href={ boot.orderEditUrl }>
						{ __( 'Edit Order', 'inline-order-editor-pro' ) }
					</Button>
				) }
			</div>
		) : (
			<div className="alkamy-inv-header-actions">
				<Button size="compact" variant="primary" href={ boot.newLayoutUrl }>
					{ __( 'New PDF Layout', 'inline-order-editor-pro' ) }
				</Button>
				<DropdownMenu
					icon={ <MoreVerticalIcon /> }
					label={ __( 'More actions', 'inline-order-editor-pro' ) }
					toggleProps={ {
						size: 'compact',
					} }
				>
					{ ( { onClose } ) => (
						<>
							<MenuGroup label={ __( 'Jump to section', 'inline-order-editor-pro' ) }>
								<MenuItem
									onClick={ () => {
										onClose();
										scrollToSection( 'document-design' );
									} }
								>
									{ __( 'Document branding & layouts', 'inline-order-editor-pro' ) }
								</MenuItem>
								<MenuItem
									onClick={ () => {
										onClose();
										scrollToSection( 'invoice-delivery' );
									} }
								>
									{ __( 'Invoice emails & downloads', 'inline-order-editor-pro' ) }
								</MenuItem>
								<MenuItem
									onClick={ () => {
										onClose();
										scrollToSection( 'alkamy-presets' );
									} }
								>
									{ sprintf(
										/* translators: %d: Number of saved section presets */
										__( 'Section & terms presets (%d)', 'inline-order-editor-pro' ),
										boot.status.presetCount
									) }
								</MenuItem>
							</MenuGroup>
							<MenuGroup label={ __( 'WooCommerce', 'inline-order-editor-pro' ) }>
								<MenuItem
									onClick={ () => {
										onClose();
										window.location.assign( boot.layoutsListUrl );
									} }
								>
									{ __( 'All PDF layouts', 'inline-order-editor-pro' ) }
								</MenuItem>
								<MenuItem
									onClick={ () => {
										onClose();
										window.location.assign( boot.ordersUrl );
									} }
								>
									{ __( 'Orders', 'inline-order-editor-pro' ) }
								</MenuItem>
							</MenuGroup>
						</>
					) }
				</DropdownMenu>
			</div>
		);

	return (
		<Page
			title={ pageTitle }
			badges={ badges }
			subTitle={ pageSubTitle }
			actions={ headerActions }
		>
			{ boot.mode === 'settings' && documentTypes.length > 0 && (
				<div className="alkamy-inv-overview">
					<DataViews
						data={ processedDocs as never }
						fields={ fields as never }
						view={ view as never }
						onChangeView={ setView as never }
						actions={ actions as never }
						paginationInfo={ paginationInfo }
						getItemId={ ( item: DocumentTypeRow ) => item.id }
						defaultLayouts={ { table: {} } }
					/>
				</div>
			) }
		</Page>
	);
}
