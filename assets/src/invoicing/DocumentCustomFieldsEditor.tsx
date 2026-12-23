import { useCallback, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	TextControl,
	ToggleControl,
} from '@wordpress/components';
import { arrowDown, arrowUp, closeSmall } from '@wordpress/icons';
import { Dashicon } from '../shared/Dashicon';
import { MAX_CUSTOM_FIELDS, reorderArrayItem } from './documentsHelpers';
import type { DocumentCustomField } from './types';

export interface DocumentCustomFieldsEditorProps {
	fields: DocumentCustomField[];
	disabled?: boolean;
	onChange: ( next: DocumentCustomField[] ) => void;
}

export function DocumentCustomFieldsEditor( {
	fields,
	disabled = false,
	onChange,
}: DocumentCustomFieldsEditorProps ) {
	const [ statusMessage, setStatusMessage ] = useState( '' );

	const handleAdd = useCallback( () => {
		if ( disabled || fields.length >= MAX_CUSTOM_FIELDS ) {
			return;
		}
		onChange( [
			...fields,
			{ label: '', value: '', send_to_payment_provider: false },
		] );
		setStatusMessage(
			__( 'Added custom field row.', 'inline-order-editor-pro' )
		);
	}, [ disabled, fields, onChange ] );

	const handleUpdate = useCallback(
		< K extends keyof DocumentCustomField >(
			index: number,
			key: K,
			value: DocumentCustomField[ K ]
		) => {
			onChange(
				fields.map( ( row, rowIndex ) =>
					rowIndex === index ? { ...row, [ key ]: value } : row
				)
			);
		},
		[ fields, onChange ]
	);

	const handleMove = useCallback(
		( fromIndex: number, toIndex: number ) => {
			if (
				disabled ||
				toIndex < 0 ||
				toIndex >= fields.length ||
				fromIndex === toIndex
			) {
				return;
			}
			const next = reorderArrayItem( fields, fromIndex, toIndex );
			onChange( next );
			const label =
				fields[ fromIndex ]?.label.trim() ||
				__( 'Field', 'inline-order-editor-pro' );
			setStatusMessage(
				sprintf(
					/* translators: 1: Custom field label, 2: New position number, 3: Total number of custom fields */
					__( 'Moved %1$s to position %2$d of %3$d.', 'inline-order-editor-pro' ),
					label,
					toIndex + 1,
					next.length
				)
			);
		},
		[ disabled, fields, onChange ]
	);

	const handleRemove = useCallback(
		( index: number ) => {
			if ( disabled ) {
				return;
			}
			const label =
				fields[ index ]?.label.trim() ||
				__( 'Field', 'inline-order-editor-pro' );
			onChange( fields.filter( ( _, rowIndex ) => rowIndex !== index ) );
			setStatusMessage(
				sprintf(
					/* translators: %s: Removed custom field label */
					__( 'Removed %s.', 'inline-order-editor-pro' ),
					label
				)
			);
		},
		[ disabled, fields, onChange ]
	);

	const atLimit = fields.length >= MAX_CUSTOM_FIELDS;

	return (
		<section className="alkamy-inv-section alkamy-doc-custom-fields">
			<div className="alkamy-doc-section-header">
				<div>
					<h2>
						{ __( 'Document custom fields', 'inline-order-editor-pro' ) }
					</h2>
					<p className="alkamy-inv-help">
						{ __(
							'Custom fields appear on documents (max 20). Only toggled fields are forwarded to WooPayments or Stripe payment records.',
							'inline-order-editor-pro'
						) }
					</p>
				</div>
				<Button
					variant="secondary"
					size="compact"
					icon={ <Dashicon name="plus-alt2" /> }
					disabled={ disabled || atLimit }
					onClick={ handleAdd }
				>
					{ __( 'Add custom field', 'inline-order-editor-pro' ) }
				</Button>
			</div>

			<p className="screen-reader-text" role="status" aria-live="polite">
				{ statusMessage }
			</p>

			{ fields.length === 0 ? (
				<p className="alkamy-doc-empty-hint">
					{ __(
						'No custom fields added yet. Use these for purchase order numbers, project codes, or contact references.',
						'inline-order-editor-pro'
					) }
				</p>
			) : (
				<div className="alkamy-doc-field-list">
					{ fields.map( ( field, index ) => (
						<div key={ index } className="alkamy-doc-field-row">
							<div className="alkamy-doc-field-row__inputs">
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									maxLength={ 120 }
									label={ __( 'Label', 'inline-order-editor-pro' ) }
									placeholder={ __(
										'e.g. Purchase order',
										'inline-order-editor-pro'
									) }
									value={ field.label }
									disabled={ disabled }
									onChange={ ( value ) =>
										handleUpdate( index, 'label', value )
									}
								/>
								<TextControl
									__next40pxDefaultSize
									__nextHasNoMarginBottom
									maxLength={ 1000 }
									label={ __( 'Value', 'inline-order-editor-pro' ) }
									placeholder={ __( 'Value', 'inline-order-editor-pro' ) }
									value={ field.value }
									disabled={ disabled }
									onChange={ ( value ) =>
										handleUpdate( index, 'value', value )
									}
								/>
							</div>

							<div className="alkamy-doc-field-row__meta">
								<ToggleControl
									__nextHasNoMarginBottom
									label={ __(
										'Send to payment provider',
										'inline-order-editor-pro'
									) }
									checked={ Boolean( field.send_to_payment_provider ) }
									disabled={ disabled }
									onChange={ ( checked ) =>
										handleUpdate( index, 'send_to_payment_provider', checked )
									}
								/>

								<div className="alkamy-doc-row-actions">
									<Button
										size="compact"
										icon={ arrowUp }
										label={ sprintf(
											/* translators: %d: Row number */
											__( 'Move custom field %d up', 'inline-order-editor-pro' ),
											index + 1
										) }
										disabled={ disabled || index === 0 }
										onClick={ () => handleMove( index, index - 1 ) }
									/>
									<Button
										size="compact"
										icon={ arrowDown }
										label={ sprintf(
											/* translators: %d: Row number */
											__( 'Move custom field %d down', 'inline-order-editor-pro' ),
											index + 1
										) }
										disabled={ disabled || index === fields.length - 1 }
										onClick={ () => handleMove( index, index + 1 ) }
									/>
									<Button
										size="compact"
										icon={ closeSmall }
										isDestructive
										label={ sprintf(
											/* translators: %d: Row number */
											__( 'Remove custom field %d', 'inline-order-editor-pro' ),
											index + 1
										) }
										disabled={ disabled }
										onClick={ () => handleRemove( index ) }
									/>
								</div>
							</div>
						</div>
					) ) }
				</div>
			) }
		</section>
	);
}
