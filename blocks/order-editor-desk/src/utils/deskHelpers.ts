import type { OrderDeskState } from '../types';

/**
 * ISO 3166-1 alpha-2 country code to E.164 calling code map matching IOEFWP_Sales_Desk::calling_code_for_country().
 */
const COUNTRY_CALLING_CODES: Record< string, string > = {
	AE: '971',
	AT: '43',
	AU: '61',
	BE: '32',
	BN: '673',
	BR: '55',
	CA: '1',
	CH: '41',
	CN: '86',
	CZ: '420',
	DE: '49',
	DK: '45',
	ES: '34',
	FI: '358',
	FR: '33',
	GB: '44',
	HK: '852',
	ID: '62',
	IE: '353',
	IL: '972',
	IN: '91',
	IT: '39',
	JP: '81',
	KR: '82',
	LK: '94',
	MO: '853',
	MX: '52',
	MY: '60',
	NL: '31',
	NO: '47',
	NZ: '64',
	PH: '63',
	PK: '92',
	PL: '48',
	PT: '351',
	QA: '974',
	SA: '966',
	SE: '46',
	SG: '65',
	TH: '66',
	TR: '90',
	TW: '886',
	US: '1',
	VN: '84',
	ZA: '27',
};

const BASIC_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MINIMUM_PHONE_DIGITS = 8;

/**
 * Maps an ISO 3166-1 alpha-2 country code to its E.164 calling code digits.
 *
 * @param country Two-letter country code.
 * @return Digits without leading "+", or empty string if unknown.
 */
export function countryToCallingCode( country: string ): string {
	const code = ( country ?? '' ).trim().toUpperCase();
	return COUNTRY_CALLING_CODES[ code ] ?? '';
}

/**
 * Normalises a raw phone string into E.164 digits suitable for wa.me URLs.
 *
 * Explicit "+" or "00" prefixes are treated as complete international numbers;
 * local numbers strip leading trunk zeros and prepend the fallback calling code.
 *
 * @param rawPhone            Raw phone input from billing details.
 * @param fallbackCallingCode Calling code digits (e.g. "65") used for local numbers.
 * @return Normalised digits, or null when invalid or fewer than 8 digits.
 */
export function normaliseWhatsAppPhone(
	rawPhone: string,
	fallbackCallingCode: string
): string | null {
	const trimmed = ( rawPhone ?? '' ).trim();
	if ( ! trimmed ) {
		return null;
	}

	let digits = '';

	if ( trimmed.startsWith( '+' ) ) {
		digits = trimmed.replace( /\D+/g, '' );
	} else {
		const rawDigits = trimmed.replace( /\D+/g, '' );
		if ( ! rawDigits ) {
			return null;
		}

		if ( rawDigits.startsWith( '00' ) ) {
			digits = rawDigits.slice( 2 );
		} else {
			const fallback = ( fallbackCallingCode ?? '' ).replace( /\D+/g, '' );
			if ( ! fallback ) {
				return null;
			}

			const localDigits = rawDigits.replace( /^0+/, '' );
			if ( ! localDigits ) {
				return null;
			}

			digits = `${ fallback }${ localDigits }`;
		}
	}

	if ( digits.length < MINIMUM_PHONE_DIGITS ) {
		return null;
	}

	return digits;
}

/**
 * Interpolates a WhatsApp message template against the current Order Builder order state.
 *
 * @param template Message template with {customer_name}, {order_number}, {items}, {total}, and {pay_url}.
 * @param order    Current order state.
 * @return Formatted WhatsApp message text.
 */
export function formatWhatsAppMessage(
	template: string,
	order: OrderDeskState
): string {
	const fullName = [ order.customer?.firstName ?? '', order.customer?.lastName ?? '' ]
		.map( ( part ) => part.trim() )
		.filter( Boolean )
		.join( ' ' );

	const itemLines = order.items
		.map( ( item ) => {
			const amount = item.formattedTotal || item.total;
			if ( item.type === 'line_item' ) {
				return `• ${ item.name } × ${ item.quantity } — ${ amount }`;
			}
			return `• ${ item.name } — ${ amount }`;
		} )
		.join( '\n' );

	const replacements: Record< string, string > = {
		'{customer_name}': fullName || 'there',
		'{order_number}': order.number || String( order.id ),
		'{items}': itemLines,
		'{total}': order.totals.formattedTotal || String( order.totals.total ),
		'{pay_url}': order.payUrl || '',
	};

	return ( template ?? '' ).replace(
		/\{(?:customer_name|order_number|items|total|pay_url)\}/g,
		( token ) => replacements[ token ] ?? ''
	);
}

/**
 * Builds a wa.me launch URL from normalised phone digits and message text.
 *
 * @param phoneDigits Normalised E.164 digits without "+", or null.
 * @param message     Message text to prefill.
 * @return Launch URL, or null when phone digits are unavailable or invalid.
 */
export function buildWhatsAppUrl(
	phoneDigits: string | null,
	message: string
): string | null {
	const digits = ( phoneDigits ?? '' ).replace( /\D+/g, '' );
	if ( digits.length < MINIMUM_PHONE_DIGITS ) {
		return null;
	}

	return `https://wa.me/${ digits }?text=${ encodeURIComponent( message ) }`;
}

/**
 * Checks whether an order satisfies all requirements for sharing or emailing its payment link.
 *
 * Mirrors POST /send-invoice guards so pending $0.00 non-payable orders are also flagged under "status".
 *
 * @param order Current order state, or null if no order is loaded.
 * @return Readiness flag and ordered list of missing requirements.
 */
export function canSharePayLink( order: OrderDeskState | null ): {
	ready: boolean;
	missing: Array< 'order' | 'status' | 'items' | 'email' >;
} {
	if ( ! order ) {
		return {
			ready: false,
			missing: [ 'order' ],
		};
	}

	const missing: Array< 'order' | 'status' | 'items' | 'email' > = [];

	if ( order.status !== 'pending' || ! order.payable ) {
		missing.push( 'status' );
	}

	if ( order.items.length < 1 ) {
		missing.push( 'items' );
	}

	const email = ( order.customer?.email ?? '' ).trim();
	if ( ! BASIC_EMAIL_PATTERN.test( email ) ) {
		missing.push( 'email' );
	}

	return {
		ready: missing.length === 0,
		missing,
	};
}
