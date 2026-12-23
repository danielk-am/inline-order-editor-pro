import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { Page } from '@wordpress/admin-ui';
import {
	Button,
	DropdownMenu,
	MenuGroup,
	MenuItem,
	Modal,
	Notice,
} from '@wordpress/components';
import { moreVertical } from '@wordpress/icons';
import type { InvoicingNotice } from '../types';
import { AdminBreadcrumbs } from '../shared/AdminBreadcrumbs';
import { extractApiError } from '../shared/apiError';
import { OrderDocumentsWorkspace } from '../invoicing/OrderDocumentsWorkspace';
import { OrderEditorTab } from './OrderEditorTab';
import { OrderListView } from './OrderListView';
import { PdfLayoutsTab } from './PdfLayoutsTab';
import {
	buildOrderUrl,
	canShowDiscardAction,
	extractOrderFromApiError,
	fallbackStatusLabel,
	getOrderStatusBadgeVariant,
} from './orderBuilderHelpers';
import type {
	OrderBuilderBootPayload,
	OrderBuilderScope,
	OrderDeskState,
} from './types';

interface NoticeItem extends InvoicingNotice {
	id: number;
}

export function OrderBuilderAdminScreen( {
	boot,
}: {
	boot: OrderBuilderBootPayload;
} ) {
	const [ order, setOrder ] = useState< OrderDeskState | null >(
		boot.initialOrder ?? null
	);
	const [ notices, setNotices ] = useState< NoticeItem[] >( [] );
	const [ isDirty, setIsDirty ] = useState( false );
	const [ isCreating, setIsCreating ] = useState( false );
	const [ isSavingDocs, setIsSavingDocs ] = useState( false );
	const [ discardOpen, setDiscardOpen ] = useState( false );
	const [ isDiscarding, setIsDiscarding ] = useState( false );
	const [ listSummary, setListSummary ] = useState< {
		scope: OrderBuilderScope;
		total: number;
		loaded: boolean;
	} >( {
		scope: 'pending',
		total: 0,
		loaded: false,
	} );

	const noticeIdRef = useRef( 0 );
	const docsSaveRef = useRef< ( () => Promise< void > | void ) | null >( null );

	const cleanOrderNs = (
		boot.restOrderNamespace || 'alkamy-order-editor/v1'
	).replace( /^\/+|\/+$/g, '' );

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

	const dismissNotice = useCallback( ( id: number ) => {
		setNotices( ( prev ) => prev.filter( ( item ) => item.id !== id ) );
	}, [] );

	const handleOrderUpdated = useCallback(
		( nextOrder: OrderDeskState, message?: string ) => {
			setOrder( nextOrder );
			if ( message ) {
				onNotice( {
					status: 'success',
					message,
				} );
			}
		},
		[ onNotice ]
	);

	const handleApiError = useCallback(
		( error: unknown ) => {
			const freshOrder = extractOrderFromApiError( error );
			if ( freshOrder ) {
				setOrder( freshOrder );
			}
			onNotice( {
				status: 'error',
				message: extractApiError(
					error,
					__(
						'Something went wrong. Please try again.',
						'inline-order-editor-pro'
					)
				),
			} );
		},
		[ onNotice ]
	);

	const handleRegisterDocsSave = useCallback(
		( handler: ( () => Promise< void > | void ) | null ) => {
			docsSaveRef.current = handler;
		},
		[]
	);

	const handleSaveDocsClick = useCallback( async () => {
		const handler = docsSaveRef.current;
		if ( ! handler || isSavingDocs ) {
			return;
		}
		setIsSavingDocs( true );
		try {
			await handler();
		} finally {
			setIsSavingDocs( false );
		}
	}, [ isSavingDocs ] );

	const handleNewOrder = useCallback( async () => {
		if ( isCreating ) {
			return;
		}
		setIsCreating( true );
		try {
			const created = await apiFetch< OrderDeskState >( {
				path: `/${ cleanOrderNs }/orders`,
				method: 'POST',
			} );
			window.location.assign(
				buildOrderUrl( boot.orderBuilderUrl, created.id, 'order' )
			);
		} catch ( error ) {
			handleApiError( error );
			setIsCreating( false );
		}
	}, [ boot.orderBuilderUrl, cleanOrderNs, handleApiError, isCreating ] );

	const handleConfirmDiscard = useCallback( async () => {
		if ( ! canShowDiscardAction( order ) || ! order || isDiscarding ) {
			return;
		}
		setIsDiscarding( true );
		try {
			await apiFetch< { deleted: boolean; id: number } >( {
				path: `/${ cleanOrderNs }/orders/${ order.id }`,
				method: 'DELETE',
			} );
			setDiscardOpen( false );
			window.location.assign( boot.orderBuilderUrl );
		} catch ( error ) {
			setDiscardOpen( false );
			handleApiError( error );
			setIsDiscarding( false );
		}
	}, [
		boot.orderBuilderUrl,
		cleanOrderNs,
		handleApiError,
		isDiscarding,
		order,
	] );

	const handleSummaryChange = useCallback(
		( summary: {
			scope: OrderBuilderScope;
			total: number;
			loaded: boolean;
		} ) => {
			setListSummary( summary );
		},
		[]
	);

	useEffect( () => {
		const elements = document.querySelectorAll< HTMLElement >(
			'.alkamy-inv-server-notice'
		);
		elements.forEach( ( el ) => {
			const message = el.textContent?.trim() ?? '';
			if ( message ) {
				onNotice( { status: 'info', message } );
			}
			const wrapper = el.closest< HTMLElement >( '.alkamy-ob-notice-wrap' );
			el.remove();
			if ( wrapper && wrapper.children.length === 0 ) {
				wrapper.remove();
			}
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

	const isOrderMode = boot.mode === 'order';
	const orderFound = isOrderMode && boot.orderFound && Boolean( order );
	const activeTab = boot.activeTab === 'documents' ? 'documents' : 'order';
	const showDocuments = activeTab === 'documents' && boot.canManageInvoicing;
	const listTab = boot.listTab === 'layouts' && boot.canManageInvoicing ? 'layouts' : 'orders';
	const listTabs = useMemo( () => boot.listTabs ?? [], [ boot.listTabs ] );
	const pdfLayouts = useMemo( () => boot.pdfLayouts ?? [], [ boot.pdfLayouts ] );
	const tabs = useMemo( () => boot.tabs ?? [], [ boot.tabs ] );
	const canDiscard = canShowDiscardAction( order );

	const orderCrumbLabel =
		orderFound && ( order?.number || boot.orderNumber )
			? sprintf(
				/* translators: %s: WooCommerce order number */
				__( 'Order #%s', 'inline-order-editor-pro' ),
				order?.number || boot.orderNumber
			)
			: __( 'Order', 'inline-order-editor-pro' );

	const badges = useMemo( () => {
		if ( ! isOrderMode ) {
			if ( listTab === 'layouts' ) {
				return (
					<div className="alkamy-inv-badges">
						<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
							{ sprintf(
								/* translators: %d: Number of custom PDF layouts */
								__( 'Layouts: %d', 'inline-order-editor-pro' ),
								pdfLayouts.length
							) }
						</span>
					</div>
				);
			}
			if ( ! listSummary.loaded ) {
				return undefined;
			}
			const label =
				listSummary.scope === 'pending'
					? sprintf(
						/* translators: %d: Number of pending payment orders */
						__( 'Pending: %d', 'inline-order-editor-pro' ),
						listSummary.total
					)
					: listSummary.scope === 'order_builder'
						? sprintf(
							/* translators: %d: Number of Order Builder orders */
							__( 'Order Builder: %d', 'inline-order-editor-pro' ),
							listSummary.total
						)
						: sprintf(
							/* translators: %d: Total number of matching orders */
							__( 'Orders: %d', 'inline-order-editor-pro' ),
							listSummary.total
						);
			return (
				<div className="alkamy-inv-badges">
					<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
						{ label }
					</span>
				</div>
			);
		}

		if ( ! orderFound || ! order ) {
			return undefined;
		}

		return (
			<div className="alkamy-inv-badges">
				<span
					className={ `alkamy-inv-badge alkamy-inv-badge--${ getOrderStatusBadgeVariant(
						order.status
					) }` }
				>
					{ fallbackStatusLabel( order.status ) }
				</span>
				<span
					className={ `alkamy-inv-badge alkamy-inv-badge--${
						order.editable ? 'enabled' : 'neutral'
					}` }
				>
					{ order.editable
						? __( 'Editable', 'inline-order-editor-pro' )
						: __( 'Read-only', 'inline-order-editor-pro' ) }
				</span>
			</div>
		);
	}, [ isOrderMode, listSummary, listTab, order, orderFound, pdfLayouts.length ] );

	const pageBreadcrumbs = isOrderMode ? (
		<AdminBreadcrumbs
			items={ [
				{
					label: __( 'Order Builder', 'inline-order-editor-pro' ),
					href: boot.orderBuilderUrl,
				},
				{
					label: orderCrumbLabel,
				},
			] }
		/>
	) : undefined;

	const navigation = isOrderMode
		? orderFound && tabs.length > 0
			? {
					items: tabs.map( ( tab ) => ( {
						label: tab.label,
						href: tab.href,
					} ) ),
					currentHref: tabs.find( ( tab ) => tab.slug === activeTab )?.href,
					ariaLabel: __( 'Order Builder sections', 'inline-order-editor-pro' ),
				}
			: undefined
		: listTabs.length > 0
			? {
					items: listTabs.map( ( tab ) => ( {
						label: tab.label,
						href: tab.href,
					} ) ),
					currentHref: listTabs.find( ( tab ) => tab.slug === listTab )?.href,
					ariaLabel: __( 'Order Builder sections', 'inline-order-editor-pro' ),
				}
			: undefined;

	const actions = useMemo( () => {
		if ( ! isOrderMode ) {
			if ( listTab === 'layouts' ) {
				return (
					<div className="alkamy-inv-header-actions">
						{ boot.newLayoutUrl && (
							<Button
								size="compact"
								variant="primary"
								href={ boot.newLayoutUrl }
							>
								{ __( 'New PDF Layout', 'inline-order-editor-pro' ) }
							</Button>
						) }
						<DropdownMenu
							icon={ moreVertical }
							label={ __( 'More actions', 'inline-order-editor-pro' ) }
							toggleProps={ { size: 'compact' } }
						>
							{ ( { onClose } ) => (
								<MenuGroup label={ __( 'Navigate', 'inline-order-editor-pro' ) }>
									{ boot.invoicingSettingsUrl && (
										<MenuItem
											onClick={ () => {
												onClose();
												window.location.assign( boot.invoicingSettingsUrl );
											} }
										>
											{ __(
												'Documents & Layouts settings',
												'inline-order-editor-pro'
											) }
										</MenuItem>
									) }
									{ boot.classicLayoutsUrl && (
										<MenuItem
											onClick={ () => {
												onClose();
												window.location.assign( boot.classicLayoutsUrl! );
											} }
										>
											{ __(
												'Manage in WordPress list',
												'inline-order-editor-pro'
											) }
										</MenuItem>
									) }
									{ boot.classicOrdersUrl && (
										<MenuItem
											onClick={ () => {
												onClose();
												window.location.assign( boot.classicOrdersUrl );
											} }
										>
											{ __( 'WooCommerce Orders', 'inline-order-editor-pro' ) }
										</MenuItem>
									) }
								</MenuGroup>
							) }
						</DropdownMenu>
					</div>
				);
			}

			return (
				<div className="alkamy-inv-header-actions">
					<Button
						size="compact"
						variant="primary"
						isBusy={ isCreating }
						disabled={ isCreating }
						onClick={ () => {
							void handleNewOrder();
						} }
					>
						{ __( 'New Order', 'inline-order-editor-pro' ) }
					</Button>
					<DropdownMenu
						icon={ moreVertical }
						label={ __( 'More actions', 'inline-order-editor-pro' ) }
						toggleProps={ { size: 'compact' } }
					>
						{ ( { onClose } ) => (
							<MenuGroup label={ __( 'Navigate', 'inline-order-editor-pro' ) }>
								{ boot.classicOrdersUrl && (
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( boot.classicOrdersUrl );
										} }
									>
										{ __( 'WooCommerce Orders', 'inline-order-editor-pro' ) }
									</MenuItem>
								) }
								{ boot.canManageInvoicing && boot.invoicingSettingsUrl && (
									<MenuItem
										onClick={ () => {
											onClose();
											window.location.assign( boot.invoicingSettingsUrl );
										} }
									>
										{ __( 'Invoicing Settings', 'inline-order-editor-pro' ) }
									</MenuItem>
								) }
							</MenuGroup>
						) }
					</DropdownMenu>
				</div>
			);
		}

		if ( ! orderFound || ! order ) {
			return (
				<div className="alkamy-inv-header-actions">
					<Button
						size="compact"
						variant="secondary"
						href={ boot.orderBuilderUrl }
					>
						{ __( 'Back to Order Builder', 'inline-order-editor-pro' ) }
					</Button>
				</div>
			);
		}

		const overflowMenu = (
			<DropdownMenu
				icon={ moreVertical }
				label={ __( 'More actions', 'inline-order-editor-pro' ) }
				toggleProps={ { size: 'compact' } }
			>
				{ ( { onClose } ) => (
					<>
						<MenuGroup label={ __( 'Order actions', 'inline-order-editor-pro' ) }>
							{ showDocuments && (
								<MenuItem
									disabled={ isCreating }
									onClick={ () => {
										onClose();
										void handleNewOrder();
									} }
								>
									{ __( 'New order', 'inline-order-editor-pro' ) }
								</MenuItem>
							) }
							{ ( order.adminEditUrl || boot.classicOrderEditUrl ) && (
								<MenuItem
									onClick={ () => {
										onClose();
										window.location.assign(
											order.adminEditUrl || boot.classicOrderEditUrl
										);
									} }
								>
									{ __( 'Classic WooCommerce edit', 'inline-order-editor-pro' ) }
								</MenuItem>
							) }
							{ boot.canManageInvoicing && boot.invoicingSettingsUrl && (
								<MenuItem
									onClick={ () => {
										onClose();
										window.location.assign( boot.invoicingSettingsUrl );
									} }
								>
									{ __( 'Invoicing settings', 'inline-order-editor-pro' ) }
								</MenuItem>
							) }
						</MenuGroup>
						{ canDiscard && (
							<MenuGroup label={ __( 'Danger zone', 'inline-order-editor-pro' ) }>
								<MenuItem
									isDestructive
									onClick={ () => {
										onClose();
										setDiscardOpen( true );
									} }
								>
									{ __( 'Discard draft', 'inline-order-editor-pro' ) }
								</MenuItem>
							</MenuGroup>
						) }
					</>
				) }
			</DropdownMenu>
		);

		return (
			<div className="alkamy-inv-header-actions">
				{ isDirty && (
					<span className="alkamy-inv-unsaved" role="status">
						{ __( 'Unsaved changes', 'inline-order-editor-pro' ) }
					</span>
				) }
				{ showDocuments ? (
					<Button
						size="compact"
						variant="primary"
						disabled={ ! isDirty || isSavingDocs }
						isBusy={ isSavingDocs }
						onClick={ () => {
							void handleSaveDocsClick();
						} }
					>
						{ __( 'Save Documents', 'inline-order-editor-pro' ) }
					</Button>
				) : (
					<Button
						size="compact"
						variant="primary"
						isBusy={ isCreating }
						disabled={ isCreating }
						onClick={ () => {
							void handleNewOrder();
						} }
					>
						{ __( 'New Order', 'inline-order-editor-pro' ) }
					</Button>
				) }
				{ overflowMenu }
			</div>
		);
	}, [
		boot.canManageInvoicing,
		boot.classicLayoutsUrl,
		boot.classicOrderEditUrl,
		boot.classicOrdersUrl,
		boot.invoicingSettingsUrl,
		boot.newLayoutUrl,
		boot.orderBuilderUrl,
		canDiscard,
		handleNewOrder,
		handleSaveDocsClick,
		isCreating,
		isDirty,
		isOrderMode,
		isSavingDocs,
		listTab,
		order,
		orderFound,
		showDocuments,
	] );

	const pageAriaLabel = isOrderMode
		? sprintf(
			/* translators: %s: Order label */
			__( 'Order Builder · %s', 'inline-order-editor-pro' ),
			orderCrumbLabel
		)
		: __( 'Order Builder', 'inline-order-editor-pro' );

	const pageSubTitle = isOrderMode
		? showDocuments
			? __(
				'Preview, edit document sections, and export PDFs for this order without altering saved items.',
				'inline-order-editor-pro'
			)
			: __(
				'Edit customer details, line items, discounts, and share payment links.',
				'inline-order-editor-pro'
			)
		: listTab === 'layouts'
			? __(
				'Create and manage custom Gutenberg PDF layouts for invoices, quotations, packing slips, and delivery orders.',
				'inline-order-editor-pro'
			)
			: __(
				'Build quotes and editable orders for phone, WhatsApp, and walk-in customers.',
				'inline-order-editor-pro'
			);

	return (
		<>
			<Page
				title={
					isOrderMode
						? undefined
						: __( 'Order Builder', 'inline-order-editor-pro' )
				}
				breadcrumbs={ pageBreadcrumbs }
				ariaLabel={ pageAriaLabel }
				badges={ badges }
				subTitle={ pageSubTitle }
				actions={ actions }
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

				{ ! isOrderMode ? (
					listTab === 'layouts' ? (
						<PdfLayoutsTab
							layouts={ pdfLayouts }
							newLayoutUrl={ boot.newLayoutUrl || '' }
							invoicingSettingsUrl={ boot.invoicingSettingsUrl }
						/>
					) : (
						<OrderListView
							boot={ boot }
							onNotice={ onNotice }
							onSummaryChange={ handleSummaryChange }
						/>
					)
				) : ! orderFound || ! order ? (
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
								href={ boot.orderBuilderUrl }
							>
								{ __( 'Back to Order Builder', 'inline-order-editor-pro' ) }
							</Button>
						</section>
					</div>
				) : showDocuments ? (
					<OrderDocumentsWorkspace
						orderId={ order.id }
						initialData={ boot.initialDocuments ?? null }
						restNamespace={ boot.restInvoicingNamespace || 'alkamy-invoicing/v1' }
						returnTarget="order_builder"
						onNotice={ onNotice }
						onDirtyChange={ setIsDirty }
						onRegisterSave={ handleRegisterDocsSave }
					/>
				) : (
					<OrderEditorTab
						order={ order }
						boot={ boot }
						onOrderUpdated={ handleOrderUpdated }
						onNotice={ onNotice }
						onApiError={ handleApiError }
						onDirtyChange={ setIsDirty }
					/>
				) }
			</Page>

			{ discardOpen && canDiscard && order && (
				<Modal
					className="alkamy-inv-modal"
					title={ sprintf(
						/* translators: %s: WooCommerce order number */
						__( 'Discard Order #%s?', 'inline-order-editor-pro' ),
						order.number || String( order.id )
					) }
					onRequestClose={ () => {
						if ( ! isDiscarding ) {
							setDiscardOpen( false );
						}
					} }
					isDismissible={ ! isDiscarding }
					shouldCloseOnClickOutside={ ! isDiscarding }
					shouldCloseOnEsc={ ! isDiscarding }
				>
					<div className="alkamy-inv-modal__body">
						<p>
							{ __(
								'This moves the unpaid Order Builder draft to Trash. Classic WooCommerce orders and paid orders cannot be discarded here.',
								'inline-order-editor-pro'
							) }
						</p>
						<div className="alkamy-inv-modal__actions">
							<Button
								variant="tertiary"
								disabled={ isDiscarding }
								onClick={ () => setDiscardOpen( false ) }
							>
								{ __( 'Cancel', 'inline-order-editor-pro' ) }
							</Button>
							<Button
								variant="primary"
								isDestructive
								isBusy={ isDiscarding }
								disabled={ isDiscarding }
								onClick={ () => {
									void handleConfirmDiscard();
								} }
							>
								{ __( 'Discard draft', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</div>
				</Modal>
			) }
		</>
	);
}
