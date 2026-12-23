import { describe, expect, it } from 'vitest';
import {
	formatInvoicePreviewNumber,
	isBrandingDirty,
	isDeliveryDirty,
	reorderPresets,
	resolveLegacyHashRedirect,
	validatePresetDraft,
} from '../utils/invoicingHelpers';
import type {
	BrandingState,
	DeliverySettings,
	InvoicingTabItem,
	PresetRow,
} from '../types';

function makeBranding(): BrandingState {
	return {
		identity: {
			name: 'Alkamy Pte Ltd',
			address: '10 Anson Road',
			uen: '202012345A',
			gst: 'M90001234B',
			peppolId: '0195:SGUEN202012345A',
		},
		brand: {
			logo_id: 42,
			logo_width: 100,
			paper: 'a4',
			phone: '+65 6000 0000',
			email: 'billing@example.com',
			website: 'https://example.com',
			prepared_by: 'Finance Team',
			footer: 'Thank you for your business.',
			density: 'standard',
			footer_type: 'signature',
		},
		logoUrl: 'https://example.com/logo.png',
		logoTitle: 'Company Logo',
	};
}

function makeDelivery(): DeliverySettings {
	return {
		enabled: false,
		email_ids: [ 'customer_processing_order', 'customer_completed_order' ],
		numbering_prefix: '{year}{month}-',
		number_padding: 6,
		emailLabels: {
			customer_processing_order: 'Processing order',
			customer_completed_order: 'Completed order',
			customer_invoice: 'Order details / customer invoice',
		},
		wpCleverConflict: false,
	};
}

function makePreset( overrides: Partial< PresetRow > = {} ): PresetRow {
	return {
		kind: 'text',
		position: 'footer',
		heading: 'Payment terms',
		body: 'Net 14 days from invoice date.',
		documents: [ 'invoice' ],
		...overrides,
	};
}

const sampleTabs: InvoicingTabItem[] = [
	{
		slug: 'documents',
		label: 'Documents & Layouts',
		href: 'admin.php?page=alkamy-invoicing&tab=documents',
	},
	{
		slug: 'branding',
		label: 'Branding',
		href: 'admin.php?page=alkamy-invoicing&tab=branding',
	},
	{
		slug: 'delivery',
		label: 'Invoice Emails',
		href: 'admin.php?page=alkamy-invoicing&tab=delivery',
	},
	{
		slug: 'presets',
		label: 'Presets',
		href: 'admin.php?page=alkamy-invoicing&tab=presets',
	},
];

describe( 'isBrandingDirty', () => {
	it( 'returns false for identical normalised initial objects', () => {
		const saved = makeBranding();
		const draft = makeBranding();
		expect( isBrandingDirty( saved, draft ) ).toBe( false );
	} );

	it( 'returns true when brand.paper or identity.name changes and false after revert', () => {
		const saved = makeBranding();

		const paperDraft: BrandingState = {
			...makeBranding(),
			brand: { ...saved.brand, paper: 'letter' },
		};
		expect( isBrandingDirty( saved, paperDraft ) ).toBe( true );

		const nameDraft: BrandingState = {
			...makeBranding(),
			identity: { ...saved.identity, name: 'Alkamy Holdings' },
		};
		expect( isBrandingDirty( saved, nameDraft ) ).toBe( true );

		const reverted: BrandingState = {
			...paperDraft,
			brand: { ...paperDraft.brand, paper: 'a4' },
		};
		expect( isBrandingDirty( saved, reverted ) ).toBe( false );
	} );
} );

describe( 'isDeliveryDirty', () => {
	it( 'returns false when only email_ids ordering differs', () => {
		const saved = makeDelivery();
		const draft: DeliverySettings = {
			...makeDelivery(),
			email_ids: [ 'customer_completed_order', 'customer_processing_order' ],
		};
		expect( isDeliveryDirty( saved, draft ) ).toBe( false );
	} );

	it( 'returns true when enabled or numbering_prefix changes', () => {
		const saved = makeDelivery();
		expect(
			isDeliveryDirty( saved, { ...makeDelivery(), enabled: true } )
		).toBe( true );
		expect(
			isDeliveryDirty( saved, {
				...makeDelivery(),
				numbering_prefix: 'INV/{year}/{month}/',
			} )
		).toBe( true );
	} );
} );

describe( 'formatInvoicePreviewNumber', () => {
	it( 'replaces year and month tokens and pads sequence 1', () => {
		expect(
			formatInvoicePreviewNumber( '{year}{month}-', 6, '2026', '12' )
		).toBe( '202612-000001' );
		expect(
			formatInvoicePreviewNumber( 'INV/{year}/{month}/', 4, '2026', '12' )
		).toBe( 'INV/2026/12/0001' );
	} );
} );

describe( 'reorderPresets', () => {
	it( 'swaps indices immutably without mutating input array', () => {
		const first = makePreset( { heading: 'First' } );
		const second = makePreset( { heading: 'Second' } );
		const third = makePreset( { heading: 'Third' } );
		const original = [ first, second, third ];

		const reordered = reorderPresets( original, 0, 2 );

		expect( reordered ).toEqual( [ third, second, first ] );
		expect( reordered ).not.toBe( original );
		expect( original ).toEqual( [ first, second, third ] );
	} );

	it( 'returns unchanged array for out-of-bounds indices', () => {
		const original = [
			makePreset( { heading: 'First' } ),
			makePreset( { heading: 'Second' } ),
		];

		expect( reorderPresets( original, -1, 1 ) ).toEqual( original );
		expect( reorderPresets( original, 0, 2 ) ).toEqual( original );
		expect( reorderPresets( original, 1, 1 ) ).toEqual( original );
	} );
} );

describe( 'validatePresetDraft', () => {
	it( 'rejects blank heading or blank body with a user-readable error', () => {
		const missingHeading = validatePresetDraft(
			makePreset( { heading: '   ' } )
		);
		expect( typeof missingHeading ).toBe( 'string' );
		expect( ( missingHeading ?? '' ).length ).toBeGreaterThan( 0 );

		const missingBody = validatePresetDraft( makePreset( { body: ' \n ' } ) );
		expect( typeof missingBody ).toBe( 'string' );
		expect( ( missingBody ?? '' ).length ).toBeGreaterThan( 0 );
	} );

	it( 'accepts valid heading and body even when documents is empty', () => {
		expect(
			validatePresetDraft(
				makePreset( {
					heading: 'Warranty',
					body: '12-month limited warranty.',
					documents: [],
				} )
			)
		).toBeNull();
	} );
} );

describe( 'resolveLegacyHashRedirect', () => {
	it( 'maps legacy hashes when search has no tab parameter', () => {
		expect(
			resolveLegacyHashRedirect(
				'?page=alkamy-invoicing',
				'#document-design',
				sampleTabs
			)
		).toBe( 'admin.php?page=alkamy-invoicing&tab=branding' );

		expect(
			resolveLegacyHashRedirect(
				'?page=alkamy-invoicing',
				'#invoice-delivery',
				sampleTabs
			)
		).toBe( 'admin.php?page=alkamy-invoicing&tab=delivery' );

		expect(
			resolveLegacyHashRedirect(
				'?page=alkamy-invoicing',
				'#alkamy-presets',
				sampleTabs
			)
		).toBe( 'admin.php?page=alkamy-invoicing&tab=presets' );
	} );

	it( 'returns null when tab parameter is present or hash is unknown', () => {
		expect(
			resolveLegacyHashRedirect(
				'?page=alkamy-invoicing&tab=documents',
				'#document-design',
				sampleTabs
			)
		).toBeNull();

		expect(
			resolveLegacyHashRedirect(
				'?page=alkamy-invoicing',
				'#unknown-section',
				sampleTabs
			)
		).toBeNull();
	} );
} );
