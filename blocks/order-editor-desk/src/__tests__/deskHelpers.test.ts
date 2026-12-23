import { describe, expect, it } from 'vitest';
import {
	buildWhatsAppUrl,
	canSharePayLink,
	countryToCallingCode,
	formatWhatsAppMessage,
	normaliseWhatsAppPhone,
} from '../utils/deskHelpers';
import type { OrderDeskState } from '../types';

function makeOrder( overrides: Partial< OrderDeskState > = {} ): OrderDeskState {
	return {
		id: 101,
		number: '101',
		status: 'pending',
		payable: true,
		editable: true,
		lockedReason: '',
		createdVia: 'alkamy-order-builder',
		hash: 'abc123',
		customer: {
			customerId: 0,
			linkCustomer: false,
			firstName: 'Mei',
			lastName: 'Tan',
			email: 'mei@example.com',
			phone: '+65 9123 4567',
			address1: '10 Anson Road',
			address2: '',
			city: 'Singapore',
			state: '',
			postcode: '079903',
			country: 'SG',
		},
		shipping: {
			firstName: 'Mei',
			lastName: 'Tan',
			address1: '10 Anson Road',
			address2: '',
			city: 'Singapore',
			state: '',
			postcode: '079903',
			country: 'SG',
		},
		shippingSameAsBilling: true,
		items: [
			{
				id: 501,
				type: 'line_item',
				name: 'Silk Scarf',
				quantity: '2',
				price: '50.00',
				total: '100.00',
				formattedPrice: '$50.00',
				formattedTotal: '$100.00',
				fields: [ 'price', 'quantity', 'total' ],
			},
			{
				id: 502,
				type: 'shipping',
				name: 'Courier Delivery',
				quantity: '1',
				price: '12.00',
				total: '12.00',
				formattedPrice: '$12.00',
				formattedTotal: '$12.00',
				fields: [ 'name', 'total' ],
			},
		],
		totals: {
			subtotal: 100,
			discountTotal: 0,
			feesTotal: 0,
			shippingTotal: 12,
			taxTotal: 0,
			total: 112,
			currency: 'SGD',
			formattedSubtotal: '$100.00',
			formattedDiscountTotal: '$0.00',
			formattedFeesTotal: '$0.00',
			formattedShippingTotal: '$12.00',
			formattedTaxTotal: '$0.00',
			formattedTotal: '$112.00',
		},
		terms: 'Payment due within 7 days.',
		payUrl: 'https://store.test/checkout/order-pay/101/?pay_for_order=true&key=wc_order_abc',
		adminEditUrl: 'https://store.test/wp-admin/post.php?post=101&action=edit',
		invoicingUrl: '',
		...overrides,
	};
}

describe( 'countryToCallingCode', () => {
	it( 'maps known ISO 3166-1 alpha-2 country codes case-insensitively', () => {
		expect( countryToCallingCode( 'SG' ) ).toBe( '65' );
		expect( countryToCallingCode( 'GB' ) ).toBe( '44' );
		expect( countryToCallingCode( 'US' ) ).toBe( '1' );
		expect( countryToCallingCode( 'sg' ) ).toBe( '65' );
		expect( countryToCallingCode( ' gb ' ) ).toBe( '44' );
	} );

	it( 'returns empty string for unknown or blank country codes', () => {
		expect( countryToCallingCode( 'ZZ' ) ).toBe( '' );
		expect( countryToCallingCode( '' ) ).toBe( '' );
	} );
} );

describe( 'normaliseWhatsAppPhone', () => {
	it( 'preserves explicit international numbers with + or 00 prefix', () => {
		expect( normaliseWhatsAppPhone( '+65 9123-4567', '44' ) ).toBe(
			'6591234567'
		);
		expect( normaliseWhatsAppPhone( '0065 9123 4567', '44' ) ).toBe(
			'6591234567'
		);
	} );

	it( 'prepends fallback calling code to local numbers and strips trunk 0', () => {
		expect( normaliseWhatsAppPhone( '9123 4567', '65' ) ).toBe(
			'6591234567'
		);
		expect( normaliseWhatsAppPhone( '07912 345678', '44' ) ).toBe(
			'447912345678'
		);
	} );

	it( 'returns null for blank, short (< 8 digits), or local numbers without fallback', () => {
		expect( normaliseWhatsAppPhone( '', '65' ) ).toBeNull();
		expect( normaliseWhatsAppPhone( '   ', '65' ) ).toBeNull();
		expect( normaliseWhatsAppPhone( '1234', '65' ) ).toBeNull();
		expect( normaliseWhatsAppPhone( '+65 1234', '65' ) ).toBeNull();
		expect( normaliseWhatsAppPhone( '9123 4567', '' ) ).toBeNull();
	} );
} );

describe( 'formatWhatsAppMessage', () => {
	const defaultTemplate =
		'Hi {customer_name}, here is your order summary (#{order_number}):\n{items}\nTotal: {total}\nPay securely here: {pay_url}';

	it( 'interpolates customer name, order number, bulleted items with qty and amount, total, and pay_url', () => {
		const order = makeOrder();
		const message = formatWhatsAppMessage( defaultTemplate, order );

		expect( message ).toContain( 'Hi Mei Tan,' );
		expect( message ).toContain( '(#101)' );
		expect( message ).toContain( 'Silk Scarf' );
		expect( message ).toContain( '2' );
		expect( message ).toContain( '$100.00' );
		expect( message ).toContain( 'Courier Delivery' );
		expect( message ).toContain( '$12.00' );
		expect( message ).toContain( 'Total: $112.00' );
		expect( message ).toContain( order.payUrl );
		expect( message ).not.toContain( '{customer_name}' );
		expect( message ).not.toContain( '{order_number}' );
		expect( message ).not.toContain( '{items}' );
		expect( message ).not.toContain( '{total}' );
		expect( message ).not.toContain( '{pay_url}' );
	} );

	it( 'falls back to "there" when customer name is blank', () => {
		const order = makeOrder( {
			customer: {
				...makeOrder().customer,
				firstName: '  ',
				lastName: '',
			},
		} );
		const message = formatWhatsAppMessage( defaultTemplate, order );

		expect( message ).toContain( 'Hi there,' );
	} );
} );

describe( 'buildWhatsAppUrl', () => {
	it( 'builds an encoded wa.me URL when phone digits are valid', () => {
		const url = buildWhatsAppUrl( '6591234567', 'Hi Mei, pay here: https://a.test/?x=1' );
		expect( url ).toBe(
			'https://wa.me/6591234567?text=Hi%20Mei%2C%20pay%20here%3A%20https%3A%2F%2Fa.test%2F%3Fx%3D1'
		);
	} );

	it( 'returns null when phone digits are null or empty', () => {
		expect( buildWhatsAppUrl( null, 'Hello' ) ).toBeNull();
		expect( buildWhatsAppUrl( '', 'Hello' ) ).toBeNull();
	} );
} );

describe( 'canSharePayLink', () => {
	it( 'returns ready: false with "order" when order is null', () => {
		expect( canSharePayLink( null ) ).toEqual( {
			ready: false,
			missing: [ 'order' ],
		} );
	} );

	it( 'returns ready: false with "status" when order is on-hold or non-payable pending', () => {
		const onHold = makeOrder( { status: 'on-hold', payable: false } );
		expect( canSharePayLink( onHold ) ).toEqual( {
			ready: false,
			missing: [ 'status' ],
		} );

		const zeroPending = makeOrder( { status: 'pending', payable: false } );
		expect( canSharePayLink( zeroPending ) ).toEqual( {
			ready: false,
			missing: [ 'status' ],
		} );
	} );

	it( 'returns ready: false with "items" when order has 0 lines and "email" when email is blank or invalid', () => {
		const noItems = makeOrder( { items: [] } );
		expect( canSharePayLink( noItems ) ).toEqual( {
			ready: false,
			missing: [ 'items' ],
		} );

		const blankEmail = makeOrder( {
			customer: { ...makeOrder().customer, email: '  ' },
		} );
		expect( canSharePayLink( blankEmail ) ).toEqual( {
			ready: false,
			missing: [ 'email' ],
		} );

		const invalidEmail = makeOrder( {
			customer: { ...makeOrder().customer, email: 'not-an-email' },
		} );
		expect( canSharePayLink( invalidEmail ) ).toEqual( {
			ready: false,
			missing: [ 'email' ],
		} );
	} );

	it( 'collects multiple missing requirements without duplicates', () => {
		const incomplete = makeOrder( {
			status: 'processing',
			payable: false,
			items: [],
			customer: { ...makeOrder().customer, email: '' },
		} );
		expect( canSharePayLink( incomplete ) ).toEqual( {
			ready: false,
			missing: [ 'status', 'items', 'email' ],
		} );
	} );

	it( 'returns ready: true and empty missing array on valid payable pending order', () => {
		expect( canSharePayLink( makeOrder() ) ).toEqual( {
			ready: true,
			missing: [],
		} );
	} );
} );
