import type { OrderDocumentsPayload } from './invoicing/types';

export type InvoicingTabSlug =
	| 'documents'
	| 'branding'
	| 'delivery'
	| 'presets'
	| 'payments';

export interface InvoicingTabItem {
	slug: InvoicingTabSlug;
	label: string;
	href: string;
}

export interface LayoutOption {
	id: number;
	title: string;
	editUrl: string;
}

export interface IdentitySettings {
	name: string;
	address: string;
	uen: string;
	gst: string;
	peppolId: string;
}

export interface BrandSettings {
	logo_id: number;
	logo_width: number;
	paper: 'a4' | 'letter';
	phone: string;
	email: string;
	website: string;
	prepared_by: string;
	footer: string;
	density: 'standard' | 'compact';
	footer_type: 'text' | 'company' | 'signature' | 'none';
}

export interface BrandingState {
	identity: IdentitySettings;
	brand: BrandSettings;
	logoUrl: string;
	logoTitle: string;
}

export interface DeliverySettings {
	enabled: boolean;
	email_ids: string[];
	numbering_prefix: string;
	number_padding: number;
	emailLabels: Record< string, string >;
	wpCleverConflict: boolean;
}

export interface PresetRow {
	kind: 'text' | 'order_terms';
	position: 'before_items' | 'after_items' | 'footer';
	heading: string;
	body: string;
	documents: string[];
}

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
	layoutId?: number;
	layoutName: string;
	layoutSource: 'house' | 'custom';
	layoutEditUrl: string;
	deliveryStatus: 'auto' | 'manual' | 'on_demand';
	paper: string;
	density: string;
	sampleUrl: string;
}

export interface InvoicingNotice {
	status: 'success' | 'error' | 'warning' | 'info';
	message: string;
}

export interface InvoicingTabShellProps {
	boot: InvoicingBootPayload;
	onNotice: ( notice: InvoicingNotice ) => void;
	onClearNotices: () => void;
	onDirtyChange: ( dirty: boolean ) => void;
	onRegisterSave: ( handler: ( () => Promise< void > | void ) | null ) => void;
	onStatusChange: ( patch: Partial< InvoicingStatus > ) => void;
	onHeaderActionsChange: ( actions: import( 'react' ).ReactNode | null ) => void;
}

export interface InvoicingBootPayload {
	version: string;
	mode: 'settings' | 'order';
	orderId?: number;
	orderFound?: boolean;
	orderBuilderOrderUrl?: string;
	initialDocuments?: OrderDocumentsPayload | null;
	activeTab: InvoicingTabSlug;
	tabs: InvoicingTabItem[];
	restNamespace: string;
	isSingaporeStore: boolean;
	sampleBaseUrl: string;
	currentYear: string;
	currentMonth: string;
	orderNumber: string;
	orderEditUrl: string;
	settingsUrl: string;
	layoutsListUrl: string;
	newLayoutUrl: string;
	ordersUrl: string;
	status: InvoicingStatus;
	documentTypes: DocumentTypeRow[];
	availableLayouts?: LayoutOption[];
	branding?: BrandingState;
	delivery?: DeliverySettings;
	presets?: PresetRow[];
}

export interface WpMediaAttachment {
	id: number;
	url?: string;
	title?: string;
	filename?: string;
	mime?: string;
	sizes?: Record< string, { url: string; width?: number; height?: number } >;
}

export interface WpMediaSelection {
	first(): { toJSON(): WpMediaAttachment };
}

export interface WpMediaFrame {
	on( event: string, callback: () => void ): WpMediaFrame;
	open(): void;
	state(): { get( key: 'selection' ): WpMediaSelection };
}

export interface WpMediaFactory {
	( options?: {
		title?: string;
		button?: { text?: string };
		library?: { type?: string | string[] };
		multiple?: boolean;
	} ): WpMediaFrame;
}

declare global {
	interface Window {
		alkamyInvoicingBoot?: InvoicingBootPayload;
		wp?: {
			media?: WpMediaFactory;
		};
	}
}
