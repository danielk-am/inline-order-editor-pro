import type {
	CustomerSearchHit,
	OrderDeskAddress,
	OrderDeskCustomer,
	OrderDeskLineItem,
	OrderDeskState,
	OrderDeskTotals,
	ProductSearchHit,
	SalesDeskTaxClass,
	SavedTermsPreset,
} from '../../../blocks/order-editor-desk/src/types';
import type { OrderDocumentsPayload } from '../invoicing/types';

export type {
	CustomerSearchHit,
	OrderDeskAddress,
	OrderDeskCustomer,
	OrderDeskLineItem,
	OrderDeskState,
	OrderDeskTotals,
	ProductSearchHit,
	SalesDeskTaxClass,
	SavedTermsPreset,
};

export type OrderBuilderTabSlug = 'order' | 'documents';
export type OrderBuilderListTabSlug = 'orders' | 'layouts';
export type OrderBuilderScope = 'pending' | 'order_builder' | 'all';
export type OrderListSortBy = 'date' | 'total' | 'id';
export type OrderListSortOrder = 'ASC' | 'DESC';

export interface OrderBuilderTabItem {
	slug: OrderBuilderTabSlug;
	label: string;
	href: string;
}

export interface OrderBuilderListTabItem {
	slug: OrderBuilderListTabSlug;
	label: string;
	href: string;
}

export interface PdfLayoutItem {
	id: number;
	title: string;
	status: string;
	modified: string;
	editUrl: string;
	sampleUrl: string;
	assignedTo: string[];
}

export interface OrderListItem {
	id: number;
	number: string;
	status: string;
	statusLabel: string;
	customerName: string;
	email: string;
	createdVia: string;
	itemCount: number;
	total: string;
	totalRaw: number;
	currency: string;
	created: string;
	editable: boolean;
	payUrl: string;
	editUrl: string;
}

export interface OrderListResponse {
	orders: OrderListItem[];
	total: number;
	totalPages: number;
	page: number;
	perPage: number;
}

export interface OrderBuilderBootPayload {
	version: string;
	mode: 'list' | 'order';
	orderId: number;
	orderFound: boolean;
	orderNumber: string;
	activeTab: OrderBuilderTabSlug;
	tabs: OrderBuilderTabItem[];
	listTab?: OrderBuilderListTabSlug;
	listTabs?: OrderBuilderListTabItem[];
	canManageInvoicing: boolean;
	invoicingActive: boolean;
	orderBuilderUrl: string;
	invoicingSettingsUrl: string;
	newLayoutUrl?: string;
	classicLayoutsUrl?: string;
	pdfLayouts?: PdfLayoutItem[];
	classicOrdersUrl: string;
	classicOrderEditUrl: string;
	restOrderNamespace: string;
	restInvoicingNamespace: string;
	currencySymbol: string;
	currencyCode: string;
	priceDecimals: number;
	pricesIncludeTax: boolean;
	taxEnabled: boolean;
	defaultCountry: string;
	defaultCountryCode: string;
	countries: Record< string, string >;
	taxClasses: SalesDeskTaxClass[];
	savedTerms: SavedTermsPreset[];
	defaultTerms: string;
	initialOrder: OrderDeskState | null;
	initialDocuments: OrderDocumentsPayload | null;
}

export interface CustomerBillingDraft {
	firstName: string;
	lastName: string;
	company: string;
	email: string;
	phone: string;
	address1: string;
	address2: string;
	city: string;
	state: string;
	postcode: string;
	country: string;
}

export interface CustomerShippingDraft {
	firstName: string;
	lastName: string;
	company: string;
	address1: string;
	address2: string;
	city: string;
	state: string;
	postcode: string;
	country: string;
}

export interface CustomerFormSnapshot {
	customerId: number;
	linkCustomer: boolean;
	shippingSameAsBilling: boolean;
	billing: CustomerBillingDraft;
	shipping: CustomerShippingDraft;
}

declare global {
	interface Window {
		alkamyOrderBuilderBoot?: OrderBuilderBootPayload;
	}
}
