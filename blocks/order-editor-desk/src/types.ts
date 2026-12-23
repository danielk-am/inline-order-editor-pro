export interface SalesDeskBlockConfig {
	heading: string;
	whatsappTemplate: string;
	defaultCountryCode: string;
	showDiscounts: boolean;
	showTerms: boolean;
	showDelivery: boolean;
}

export interface SalesDeskCurrency {
	code: string;
	symbol: string;
	decimals: number;
	decimalPoint: string;
}

export interface SalesDeskTaxClass {
	slug: string;
	label: string;
}

export interface SavedTermsPreset {
	name: string;
	text: string;
}

export interface SalesDeskBootPayload {
	restUrl: string;
	nonce: string;
	blockConfig: SalesDeskBlockConfig;
	currency: SalesDeskCurrency;
	taxEnabled: boolean;
	taxClasses: SalesDeskTaxClass[];
	defaultCountry: string;
	defaultCountryCode: string;
	countries: Record< string, string >;
	defaultTerms: string;
	savedTerms: SavedTermsPreset[];
	invoicingAvailable: boolean;
	invoicingBaseUrl: string;
	initialOrderId: number;
}

export interface OrderDeskAddress {
	firstName: string;
	lastName: string;
	company?: string;
	email?: string;
	phone?: string;
	address1: string;
	address2: string;
	city: string;
	state: string;
	postcode: string;
	country: string;
}

export interface OrderDeskCustomer extends OrderDeskAddress {
	customerId: number;
	linkCustomer: boolean;
	email: string;
	phone: string;
}

export interface OrderDeskLineItem {
	id: number;
	type: 'line_item' | 'fee' | 'shipping';
	name: string;
	quantity: string;
	price: string;
	total: string;
	formattedPrice: string;
	formattedTotal: string;
	fields: string[];
}

export interface OrderDeskTotals {
	subtotal: number;
	discountTotal: number;
	feesTotal: number;
	shippingTotal: number;
	taxTotal: number;
	total: number;
	currency: string;
	formattedSubtotal: string;
	formattedDiscountTotal: string;
	formattedFeesTotal: string;
	formattedShippingTotal: string;
	formattedTaxTotal: string;
	formattedTotal: string;
}

export interface OrderDeskState {
	id: number;
	number: string;
	status: string;
	payable: boolean;
	editable: boolean;
	canDiscard?: boolean;
	lockedReason: string;
	createdVia: string;
	hash: string;
	customer: OrderDeskCustomer;
	shipping: OrderDeskAddress;
	shippingSameAsBilling: boolean;
	items: OrderDeskLineItem[];
	totals: OrderDeskTotals;
	terms: string;
	payUrl: string;
	adminEditUrl: string;
	invoicingUrl: string;
}

export interface RecentOrderSummary {
	id: number;
	number: string;
	status: string;
	customerName: string;
	total: string;
	created: string;
}

export interface ProductSearchHit {
	id: number;
	name: string;
	sku: string;
	price: string;
	amount: number;
	stock: string;
}

export interface CustomerSearchHit {
	id: number;
	name: string;
	email: string;
	phone: string;
	billing: OrderDeskAddress & {
		email: string;
		phone: string;
	};
	shipping?: OrderDeskAddress;
}
