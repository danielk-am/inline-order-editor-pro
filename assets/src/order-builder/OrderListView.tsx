import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import { DataViews } from '@wordpress/dataviews';
import { Button, Notice } from '@wordpress/components';
import type { InvoicingNotice } from '../types';
import { extractApiError } from '../shared/apiError';
import {
	buildOrderListQueryPath,
	buildOrderUrl,
	copyToClipboard,
	formatOrderDate,
	getOrderStatusBadgeVariant,
} from './orderBuilderHelpers';
import type {
	OrderBuilderBootPayload,
	OrderBuilderScope,
	OrderListItem,
	OrderListResponse,
	OrderListSortBy,
	OrderListSortOrder,
} from './types';

export interface OrderListViewProps {
	boot: OrderBuilderBootPayload;
	onNotice: ( notice: InvoicingNotice ) => void;
	onSummaryChange: ( summary: {
		scope: OrderBuilderScope;
		total: number;
		loaded: boolean;
	} ) => void;
}

interface DataViewState {
	type: 'table';
	perPage: number;
	page: number;
	search: string;
	sort?: {
		field: string;
		direction: 'asc' | 'desc';
	};
	filters: Array< { field: string; operator: string; value: string } >;
	titleField: string;
	fields: string[];
	layout: Record< string, unknown >;
}

const SCOPE_OPTIONS: ReadonlyArray< {
	slug: OrderBuilderScope;
	label: string;
} > = [
	{
		slug: 'pending',
		label: __( 'Pending', 'inline-order-editor-pro' ),
	},
	{
		slug: 'order_builder',
		label: __( 'Order Builder', 'inline-order-editor-pro' ),
	},
	{
		slug: 'all',
		label: __( 'All recent', 'inline-order-editor-pro' ),
	},
];

function mapSortField( field: string | undefined ): OrderListSortBy {
	if ( field === 'totalRaw' ) {
		return 'total';
	}
	if ( field === 'number' || field === 'id' ) {
		return 'id';
	}
	return 'date';
}

function mapSortDirection(
	direction: 'asc' | 'desc' | undefined
): OrderListSortOrder {
	return direction === 'asc' ? 'ASC' : 'DESC';
}

export function OrderListView( {
	boot,
	onNotice,
	onSummaryChange,
}: OrderListViewProps ) {
	const [ scope, setScope ] = useState< OrderBuilderScope >( 'pending' );
	const [ orders, setOrders ] = useState< OrderListItem[] >( [] );
	const [ total, setTotal ] = useState( 0 );
	const [ totalPages, setTotalPages ] = useState( 0 );
	const [ isLoading, setIsLoading ] = useState( true );
	const [ loadError, setLoadError ] = useState< string | null >( null );
	const [ reloadToken, setReloadToken ] = useState( 0 );

	const [ view, setView ] = useState< DataViewState >( {
		type: 'table',
		perPage: 20,
		page: 1,
		search: '',
		sort: {
			field: 'created',
			direction: 'desc',
		},
		filters: [],
		titleField: 'number',
		fields: [ 'customerName', 'status', 'itemCount', 'totalRaw', 'created' ],
		layout: {},
	} );

	const [ debouncedSearch, setDebouncedSearch ] = useState( '' );
	const prevSearchRef = useRef( '' );
	const requestSeqRef = useRef( 0 );

	useEffect( () => {
		const trimmed = view.search.trim();
		const delay = trimmed === '' ? 0 : 250;
		const timer = window.setTimeout( () => {
			setDebouncedSearch( trimmed );
		}, delay );
		return () => window.clearTimeout( timer );
	}, [ view.search ] );

	const sortField = mapSortField( view.sort?.field );
	const sortOrder = mapSortDirection( view.sort?.direction );

	const handleChangeView = useCallback( ( nextView: DataViewState ) => {
		const searchChanged = nextView.search !== prevSearchRef.current;
		prevSearchRef.current = nextView.search;
		setView(
			searchChanged && nextView.page !== 1
				? { ...nextView, page: 1 }
				: nextView
		);
	}, [] );

	const handleScopeChange = useCallback( ( nextScope: OrderBuilderScope ) => {
		setScope( ( prev ) => {
			if ( prev === nextScope ) {
				return prev;
			}
			setView( ( current ) =>
				current.page === 1 ? current : { ...current, page: 1 }
			);
			return nextScope;
		} );
	}, [] );

	useEffect( () => {
		const seq = ++requestSeqRef.current;
		setIsLoading( true );
		setLoadError( null );

		const path = buildOrderListQueryPath( {
			namespace: boot.restOrderNamespace,
			scope,
			page: view.page,
			perPage: view.perPage,
			search: debouncedSearch,
			orderby: sortField,
			order: sortOrder,
		} );

		apiFetch< OrderListResponse >( {
			path,
			method: 'GET',
		} )
			.then( ( response ) => {
				if ( requestSeqRef.current !== seq ) {
					return;
				}
				const nextOrders = Array.isArray( response.orders )
					? response.orders
					: [];
				const nextTotal =
					typeof response.total === 'number'
						? response.total
						: nextOrders.length;
				const nextPages =
					typeof response.totalPages === 'number' ? response.totalPages : 0;

				setOrders( nextOrders );
				setTotal( nextTotal );
				setTotalPages( nextPages );
				onSummaryChange( {
					scope,
					total: nextTotal,
					loaded: true,
				} );
			} )
			.catch( ( error ) => {
				if ( requestSeqRef.current !== seq ) {
					return;
				}
				setOrders( [] );
				setTotal( 0 );
				setTotalPages( 0 );
				onSummaryChange( {
					scope,
					total: 0,
					loaded: false,
				} );
				setLoadError(
					extractApiError(
						error,
						__(
							'Unable to load orders. Please try again.',
							'inline-order-editor-pro'
						)
					)
				);
			} )
			.finally( () => {
				if ( requestSeqRef.current === seq ) {
					setIsLoading( false );
				}
			} );
	}, [
		boot.restOrderNamespace,
		debouncedSearch,
		onSummaryChange,
		reloadToken,
		scope,
		sortField,
		sortOrder,
		view.page,
		view.perPage,
	] );

	const fields = useMemo(
		() => [
			{
				id: 'number',
				label: __( 'Order', 'inline-order-editor-pro' ),
				enableSorting: true,
				enableGlobalSearch: true,
				getValue: ( { item }: { item: OrderListItem } ) => item.number,
				render: ( { item }: { item: OrderListItem } ) => (
					<div className="alkamy-inv-doc-title">
						<a
							className="alkamy-ob-order-link"
							href={ buildOrderUrl( boot.orderBuilderUrl, item.id, 'order' ) }
						>
							{ `#${ item.number || item.id }` }
						</a>
						{ item.createdVia === 'alkamy-order-builder' && (
							<span className="alkamy-inv-doc-title__meta">
								{ __( 'Order Builder', 'inline-order-editor-pro' ) }
							</span>
						) }
					</div>
				),
			},
			{
				id: 'customerName',
				label: __( 'Customer', 'inline-order-editor-pro' ),
				enableSorting: false,
				enableGlobalSearch: true,
				getValue: ( { item }: { item: OrderListItem } ) =>
					item.customerName || __( 'Guest', 'inline-order-editor-pro' ),
				render: ( { item }: { item: OrderListItem } ) => (
					<div className="alkamy-inv-doc-title">
						<span className="alkamy-inv-doc-title__label">
							{ item.customerName || __( 'Guest', 'inline-order-editor-pro' ) }
						</span>
						{ item.email && (
							<span className="alkamy-inv-doc-title__meta">{ item.email }</span>
						) }
					</div>
				),
			},
			{
				id: 'status',
				label: __( 'Status', 'inline-order-editor-pro' ),
				enableSorting: false,
				getValue: ( { item }: { item: OrderListItem } ) => item.statusLabel,
				render: ( { item }: { item: OrderListItem } ) => (
					<div className="alkamy-inv-badges">
						<span
							className={ `alkamy-inv-badge alkamy-inv-badge--${ getOrderStatusBadgeVariant(
								item.status
							) }` }
						>
							{ item.statusLabel || item.status }
						</span>
						{ item.editable && (
							<span className="alkamy-inv-badge alkamy-inv-badge--enabled">
								{ __( 'Editable', 'inline-order-editor-pro' ) }
							</span>
						) }
					</div>
				),
			},
			{
				id: 'itemCount',
				label: __( 'Items', 'inline-order-editor-pro' ),
				enableSorting: false,
				getValue: ( { item }: { item: OrderListItem } ) => item.itemCount,
				render: ( { item }: { item: OrderListItem } ) => (
					<span className="alkamy-ob-tabular">{ item.itemCount }</span>
				),
			},
			{
				id: 'totalRaw',
				label: __( 'Total', 'inline-order-editor-pro' ),
				enableSorting: true,
				getValue: ( { item }: { item: OrderListItem } ) => item.totalRaw,
				render: ( { item }: { item: OrderListItem } ) => (
					<span className="alkamy-ob-tabular">{ item.total }</span>
				),
			},
			{
				id: 'created',
				label: __( 'Date', 'inline-order-editor-pro' ),
				enableSorting: true,
				getValue: ( { item }: { item: OrderListItem } ) => item.created,
				render: ( { item }: { item: OrderListItem } ) => (
					<span className="alkamy-ob-tabular">
						{ formatOrderDate( item.created ) }
					</span>
				),
			},
		],
		[ boot.orderBuilderUrl ]
	);

	const actions = useMemo(
		() => [
			{
				id: 'open-order',
				label: __( 'Open order', 'inline-order-editor-pro' ),
				isPrimary: true,
				callback: ( items: OrderListItem[] ) => {
					const target = items[ 0 ];
					if ( target ) {
						window.location.assign(
							buildOrderUrl( boot.orderBuilderUrl, target.id, 'order' )
						);
					}
				},
			},
			{
				id: 'documents-pdf',
				label: __( 'Documents & PDF', 'inline-order-editor-pro' ),
				isEligible: () => boot.canManageInvoicing,
				callback: ( items: OrderListItem[] ) => {
					const target = items[ 0 ];
					if ( target ) {
						window.location.assign(
							buildOrderUrl( boot.orderBuilderUrl, target.id, 'documents' )
						);
					}
				},
			},
			{
				id: 'copy-pay-link',
				label: __( 'Copy payment link', 'inline-order-editor-pro' ),
				isEligible: ( item: OrderListItem ) => Boolean( item.payUrl ),
				callback: ( items: OrderListItem[] ) => {
					const target = items[ 0 ];
					if ( ! target?.payUrl ) {
						return;
					}
					void copyToClipboard( target.payUrl ).then( ( ok ) => {
						onNotice(
							ok
								? {
										status: 'success',
										message: sprintf(
											/* translators: %s: WooCommerce order number */
											__(
												'Copied payment link for Order #%s.',
												'inline-order-editor-pro'
											),
											target.number || String( target.id )
										),
									}
								: {
										status: 'error',
										message: __(
											'Could not copy payment link automatically.',
											'inline-order-editor-pro'
										),
									}
						);
					} );
				},
			},
			{
				id: 'classic-edit',
				label: __( 'Classic edit', 'inline-order-editor-pro' ),
				isEligible: ( item: OrderListItem ) => Boolean( item.editUrl ),
				callback: ( items: OrderListItem[] ) => {
					const target = items[ 0 ];
					if ( target?.editUrl ) {
						window.location.assign( target.editUrl );
					}
				},
			},
		],
		[ boot.canManageInvoicing, boot.orderBuilderUrl, onNotice ]
	);

	const paginationInfo = useMemo(
		() => ( {
			totalItems: total,
			totalPages: Math.max( 1, totalPages ),
		} ),
		[ total, totalPages ]
	);

	return (
		<div className="alkamy-inv-overview alkamy-ob-list">
			<div
				className="alkamy-ob-scope-bar"
				role="tablist"
				aria-label={ __( 'Filter orders by scope', 'inline-order-editor-pro' ) }
			>
				{ SCOPE_OPTIONS.map( ( option ) => {
					const isSelected = scope === option.slug;
					return (
						<button
							key={ option.slug }
							type="button"
							role="tab"
							aria-selected={ isSelected }
							className={ `alkamy-ob-scope-tab${
								isSelected ? ' is-active' : ''
							}` }
							onClick={ () => handleScopeChange( option.slug ) }
						>
							{ option.label }
						</button>
					);
				} ) }
			</div>

			{ loadError && (
				<div className="alkamy-inv-notices alkamy-ob-list-error">
					<Notice status="error" isDismissible={ false }>
						<div className="alkamy-ob-list-error__row">
							<span>{ loadError }</span>
							<Button
								size="compact"
								variant="secondary"
								onClick={ () => setReloadToken( ( count ) => count + 1 ) }
							>
								{ __( 'Retry', 'inline-order-editor-pro' ) }
							</Button>
						</div>
					</Notice>
				</div>
			) }

			<DataViews
				data={ orders as never }
				fields={ fields as never }
				view={ view as never }
				onChangeView={ handleChangeView as never }
				actions={ actions as never }
				paginationInfo={ paginationInfo }
				getItemId={ ( item: OrderListItem ) => String( item.id ) }
				defaultLayouts={ { table: {} } }
				config={ { perPageSizes: [ 10, 20, 50 ] } }
				isLoading={ isLoading }
				searchLabel={ __( 'Search orders', 'inline-order-editor-pro' ) }
				empty={
					<p className="alkamy-ob-empty-message">
						{ debouncedSearch
							? __(
									'No orders match your search.',
									'inline-order-editor-pro'
								)
							: scope === 'order_builder'
								? __(
										'No pending Order Builder orders yet. Select New order to create one.',
										'inline-order-editor-pro'
									)
								: scope === 'pending'
									? __(
											'No pending payment orders found. Select New order to start a quote.',
											'inline-order-editor-pro'
										)
									: __( 'No orders found.', 'inline-order-editor-pro' ) }
					</p>
				}
			/>
		</div>
	);
}
