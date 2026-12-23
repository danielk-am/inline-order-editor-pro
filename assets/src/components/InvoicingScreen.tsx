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
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Notice,
} from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import type {
	InvoicingBootPayload,
	InvoicingNotice,
	InvoicingStatus,
	InvoicingTabSlug,
} from '../types';
import { resolveLegacyHashRedirect } from '../utils/invoicingHelpers';
import { AdminBreadcrumbs } from '../shared/AdminBreadcrumbs';
import { OrderDocumentsWorkspace } from '../invoicing/OrderDocumentsWorkspace';
import { BrandingTab } from './BrandingTab';
import { DeliveryTab } from './DeliveryTab';
import { DocumentsTab } from './DocumentsTab';
import { PresetsTab } from './PresetsTab';

interface NoticeItem extends InvoicingNotice {
	id: number;
}

export function InvoicingScreen( { boot }: { boot: InvoicingBootPayload } ) {
	const tabs = useMemo( () => boot.tabs ?? [], [ boot.tabs ] );
	const activeTab: InvoicingTabSlug = boot.activeTab ?? 'documents';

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
		const elements = document.querySelectorAll< HTMLElement >(
			'.alkamy-inv-server-notice'
		);
		elements.forEach( ( el ) => {
			const message = el.textContent?.trim() ?? '';
			if ( message ) {
				onNotice( { status: 'info', message } );
			}
			el.remove();
		} );
	}, [ onNotice ] );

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

	const isOrderMode = boot.mode === 'order';
	const orderId = boot.orderId ?? 0;
	const orderFound = isOrderMode ? boot.orderFound !== false && orderId > 0 : false;

	const badges = (
		<div className="alkamy-inv-badges">
			{ isOrderMode && orderFound && boot.initialDocuments?.orderStatusLabel && (
				<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
					{ boot.initialDocuments.orderStatusLabel }
				</span>
			) }
			<span
				className={ `alkamy-inv-badge alkamy-inv-badge--${
					status.localPdfAvailable ? 'enabled' : 'warning'
				}` }
			>
				{ status.localPdfAvailable
					? __( 'Local PDF ready', 'inline-order-editor-pro' )
					: __( 'PDF renderer unavailable', 'inline-order-editor-pro' ) }
			</span>
			{ ! isOrderMode && (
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
			) }
			{ status.serviceConfigured && (
				<span className="alkamy-inv-badge alkamy-inv-badge--enabled">
					{ status.connectionType === 'oauth'
						? __( 'Stripe OAuth connected', 'inline-order-editor-pro' )
						: __( 'Service connected', 'inline-order-editor-pro' ) }
				</span>
			) }
		</div>
	);

	const orderCrumbLabel =
		orderFound && boot.orderNumber
			? sprintf(
				/* translators: %s: WooCommerce order number */
				__( 'Order #%s', 'inline-order-editor-pro' ),
				boot.orderNumber
			)
			: __( 'Order', 'inline-order-editor-pro' );

	const pageAriaLabel =
		isOrderMode
			? sprintf(
				/* translators: %s: WooCommerce order label */
				__( 'Invoicing · %s', 'inline-order-editor-pro' ),
				orderCrumbLabel
			)
			: __( 'Invoicing', 'inline-order-editor-pro' );

	const pageTitle = isOrderMode ? undefined : __( 'Invoicing', 'inline-order-editor-pro' );

	const pageBreadcrumbs = isOrderMode ? (
		<AdminBreadcrumbs
			items={ [
				{
					label: __( 'Invoicing', 'inline-order-editor-pro' ),
					href: boot.settingsUrl,
				},
				{
					label: orderCrumbLabel,
				},
			] }
		/>
	) : undefined;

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
		if ( isOrderMode ) {
			if ( ! orderFound ) {
				return (
					<div className="alkamy-inv-header-actions">
						<Button size="compact" variant="secondary" href={ boot.settingsUrl }>
							{ __( 'Invoicing Settings', 'inline-order-editor-pro' ) }
						</Button>
					</div>
				);
			}

			return (
				<div className="alkamy-inv-header-actions">
					{ isDirty && (
						<span className="alkamy-inv-unsaved" role="status">
							{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
						</span>
					) }
					<DropdownMenu
						icon={ moreVertical }
						label={ __( 'More actions', 'inline-order-editor-pro' ) }
						toggleProps={ {
							size: 'compact',
						} }
					>
						{ ( { onClose } ) => (
							<MenuGroup label={ __( 'Order actions', 'inline-order-editor-pro' ) }>
								{ boot.orderBuilderOrderUrl && (
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( boot.orderBuilderOrderUrl! );
										} }
									>
										{ __( 'Open in Order Builder', 'inline-order-editor-pro' ) }
									</MenuItem>
								) }
								{ boot.orderEditUrl && (
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( boot.orderEditUrl );
										} }
									>
										{ __( 'Classic edit', 'inline-order-editor-pro' ) }
									</MenuItem>
								) }
								<MenuItem
									onClick={ () => {
										onClose();
										window.location.assign( boot.settingsUrl );
									} }
								>
									{ __( 'Invoicing Settings', 'inline-order-editor-pro' ) }
								</MenuItem>
							</MenuGroup>
						) }
					</DropdownMenu>
					<Button
						size="compact"
						variant="primary"
						disabled={ ! isDirty || isSaving }
						isBusy={ isSaving }
						onClick={ handleSaveClick }
					>
						{ __( 'Save documents', 'inline-order-editor-pro' ) }
					</Button>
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
						{ activeTab === 'branding'
							? __( 'Save branding', 'inline-order-editor-pro' )
							: __( 'Save delivery settings', 'inline-order-editor-pro' ) }
					</Button>
				</div>
			);
		}

		if ( activeTab === 'payments' ) {
			return (
				<div className="alkamy-inv-header-actions">
					<Button size="compact" variant="secondary" href={ boot.ordersUrl }>
						{ __( 'Orders', 'inline-order-editor-pro' ) }
					</Button>
				</div>
			);
		}

		return null;
	}, [
		activeTab,
		boot.layoutsListUrl,
		boot.newLayoutUrl,
		boot.orderBuilderOrderUrl,
		boot.orderEditUrl,
		boot.ordersUrl,
		boot.settingsUrl,
		handleSaveClick,
		isDirty,
		isOrderMode,
		isSaving,
		orderFound,
		status.presetCount,
		tabHref,
	] );

	const headerActions = customHeaderActions ?? defaultHeaderActions;

	const renderTabBody = () => {
		if ( isOrderMode ) {
			if ( ! orderFound ) {
				return (
					<div className="alkamy-inv-settings">
						<section className="alkamy-inv-section alkamy-inv-measure">
							<div className="alkamy-inv-inline-notice">
								<Notice status="error" isDismissible={ false }>
									{ __(
										'Order not found or inaccessible.',
										'inline-order-editor-pro'
									) }
								</Notice>
							</div>
							<Button
								size="compact"
								variant="secondary"
								href={ boot.settingsUrl }
							>
								{ __( 'Back to Invoicing', 'inline-order-editor-pro' ) }
							</Button>
						</section>
					</div>
				);
			}

			return (
				<OrderDocumentsWorkspace
					orderId={ orderId }
					initialData={ boot.initialDocuments ?? null }
					restNamespace={ boot.restNamespace || 'alkamy-invoicing/v1' }
					returnTarget="invoicing"
					onNotice={ onNotice }
					onDirtyChange={ onDirtyChange }
					onRegisterSave={ onRegisterSave }
				/>
			);
		}

		switch ( activeTab ) {
			case 'documents':
				return <DocumentsTab boot={ boot } onNotice={ onNotice } />;
			case 'branding':
				return (
					<BrandingTab
						boot={ boot }
						onNotice={ onNotice }
						onClearNotices={ onClearNotices }
						onDirtyChange={ onDirtyChange }
						onRegisterSave={ onRegisterSave }
						onStatusChange={ onStatusChange }
					/>
				);
			case 'delivery':
				return (
					<DeliveryTab
						boot={ boot }
						onNotice={ onNotice }
						onClearNotices={ onClearNotices }
						onDirtyChange={ onDirtyChange }
						onRegisterSave={ onRegisterSave }
						onStatusChange={ onStatusChange }
					/>
				);
			case 'presets':
				return (
					<PresetsTab
						boot={ boot }
						onNotice={ onNotice }
						onClearNotices={ onClearNotices }
						onStatusChange={ onStatusChange }
						onHeaderActionsChange={ onHeaderActionsChange }
					/>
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
			breadcrumbs={ pageBreadcrumbs }
			ariaLabel={ pageAriaLabel }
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
