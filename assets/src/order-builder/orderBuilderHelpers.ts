import {
	buildWhatsAppUrl,
	canSharePayLink,
	countryToCallingCode,
	formatWhatsAppMessage,
	normaliseWhatsAppPhone,
} from '../../../blocks/order-editor-desk/src/utils/deskHelpers';
import type {
	CustomerBillingDraft,
	CustomerFormSnapshot,
	CustomerShippingDraft,
	OrderBuilderListTabSlug,
	OrderBuilderScope,
	OrderBuilderTabSlug,
	OrderDeskState,
	OrderListSortBy,
	OrderListSortOrder,
} from './types';

export {
	buildWhatsAppUrl,
	canSharePayLink,
	countryToCallingCode,
	formatWhatsAppMessage,
	normaliseWhatsAppPhone,
};

export const DEFAULT_WHATSAPP_TEMPLATE =
	'Hi {customer_name}, here is your order summary (#{order_number}):\n{items}\nTotal: {total}\nPay securely here: {pay_url}';

export interface OrderListQueryParams {
	namespace?: string;
	scope: OrderBuilderScope;
	page: number;
	perPage: number;
	search?: string;
	orderby?: OrderListSortBy;
	order?: OrderListSortOrder;
}

const BILLING_KEYS: ReadonlyArray< keyof CustomerBillingDraft > = [
	'firstName',
	'lastName',
	'company',
	'email',
	'phone',
	'address1',
	'address2',
	'city',
	'state',
	'postcode',
	'country',
];

const SHIPPING_KEYS: ReadonlyArray< keyof CustomerShippingDraft > = [
	'firstName',
	'lastName',
	'company',
	'address1',
	'address2',
	'city',
	'state',
	'postcode',
	'country',
];

function cleanNamespace( namespace?: string ): string {
	return ( namespace || 'alkamy-order-editor/v1' ).replace( /^\/+|\/+$/g, '' );
}

/**
 * Builds the REST path and query string for GET /alkamy-order-editor/v1/orders.
 */
export function buildOrderListQueryPath(
	params: OrderListQueryParams
): string {
	const page = Number.isFinite( params.page )
		? Math.max( 1, Math.floor( params.page ) )
		: 1;
	const perPage = Number.isFinite( params.perPage )
		? Math.min( 50, Math.max( 1, Math.floor( params.perPage ) ) )
		: 20;
	const orderby: OrderListSortBy =
		params.orderby === 'total' || params.orderby === 'id'
			? params.orderby
			: 'date';
	const order: OrderListSortOrder = params.order === 'ASC' ? 'ASC' : 'DESC';

	const query = new URLSearchParams( {
		scope: params.scope,
		page: String( page ),
		per_page: String( perPage ),
		orderby,
		order,
	} );

	const trimmedSearch = ( params.search ?? '' ).trim();
	if ( trimmedSearch ) {
		query.set( 'search', trimmedSearch );
	}

	return `/${ cleanNamespace( params.namespace ) }/orders?${ query.toString() }`;
}

/**
 * Builds a canonical server-routed wp-admin URL for a specific order and tab.
 */
export function buildOrderUrl(
	baseUrl: string,
	orderId: number,
	tab: OrderBuilderTabSlug = 'order'
): string {
	if ( ! Number.isInteger( orderId ) || orderId <= 0 ) {
		return baseUrl;
	}

	const safeTab: OrderBuilderTabSlug =
		tab === 'documents' ? 'documents' : 'order';

	try {
		const url = new URL( baseUrl );
		url.searchParams.set( 'order_id', String( orderId ) );
		url.searchParams.set( 'tab', safeTab );
		return url.toString();
	} catch {
		const separator = baseUrl.includes( '?' ) ? '&' : '?';
		return `${ baseUrl }${ separator }order_id=${ orderId }&tab=${ safeTab }`;
	}
}

/**
 * Builds a canonical server-routed wp-admin URL for a list-mode tab.
 */
export function buildListTabUrl(
	baseUrl: string,
	tab: OrderBuilderListTabSlug = 'orders'
): string {
	const trimmed = ( baseUrl || '' ).trim();
	if ( ! trimmed || tab === 'orders' ) {
		return trimmed;
	}
	try {
		const url = new URL( trimmed );
		url.searchParams.delete( 'order_id' );
		url.searchParams.set( 'tab', tab );
		return url.toString();
	} catch {
		const separator = trimmed.includes( '?' ) ? '&' : '?';
		return `${ trimmed }${ separator }tab=${ tab }`;
	}
}

/**
 * Maps WordPress post status slugs for PDF layouts into readable labels.
 */
export function formatLayoutStatusLabel( status: string ): string {
	switch ( status ) {
		case 'publish':
			return 'Published';
		case 'pending':
			return 'Pending review';
		case 'draft':
			return 'Draft';
		default:
			return status ? status.charAt( 0 ).toUpperCase() + status.slice( 1 ) : 'Draft';
	}
}

/**
 * Formats assigned document type labels into a concise summary string.
 */
export function formatAssignedSummary( assignedTo: string[] ): string {
	if ( ! Array.isArray( assignedTo ) || assignedTo.length === 0 ) {
		return 'Unassigned';
	}
	return assignedTo.join( ', ' );
}

/**
 * Returns true strictly when the server explicitly allows discarding this draft order.
 */
export function canShowDiscardAction( order: OrderDeskState | null ): boolean {
	return Boolean( order && order.canDiscard === true );
}

/**
 * Normalises a raw phone number against an ISO country code or E.164 calling code
 * and returns a wa.me launch URL with prefilled message text, or null when invalid.
 */
export function formatWhatsAppUrl(
	phone: string,
	countryOrCallingCode: string,
	message: string
): string | null {
	const rawFallback = ( countryOrCallingCode ?? '' ).trim();
	const callingCode = /^\d+$/.test( rawFallback )
		? rawFallback
		: countryToCallingCode( rawFallback );
	const digits = normaliseWhatsAppPhone( phone, callingCode );
	return buildWhatsAppUrl( digits, message );
}

function normaliseStr( value: unknown ): string {
	return typeof value === 'string' ? value : value == null ? '' : String( value );
}

/**
 * Creates a normalised CustomerFormSnapshot from an OrderDeskState.
 */
export function createCustomerFormSnapshot(
	order: OrderDeskState,
	fallbackCountry = ''
): CustomerFormSnapshot {
	return {
		customerId: Number( order.customer.customerId ) || 0,
		linkCustomer: Boolean( order.customer.linkCustomer ),
		shippingSameAsBilling: Boolean( order.shippingSameAsBilling ),
		billing: {
			firstName: normaliseStr( order.customer.firstName ),
			lastName: normaliseStr( order.customer.lastName ),
			company: normaliseStr( order.customer.company ),
			email: normaliseStr( order.customer.email ),
			phone: normaliseStr( order.customer.phone ),
			address1: normaliseStr( order.customer.address1 ),
			address2: normaliseStr( order.customer.address2 ),
			city: normaliseStr( order.customer.city ),
			state: normaliseStr( order.customer.state ),
			postcode: normaliseStr( order.customer.postcode ),
			country:
				normaliseStr( order.customer.country ) || normaliseStr( fallbackCountry ),
		},
		shipping: {
			firstName: normaliseStr( order.shipping.firstName ),
			lastName: normaliseStr( order.shipping.lastName ),
			company: normaliseStr( order.shipping.company ),
			address1: normaliseStr( order.shipping.address1 ),
			address2: normaliseStr( order.shipping.address2 ),
			city: normaliseStr( order.shipping.city ),
			state: normaliseStr( order.shipping.state ),
			postcode: normaliseStr( order.shipping.postcode ),
			country:
				normaliseStr( order.shipping.country ) || normaliseStr( fallbackCountry ),
		},
	};
}

/**
 * Compares two CustomerFormSnapshots for unsaved changes without false positives.
 */
export function isCustomerFormDirty(
	saved: CustomerFormSnapshot,
	draft: CustomerFormSnapshot
): boolean {
	if (
		saved.customerId !== draft.customerId ||
		saved.linkCustomer !== draft.linkCustomer ||
		saved.shippingSameAsBilling !== draft.shippingSameAsBilling
	) {
		return true;
	}

	for ( const key of BILLING_KEYS ) {
		if ( saved.billing[ key ] !== draft.billing[ key ] ) {
			return true;
		}
	}

	if ( ! draft.shippingSameAsBilling ) {
		for ( const key of SHIPPING_KEYS ) {
			if ( saved.shipping[ key ] !== draft.shipping[ key ] ) {
				return true;
			}
		}
	}

	return false;
}

function isOrderDeskState( candidate: unknown ): candidate is OrderDeskState {
	return Boolean(
		candidate &&
			typeof candidate === 'object' &&
			typeof ( candidate as { id?: unknown } ).id === 'number' &&
			typeof ( candidate as { hash?: unknown } ).hash === 'string'
	);
}

/**
 * Extracts a fresh OrderDeskState embedded in a 409/400 API error payload.
 */
export function extractOrderFromApiError(
	error: unknown
): OrderDeskState | null {
	if ( ! error || typeof error !== 'object' ) {
		return null;
	}

	const record = error as { order?: unknown; data?: unknown };
	if ( isOrderDeskState( record.order ) ) {
		return record.order;
	}

	if ( record.data && typeof record.data === 'object' ) {
		const nested = ( record.data as { order?: unknown } ).order;
		if ( isOrderDeskState( nested ) ) {
			return nested;
		}
	}

	return null;
}

/**
 * Copies text to the clipboard with a textarea fallback for non-secure contexts.
 */
export async function copyToClipboard( value: string ): Promise< boolean > {
	if ( ! value ) {
		return false;
	}

	if ( typeof navigator !== 'undefined' && navigator.clipboard?.writeText ) {
		try {
			await navigator.clipboard.writeText( value );
			return true;
		} catch {
			// Fall back to execCommand below.
		}
	}

	if ( typeof document === 'undefined' ) {
		return false;
	}

	const area = document.createElement( 'textarea' );
	area.value = value;
	area.setAttribute( 'readonly', 'readonly' );
	area.style.position = 'fixed';
	area.style.opacity = '0';
	document.body.appendChild( area );
	area.select();
	let ok = false;
	try {
		ok = document.execCommand( 'copy' );
	} catch {
		ok = false;
	}
	document.body.removeChild( area );
	return ok;
}

/**
 * Formats an ISO order timestamp concisely for admin list tables.
 */
export function formatOrderDate( iso: string ): string {
	if ( ! iso ) {
		return '—';
	}
	const date = new Date( iso );
	if ( Number.isNaN( date.getTime() ) ) {
		return iso;
	}
	try {
		return new Intl.DateTimeFormat( undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
		} ).format( date );
	} catch {
		return iso.slice( 0, 10 );
	}
}

/**
 * Maps a WooCommerce order status slug to a WPDS badge tone.
 */
export function getOrderStatusBadgeVariant(
	status: string
): 'enabled' | 'warning' | 'neutral' {
	switch ( status ) {
		case 'completed':
		case 'processing':
			return 'enabled';
		case 'pending':
		case 'on-hold':
			return 'warning';
		default:
			return 'neutral';
	}
}

/**
 * Formats a fallback status label when server label is unavailable.
 */
export function fallbackStatusLabel( status: string ): string {
	if ( ! status ) {
		return '—';
	}
	const spaced = status.replace( /-/g, ' ' );
	return spaced.charAt( 0 ).toUpperCase() + spaced.slice( 1 );
}
