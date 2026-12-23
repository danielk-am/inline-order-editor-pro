import { describe, expect, it } from 'vitest';
import {
	applyPresetToSections,
	areNumbersDirty,
	buildAdminPostFields,
	createDocumentsDraft,
	isDocumentsDraftDirty,
	reorderArrayItem,
} from './documentsHelpers';
import type {
	DocumentSectionRow,
	OrderDocumentsPayload,
} from './types';

function makePayload(
	overrides: Partial< OrderDocumentsPayload > = {}
): OrderDocumentsPayload {
	return {
		orderId: 25,
		orderNumber: '25',
		orderStatus: 'pending',
		orderStatusLabel: 'Pending payment',
		isSingaporeStore: true,
		numbers: {
			invoice: '202612-000001',
			quotation: '',
			delivery_order: '',
			packing_slip: '',
		},
		invoiceNumberLocked: false,
		invoiceNumberLockReason: '',
		archivedInvoice: {
			issued: false,
			number: '',
		},
		deliveryError: '',
		buyerIdentifiers: {
			uen: '202012345A',
			peppol: '0195:SGUEN202012345A',
		},
		customFields: [],
		sections: [],
		presets: [
			{
				kind: 'text',
				position: 'footer',
				heading: 'Payment instructions',
				body: 'Pay via PayNow UEN 202012345A.',
				documents: [ 'invoice', 'quotation' ],
			},
		],
		availableLayouts: [
			{ id: 0, title: 'Default for this document' },
			{ id: 18, title: 'Corporate Invoice' },
		],
		defaultPaper: 'a4',
		localPdfAvailable: true,
		serviceConfigured: false,
		refunds: [],
		issuedRecords: [],
		adminPostUrl: 'http://localhost:8890/wp-admin/admin-post.php',
		actionNonce: 'nonce123',
		presetsUrl: 'http://localhost:8890/wp-admin/admin.php?page=alkamy-invoicing&tab=presets',
		settingsUrl: 'http://localhost:8890/wp-admin/admin.php?page=alkamy-invoicing',
		...overrides,
	};
}

describe( 'createDocumentsDraft & dirty tracking', () => {
	it( 'returns false for isDocumentsDraftDirty and areNumbersDirty immediately after initial normalisation even with empty sections and customFields', () => {
		const payload = makePayload( {
			customFields: [],
			sections: [],
		} );
		const saved = createDocumentsDraft( payload );
		const draft = createDocumentsDraft( payload );

		expect( isDocumentsDraftDirty( saved, draft ) ).toBe( false );
		expect( areNumbersDirty( saved, draft ) ).toBe( false );
	} );

	it( 'treats unordered or duplicate document lists and missing optional values identically after normalisation', () => {
		const payload = makePayload( {
			sections: [
				{
					kind: 'order_terms',
					position: 'footer',
					heading: 'Order terms',
					body: 'Valid for 14 days.',
					documents: [ 'quotation', 'invoice', 'invoice', 'unknown_type' ],
				},
			],
		} );
		const saved = createDocumentsDraft( payload );
		const draft = createDocumentsDraft( {
			...payload,
			sections: [
				{
					kind: 'order_terms',
					position: 'footer',
					heading: 'Order terms',
					body: 'Valid for 14 days.',
					documents: [ 'invoice', 'quotation' ],
				},
			],
		} );

		expect( isDocumentsDraftDirty( saved, draft ) ).toBe( false );
		expect( areNumbersDirty( saved, draft ) ).toBe( false );
	} );

	it( 'sets both isDocumentsDraftDirty and areNumbersDirty when any assigned document number changes', () => {
		const saved = createDocumentsDraft( makePayload() );
		const draft = createDocumentsDraft( makePayload() );
		draft.numbers.quotation = 'QUOT-202612-000007';

		expect( isDocumentsDraftDirty( saved, draft ) ).toBe( true );
		expect( areNumbersDirty( saved, draft ) ).toBe( true );
	} );

	it( 'sets isDocumentsDraftDirty true and areNumbersDirty false when only a section changes', () => {
		const payload = makePayload( {
			sections: [
				{
					kind: 'order_terms',
					position: 'footer',
					heading: 'Order terms',
					body: 'Valid for 14 days.',
					documents: [ 'invoice' ],
				},
			],
		} );
		const saved = createDocumentsDraft( payload );
		const draft = createDocumentsDraft( payload );
		draft.sections[ 0 ].body = 'Valid for 30 days.';

		expect( isDocumentsDraftDirty( saved, draft ) ).toBe( true );
		expect( areNumbersDirty( saved, draft ) ).toBe( false );
	} );
} );

describe( 'reorderArrayItem', () => {
	it( 'moves rows up and down safely without mutating the source array', () => {
		const original = [ { id: 'a' }, { id: 'b' }, { id: 'c' } ];
		const movedDown = reorderArrayItem( original, 0, 1 );
		const movedUp = reorderArrayItem( movedDown, 2, 1 );

		expect( movedDown.map( ( item ) => item.id ) ).toEqual( [ 'b', 'a', 'c' ] );
		expect( movedUp.map( ( item ) => item.id ) ).toEqual( [ 'b', 'c', 'a' ] );
		expect( original.map( ( item ) => item.id ) ).toEqual( [ 'a', 'b', 'c' ] );
	} );

	it( 'returns the same items without stepping out of bounds', () => {
		const original = [ 'first', 'second' ];
		expect( reorderArrayItem( original, -1, 0 ) ).toEqual( original );
		expect( reorderArrayItem( original, 1, 2 ) ).toEqual( original );
		expect( reorderArrayItem( original, 0, 0 ) ).toEqual( original );
	} );
} );

describe( 'applyPresetToSections', () => {
	const baseSections: DocumentSectionRow[] = [
		{
			kind: 'order_terms',
			position: 'footer',
			heading: 'Order terms',
			body: 'Old terms',
			documents: [ 'invoice', 'quotation' ],
		},
	];
	const preset: DocumentSectionRow = {
		kind: 'text',
		position: 'after_items',
		heading: 'Bank transfer details',
		body: 'DBS 001-234567-8',
		documents: [ 'invoice' ],
	};

	it( 'replaces the order_terms body when target is order_terms', () => {
		const next = applyPresetToSections( baseSections, preset, 'order_terms' );

		expect( next ).toHaveLength( 1 );
		expect( next[ 0 ] ).toEqual( {
			kind: 'order_terms',
			position: 'footer',
			heading: 'Order terms',
			body: 'DBS 001-234567-8',
			documents: [ 'invoice', 'quotation' ],
		} );
		expect( baseSections[ 0 ].body ).toBe( 'Old terms' );
	} );

	it( 'uses the supplied fallback heading when creating a missing order_terms row from a headingless preset', () => {
		const next = applyPresetToSections(
			[],
			{
				kind: 'text',
				position: 'footer',
				heading: '',
				body: 'Localized terms body',
				documents: [ 'invoice' ],
			},
			'order_terms',
			'Syarat pesanan'
		);

		expect( next ).toEqual( [
			{
				kind: 'order_terms',
				position: 'footer',
				heading: 'Syarat pesanan',
				body: 'Localized terms body',
				documents: [ 'invoice' ],
			},
		] );
	} );

	it( 'appends a new text section when target is append', () => {
		const next = applyPresetToSections( baseSections, preset, 'append' );

		expect( next ).toHaveLength( 2 );
		expect( next[ 0 ] ).toEqual( baseSections[ 0 ] );
		expect( next[ 1 ] ).toEqual( {
			kind: 'text',
			position: 'footer',
			heading: 'Bank transfer details',
			body: 'DBS 001-234567-8',
			documents: [ 'invoice' ],
		} );
	} );
} );

describe( 'buildAdminPostFields', () => {
	it( 'builds exact flat key/value pairs for preview requests expected by Alkamy_Admin::handle()', () => {
		const draft = createDocumentsDraft(
			makePayload( {
				customFields: [
					{
						label: 'PO Number',
						value: 'PO-9912',
						send_to_payment_provider: true,
					},
					{
						label: 'Reference',
						value: 'VIP',
						send_to_payment_provider: false,
					},
				],
				sections: [
					{
						kind: 'order_terms',
						position: 'footer',
						heading: 'Order terms',
						body: 'Valid 14 days.',
						documents: [ 'invoice', 'quotation' ],
					},
					{
						kind: 'text',
						position: 'footer',
						heading: 'Delivery note',
						body: 'Leave at reception.',
						documents: [ 'delivery_order' ],
					},
				],
			} )
		);

		const fields = buildAdminPostFields( {
			actionNonce: 'nonce123',
			orderId: 25,
			draft,
			mode: 'preview',
			previewFormat: 'layout',
			previewType: 'invoice',
			layoutId: 18,
			paper: 'letter',
			returnTo: 'order_builder',
		} );

		expect( fields ).toEqual( [
			[ 'action', 'alkamy_action' ],
			[ '_wpnonce', 'nonce123' ],
			[ 'order_id', '25' ],
			[ 'preview', 'layout' ],
			[ 'preview_type', 'invoice' ],
			[ 'layout_id', '18' ],
			[ 'paper', 'letter' ],
			[ 'return_to', 'order_builder' ],
			[ 'alkamy_document_numbers[invoice]', '202612-000001' ],
			[ 'alkamy_document_numbers[quotation]', '' ],
			[ 'alkamy_document_numbers[delivery_order]', '' ],
			[ 'alkamy_document_numbers[packing_slip]', '' ],
			[ 'buyer_uen', '202012345A' ],
			[ 'buyer_peppol', '0195:SGUEN202012345A' ],
			[ 'alkamy_fields_present', '1' ],
			[ 'alkamy_custom_fields[0][label]', 'PO Number' ],
			[ 'alkamy_custom_fields[0][value]', 'PO-9912' ],
			[ 'alkamy_custom_fields[0][send_to_payment_provider]', '1' ],
			[ 'alkamy_custom_fields[1][label]', 'Reference' ],
			[ 'alkamy_custom_fields[1][value]', 'VIP' ],
			[ 'sections[0][kind]', 'order_terms' ],
			[ 'sections[0][position]', 'footer' ],
			[ 'sections[0][heading]', 'Order terms' ],
			[ 'sections[0][body]', 'Valid 14 days.' ],
			[ 'sections[0][documents][]', 'invoice' ],
			[ 'sections[0][documents][]', 'quotation' ],
			[ 'sections[1][position]', 'footer' ],
			[ 'sections[1][heading]', 'Delivery note' ],
			[ 'sections[1][body]', 'Leave at reception.' ],
			[ 'sections[1][documents][]', 'delivery_order' ],
		] );
	} );

	it( 'builds exact flat key/value pairs for local PDF export and refund credit notes', () => {
		const draft = createDocumentsDraft( makePayload() );
		const fields = buildAdminPostFields( {
			actionNonce: 'nonce-export',
			orderId: 25,
			draft,
			mode: 'export',
			operation: 'local_pdf',
			docType: 'credit_note',
			refundId: 31,
			layoutId: 0,
			paper: 'a4',
		} );

		expect( fields ).toContainEqual( [ 'action', 'alkamy_action' ] );
		expect( fields ).toContainEqual( [ '_wpnonce', 'nonce-export' ] );
		expect( fields ).toContainEqual( [ 'order_id', '25' ] );
		expect( fields ).toContainEqual( [ 'operation', 'local_pdf' ] );
		expect( fields ).toContainEqual( [ 'type', 'credit_note' ] );
		expect( fields ).toContainEqual( [ 'refund_id', '31' ] );
		expect( fields ).toContainEqual( [ 'layout_id', '0' ] );
		expect( fields ).toContainEqual( [ 'paper', 'a4' ] );
		expect( fields ).toContainEqual( [ 'alkamy_fields_present', '1' ] );
		expect( fields ).toContainEqual( [ 'buyer_uen', '202012345A' ] );
		expect( fields ).toContainEqual( [ 'buyer_peppol', '0195:SGUEN202012345A' ] );
	} );

	it( 'builds minimal key/value pairs for issued service document actions with return_to', () => {
		const draft = createDocumentsDraft( makePayload() );
		const fields = buildAdminPostFields( {
			actionNonce: 'nonce-svc',
			orderId: 25,
			draft,
			mode: 'service',
			operation: 'sync',
			documentId: 'doc_123',
			returnTo: 'order_builder',
		} );

		expect( fields ).toEqual( [
			[ 'action', 'alkamy_action' ],
			[ '_wpnonce', 'nonce-svc' ],
			[ 'order_id', '25' ],
			[ 'operation', 'sync' ],
			[ 'document_id', 'doc_123' ],
			[ 'return_to', 'order_builder' ],
		] );
	} );
} );
