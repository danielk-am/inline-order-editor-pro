import { InspectorControls, useBlockProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import {
	PanelBody,
	TextareaControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { __ } from '@wordpress/i18n';
import type { SalesDeskBlockConfig } from './types';

export type SalesDeskBlockAttributes = SalesDeskBlockConfig &
	Record< string, unknown >;

/**
 * Block Editor component for the staff-only Order Editor Sales Desk.
 *
 * @param props Block edit props.
 */
export default function Edit( {
	attributes,
	setAttributes,
}: BlockEditProps< SalesDeskBlockAttributes > ) {
	const {
		heading,
		whatsappTemplate,
		defaultCountryCode,
		showDiscounts,
		showTerms,
		showDelivery,
	} = attributes;

	const blockProps = useBlockProps( {
		className: 'alkamy-desk-editor-preview',
	} );

	const displayHeading =
		( heading ?? '' ).trim() ||
		__( 'Quick Order & Quote Desk', 'inline-order-editor-pro' );
	const trimmedCountryCode = ( defaultCountryCode ?? '' )
		.trim()
		.replace( /^\++/, '' );

	return (
		<>
			<InspectorControls>
				<PanelBody
					title={ __( 'Sales Desk settings', 'inline-order-editor-pro' ) }
					initialOpen
				>
					<TextControl
						label={ __( 'Heading', 'inline-order-editor-pro' ) }
						value={ heading }
						onChange={ ( value ) =>
							setAttributes( { heading: value } )
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<TextControl
						label={ __(
							'Default country calling code',
							'inline-order-editor-pro'
						) }
						value={ defaultCountryCode }
						help={ __(
							'Digits without "+" (for example 65 or 44). Leave blank to use the WooCommerce store base country.',
							'inline-order-editor-pro'
						) }
						onChange={ ( value ) =>
							setAttributes( { defaultCountryCode: value } )
						}
						__next40pxDefaultSize
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={ __( 'Show discounts', 'inline-order-editor-pro' ) }
						checked={ showDiscounts }
						onChange={ ( value ) =>
							setAttributes( { showDiscounts: value } )
						}
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={ __( 'Show delivery', 'inline-order-editor-pro' ) }
						checked={ showDelivery }
						onChange={ ( value ) =>
							setAttributes( { showDelivery: value } )
						}
						__nextHasNoMarginBottom
					/>
					<ToggleControl
						label={ __( 'Show terms', 'inline-order-editor-pro' ) }
						checked={ showTerms }
						onChange={ ( value ) =>
							setAttributes( { showTerms: value } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
				<PanelBody
					title={ __( 'WhatsApp message', 'inline-order-editor-pro' ) }
					initialOpen
				>
					<TextareaControl
						label={ __( 'Message template', 'inline-order-editor-pro' ) }
						value={ whatsappTemplate }
						rows={ 5 }
						help={ __(
							'Supported tokens: {customer_name}, {order_number}, {items}, {total}, {pay_url}',
							'inline-order-editor-pro'
						) }
						onChange={ ( value ) =>
							setAttributes( { whatsappTemplate: value } )
						}
						__nextHasNoMarginBottom
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				<div className="alkamy-desk-editor-preview__header">
					<div className="alkamy-desk-editor-preview__title-group">
						<h3 className="alkamy-desk-editor-preview__heading">
							{ displayHeading }
						</h3>
						<span className="alkamy-desk-editor-preview__subtitle">
							{ __(
								'Order Editor Sales Desk',
								'inline-order-editor-pro'
							) }
						</span>
					</div>
					<span className="alkamy-desk-editor-preview__badge">
						{ __(
							'Staff only · Requires edit_shop_orders',
							'inline-order-editor-pro'
						) }
					</span>
				</div>

				<div className="alkamy-desk-editor-preview__grid">
					<section className="alkamy-desk-editor-preview__card">
						<div className="alkamy-desk-editor-preview__card-head">
							<span className="alkamy-desk-editor-preview__card-title">
								{ __( 'Customer', 'inline-order-editor-pro' ) }
							</span>
							{ trimmedCountryCode && (
								<span className="alkamy-desk-editor-preview__pill">
									{ `+${ trimmedCountryCode }` }
								</span>
							) }
						</div>
						<div className="alkamy-desk-editor-preview__wireframe-row" />
						<div className="alkamy-desk-editor-preview__wireframe-row alkamy-desk-editor-preview__wireframe-row--short" />
						{ showDelivery && (
							<div className="alkamy-desk-editor-preview__feature-tag">
								{ __(
									'Delivery address & shipping',
									'inline-order-editor-pro'
								) }
							</div>
						) }
					</section>

					<section className="alkamy-desk-editor-preview__card">
						<div className="alkamy-desk-editor-preview__card-head">
							<span className="alkamy-desk-editor-preview__card-title">
								{ __( 'Inline Items', 'inline-order-editor-pro' ) }
							</span>
							{ showDiscounts && (
								<span className="alkamy-desk-editor-preview__pill">
									{ __( 'Discounts', 'inline-order-editor-pro' ) }
								</span>
							) }
						</div>
						<div className="alkamy-desk-editor-preview__wireframe-row" />
						<div className="alkamy-desk-editor-preview__wireframe-row" />
						<div className="alkamy-desk-editor-preview__wireframe-row alkamy-desk-editor-preview__wireframe-row--short" />
					</section>

					<section className="alkamy-desk-editor-preview__card">
						<div className="alkamy-desk-editor-preview__card-head">
							<span className="alkamy-desk-editor-preview__card-title">
								{ __(
									'Summary & WhatsApp Pay Link',
									'inline-order-editor-pro'
								) }
							</span>
						</div>
						<div className="alkamy-desk-editor-preview__wireframe-row" />
						{ showTerms && (
							<div className="alkamy-desk-editor-preview__feature-tag">
								{ __(
									'Order terms & conditions',
									'inline-order-editor-pro'
								) }
							</div>
						) }
						<div className="alkamy-desk-editor-preview__actions-wireframe">
							<span className="alkamy-desk-editor-preview__btn-wireframe alkamy-desk-editor-preview__btn-wireframe--primary">
								{ __( 'WhatsApp', 'inline-order-editor-pro' ) }
							</span>
							<span className="alkamy-desk-editor-preview__btn-wireframe">
								{ __( 'Copy Pay Link', 'inline-order-editor-pro' ) }
							</span>
						</div>
					</section>
				</div>
			</div>
		</>
	);
}
