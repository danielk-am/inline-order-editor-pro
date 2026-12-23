import type {
	DocumentCustomField,
	DocumentNumberKey,
	DocumentNumbers,
	DocumentSectionRow,
	DocumentType,
	OrderDocumentsDraft,
	OrderDocumentsPayload,
	SectionPosition,
} from './types';

export const DOCUMENT_TYPES: ReadonlyArray< DocumentType > = [
	'invoice',
	'quotation',
	'packing_slip',
	'delivery_order',
	'credit_note',
];

export const EXPORTABLE_DOCUMENT_TYPES: ReadonlyArray< DocumentNumberKey > = [
	'invoice',
	'quotation',
	'packing_slip',
	'delivery_order',
];

export const DOCUMENT_NUMBER_KEYS: ReadonlyArray< DocumentNumberKey > = [
	'invoice',
	'quotation',
	'delivery_order',
	'packing_slip',
];

export const MAX_CUSTOM_FIELDS = 20;
export const MAX_SECTIONS = 31;

function normalisePosition( position: unknown ): SectionPosition {
	if (
		position === 'before_items' ||
		position === 'after_items' ||
		position === 'footer'
	) {
		return position;
	}
	return 'footer';
}

export function normaliseDocumentList( documents: unknown ): string[] {
	if ( ! Array.isArray( documents ) ) {
		return [];
	}
	const present = new Set(
		documents.filter( ( item ): item is string => typeof item === 'string' )
	);
	return DOCUMENT_TYPES.filter( ( docType ) => present.has( docType ) );
}

function normaliseString( value: unknown ): string {
	return typeof value === 'string' ? value : value == null ? '' : String( value );
}

function normaliseNumbers(
	numbers: Partial< DocumentNumbers > | undefined
): DocumentNumbers {
	return {
		invoice: normaliseString( numbers?.invoice ),
		quotation: normaliseString( numbers?.quotation ),
		delivery_order: normaliseString( numbers?.delivery_order ),
		packing_slip: normaliseString( numbers?.packing_slip ),
	};
}

function normaliseCustomField(
	field: Partial< DocumentCustomField > | undefined
): DocumentCustomField {
	return {
		label: normaliseString( field?.label ),
		value: normaliseString( field?.value ),
		send_to_payment_provider: Boolean( field?.send_to_payment_provider ),
	};
}

export function normaliseSectionRow(
	row: Partial< DocumentSectionRow > | undefined
): DocumentSectionRow {
	return {
		kind: row?.kind === 'order_terms' ? 'order_terms' : 'text',
		position: normalisePosition( row?.position ),
		heading: normaliseString( row?.heading ),
		body: normaliseString( row?.body ),
		documents: normaliseDocumentList( row?.documents ),
	};
}

export function createDocumentsDraft(
	payload: OrderDocumentsPayload
): OrderDocumentsDraft {
	return {
		numbers: normaliseNumbers( payload.numbers ),
		buyerIdentifiers: {
			uen: normaliseString( payload.buyerIdentifiers?.uen ),
			peppol: normaliseString( payload.buyerIdentifiers?.peppol ),
		},
		customFields: Array.isArray( payload.customFields )
			? payload.customFields.slice( 0, MAX_CUSTOM_FIELDS ).map( normaliseCustomField )
			: [],
		sections: Array.isArray( payload.sections )
			? payload.sections.slice( 0, MAX_SECTIONS ).map( normaliseSectionRow )
			: [],
	};
}

export function areNumbersDirty(
	saved: OrderDocumentsDraft,
	draft: OrderDocumentsDraft
): boolean {
	return DOCUMENT_NUMBER_KEYS.some(
		( key ) => saved.numbers[ key ] !== draft.numbers[ key ]
	);
}

export function isDocumentsDraftDirty(
	saved: OrderDocumentsDraft,
	draft: OrderDocumentsDraft
): boolean {
	if ( areNumbersDirty( saved, draft ) ) {
		return true;
	}

	if (
		saved.buyerIdentifiers.uen !== draft.buyerIdentifiers.uen ||
		saved.buyerIdentifiers.peppol !== draft.buyerIdentifiers.peppol
	) {
		return true;
	}

	if ( saved.customFields.length !== draft.customFields.length ) {
		return true;
	}
	for ( let i = 0; i < saved.customFields.length; i++ ) {
		const a = saved.customFields[ i ];
		const b = draft.customFields[ i ];
		if (
			a.label !== b.label ||
			a.value !== b.value ||
			Boolean( a.send_to_payment_provider ) !==
				Boolean( b.send_to_payment_provider )
		) {
			return true;
		}
	}

	if ( saved.sections.length !== draft.sections.length ) {
		return true;
	}
	for ( let i = 0; i < saved.sections.length; i++ ) {
		const a = saved.sections[ i ];
		const b = draft.sections[ i ];
		if (
			a.kind !== b.kind ||
			a.position !== b.position ||
			a.heading !== b.heading ||
			a.body !== b.body
		) {
			return true;
		}
		const docsA = normaliseDocumentList( a.documents );
		const docsB = normaliseDocumentList( b.documents );
		if ( docsA.length !== docsB.length ) {
			return true;
		}
		for ( let j = 0; j < docsA.length; j++ ) {
			if ( docsA[ j ] !== docsB[ j ] ) {
				return true;
			}
		}
	}

	return false;
}

export function reorderArrayItem< T >(
	rows: readonly T[],
	fromIndex: number,
	toIndex: number
): T[] {
	if (
		! Number.isInteger( fromIndex ) ||
		! Number.isInteger( toIndex ) ||
		fromIndex < 0 ||
		toIndex < 0 ||
		fromIndex >= rows.length ||
		toIndex >= rows.length ||
		fromIndex === toIndex
	) {
		return rows.slice();
	}

	const next = rows.slice();
	const [ moved ] = next.splice( fromIndex, 1 );
	next.splice( toIndex, 0, moved );
	return next;
}

export function applyPresetToSections(
	sections: readonly DocumentSectionRow[],
	preset: DocumentSectionRow,
	target: 'order_terms' | 'append',
	defaultTermsHeading = 'Order terms'
): DocumentSectionRow[] {
	const normalisedPreset = normaliseSectionRow( preset );

	if ( target === 'order_terms' ) {
		const existingIndex = sections.findIndex(
			( row ) => row.kind === 'order_terms'
		);
		if ( existingIndex >= 0 ) {
			return sections.map( ( row, index ) =>
				index === existingIndex
					? {
							...row,
							body: normalisedPreset.body,
						}
					: row
			);
		}
		return [
			{
				kind: 'order_terms',
				position: 'footer',
				heading: normalisedPreset.heading || defaultTermsHeading,
				body: normalisedPreset.body,
				documents:
					normalisedPreset.documents.length > 0
						? normalisedPreset.documents
						: [ ...DOCUMENT_TYPES ],
			},
			...sections,
		];
	}

	if ( sections.length >= MAX_SECTIONS ) {
		return sections.slice();
	}

	return [
		...sections,
		{
			kind: 'text',
			position: 'footer',
			heading: normalisedPreset.heading,
			body: normalisedPreset.body,
			documents: normalisedPreset.documents,
		},
	];
}

export interface AdminPostFieldParams {
	actionNonce: string;
	orderId: number;
	draft: OrderDocumentsDraft;
	mode: 'preview' | 'export' | 'service';
	previewFormat?: 'layout' | 'pdf';
	previewType?: DocumentType;
	operation?:
		| 'local_view_pdf'
		| 'local_pdf'
		| 'preview_pdf'
		| 'pdf'
		| 'sync'
		| 'credit';
	docType?: DocumentType;
	refundId?: number;
	layoutId?: number;
	paper?: 'a4' | 'letter';
	documentId?: string;
	returnTo?: 'invoicing' | 'order_builder';
}

export function buildAdminPostFields(
	params: AdminPostFieldParams
): Array< [ string, string ] > {
	const fields: Array< [ string, string ] > = [
		[ 'action', 'alkamy_action' ],
		[ '_wpnonce', params.actionNonce ],
		[ 'order_id', String( params.orderId ) ],
	];

	if ( params.mode === 'preview' ) {
		fields.push( [ 'preview', params.previewFormat ?? 'layout' ] );
		fields.push( [ 'preview_type', params.previewType ?? 'invoice' ] );
		fields.push( [ 'layout_id', String( params.layoutId ?? 0 ) ] );
		fields.push( [ 'paper', params.paper ?? 'a4' ] );
	} else {
		if ( params.operation ) {
			fields.push( [ 'operation', params.operation ] );
		}
		if ( params.docType ) {
			fields.push( [ 'type', params.docType ] );
		}
		if ( params.refundId && params.refundId > 0 ) {
			fields.push( [ 'refund_id', String( params.refundId ) ] );
		}
		if ( params.mode === 'export' && params.layoutId !== undefined ) {
			fields.push( [ 'layout_id', String( params.layoutId ) ] );
		}
		if ( params.mode === 'export' && params.paper ) {
			fields.push( [ 'paper', params.paper ] );
		}
		if ( params.documentId ) {
			fields.push( [ 'document_id', params.documentId ] );
		}
	}

	if ( params.returnTo === 'order_builder' ) {
		fields.push( [ 'return_to', 'order_builder' ] );
	}

	if ( params.mode === 'service' ) {
		return fields;
	}

	for ( const key of DOCUMENT_NUMBER_KEYS ) {
		fields.push( [
			`alkamy_document_numbers[${ key }]`,
			params.draft.numbers[ key ],
		] );
	}

	fields.push( [ 'buyer_uen', params.draft.buyerIdentifiers.uen ] );
	fields.push( [ 'buyer_peppol', params.draft.buyerIdentifiers.peppol ] );
	fields.push( [ 'alkamy_fields_present', '1' ] );

	params.draft.customFields.forEach( ( field, index ) => {
		fields.push( [ `alkamy_custom_fields[${ index }][label]`, field.label ] );
		fields.push( [ `alkamy_custom_fields[${ index }][value]`, field.value ] );
		if ( field.send_to_payment_provider ) {
			fields.push( [
				`alkamy_custom_fields[${ index }][send_to_payment_provider]`,
				'1',
			] );
		}
	} );

	params.draft.sections.forEach( ( section, index ) => {
		if ( section.kind === 'order_terms' ) {
			fields.push( [ `sections[${ index }][kind]`, 'order_terms' ] );
		}
		fields.push( [ `sections[${ index }][position]`, section.position ] );
		fields.push( [ `sections[${ index }][heading]`, section.heading ] );
		fields.push( [ `sections[${ index }][body]`, section.body ] );
		section.documents.forEach( ( docType ) => {
			fields.push( [ `sections[${ index }][documents][]`, docType ] );
		} );
	} );

	return fields;
}

export function submitHiddenAdminPostForm(
	actionUrl: string,
	fields: ReadonlyArray< readonly [ string, string ] >,
	target?: string
): void {
	if ( ! actionUrl || typeof document === 'undefined' ) {
		return;
	}

	const form = document.createElement( 'form' );
	form.method = 'post';
	form.action = actionUrl;
	form.hidden = true;
	if ( target ) {
		form.target = target;
	}

	for ( const [ name, value ] of fields ) {
		const input = document.createElement( 'input' );
		input.type = 'hidden';
		input.name = name;
		input.value = value;
		form.appendChild( input );
	}

	document.body.appendChild( form );
	form.submit();
	form.remove();
}
