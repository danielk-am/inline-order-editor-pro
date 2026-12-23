import { useCallback, useMemo, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import {
	Button,
	CheckboxControl,
	CustomSelectControl,
	TextareaControl,
	TextControl,
} from '@wordpress/components';
import {
	arrowDown,
	arrowUp,
	chevronDown,
	chevronUp,
	closeSmall,
} from '@wordpress/icons';
import { Dashicon } from '../shared/Dashicon';
import {
	applyPresetToSections,
	DOCUMENT_TYPES,
	MAX_SECTIONS,
	normaliseDocumentList,
	reorderArrayItem,
} from './documentsHelpers';
import type { DocumentSectionRow } from './types';

export interface DocumentSectionsEditorProps {
	sections: DocumentSectionRow[];
	presets: DocumentSectionRow[];
	presetsUrl: string;
	disabled?: boolean;
	onChange: ( next: DocumentSectionRow[] ) => void;
}

interface PresetOption {
	key: string;
	name: string;
	presetIndex?: number;
	target?: 'append' | 'order_terms';
}

const DOCUMENT_OPTIONS: ReadonlyArray< { id: string; label: string; short: string } > = [
	{
		id: 'invoice',
		label: __( 'Invoice', 'inline-order-editor-pro' ),
		short: __( 'Invoice', 'inline-order-editor-pro' ),
	},
	{
		id: 'quotation',
		label: __( 'Quotation', 'inline-order-editor-pro' ),
		short: __( 'Quotation', 'inline-order-editor-pro' ),
	},
	{
		id: 'packing_slip',
		label: __( 'Packing slip', 'inline-order-editor-pro' ),
		short: __( 'Packing slip', 'inline-order-editor-pro' ),
	},
	{
		id: 'delivery_order',
		label: __( 'Delivery order', 'inline-order-editor-pro' ),
		short: __( 'Delivery order', 'inline-order-editor-pro' ),
	},
	{
		id: 'credit_note',
		label: __( 'Credit note', 'inline-order-editor-pro' ),
		short: __( 'Credit note', 'inline-order-editor-pro' ),
	},
];

const SHORT_LABELS: Record< string, string > = Object.fromEntries(
	DOCUMENT_OPTIONS.map( ( doc ) => [ doc.id, doc.short ] )
);

function getSectionTitle( section: DocumentSectionRow ): string {
	const trimmed = section.heading.trim();
	if ( trimmed ) {
		return trimmed;
	}
	return section.kind === 'order_terms'
		? __( 'Order terms', 'inline-order-editor-pro' )
		: __( 'Untitled section', 'inline-order-editor-pro' );
}

function getVisibilityPills( documents: string[] ): string[] {
	const normalised = normaliseDocumentList( documents );
	if ( normalised.length === 0 ) {
		return [ __( 'Hidden', 'inline-order-editor-pro' ) ];
	}
	if ( normalised.length === DOCUMENT_TYPES.length ) {
		return [ __( 'All documents', 'inline-order-editor-pro' ) ];
	}
	return normalised.map( ( id ) => SHORT_LABELS[ id ] ?? id );
}

function remapExpandedOnMove(
	expanded: Set< number >,
	count: number,
	fromIndex: number,
	toIndex: number
): Set< number > {
	const flags = Array.from( { length: count }, ( _, index ) =>
		expanded.has( index )
	);
	const reordered = reorderArrayItem( flags, fromIndex, toIndex );
	const next = new Set< number >();
	reordered.forEach( ( isOpen, index ) => {
		if ( isOpen ) {
			next.add( index );
		}
	} );
	return next;
}

export function DocumentSectionsEditor( {
	sections,
	presets,
	presetsUrl,
	disabled = false,
	onChange,
}: DocumentSectionsEditorProps ) {
	const [ expanded, setExpanded ] = useState< Set< number > >(
		() => new Set( [ 0 ] )
	);
	const [ statusMessage, setStatusMessage ] = useState( '' );

	const presetOptions = useMemo< PresetOption[] >( () => {
		const options: PresetOption[] = [
			{
				key: '',
				name: __( 'Choose a preset…', 'inline-order-editor-pro' ),
			},
		];
		presets.forEach( ( preset, index ) => {
			const label =
				preset.heading.trim() ||
				sprintf(
					/* translators: %d: Preset index number */
					__( 'Preset #%d', 'inline-order-editor-pro' ),
					index + 1
				);
			options.push( {
				key: `append:${ index }`,
				name: sprintf(
					/* translators: %s: Saved preset heading */
					__( 'Add section: %s', 'inline-order-editor-pro' ),
					label
				),
				presetIndex: index,
				target: 'append',
			} );
			options.push( {
				key: `terms:${ index }`,
				name: sprintf(
					/* translators: %s: Saved preset heading */
					__( 'Replace Order terms: %s', 'inline-order-editor-pro' ),
					label
				),
				presetIndex: index,
				target: 'order_terms',
			} );
		} );
		return options;
	}, [ presets ] );

	const toggleExpanded = useCallback( ( index: number ) => {
		setExpanded( ( prev ) => {
			const next = new Set( prev );
			if ( next.has( index ) ) {
				next.delete( index );
			} else {
				next.add( index );
			}
			return next;
		} );
	}, [] );

	const handleAddSection = useCallback( () => {
		if ( disabled || sections.length >= MAX_SECTIONS ) {
			return;
		}
		const newIndex = sections.length;
		onChange( [
			...sections,
			{
				kind: 'text',
				position: 'footer',
				heading: '',
				body: '',
				documents: [ ...DOCUMENT_TYPES ],
			},
		] );
		setExpanded( ( prev ) => new Set( prev ).add( newIndex ) );
		setStatusMessage(
			__( 'Added new document section.', 'inline-order-editor-pro' )
		);
	}, [ disabled, onChange, sections ] );

	const handleInsertPreset = useCallback(
		( selectedItem: PresetOption | null | undefined ) => {
			if (
				disabled ||
				! selectedItem ||
				selectedItem.presetIndex === undefined ||
				! selectedItem.target
			) {
				return;
			}
			const preset = presets[ selectedItem.presetIndex ];
			if ( ! preset ) {
				return;
			}
			const next = applyPresetToSections(
				sections,
				preset,
				selectedItem.target,
				__( 'Order terms', 'inline-order-editor-pro' )
			);
			onChange( next );

			if ( selectedItem.target === 'append' ) {
				if ( next.length > sections.length ) {
					setExpanded( ( prev ) => new Set( prev ).add( next.length - 1 ) );
					setStatusMessage(
						sprintf(
							/* translators: %s: Saved preset heading */
							__( 'Added section from preset "%s".', 'inline-order-editor-pro' ),
							preset.heading.trim() || __( 'Preset', 'inline-order-editor-pro' )
						)
					);
				} else {
					setStatusMessage(
						__(
							'Maximum 31 sections reached. Remove a section before adding another.',
							'inline-order-editor-pro'
						)
					);
				}
			} else {
				const termsIndex = next.findIndex(
					( row ) => row.kind === 'order_terms'
				);
				if ( termsIndex >= 0 ) {
					setExpanded( ( prev ) => new Set( prev ).add( termsIndex ) );
				}
				setStatusMessage(
					__(
						'Applied preset to Order terms. Save documents to persist.',
						'inline-order-editor-pro'
					)
				);
			}
		},
		[ disabled, onChange, presets, sections ]
	);

	const handleUpdate = useCallback(
		< K extends keyof DocumentSectionRow >(
			index: number,
			key: K,
			value: DocumentSectionRow[ K ]
		) => {
			onChange(
				sections.map( ( row, rowIndex ) =>
					rowIndex === index ? { ...row, [ key ]: value } : row
				)
			);
		},
		[ onChange, sections ]
	);

	const handleToggleDoc = useCallback(
		( index: number, docId: string, checked: boolean ) => {
			const row = sections[ index ];
			if ( ! row ) {
				return;
			}
			const nextSet = new Set( row.documents );
			if ( checked ) {
				nextSet.add( docId );
			} else {
				nextSet.delete( docId );
			}
			handleUpdate(
				index,
				'documents',
				DOCUMENT_TYPES.filter( ( id ) => nextSet.has( id ) )
			);
		},
		[ handleUpdate, sections ]
	);

	const handleMove = useCallback(
		( fromIndex: number, toIndex: number ) => {
			if (
				disabled ||
				toIndex < 0 ||
				toIndex >= sections.length ||
				fromIndex === toIndex
			) {
				return;
			}
			const next = reorderArrayItem( sections, fromIndex, toIndex );
			onChange( next );
			setExpanded( ( prev ) =>
				remapExpandedOnMove( prev, sections.length, fromIndex, toIndex )
			);
			setStatusMessage(
				sprintf(
					/* translators: 1: Section title, 2: New position number, 3: Total number of sections */
					__( 'Moved %1$s to position %2$d of %3$d.', 'inline-order-editor-pro' ),
					getSectionTitle( sections[ fromIndex ] ),
					toIndex + 1,
					next.length
				)
			);
		},
		[ disabled, onChange, sections ]
	);

	const handleRemove = useCallback(
		( index: number ) => {
			const row = sections[ index ];
			if ( disabled || ! row || row.kind === 'order_terms' ) {
				return;
			}
			onChange( sections.filter( ( _, rowIndex ) => rowIndex !== index ) );
			setExpanded( ( prev ) => {
				const next = new Set< number >();
				prev.forEach( ( openIndex ) => {
					if ( openIndex < index ) {
						next.add( openIndex );
					} else if ( openIndex > index ) {
						next.add( openIndex - 1 );
					}
				} );
				return next;
			} );
			setStatusMessage(
				sprintf(
					/* translators: %s: Removed section title */
					__( 'Removed %s.', 'inline-order-editor-pro' ),
					getSectionTitle( row )
				)
			);
		},
		[ disabled, onChange, sections ]
	);

	const atLimit = sections.length >= MAX_SECTIONS;

	return (
		<section className="alkamy-inv-section alkamy-doc-sections">
			<div className="alkamy-doc-section-header">
				<div>
					<h2>{ __( 'Document sections', 'inline-order-editor-pro' ) }</h2>
					<p className="alkamy-inv-help">
						{ __(
							'Add Markdown notes, payment instructions, or warranty terms and choose which documents display each block.',
							'inline-order-editor-pro'
						) }
					</p>
				</div>
				<Button
					variant="secondary"
					size="compact"
					icon={ <Dashicon name="plus-alt2" /> }
					disabled={ disabled || atLimit }
					onClick={ handleAddSection }
				>
					{ __( 'Add section', 'inline-order-editor-pro' ) }
				</Button>
			</div>

			<div className="alkamy-doc-preset-bar">
				<div className="alkamy-doc-preset-bar__select">
					<CustomSelectControl
						__next40pxDefaultSize
						label={ __( 'Insert preset', 'inline-order-editor-pro' ) }
						options={ presetOptions }
						value={ presetOptions[ 0 ] }
						onChange={ ( { selectedItem } ) => {
							if ( selectedItem && selectedItem.key ) {
								handleInsertPreset( selectedItem as PresetOption );
							}
						} }
					/>
				</div>
				{ presetsUrl && (
					<a
						className="alkamy-doc-preset-bar__link"
						href={ presetsUrl }
						target="_blank"
						rel="noopener noreferrer"
					>
						<span>{ __( 'Edit presets', 'inline-order-editor-pro' ) }</span>
						<span aria-hidden="true">↗</span>
						<span className="screen-reader-text">
							{ __( '(opens in a new tab)', 'inline-order-editor-pro' ) }
						</span>
					</a>
				) }
			</div>

			{ presets.length === 0 && (
				<p className="alkamy-inv-help">
					{ __(
						'No saved presets yet. Create reusable clauses on the Presets tab.',
						'inline-order-editor-pro'
					) }
				</p>
			) }

			<p className="screen-reader-text" role="status" aria-live="polite">
				{ statusMessage }
			</p>

			<div className="alkamy-doc-section-list">
				{ sections.map( ( section, index ) => {
					const isOpen = expanded.has( index );
					const isTerms = section.kind === 'order_terms';
					const title = getSectionTitle( section );
					const pills = getVisibilityPills( section.documents );

					return (
						<div key={ index } className="alkamy-doc-section">
							<div className="alkamy-doc-section__bar">
								<button
									type="button"
									className="alkamy-doc-section__toggle"
									aria-expanded={ isOpen }
									onClick={ () => toggleExpanded( index ) }
								>
									<span className="alkamy-doc-section__title">{ title }</span>
									{ isTerms && (
										<span className="alkamy-inv-badge alkamy-inv-badge--neutral">
											{ __( 'Order terms · locked', 'inline-order-editor-pro' ) }
										</span>
									) }
								</button>

								<div className="alkamy-doc-section__pills">
									{ pills.map( ( pill ) => (
										<span
											key={ pill }
											className="alkamy-inv-badge alkamy-inv-badge--neutral"
										>
											{ pill }
										</span>
									) ) }
								</div>

								<div className="alkamy-doc-row-actions">
									<Button
										size="compact"
										icon={ arrowUp }
										label={ sprintf(
											/* translators: %s: Section title */
											__( 'Move %s up', 'inline-order-editor-pro' ),
											title
										) }
										disabled={ disabled || index === 0 }
										onClick={ () => handleMove( index, index - 1 ) }
									/>
									<Button
										size="compact"
										icon={ arrowDown }
										label={ sprintf(
											/* translators: %s: Section title */
											__( 'Move %s down', 'inline-order-editor-pro' ),
											title
										) }
										disabled={ disabled || index === sections.length - 1 }
										onClick={ () => handleMove( index, index + 1 ) }
									/>
									<Button
										size="compact"
										icon={ isOpen ? chevronUp : chevronDown }
										label={
											isOpen
												? sprintf(
													/* translators: %s: Section title */
													__( 'Collapse %s', 'inline-order-editor-pro' ),
													title
												)
												: sprintf(
													/* translators: %s: Section title */
													__( 'Expand %s', 'inline-order-editor-pro' ),
													title
												)
										}
										aria-expanded={ isOpen }
										onClick={ () => toggleExpanded( index ) }
									/>
									{ ! isTerms && (
										<Button
											size="compact"
											icon={ closeSmall }
											isDestructive
											label={ sprintf(
												/* translators: %s: Section title */
												__( 'Remove %s', 'inline-order-editor-pro' ),
												title
											) }
											disabled={ disabled }
											onClick={ () => handleRemove( index ) }
										/>
									) }
								</div>
							</div>

							{ isOpen && (
								<div className="alkamy-doc-section__body">
									<TextControl
										__next40pxDefaultSize
										__nextHasNoMarginBottom
										maxLength={ 120 }
										label={ __( 'Heading', 'inline-order-editor-pro' ) }
										placeholder={
											isTerms
												? __( 'Order terms', 'inline-order-editor-pro' )
												: __(
													'Additional information',
													'inline-order-editor-pro'
												)
										}
										value={ section.heading }
										disabled={ disabled }
										onChange={ ( value ) =>
											handleUpdate( index, 'heading', value )
										}
									/>

									<TextareaControl
										__nextHasNoMarginBottom
										maxLength={ 10000 }
										rows={ 5 }
										label={ __( 'Content', 'inline-order-editor-pro' ) }
										value={ section.body }
										disabled={ disabled }
										onChange={ ( value ) =>
											handleUpdate( index, 'body', value )
										}
										help={
											isTerms
												? __(
													'Markdown supported. Clear content to omit terms. Saved terms also sync to WooCommerce emails and the customer order page.',
													'inline-order-editor-pro'
												)
												: __(
													'Markdown: **bold**, *italic*, headings, lists and [links](https://example.com). Leave content blank to omit this section.',
													'inline-order-editor-pro'
												)
										}
									/>

									<fieldset className="alkamy-inv-fieldset">
										<legend className="alkamy-inv-field-label">
											{ __( 'Show on documents', 'inline-order-editor-pro' ) }
										</legend>
										<div className="alkamy-doc-visibility-grid">
											{ DOCUMENT_OPTIONS.map( ( doc ) => (
												<CheckboxControl
													key={ doc.id }
													__nextHasNoMarginBottom
													label={ doc.label }
													checked={ section.documents.includes( doc.id ) }
													disabled={ disabled }
													onChange={ ( checked ) =>
														handleToggleDoc( index, doc.id, checked )
													}
												/>
											) ) }
										</div>
									</fieldset>
								</div>
							) }
						</div>
					);
				} ) }
			</div>
		</section>
	);
}
