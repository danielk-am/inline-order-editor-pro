import { describe, expect, it } from 'vitest';
import type { OrderDeskState } from '../../../blocks/order-editor-desk/src/types';
import {
	buildListTabUrl,
	buildOrderListQueryPath,
	buildOrderUrl,
	canShowDiscardAction,
	createCustomerFormSnapshot,
	extractOrderFromApiError,
	formatAssignedSummary,
	formatLayoutStatusLabel,
	formatWhatsAppUrl,
	isCustomerFormDirty,
} from './orderBuilderHelpers';

function makeOrder( overrides: Partial< OrderDeskState > = {} ): OrderDeskState {
	return {
		id: 25,
		number: '25',
		status: 'pending',
		payable: true,
		editable: true,
		canDiscard: true,
		lockedReason: '',
		createdVia: 'alkamy-order-builder',
		hash: 'abc123',
		customer: {
			customerId: 0,
			linkCustomer: false,
			firstName: 'Jamie',
			lastName: 'Lim',
			company: 'Tall Ship Adventures',
			email: 'jamie@example.com',
			phone: '9123 4567',
			address1: '8 Sentosa Gateway',
			address2: '',
			city: 'Singapore',
			state: '',
			postcode: '098269',
			country: 'SG',
		},
		shipping: {
			firstName: 'Jamie',
			lastName: 'Lim',
			company: 'Tall Ship Adventures',
			address1: '8 Sentosa Gateway',
			address2: '',
			city: 'Singapore',
			state: '',
			postcode: '098269',
			country: 'SG',
		},
		shippingSameAsBilling: true,
		items: [
			{
				id: 1,
				type: 'line_item',
				name: 'Sunset Sail',
				quantity: '2',
				price: '195.00',
				total: '390.00',
				formattedPrice: '$195.00',
				formattedTotal: '$390.00',
				fields: [ 'name', 'quantity', 'price' ],
			},
		],
		totals: {
			subtotal: 390,
			discountTotal: 0,
			feesTotal: 0,
			shippingTotal: 0,
			taxTotal: 0,
			total: 390,
			currency: 'SGD',
			formattedSubtotal: '$390.00',
			formattedDiscountTotal: '$0.00',
			formattedFeesTotal: '$0.00',
			formattedShippingTotal: '$0.00',
			formattedTaxTotal: '$0.00',
			formattedTotal: '$390.00',
		},
		terms: 'Valid for 14 days.',
		payUrl: 'https://example.com/checkout/order-pay/25/?key=wc_order_test',
		adminEditUrl: 'https://example.com/wp-admin/post.php?post=25&action=edit',
		invoicingUrl:
			'https://example.com/wp-admin/admin.php?page=alkamy-invoicing&order_id=25',
		...overrides,
	};
}

describe( 'buildOrderListQueryPath', () => {
	it( 'builds a clean default query path for pending orders', () => {
		expect(
			buildOrderListQueryPath( {
				scope: 'pending',
				page: 1,
				perPage: 20,
			} )
		).toBe(
			'/alkamy-order-editor/v1/orders?scope=pending&page=1&per_page=20&orderby=date&order=DESC'
		);
	} );

	it( 'includes trimmed search, custom sort, and sanitised namespace', () => {
		expect(
			buildOrderListQueryPath( {
				namespace: '/alkamy-order-editor/v1/',
				scope: 'all',
				page: 2,
				perPage: 50,
				search: '  #25 Jamie  ',
				orderby: 'total',
				order: 'ASC',
			} )
		).toBe(
			'/alkamy-order-editor/v1/orders?scope=all&page=2&per_page=50&orderby=total&order=ASC&search=%2325+Jamie'
		);
	} );

	it( 'omits empty search and clamps invalid pagination bounds', () => {
		expect(
			buildOrderListQueryPath( {
				scope: 'order_builder',
				page: 0,
				perPage: 999,
				search: '   ',
			} )
		).toBe(
			'/alkamy-order-editor/v1/orders?scope=order_builder&page=1&per_page=50&orderby=date&order=DESC'
		);
	} );
} );

describe( 'buildOrderUrl', () => {
	const baseUrl = 'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder';

	it( 'produces server-routed order and documents tab URLs', () => {
		expect( buildOrderUrl( baseUrl, 25, 'order' ) ).toBe(
			'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder&order_id=25&tab=order'
		);
		expect( buildOrderUrl( baseUrl, 25, 'documents' ) ).toBe(
			'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder&order_id=25&tab=documents'
		);
	} );

	it( 'defaults to order tab and returns base URL for non-positive order IDs', () => {
		expect( buildOrderUrl( baseUrl, 42 ) ).toBe(
			'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder&order_id=42&tab=order'
		);
		expect( buildOrderUrl( baseUrl, 0, 'documents' ) ).toBe( baseUrl );
	} );
} );

describe( 'canShowDiscardAction', () => {
	it( 'returns true strictly when order.canDiscard is true', () => {
		expect( canShowDiscardAction( makeOrder( { canDiscard: true } ) ) ).toBe(
			true
		);
	} );

	it( 'returns false for classic pending orders, locked orders, missing flag, or null', () => {
		expect(
			canShowDiscardAction(
				makeOrder( {
					createdVia: 'admin',
					status: 'pending',
					editable: true,
					canDiscard: false,
				} )
			)
		).toBe( false );
		expect(
			canShowDiscardAction(
				makeOrder( {
					status: 'on-hold',
					editable: false,
					canDiscard: false,
				} )
			)
		).toBe( false );
		expect(
			canShowDiscardAction(
				makeOrder( {
					canDiscard: undefined,
				} )
			)
		).toBe( false );
		expect( canShowDiscardAction( null ) ).toBe( false );
	} );
} );

describe( 'formatWhatsAppUrl', () => {
	it( 'normalises SG local phone with ISO country code', () => {
		expect( formatWhatsAppUrl( '9123 4567', 'SG', 'Hi Jamie' ) ).toBe(
			'https://wa.me/6591234567?text=Hi%20Jamie'
		);
	} );

	it( 'normalises local phone with numeric calling code and strips trunk zero', () => {
		expect( formatWhatsAppUrl( '012-345 6789', '60', 'Order #25' ) ).toBe(
			'https://wa.me/60123456789?text=Order%20%2325'
		);
	} );

	it( 'preserves explicit international + and 00 prefixes', () => {
		expect( formatWhatsAppUrl( '+44 7700 900077', 'SG', 'Hello' ) ).toBe(
			'https://wa.me/447700900077?text=Hello'
		);
		expect( formatWhatsAppUrl( '00 61 412 345 678', 'SG', 'Gday' ) ).toBe(
			'https://wa.me/61412345678?text=Gday'
		);
	} );

	it( 'returns null for empty, invalid, or too-short numbers', () => {
		expect( formatWhatsAppUrl( '', 'SG', 'Hi' ) ).toBeNull();
		expect( formatWhatsAppUrl( '12345', 'SG', 'Hi' ) ).toBeNull();
		expect( formatWhatsAppUrl( '9123 4567', '', 'Hi' ) ).toBeNull();
		expect( formatWhatsAppUrl( '+1 23', 'SG', 'Hi' ) ).toBeNull();
	} );
} );

describe( 'isCustomerFormDirty', () => {
	it( 'returns false on initial snapshot without false positives', () => {
		const order = makeOrder();
		const saved = createCustomerFormSnapshot( order, 'SG' );
		const draft = createCustomerFormSnapshot( order, 'SG' );
		expect( isCustomerFormDirty( saved, draft ) ).toBe( false );
	} );

	it( 'detects billing company and shipping company changes', () => {
		const order = makeOrder( { shippingSameAsBilling: false } );
		const saved = createCustomerFormSnapshot( order, 'SG' );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				billing: { ...saved.billing, company: 'Royal Albatross Pte Ltd' },
			} )
		).toBe( true );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				shipping: { ...saved.shipping, company: 'Marina Pier Office' },
			} )
		).toBe( true );
	} );

	it( 'ignores shipping field differences when shippingSameAsBilling is true', () => {
		const order = makeOrder( { shippingSameAsBilling: true } );
		const saved = createCustomerFormSnapshot( order, 'SG' );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				shipping: { ...saved.shipping, address1: 'Different old address' },
			} )
		).toBe( false );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				shippingSameAsBilling: false,
			} )
		).toBe( true );
	} );

	it( 'detects linkCustomer and linked customerId changes', () => {
		const order = makeOrder();
		const saved = createCustomerFormSnapshot( order, 'SG' );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				customerId: 7,
				linkCustomer: true,
			} )
		).toBe( true );

		expect(
			isCustomerFormDirty( saved, {
				...saved,
				customerId: 7,
				linkCustomer: false,
			} )
		).toBe( true );
	} );
} );

describe( 'extractOrderFromApiError', () => {
	it( 'extracts order from top-level err.order or nested err.data.order', () => {
		const order = makeOrder( { hash: 'fresh-hash' } );
		expect( extractOrderFromApiError( { message: 'Stale', order } ) ).toBe(
			order
		);
		expect(
			extractOrderFromApiError( { message: 'Stale', data: { order } } )
		).toBe( order );
	} );

	it( 'returns null when no valid order payload exists', () => {
		expect( extractOrderFromApiError( { message: 'Oops' } ) ).toBeNull();
		expect(
			extractOrderFromApiError( { order: { id: 'not-a-number' } } )
		).toBeNull();
		expect( extractOrderFromApiError( null ) ).toBeNull();
	} );
} );

describe( 'PDF Layouts helpers', () => {
	it( 'builds clean server-routed URLs for orders and layouts list tabs', () => {
		expect(
			buildListTabUrl(
				'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder',
				'orders'
			)
		).toBe(
			'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder'
		);

		expect(
			buildListTabUrl(
				'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder',
				'layouts'
			)
		).toBe(
			'http://localhost:8890/wp-admin/admin.php?page=alkamy-order-builder&tab=layouts'
		);
	} );

	it( 'formats layout status labels and assigned document summaries', () => {
		expect( formatLayoutStatusLabel( 'publish' ) ).toBe( 'Published' );
		expect( formatLayoutStatusLabel( 'draft' ) ).toBe( 'Draft' );
		expect( formatLayoutStatusLabel( 'pending' ) ).toBe( 'Pending review' );

		expect( formatAssignedSummary( [] ) ).toBe( 'Unassigned' );
		expect( formatAssignedSummary( [ 'Invoice', 'Quotation' ] ) ).toBe(
			'Invoice, Quotation'
		);
	} );
} );
