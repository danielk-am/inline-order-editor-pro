import type {
	BrandingState,
	DeliverySettings,
	InvoicingTabItem,
	InvoicingTabSlug,
	PresetRow,
} from '../types';

const LEGACY_HASH_TO_TAB: Record< string, InvoicingTabSlug > = {
	'#document-design': 'branding',
	'#invoice-delivery': 'delivery',
	'#alkamy-presets': 'presets',
};

function normaliseEmailIds( ids: string[] ): string[] {
	return Array.from( new Set( ids ) ).sort();
}

export function isBrandingDirty(
	saved: BrandingState,
	draft: BrandingState
): boolean {
	return (
		( saved.identity.name ?? '' ) !== ( draft.identity.name ?? '' ) ||
		( saved.identity.address ?? '' ) !== ( draft.identity.address ?? '' ) ||
		( saved.identity.uen ?? '' ) !== ( draft.identity.uen ?? '' ) ||
		( saved.identity.gst ?? '' ) !== ( draft.identity.gst ?? '' ) ||
		( saved.identity.peppolId ?? '' ) !== ( draft.identity.peppolId ?? '' ) ||
		Number( saved.brand.logo_id ?? 0 ) !== Number( draft.brand.logo_id ?? 0 ) ||
		Number( saved.brand.logo_width ?? 0 ) !==
			Number( draft.brand.logo_width ?? 0 ) ||
		saved.brand.paper !== draft.brand.paper ||
		( saved.brand.phone ?? '' ) !== ( draft.brand.phone ?? '' ) ||
		( saved.brand.email ?? '' ) !== ( draft.brand.email ?? '' ) ||
		( saved.brand.website ?? '' ) !== ( draft.brand.website ?? '' ) ||
		( saved.brand.prepared_by ?? '' ) !== ( draft.brand.prepared_by ?? '' ) ||
		( saved.brand.footer ?? '' ) !== ( draft.brand.footer ?? '' ) ||
		saved.brand.density !== draft.brand.density ||
		saved.brand.footer_type !== draft.brand.footer_type
	);
}

export function isDeliveryDirty(
	saved: DeliverySettings,
	draft: DeliverySettings
): boolean {
	if (
		Boolean( saved.enabled ) !== Boolean( draft.enabled ) ||
		( saved.numbering_prefix ?? '' ) !== ( draft.numbering_prefix ?? '' ) ||
		Number( saved.number_padding ?? 0 ) !==
			Number( draft.number_padding ?? 0 )
	) {
		return true;
	}

	const savedEmails = normaliseEmailIds( saved.email_ids ?? [] );
	const draftEmails = normaliseEmailIds( draft.email_ids ?? [] );
	if ( savedEmails.length !== draftEmails.length ) {
		return true;
	}

	return savedEmails.some( ( id, index ) => id !== draftEmails[ index ] );
}

export function formatInvoicePreviewNumber(
	prefix: string,
	padding: number,
	year: string,
	month: string
): string {
	const width = Number.isFinite( padding ) ? Math.max( 1, Math.trunc( padding ) ) : 6;
	const resolvedPrefix = prefix
		.replace( /\{year\}/g, year )
		.replace( /\{month\}/g, month );
	return `${ resolvedPrefix }${ '1'.padStart( width, '0' ) }`;
}

export function reorderPresets(
	rows: PresetRow[],
	fromIndex: number,
	toIndex: number
): PresetRow[] {
	if (
		! Number.isInteger( fromIndex ) ||
		! Number.isInteger( toIndex ) ||
		fromIndex < 0 ||
		toIndex < 0 ||
		fromIndex >= rows.length ||
		toIndex >= rows.length ||
		fromIndex === toIndex
	) {
		return rows;
	}

	const next = rows.slice();
	const temp = next[ fromIndex ];
	next[ fromIndex ] = next[ toIndex ];
	next[ toIndex ] = temp;
	return next;
}

export type PresetValidationError =
	| 'Enter a heading for this preset.'
	| 'Enter content for this preset.';

export function validatePresetDraft(
	draft: PresetRow
): PresetValidationError | null {
	if ( ! draft.heading.trim() ) {
		return 'Enter a heading for this preset.';
	}
	if ( ! draft.body.trim() ) {
		return 'Enter content for this preset.';
	}
	return null;
}

export function resolveLegacyHashRedirect(
	search: string,
	hash: string,
	tabs: InvoicingTabItem[]
): string | null {
	const params = new URLSearchParams(
		search.startsWith( '?' ) ? search.slice( 1 ) : search
	);
	if ( params.has( 'tab' ) ) {
		return null;
	}

	const targetSlug = LEGACY_HASH_TO_TAB[ hash ];
	if ( ! targetSlug ) {
		return null;
	}

	const match = tabs.find( ( tab ) => tab.slug === targetSlug );
	return match?.href ?? null;
}
