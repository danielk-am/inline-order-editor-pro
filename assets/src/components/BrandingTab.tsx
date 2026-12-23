import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import apiFetch from '@wordpress/api-fetch';
import {
	Button,
	CustomSelectControl,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import type {
	BrandingState,
	BrandSettings,
	IdentitySettings,
	InvoicingTabShellProps,
} from '../types';
import { isBrandingDirty } from '../utils/invoicingHelpers';

type BrandingTabProps = Pick<
	InvoicingTabShellProps,
	'boot' | 'onNotice' | 'onClearNotices' | 'onDirtyChange' | 'onRegisterSave' | 'onStatusChange'
>;

interface SelectOption< T extends string = string > {
	key: T;
	name: string;
}

const VALID_PAPERS: ReadonlyArray< BrandSettings[ 'paper' ] > = [ 'a4', 'letter' ];
const VALID_DENSITIES: ReadonlyArray< BrandSettings[ 'density' ] > = [
	'standard',
	'compact',
];
const VALID_FOOTER_TYPES: ReadonlyArray< BrandSettings[ 'footer_type' ] > = [
	'signature',
	'text',
	'company',
	'none',
];
const ALLOWED_LOGO_MIMES = [ 'image/png', 'image/jpeg' ];

function normaliseBrandingState( input?: BrandingState ): BrandingState {
	const rawIdentity = input?.identity;
	const rawBrand = input?.brand;

	const paper: BrandSettings[ 'paper' ] =
		rawBrand?.paper && VALID_PAPERS.includes( rawBrand.paper )
			? rawBrand.paper
			: 'a4';
	const density: BrandSettings[ 'density' ] =
		rawBrand?.density && VALID_DENSITIES.includes( rawBrand.density )
			? rawBrand.density
			: 'standard';
	const footerType: BrandSettings[ 'footer_type' ] =
		rawBrand?.footer_type && VALID_FOOTER_TYPES.includes( rawBrand.footer_type )
			? rawBrand.footer_type
			: 'signature';
	const rawWidth = Number( rawBrand?.logo_width ?? 100 );
	const logoWidth = Number.isFinite( rawWidth ) && rawWidth > 0 ? rawWidth : 100;
	const rawLogoId = Number( rawBrand?.logo_id ?? 0 );
	const logoId =
		Number.isInteger( rawLogoId ) && rawLogoId > 0 ? rawLogoId : 0;

	return {
		identity: {
			name: rawIdentity?.name ?? '',
			address: rawIdentity?.address ?? '',
			uen: rawIdentity?.uen ?? '',
			gst: rawIdentity?.gst ?? '',
			peppolId: rawIdentity?.peppolId ?? '',
		},
		brand: {
			logo_id: logoId,
			logo_width: logoWidth,
			paper,
			phone: rawBrand?.phone ?? '',
			email: rawBrand?.email ?? '',
			website: rawBrand?.website ?? '',
			prepared_by: rawBrand?.prepared_by ?? '',
			footer: rawBrand?.footer ?? '',
			density,
			footer_type: footerType,
		},
		logoUrl: input?.logoUrl ?? '',
		logoTitle: input?.logoTitle ?? '',
	};
}

function buildPreviewUrl(
	sampleBaseUrl: string,
	previewType: string,
	version: number
): string {
	if ( ! sampleBaseUrl ) {
		return '';
	}
	try {
		const base =
			typeof window !== 'undefined' ? window.location.href : 'http://localhost/';
		const url = new URL( sampleBaseUrl, base );
		url.searchParams.set( 'type', previewType );
		url.searchParams.set( '_v', String( version ) );
		return url.toString();
	} catch {
		const separator = sampleBaseUrl.includes( '?' ) ? '&' : '?';
		return `${ sampleBaseUrl }${ separator }type=${ encodeURIComponent(
			previewType
		) }&_v=${ encodeURIComponent( String( version ) ) }`;
	}
}

function extractErrorMessage( error: unknown ): string {
	if (
		error &&
		typeof error === 'object' &&
		'message' in error &&
		typeof ( error as { message?: unknown } ).message === 'string'
	) {
		const message = ( error as { message: string } ).message.trim();
		if ( message ) {
			return message;
		}
	}
	return __(
		'Unable to save branding settings. Please try again.',
		'inline-order-editor-pro'
	);
}

function formatPaperLabel( paper: BrandSettings[ 'paper' ] ): string {
	return paper === 'letter'
		? __( 'US Letter', 'inline-order-editor-pro' )
		: __( 'A4', 'inline-order-editor-pro' );
}

function formatDensityLabel( density: BrandSettings[ 'density' ] ): string {
	return density === 'compact'
		? __( 'Compact', 'inline-order-editor-pro' )
		: __( 'Standard', 'inline-order-editor-pro' );
}

export function BrandingTab( {
	boot,
	onNotice,
	onClearNotices,
	onDirtyChange,
	onRegisterSave,
	onStatusChange,
}: BrandingTabProps ) {
	const initialState = useMemo(
		() => normaliseBrandingState( boot.branding ),
		[ boot.branding ]
	);

	const [ saved, setSaved ] = useState< BrandingState >( initialState );
	const [ draft, setDraft ] = useState< BrandingState >( initialState );
	const [ logoWidthInput, setLogoWidthInput ] = useState< string >( () =>
		String( initialState.brand.logo_width )
	);
	const [ previewType, setPreviewType ] = useState< string >( 'invoice' );
	const [ previewVersion, setPreviewVersion ] = useState< number >( 0 );

	const isSavingRef = useRef( false );

	const dirty = useMemo(
		() => isBrandingDirty( saved, draft ),
		[ saved, draft ]
	);

	useEffect( () => {
		onDirtyChange( dirty );
	}, [ dirty, onDirtyChange ] );

	useEffect( () => {
		return () => {
			onDirtyChange( false );
		};
	}, [ onDirtyChange ] );

	const updateIdentity = useCallback(
		< K extends keyof IdentitySettings >( key: K, value: IdentitySettings[ K ] ) => {
			setDraft( ( prev ) => ( {
				...prev,
				identity: {
					...prev.identity,
					[ key ]: value,
				},
			} ) );
		},
		[]
	);

	const updateBrand = useCallback(
		< K extends keyof BrandSettings >( key: K, value: BrandSettings[ K ] ) => {
			setDraft( ( prev ) => ( {
				...prev,
				brand: {
					...prev.brand,
					[ key ]: value,
				},
			} ) );
		},
		[]
	);

	const handleLogoWidthChange = useCallback( ( value: string ) => {
		setLogoWidthInput( value );
		const trimmed = value.trim();
		const parsed = /^\d+$/.test( trimmed ) ? Number.parseInt( trimmed, 10 ) : 0;
		setDraft( ( prev ) => ( {
			...prev,
			brand: {
				...prev.brand,
				logo_width: parsed,
			},
		} ) );
	}, [] );

	const handleChooseLogo = useCallback( () => {
		const media = window.wp?.media;
		if ( typeof media !== 'function' ) {
			onNotice( {
				status: 'error',
				message: __(
					'The WordPress media library is unavailable. Reload this page and try again.',
					'inline-order-editor-pro'
				),
			} );
			return;
		}

		const frame = media( {
			title: __( 'Choose document logo', 'inline-order-editor-pro' ),
			button: { text: __( 'Use as logo', 'inline-order-editor-pro' ) },
			library: { type: ALLOWED_LOGO_MIMES },
			multiple: false,
		} );

		frame.on( 'select', () => {
			const selection = frame.state().get( 'selection' ).first();
			const attachment = selection ? selection.toJSON() : null;
			if (
				! attachment ||
				! Number.isInteger( attachment.id ) ||
				attachment.id <= 0
			) {
				return;
			}
			if (
				attachment.mime &&
				! ALLOWED_LOGO_MIMES.includes( attachment.mime )
			) {
				onNotice( {
					status: 'error',
					message: __(
						'Choose a PNG or JPEG logo within the displayed limits.',
						'inline-order-editor-pro'
					),
				} );
				return;
			}
			const nextUrl = attachment.sizes?.medium?.url ?? attachment.url ?? '';
			const nextTitle = attachment.title || attachment.filename || '';
			setDraft( ( prev ) => ( {
				...prev,
				brand: {
					...prev.brand,
					logo_id: attachment.id,
				},
				logoUrl: nextUrl,
				logoTitle: nextTitle,
			} ) );
		} );

		frame.open();
	}, [ onNotice ] );

	const handleRemoveLogo = useCallback( () => {
		setDraft( ( prev ) => ( {
			...prev,
			brand: {
				...prev.brand,
				logo_id: 0,
			},
			logoUrl: '',
			logoTitle: '',
		} ) );
	}, [] );

	const handleSave = useCallback( async () => {
		if ( isSavingRef.current ) {
			return;
		}

		onClearNotices();

		const trimmedWidth = logoWidthInput.trim();
		const parsedWidth = /^\d+$/.test( trimmedWidth )
			? Number.parseInt( trimmedWidth, 10 )
			: NaN;
		if ( ! Number.isInteger( parsedWidth ) || parsedWidth < 40 || parsedWidth > 180 ) {
			onNotice( {
				status: 'error',
				message: __(
					'Enter a whole-number logo width between 40 and 180 pt.',
					'inline-order-editor-pro'
				),
			} );
			return;
		}

		isSavingRef.current = true;
		try {
			const response = await apiFetch< BrandingState >( {
				path: '/alkamy-invoicing/v1/branding',
				method: 'POST',
				data: {
					identity: draft.identity,
					brand: {
						...draft.brand,
						logo_width: parsedWidth,
					},
				},
			} );
			const next = normaliseBrandingState( response );
			setSaved( next );
			setDraft( next );
			setLogoWidthInput( String( next.brand.logo_width ) );
			setPreviewVersion( ( prev ) => prev + 1 );
			onStatusChange( {
				paper: formatPaperLabel( next.brand.paper ),
				density: formatDensityLabel( next.brand.density ),
			} );
			onNotice( {
				status: 'success',
				message: __( 'Branding settings saved.', 'inline-order-editor-pro' ),
			} );
		} catch ( error ) {
			onNotice( {
				status: 'error',
				message: extractErrorMessage( error ),
			} );
		} finally {
			isSavingRef.current = false;
		}
	}, [ draft, logoWidthInput, onClearNotices, onNotice, onStatusChange ] );

	useEffect( () => {
		onRegisterSave( handleSave );
		return () => {
			onRegisterSave( null );
		};
	}, [ handleSave, onRegisterSave ] );

	const paperOptions = useMemo< Array< SelectOption< BrandSettings[ 'paper' ] > > >(
		() => [
			{ key: 'a4', name: __( 'A4', 'inline-order-editor-pro' ) },
			{ key: 'letter', name: __( 'US Letter', 'inline-order-editor-pro' ) },
		],
		[]
	);

	const densityOptions = useMemo<
		Array< SelectOption< BrandSettings[ 'density' ] > >
	>(
		() => [
			{ key: 'standard', name: __( 'Standard', 'inline-order-editor-pro' ) },
			{ key: 'compact', name: __( 'Compact', 'inline-order-editor-pro' ) },
		],
		[]
	);

	const footerTypeOptions = useMemo<
		Array< SelectOption< BrandSettings[ 'footer_type' ] > >
	>(
		() => [
			{
				key: 'signature',
				name: __( 'Signature fields and text', 'inline-order-editor-pro' ),
			},
			{ key: 'text', name: __( 'Text only', 'inline-order-editor-pro' ) },
			{
				key: 'company',
				name: __( 'Company details and text', 'inline-order-editor-pro' ),
			},
			{ key: 'none', name: __( 'No footer', 'inline-order-editor-pro' ) },
		],
		[]
	);

	const previewTypeOptions = useMemo< SelectOption[] >(
		() => [
			{ key: 'invoice', name: __( 'Invoice', 'inline-order-editor-pro' ) },
			{ key: 'quotation', name: __( 'Quotation', 'inline-order-editor-pro' ) },
			{
				key: 'packing_slip',
				name: __( 'Packing slip', 'inline-order-editor-pro' ),
			},
			{
				key: 'delivery_order',
				name: __( 'Delivery order', 'inline-order-editor-pro' ),
			},
			{
				key: 'credit_note',
				name: __( 'Credit note', 'inline-order-editor-pro' ),
			},
		],
		[]
	);

	const previewSrc = useMemo(
		() => buildPreviewUrl( boot.sampleBaseUrl, previewType, previewVersion ),
		[ boot.sampleBaseUrl, previewType, previewVersion ]
	);

	const selectedPaper =
		paperOptions.find( ( option ) => option.key === draft.brand.paper ) ??
		paperOptions[ 0 ];
	const selectedDensity =
		densityOptions.find( ( option ) => option.key === draft.brand.density ) ??
		densityOptions[ 0 ];
	const selectedFooterType =
		footerTypeOptions.find(
			( option ) => option.key === draft.brand.footer_type
		) ?? footerTypeOptions[ 0 ];
	const selectedPreviewType =
		previewTypeOptions.find( ( option ) => option.key === previewType ) ??
		previewTypeOptions[ 0 ];

	const logoLabel = draft.logoTitle
		? draft.logoTitle
		: draft.brand.logo_id > 0
			? sprintf(
				/* translators: %d: Media attachment ID for the selected logo */
				__( 'Attachment #%d', 'inline-order-editor-pro' ),
				draft.brand.logo_id
			)
			: __( 'No logo selected', 'inline-order-editor-pro' );

	return (
		<div className="alkamy-inv-settings">
			<div className="alkamy-inv-branding-grid">
				<div className="alkamy-inv-branding-form">
					<section className="alkamy-inv-section">
						<h2>{ __( 'Company details', 'inline-order-editor-pro' ) }</h2>
						<div className="alkamy-inv-field-stack">
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Legal business name', 'inline-order-editor-pro' ) }
								value={ draft.identity.name }
								onChange={ ( value ) => updateIdentity( 'name', value ) }
							/>
							<TextareaControl
								__nextHasNoMarginBottom
								label={ __( 'Business address', 'inline-order-editor-pro' ) }
								rows={ 3 }
								value={ draft.identity.address }
								onChange={ ( value ) => updateIdentity( 'address', value ) }
							/>
							{ boot.isSingaporeStore && (
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'UEN', 'inline-order-editor-pro' ) }
									value={ draft.identity.uen }
									onChange={ ( value ) => updateIdentity( 'uen', value ) }
								/>
							) }
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __(
									'GST registration number',
									'inline-order-editor-pro'
								) }
								value={ draft.identity.gst }
								onChange={ ( value ) => updateIdentity( 'gst', value ) }
							/>
							{ boot.isSingaporeStore && (
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									label={ __( 'Peppol ID', 'inline-order-editor-pro' ) }
									value={ draft.identity.peppolId }
									onChange={ ( value ) => updateIdentity( 'peppolId', value ) }
								/>
							) }
						</div>
					</section>

					<section className="alkamy-inv-section">
						<h2>{ __( 'Logo & contact', 'inline-order-editor-pro' ) }</h2>
						<div className="alkamy-inv-field-stack">
							<div className="alkamy-inv-logo-picker">
								<span className="alkamy-inv-field-label">
									{ __( 'Logo', 'inline-order-editor-pro' ) }
								</span>
								{ draft.logoUrl && (
									<img
										className="alkamy-inv-logo-preview"
										src={ draft.logoUrl }
										alt={ __(
											'Selected document logo',
											'inline-order-editor-pro'
										) }
									/>
								) }
								<span className="alkamy-inv-logo-meta">{ logoLabel }</span>
								<div className="alkamy-inv-logo-actions">
									<Button
										size="compact"
										variant="secondary"
										onClick={ handleChooseLogo }
									>
										{ __( 'Choose logo', 'inline-order-editor-pro' ) }
									</Button>
									<Button
										size="compact"
										variant="tertiary"
										disabled={ draft.brand.logo_id === 0 && ! draft.logoUrl }
										onClick={ handleRemoveLogo }
									>
										{ __( 'Remove logo', 'inline-order-editor-pro' ) }
									</Button>
								</div>
								<p className="alkamy-inv-help">
									{ __(
										'PNG or JPEG, up to 256 KB and 2000 × 2000 pixels. Logo is embedded in document snapshots.',
										'inline-order-editor-pro'
									) }
								</p>
							</div>

							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								type="number"
								min={ 40 }
								max={ 180 }
								step={ 1 }
								label={ __(
									'Logo width (40–180 pt)',
									'inline-order-editor-pro'
								) }
								value={ logoWidthInput }
								onChange={ handleLogoWidthChange }
							/>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Business phone', 'inline-order-editor-pro' ) }
								value={ draft.brand.phone }
								onChange={ ( value ) => updateBrand( 'phone', value ) }
							/>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								type="email"
								label={ __( 'Business email', 'inline-order-editor-pro' ) }
								value={ draft.brand.email }
								onChange={ ( value ) => updateBrand( 'email', value ) }
							/>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Website', 'inline-order-editor-pro' ) }
								value={ draft.brand.website }
								onChange={ ( value ) => updateBrand( 'website', value ) }
							/>
							<TextControl
								__next40pxDefaultSize
								__nextHasNoMarginBottom
								label={ __( 'Prepared by', 'inline-order-editor-pro' ) }
								value={ draft.brand.prepared_by }
								onChange={ ( value ) => updateBrand( 'prepared_by', value ) }
							/>
						</div>
					</section>

					<section className="alkamy-inv-section">
						<h2>{ __( 'Paper, spacing & footer', 'inline-order-editor-pro' ) }</h2>
						<div className="alkamy-inv-field-stack">
							<CustomSelectControl
								__next40pxDefaultSize
								label={ __( 'Paper size', 'inline-order-editor-pro' ) }
								options={ paperOptions }
								value={ selectedPaper }
								onChange={ ( { selectedItem } ) => {
									if ( selectedItem ) {
										updateBrand( 'paper', selectedItem.key );
									}
								} }
							/>
							<CustomSelectControl
								__next40pxDefaultSize
								label={ __( 'Line spacing', 'inline-order-editor-pro' ) }
								options={ densityOptions }
								value={ selectedDensity }
								onChange={ ( { selectedItem } ) => {
									if ( selectedItem ) {
										updateBrand( 'density', selectedItem.key );
									}
								} }
							/>
							<CustomSelectControl
								__next40pxDefaultSize
								label={ __( 'Footer type', 'inline-order-editor-pro' ) }
								options={ footerTypeOptions }
								value={ selectedFooterType }
								onChange={ ( { selectedItem } ) => {
									if ( selectedItem ) {
										updateBrand( 'footer_type', selectedItem.key );
									}
								} }
							/>
							<TextareaControl
								__nextHasNoMarginBottom
								label={ __(
									'Footer text (optional)',
									'inline-order-editor-pro'
								) }
								rows={ 3 }
								value={ draft.brand.footer }
								onChange={ ( value ) => updateBrand( 'footer', value ) }
							/>
							<p className="alkamy-inv-help">
								{ __(
									'Compact spacing leaves more room for document sections. Custom layouts can override item-table spacing and footer type in their block settings.',
									'inline-order-editor-pro'
								) }
							</p>
						</div>
					</section>
				</div>

				<aside
					className="alkamy-inv-branding-preview"
					aria-label={ __( 'Document preview', 'inline-order-editor-pro' ) }
				>
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'Preview document', 'inline-order-editor-pro' ) }
						options={ previewTypeOptions }
						value={ selectedPreviewType }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem ) {
								setPreviewType( selectedItem.key );
							}
						} }
					/>
					<p className="alkamy-inv-help">
						{ __(
							'Save branding changes to refresh this preview. Preview uses sample data.',
							'inline-order-editor-pro'
						) }
					</p>
					{ previewSrc ? (
						<iframe
							sandbox=""
							title={ __(
								'Saved document design preview',
								'inline-order-editor-pro'
							) }
							src={ previewSrc }
							className="alkamy-inv-preview-frame"
						/>
					) : (
						<p className="alkamy-inv-placeholder">
							{ __(
								'Preview URL is unavailable for this store.',
								'inline-order-editor-pro'
							) }
						</p>
					) }
				</aside>
			</div>
		</div>
	);
}
