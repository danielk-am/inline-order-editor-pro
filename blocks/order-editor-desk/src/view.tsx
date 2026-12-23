import apiFetch from '@wordpress/api-fetch';
import {
	createRoot,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import CustomerPanel from './components/CustomerPanel';
import type { DeskRequestFn } from './components/CustomerPanel';
import ItemsPanel from './components/ItemsPanel';
import SharePayPanel from './components/SharePayPanel';
import type {
	OrderDeskState,
	RecentOrderSummary,
	SalesDeskBootPayload,
} from './types';

interface NoticeState {
	tone: 'success' | 'info' | 'error';
	message: string;
}

class DeskApiError extends Error {
	status: number;
	code: string;
	order?: OrderDeskState;

	constructor(
		status: number,
		code: string,
		message: string,
		order?: OrderDeskState
	) {
		super( message );
		this.name = 'DeskApiError';
		this.status = status;
		this.code = code;
		this.order = order;
	}
}

/**
 * Appends a REST endpoint and query parameters cleanly to both pretty (/wp-json/...)
 * and plain (?rest_route=...) WordPress REST URLs.
 *
 * @param restUrl  Base REST namespace URL from boot payload.
 * @param endpoint Relative route starting with "/".
 * @param query    Optional query parameters.
 */
function buildRestUrl(
	restUrl: string,
	endpoint: string,
	query?: Record< string, string | number | undefined >
): string {
	const normalizedEndpoint = endpoint.startsWith( '/' )
		? endpoint
		: `/${ endpoint }`;
	const [ basePart, existingQuery = '' ] = restUrl.split( '?' );
	const cleanBase = basePart.replace( /\/+$/, '' );
	const params = new URLSearchParams( existingQuery );

	if ( params.has( 'rest_route' ) ) {
		const route = ( params.get( 'rest_route' ) ?? '' ).replace( /\/+$/, '' );
		params.delete( 'rest_route' );
		const extra = new URLSearchParams();
		params.forEach( ( value, key ) => extra.append( key, value ) );
		if ( query ) {
			Object.entries( query ).forEach( ( [ key, value ] ) => {
				if ( value !== undefined && value !== '' ) {
					extra.set( key, String( value ) );
				}
			} );
		}
		const tail = extra.toString();
		return `${ cleanBase }?rest_route=${ route }${ normalizedEndpoint }${
			tail ? `&${ tail }` : ''
		}`;
	}

	const url = `${ cleanBase }${ normalizedEndpoint }`;
	if ( query ) {
		Object.entries( query ).forEach( ( [ key, value ] ) => {
			if ( value !== undefined && value !== '' ) {
				params.set( key, String( value ) );
			}
		} );
	}
	const tail = params.toString();
	return tail ? `${ url }?${ tail }` : url;
}

function isOrderDeskState( value: unknown ): value is OrderDeskState {
	if ( ! value || typeof value !== 'object' ) {
		return false;
	}
	const candidate = value as Partial< OrderDeskState >;
	return (
		typeof candidate.id === 'number' &&
		typeof candidate.hash === 'string' &&
		Array.isArray( candidate.items )
	);
}

function createDeskRequest( boot: SalesDeskBootPayload ): DeskRequestFn {
	return async < T, >(
		endpoint: string,
		options?: {
			method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
			data?: Record< string, unknown >;
			query?: Record< string, string | number | undefined >;
		}
	): Promise< T > => {
		const url = buildRestUrl( boot.restUrl, endpoint, options?.query );

		try {
			const response = await apiFetch( {
				url,
				method: options?.method ?? 'GET',
				data: options?.data,
				headers: {
					'X-WP-Nonce': boot.nonce,
				},
				parse: false,
			} );

			if ( response.status === 204 ) {
				return undefined as T;
			}

			return ( await response.json() ) as T;
		} catch ( err ) {
			if (
				err &&
				typeof err === 'object' &&
				'status' in err &&
				'json' in err &&
				typeof ( err as Response ).json === 'function'
			) {
				const res = err as Response;
				let payload: Record< string, unknown > = {};
				try {
					const parsed: unknown = await res.json();
					if ( parsed && typeof parsed === 'object' ) {
						payload = parsed as Record< string, unknown >;
					}
				} catch {
					payload = {};
				}

				const dataBag =
					payload.data && typeof payload.data === 'object'
						? ( payload.data as Record< string, unknown > )
						: undefined;
				const rawOrder = payload.order ?? dataBag?.order;
				const freshOrder = isOrderDeskState( rawOrder )
					? rawOrder
					: undefined;
				const code =
					typeof payload.code === 'string'
						? payload.code
						: `http_${ res.status }`;
				const message =
					typeof payload.message === 'string' &&
					payload.message.trim()
						? payload.message
						: __(
								'Something went wrong while communicating with the store.',
								'inline-order-editor-pro'
						  );

				throw new DeskApiError( res.status, code, message, freshOrder );
			}

			if (
				err &&
				typeof err === 'object' &&
				'message' in err &&
				typeof ( err as { message: unknown } ).message === 'string'
			) {
				const code =
					'code' in err &&
					typeof ( err as { code: unknown } ).code === 'string'
						? ( err as { code: string } ).code
						: 'request_error';
				throw new DeskApiError(
					0,
					code,
					( err as { message: string } ).message
				);
			}

			throw new DeskApiError(
				0,
				'request_error',
				__(
					'Could not complete the request. Please try again.',
					'inline-order-editor-pro'
				)
			);
		}
	};
}

function syncOrderIdQueryParam( orderId: number | null ) {
	if ( typeof window === 'undefined' || ! window.history?.replaceState ) {
		return;
	}
	try {
		const current = new URL( window.location.href );
		if ( orderId && orderId > 0 ) {
			current.searchParams.set( 'order_id', String( orderId ) );
		} else {
			current.searchParams.delete( 'order_id' );
		}
		window.history.replaceState( {}, '', current.toString() );
	} catch {
		// Ignore URL sync failures in restricted browser contexts.
	}
}

function formatShortDate( iso: string ): string {
	if ( ! iso ) {
		return '';
	}
	const parsed = new Date( iso );
	if ( Number.isNaN( parsed.getTime() ) ) {
		return '';
	}
	return parsed.toLocaleDateString( undefined, {
		year: 'numeric',
		month: 'short',
		day: 'numeric',
	} );
}

function SalesDeskApp( { boot }: { boot: SalesDeskBootPayload } ) {
	const request = useMemo( () => createDeskRequest( boot ), [ boot ] );

	const [ order, setOrder ] = useState< OrderDeskState | null >( null );
	const [ recentOrders, setRecentOrders ] = useState< RecentOrderSummary[] >(
		[]
	);
	const [ loadingInitial, setLoadingInitial ] = useState( true );
	const [ loadingRecent, setLoadingRecent ] = useState( false );
	const [ busyAction, setBusyAction ] = useState( false );
	const [ notice, setNotice ] = useState< NoticeState | null >( null );

	const heading =
		boot.blockConfig.heading.trim() ||
		__( 'Quick Order & Quote Desk', 'inline-order-editor-pro' );

	const showNotice = useCallback(
		( message: string, tone: NoticeState[ 'tone' ] = 'info' ) => {
			setNotice( { message, tone } );
		},
		[]
	);

	const loadRecentOrders = useCallback( async () => {
		setLoadingRecent( true );
		try {
			const res = await request< { orders: RecentOrderSummary[] } >(
				'/orders',
				{ method: 'GET' }
			);
			setRecentOrders( Array.isArray( res.orders ) ? res.orders : [] );
		} catch {
			// Keep existing list quiet if background refresh fails.
		} finally {
			setLoadingRecent( false );
		}
	}, [ request ] );

	const handleApiError = useCallback(
		( err: unknown ) => {
			if ( err instanceof DeskApiError ) {
				if ( err.order ) {
					setOrder( err.order );
					void loadRecentOrders();
				}
				if ( err.status === 409 && err.order ) {
					showNotice(
						__(
							'This order was updated elsewhere — lines refreshed. Please retry your change.',
							'inline-order-editor-pro'
						),
						'error'
					);
					return;
				}
				showNotice( err.message, 'error' );
				return;
			}

			showNotice(
				err instanceof Error
					? err.message
					: __(
							'Something went wrong. Please try again.',
							'inline-order-editor-pro'
					  ),
				'error'
			);
		},
		[ loadRecentOrders, showNotice ]
	);

	useEffect( () => {
		let active = true;

		async function init() {
			setLoadingInitial( true );
			try {
				const listPromise = request< { orders: RecentOrderSummary[] } >(
					'/orders',
					{ method: 'GET' }
				);
				const orderPromise =
					boot.initialOrderId > 0
						? request< OrderDeskState >(
								`/orders/${ boot.initialOrderId }`,
								{ method: 'GET' }
						  )
						: Promise.resolve( null );

				const [ listRes, initialOrder ] = await Promise.allSettled( [
					listPromise,
					orderPromise,
				] );

				if ( ! active ) {
					return;
				}

				if ( listRes.status === 'fulfilled' ) {
					setRecentOrders(
						Array.isArray( listRes.value.orders )
							? listRes.value.orders
							: []
					);
				}

				if (
					initialOrder.status === 'fulfilled' &&
					initialOrder.value
				) {
					setOrder( initialOrder.value );
				} else if ( initialOrder.status === 'rejected' ) {
					handleApiError( initialOrder.reason );
				}
			} finally {
				if ( active ) {
					setLoadingInitial( false );
				}
			}
		}

		void init();
		return () => {
			active = false;
		};
	}, [ boot.initialOrderId, request, handleApiError ] );

	async function handleNewOrder() {
		if ( busyAction ) {
			return;
		}
		setBusyAction( true );
		setNotice( null );
		try {
			const created = await request< OrderDeskState >( '/orders', {
				method: 'POST',
			} );
			setOrder( created );
			syncOrderIdQueryParam( created.id );
			showNotice(
				sprintf(
					/* translators: %s: order number. */
					__( 'Created pending Order #%s.', 'inline-order-editor-pro' ),
					created.number || String( created.id )
				),
				'success'
			);
			void loadRecentOrders();
		} catch ( err ) {
			handleApiError( err );
		} finally {
			setBusyAction( false );
		}
	}

	async function handleOpenOrder( orderId: number ) {
		if ( busyAction ) {
			return;
		}
		setBusyAction( true );
		setNotice( null );
		try {
			const loaded = await request< OrderDeskState >(
				`/orders/${ orderId }`,
				{ method: 'GET' }
			);
			setOrder( loaded );
			syncOrderIdQueryParam( loaded.id );
		} catch ( err ) {
			handleApiError( err );
		} finally {
			setBusyAction( false );
		}
	}

	function handleOrderUpdated( updated: OrderDeskState, message?: string ) {
		setOrder( updated );
		if ( message ) {
			showNotice( message, 'success' );
		}
		void loadRecentOrders();
	}

	function handleOrderDiscarded() {
		setOrder( null );
		syncOrderIdQueryParam( null );
		showNotice(
			__( 'Draft order moved to Trash.', 'inline-order-editor-pro' ),
			'success'
		);
		void loadRecentOrders();
	}

	function handleBackToRecent() {
		setOrder( null );
		setNotice( null );
		syncOrderIdQueryParam( null );
		void loadRecentOrders();
	}

	if ( loadingInitial ) {
		return (
			<div className="alkamy-desk-shell">
				<div className="alkamy-desk-topbar">
					<h2 className="alkamy-desk-heading">{ heading }</h2>
				</div>
				<p className="alkamy-desk-loading" role="status">
					{ __( 'Loading Sales Desk…', 'inline-order-editor-pro' ) }
				</p>
			</div>
		);
	}

	const isLocked =
		order !== null && ( order.status !== 'pending' || ! order.editable );

	return (
		<div className="alkamy-desk-shell">
			<header className="alkamy-desk-topbar">
				<h2 className="alkamy-desk-heading">{ heading }</h2>
				<div className="alkamy-desk-topbar__actions">
					{ order && (
						<button
							type="button"
							className="alkamy-desk-btn"
							disabled={ busyAction }
							onClick={ handleBackToRecent }
						>
							{ __( '← Recent orders', 'inline-order-editor-pro' ) }
						</button>
					) }
					<button
						type="button"
						className="alkamy-desk-btn alkamy-desk-btn--primary"
						disabled={ busyAction }
						onClick={ () => {
							void handleNewOrder();
						} }
					>
						{ busyAction && ! order
							? __( 'Creating…', 'inline-order-editor-pro' )
							: __( 'New Order', 'inline-order-editor-pro' ) }
					</button>
				</div>
			</header>

			{ notice && (
				<div
					className={ `alkamy-desk-notice alkamy-desk-notice--${ notice.tone }` }
					role={ notice.tone === 'error' ? 'alert' : 'status' }
				>
					<span>{ notice.message }</span>
					<button
						type="button"
						className="alkamy-desk-notice__dismiss"
						aria-label={ __(
							'Dismiss message',
							'inline-order-editor-pro'
						) }
						onClick={ () => setNotice( null ) }
					>
						×
					</button>
				</div>
			) }

			{ ! order ? (
				<div className="alkamy-desk-empty-grid">
					<section className="alkamy-desk-card alkamy-desk-hero">
						<h3 className="alkamy-desk-hero__title">
							{ __(
								'Start a new customer order',
								'inline-order-editor-pro'
							) }
						</h3>
						<p className="alkamy-desk-hero__text">
							{ __(
								'Create a pending order on demand, add products, custom lines, discounts, or delivery, then share a payment link via WhatsApp or email.',
								'inline-order-editor-pro'
							) }
						</p>
						<div>
							<button
								type="button"
								className="alkamy-desk-btn alkamy-desk-btn--primary alkamy-desk-btn--lg"
								disabled={ busyAction }
								onClick={ () => {
									void handleNewOrder();
								} }
							>
								{ busyAction
									? __(
											'Creating order…',
											'inline-order-editor-pro'
									  )
									: __(
											'New Order',
											'inline-order-editor-pro'
									  ) }
							</button>
						</div>
					</section>

					<section
						className="alkamy-desk-card"
						aria-labelledby="alkamy-desk-recent-title"
					>
						<div className="alkamy-desk-card__header">
							<h3
								id="alkamy-desk-recent-title"
								className="alkamy-desk-card__title"
							>
								{ __(
									'Recent Sales Desk Orders',
									'inline-order-editor-pro'
								) }
							</h3>
							<button
								type="button"
								className="alkamy-desk-link-btn"
								disabled={ loadingRecent }
								onClick={ () => {
									void loadRecentOrders();
								} }
							>
								{ loadingRecent
									? __(
											'Refreshing…',
											'inline-order-editor-pro'
									  )
									: __(
											'Refresh',
											'inline-order-editor-pro'
									  ) }
							</button>
						</div>

						{ recentOrders.length === 0 ? (
							<p className="alkamy-desk-muted">
								{ __(
									'No pending Sales Desk orders yet.',
									'inline-order-editor-pro'
								) }
							</p>
						) : (
							<ul className="alkamy-desk-recent-list">
								{ recentOrders.map( ( summary ) => (
									<li
										key={ summary.id }
										className="alkamy-desk-recent-list__item"
									>
										<div className="alkamy-desk-recent-list__info">
											<span className="alkamy-desk-recent-list__num">
												{ sprintf(
													/* translators: %s: order number. */
													__(
														'#%s',
														'inline-order-editor-pro'
													),
													summary.number ||
														String( summary.id )
												) }
											</span>
											<span className="alkamy-desk-recent-list__customer">
												{ summary.customerName ||
													__(
														'No customer yet',
														'inline-order-editor-pro'
													) }
											</span>
											<span className="alkamy-desk-recent-list__meta">
												{ [
													summary.total,
													formatShortDate(
														summary.created
													),
												]
													.filter( Boolean )
													.join( ' · ' ) }
											</span>
										</div>
										<button
											type="button"
											className="alkamy-desk-btn alkamy-desk-btn--sm"
											disabled={ busyAction }
											onClick={ () => {
												void handleOpenOrder(
													summary.id
												);
											} }
										>
											{ __(
												'Open',
												'inline-order-editor-pro'
											) }
										</button>
									</li>
								) ) }
							</ul>
						) }
					</section>
				</div>
			) : (
				<>
					{ isLocked && (
						<div
							className="alkamy-desk-locked-banner"
							role="alert"
						>
							<p className="alkamy-desk-locked-banner__text">
								{ order.lockedReason ||
									__(
										'This order can no longer be edited or shared from the Sales Desk.',
										'inline-order-editor-pro'
									) }
							</p>
							{ order.adminEditUrl && (
								<a
									className="alkamy-desk-btn alkamy-desk-btn--sm"
									href={ order.adminEditUrl }
									target="_blank"
									rel="noopener noreferrer"
								>
									{ __(
										'Edit order in WooCommerce',
										'inline-order-editor-pro'
									) }
								</a>
							) }
						</div>
					) }

					<div className="alkamy-desk-layout">
						<div className="alkamy-desk-main">
							<CustomerPanel
								key={ order.id }
								order={ order }
								boot={ boot }
								request={ request }
								disabled={ isLocked }
								onOrderUpdated={ handleOrderUpdated }
								onApiError={ handleApiError }
							/>
							<ItemsPanel
								key={ order.id }
								order={ order }
								boot={ boot }
								request={ request }
								disabled={ isLocked }
								onOrderUpdated={ handleOrderUpdated }
								onApiError={ handleApiError }
							/>
						</div>

						<div className="alkamy-desk-sidebar">
							<SharePayPanel
								key={ order.id }
								order={ order }
								boot={ boot }
								request={ request }
								onOrderDiscarded={ handleOrderDiscarded }
								onNotice={ showNotice }
								onApiError={ handleApiError }
							/>
						</div>
					</div>
				</>
			) }
		</div>
	);
}

function parseBootPayload( raw: string | null ): SalesDeskBootPayload | null {
	if ( ! raw ) {
		return null;
	}

	try {
		const parsed: unknown = JSON.parse( raw );
		if ( ! parsed || typeof parsed !== 'object' ) {
			return null;
		}
		return parsed as SalesDeskBootPayload;
	} catch {
		return null;
	}
}

function mountSalesDeskBlocks() {
	const nodes = document.querySelectorAll< HTMLElement >(
		'[data-alkamy-desk-boot]'
	);

	nodes.forEach( ( node ) => {
		if ( node.dataset.alkamyDeskMounted === '1' ) {
			return;
		}

		const boot = parseBootPayload(
			node.getAttribute( 'data-alkamy-desk-boot' )
		);
		if ( ! boot ) {
			return;
		}

		node.dataset.alkamyDeskMounted = '1';
		createRoot( node ).render( <SalesDeskApp boot={ boot } /> );
	} );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', mountSalesDeskBlocks );
} else {
	mountSalesDeskBlocks();
}
