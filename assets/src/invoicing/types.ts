export type DocumentType =
	| 'invoice'
	| 'quotation'
	| 'packing_slip'
	| 'delivery_order'
	| 'credit_note';

export type DocumentNumberKey =
	| 'invoice'
	| 'quotation'
	| 'delivery_order'
	| 'packing_slip';

export type SectionPosition = 'before_items' | 'after_items' | 'footer';

export interface DocumentNumbers {
	invoice: string;
	quotation: string;
	delivery_order: string;
	packing_slip: string;
}

export interface BuyerIdentifiers {
	uen: string;
	peppol: string;
}

export interface DocumentCustomField {
	label: string;
	value: string;
	send_to_payment_provider: boolean;
}

export interface DocumentSectionRow {
	kind: 'text' | 'order_terms';
	position: SectionPosition;
	heading: string;
	body: string;
	documents: string[];
}

export interface DocumentLayoutOption {
	id: number;
	title: string;
}

export interface DocumentRefundRow {
	id: number;
	label: string;
	amount: string;
}

export interface IssuedDocumentRecord {
	id: string;
	number: string;
	type: string;
	status: string;
	created: string;
	paymentUrl: string;
	refundStatus: string;
	canSync: boolean;
	canCredit: boolean;
}

export interface OrderDocumentsPayload {
	orderId: number;
	orderNumber: string;
	orderStatus: string;
	orderStatusLabel: string;
	isSingaporeStore: boolean;
	numbers: DocumentNumbers;
	invoiceNumberLocked: boolean;
	invoiceNumberLockReason: string;
	archivedInvoice: {
		issued: boolean;
		number: string;
	};
	deliveryError: string;
	buyerIdentifiers: BuyerIdentifiers;
	customFields: DocumentCustomField[];
	sections: DocumentSectionRow[];
	presets: DocumentSectionRow[];
	availableLayouts: DocumentLayoutOption[];
	defaultPaper: 'a4' | 'letter';
	localPdfAvailable: boolean;
	serviceConfigured: boolean;
	refunds: DocumentRefundRow[];
	issuedRecords: IssuedDocumentRecord[];
	adminPostUrl: string;
	actionNonce: string;
	presetsUrl: string;
	settingsUrl: string;
}

export interface OrderDocumentsDraft {
	numbers: DocumentNumbers;
	buyerIdentifiers: BuyerIdentifiers;
	customFields: DocumentCustomField[];
	sections: DocumentSectionRow[];
}
