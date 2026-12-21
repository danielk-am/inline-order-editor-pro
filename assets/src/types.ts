export interface InvoicingStatus {
	localPdfAvailable: boolean;
	autoDeliveryEnabled: boolean;
	autoDeliveryEmailCount: number;
	serviceConfigured: boolean;
	connectionType: string;
	paper: string;
	density: string;
	presetCount: number;
}

export interface DocumentTypeRow {
	id: string;
	label: string;
	layoutName: string;
	layoutSource: 'house' | 'custom';
	layoutEditUrl: string;
	deliveryStatus: 'auto' | 'manual' | 'on_demand';
	paper: string;
	density: string;
	sampleUrl: string;
}

export interface InvoicingBootPayload {
	version: string;
	mode: 'settings' | 'order';
	orderNumber: string;
	orderEditUrl: string;
	settingsUrl: string;
	layoutsListUrl: string;
	newLayoutUrl: string;
	ordersUrl: string;
	status: InvoicingStatus;
	documentTypes: DocumentTypeRow[];
}

declare global {
	interface Window {
		alkamyInvoicingBoot?: InvoicingBootPayload;
	}
}
