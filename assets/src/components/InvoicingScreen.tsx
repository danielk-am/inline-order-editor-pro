import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import type { ReactNode } from 'react';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Page } from '@wordpress/admin-ui';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Notice,
} from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import type {
	DocumentTypeRow,
	InvoicingBootPayload,
	InvoicingNotice,
	InvoicingStatus,
	InvoicingTabSlug,
} from '../types';
import { resolveLegacyHashRedirect } from '../utils/invoicingHelpers';

interface NoticeItem extends InvoicingNotice {
	id: number;
}

export function InvoicingScreen( { boot }: { boot: InvoicingBootPayload } ) {
	const tabs = useMemo( () => boot.tabs ?? [], [ boot.tabs ] );
	const activeTab: InvoicingTabSlug = boot.activeTab ?? 'documents';
	const documentTypes = useMemo(
		() => boot.documentTypes ?? [],
		[ boot.documentTypes ]
	);

	const [ status, setStatus ] = useState< InvoicingStatus >( boot.status );
	const [ notices, setNotices ] = useState< NoticeItem[] >( [] );
	const [ isDirty, setIsDirty ] = useState( false );
	const [ isSaving, setIsSaving ] = useState( false );
	const [ customHeaderActions, setCustomHeaderActions ] =
		useState< ReactNode | null >( null );

	const noticeIdRef = useRef( 0 );
	const saveHandlerRef = useRef< ( () => Promise< void > | void ) | null >(
		null
	);

	const onNotice = useCallback( ( notice: InvoicingNotice ) => {
		setNotices( ( prev ) => [
			...prev.filter(
				( item ) =>
					item.status !== notice.status || item.message !== notice.message
			),
			{
				...notice,
				id: ++noticeIdRef.current,
			},
		] );
	}, [] );

	const onClearNotices = useCallback( () => {
		setNotices( [] );
	}, [] );

	const dismissNotice = useCallback( ( id: number ) => {
		setNotices( ( prev ) => prev.filter( ( item ) => item.id !== id ) );
	}, [] );

	const onStatusChange = useCallback( ( patch: Partial< InvoicingStatus > ) => {
		setStatus( ( prev ) => ( { ...prev, ...patch } ) );
	}, [] );

	const onRegisterSave = useCallback(
		( handler: ( () => Promise< void > | void ) | null ) => {
			saveHandlerRef.current = handler;
		},
		[]
	);

	const onDirtyChange = useCallback( ( dirty: boolean ) => {
		setIsDirty( dirty );
	}, [] );

	const onHeaderActionsChange = useCallback( ( node: ReactNode | null ) => {
		setCustomHeaderActions( node );
	}, [] );

	const handleSaveClick = useCallback( async () => {
		const handler = saveHandlerRef.current;
		if ( ! handler || isSaving ) {
			return;
		}
		setIsSaving( true );
		try {
			await handler();
		} finally {
			setIsSaving( false );
		}
	}, [ isSaving ] );

	useEffect( () => {
		if ( boot.mode !== 'settings' ) {
			return;
		}
		const target = resolveLegacyHashRedirect(
			window.location.search,
			window.location.hash,
			tabs
		);
		if ( target ) {
			window.location.replace( target );
		}
	}, [ boot.mode, tabs ] );

	useEffect( () => {
		if ( ! isDirty ) {
			return;
		}
		const handleBeforeUnload = ( event: BeforeUnloadEvent ) => {
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener( 'beforeunload', handleBeforeUnload );
		return () => {
			window.removeEventListener( 'beforeunload', handleBeforeUnload );
		};
	}, [ isDirty ] );

	const tabHref = useCallback(
		( slug: InvoicingTabSlug ) =>
			tabs.find( ( tab ) => tab.slug === slug )?.href ?? boot.settingsUrl,
		[ tabs, boot.settingsUrl ]
	);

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
		() => filterSortAndPaginate( documentTypes, view as never, fields as never ),
		[ documentTypes, view, fields ]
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
					window.location.assign( tabHref( 'branding' ) );
				},
			},
		],
		[ tabHref ]
	);

	const badges = (
		<div className="alkamy-inv-badges">
			<span
				className={ `alkamy-inv-badge alkamy-inv-badge--${
					status.localPdfAvailable ? 'enabled' : 'warning'
				}` }
			>
				{ status.localPdfAvailable
					? __( 'Local PDF ready', 'inline-order-editor-pro' )
					: __( 'PDF renderer unavailable', 'inline-order-editor-pro' ) }
			</span>
			<span
				className={ `alkamy-inv-badge alkamy-inv-badge--${
					status.autoDeliveryEnabled ? 'enabled' : 'neutral'
				}` }
			>
				{ status.autoDeliveryEnabled
					? sprintf(
						/* translators: %d: Number of enabled customer emails for automatic PDF attachment */
						_n(
							'Auto-attach (%d email)',
							'Auto-attach (%d emails)',
							status.autoDeliveryEmailCount,
							'inline-order-editor-pro'
						),
						status.autoDeliveryEmailCount
					)
					: __( 'Auto-attach off', 'inline-order-editor-pro' ) }
			</span>
			{ status.serviceConfigured && (
				<span className="alkamy-inv-badge alkamy-inv-badge--enabled">
					{ status.connectionType === 'oauth'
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

	const pageSubTitle = useMemo( () => {
		if ( boot.mode === 'order' ) {
			return __(
				'Preview, edit document sections, and export PDFs for this order without altering saved items.',
				'inline-order-editor-pro'
			);
		}
		switch ( activeTab ) {
			case 'branding':
				return __(
					'Manage company details, logo, paper format, and document footer defaults.',
					'inline-order-editor-pro'
				);
			case 'delivery':
				return __(
					'Control automatic PDF invoice email attachments and monthly invoice numbering.',
					'inline-order-editor-pro'
				);
			case 'presets':
				return __(
					'Maintain reusable document sections and order terms presets.',
					'inline-order-editor-pro'
				);
			case 'payments':
				return __(
					'Review payment integrations and electronic invoicing availability.',
					'inline-order-editor-pro'
				);
			default:
				return __(
					'Assign block PDF layouts and preview samples for each document type.',
					'inline-order-editor-pro'
				);
		}
	}, [ boot.mode, activeTab ] );

	const activeTabItem = tabs.find( ( tab ) => tab.slug === activeTab );
	const navigation =
		boot.mode === 'settings' && tabs.length > 0
			? {
					items: tabs.map( ( tab ) => ( {
						label: tab.label,
						href: tab.href,
					} ) ),
					currentHref: activeTabItem?.href,
					ariaLabel: __( 'Invoicing sections', 'inline-order-editor-pro' ),
				}
			: undefined;

	const defaultHeaderActions = useMemo( () => {
		if ( boot.mode === 'order' ) {
			return (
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
			);
		}

		if ( activeTab === 'documents' ) {
			return (
				<div className="alkamy-inv-header-actions">
					<Button size="compact" variant="primary" href={ boot.newLayoutUrl }>
						{ __( 'New PDF Layout', 'inline-order-editor-pro' ) }
					</Button>
					<DropdownMenu
						icon={ moreVertical }
						label={ __( 'More actions', 'inline-order-editor-pro' ) }
						toggleProps={ {
							size: 'compact',
						} }
					>
						{ ( { onClose } ) => (
							<>
								<MenuGroup label={ __( 'Settings', 'inline-order-editor-pro' ) }>
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( tabHref( 'branding' ) );
										} }
									>
										{ __( 'Branding', 'inline-order-editor-pro' ) }
									</MenuItem>
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( tabHref( 'delivery' ) );
										} }
									>
										{ __( 'Invoice Emails', 'inline-order-editor-pro' ) }
									</MenuItem>
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( tabHref( 'presets' ) );
										} }
									>
										{ sprintf(
											/* translators: %d: Number of saved section presets */
											__( 'Presets (%d)', 'inline-order-editor-pro' ),
											status.presetCount
										) }
									</MenuItem>
								</MenuGroup>
								<MenuGroup
									label={ __( 'WooCommerce', 'inline-order-editor-pro' ) }
								>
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
		}

		if ( activeTab === 'branding' || activeTab === 'delivery' ) {
			return (
				<div className="alkamy-inv-header-actions">
					{ isDirty && (
						<span className="alkamy-inv-unsaved" role="status">
							{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
						</span>
					) }
					<Button
						size="compact"
						variant="primary"
						disabled={ ! isDirty || isSaving }
						isBusy={ isSaving }
						onClick={ handleSaveClick }
					>
						{ __( 'Save changes', 'inline-order-editor-pro' ) }
					</Button>
				</div>
			);
		}

		return null;
	}, [
		activeTab,
		boot.layoutsListUrl,
		boot.mode,
		boot.newLayoutUrl,
		boot.orderEditUrl,
		boot.ordersUrl,
		boot.settingsUrl,
		handleSaveClick,
		isDirty,
		isSaving,
		status.presetCount,
		tabHref,
	] );

	// Keep shell callbacks referenced for upcoming tab components (Tasks 5–7).
	void onNotice;
	void onClearNotices;
	void onDirtyChange;
	void onRegisterSave;
	void onStatusChange;
	void onHeaderActionsChange;

	const headerActions = customHeaderActions ?? defaultHeaderActions;

	const renderTabBody = () => {
		if ( boot.mode !== 'settings' ) {
			return null;
		}

		switch ( activeTab ) {
			case 'documents':
				return (
					documentTypes.length > 0 && (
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
					)
				);
			case 'branding':
			case 'delivery':
			case 'presets':
				return (
					<div className="alkamy-inv-settings">
						<section className="alkamy-inv-section alkamy-inv-measure">
							<p className="alkamy-inv-placeholder">
								{ __( 'Loading settings panel…', 'inline-order-editor-pro' ) }
							</p>
						</section>
					</div>
				);
			case 'payments':
				return null;
			default:
				return null;
		}
	};

	return (
		<Page
			title={ pageTitle }
			badges={ badges }
			subTitle={ pageSubTitle }
			actions={ headerActions }
			navigation={ navigation }
		>
			{ notices.length > 0 && (
				<div className="alkamy-inv-notices">
					{ notices.map( ( item ) => (
						<Notice
							key={ item.id }
							status={ item.status }
							isDismissible
							onRemove={ () => dismissNotice( item.id ) }
						>
							{ item.message }
						</Notice>
					) ) }
				</div>
			) }
			{ renderTabBody() }
		</Page>
	);
}
