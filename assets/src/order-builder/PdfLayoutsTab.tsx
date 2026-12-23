import { useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { DataViews, filterSortAndPaginate } from '@wordpress/dataviews';
import type { Action, Field, View } from '@wordpress/dataviews';
import { Button } from '@wordpress/components';
import {
	formatAssignedSummary,
	formatLayoutStatusLabel,
} from './orderBuilderHelpers';
import type { PdfLayoutItem } from './types';

export interface PdfLayoutsTabProps {
	layouts: PdfLayoutItem[];
	newLayoutUrl: string;
	invoicingSettingsUrl: string;
}

function formatModifiedDate( raw: string ): string {
	if ( ! raw ) {
		return '—';
	}
	const parsed = new Date( raw.replace( ' ', 'T' ) );
	if ( Number.isNaN( parsed.getTime() ) ) {
		return raw;
	}
	try {
		return new Intl.DateTimeFormat( undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
		} ).format( parsed );
	} catch {
		return raw;
	}
}

export function PdfLayoutsTab( {
	layouts,
	newLayoutUrl,
	invoicingSettingsUrl,
}: PdfLayoutsTabProps ) {
	const [ view, setView ] = useState< View >( {
		type: 'table',
		page: 1,
		perPage: 20,
		search: '',
		filters: [],
		sort: {
			field: 'modified',
			direction: 'desc',
		},
		titleField: 'title',
		fields: [ 'assignedTo', 'status', 'modified' ],
		layout: {},
	} );

	const fields = useMemo< Field< PdfLayoutItem >[] >(
		() => [
			{
				id: 'title',
				label: __( 'Layout', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				enableSorting: true,
				getValue: ( { item } ) => item.title,
				render: ( { item } ) =>
					item.editUrl ? (
						<a className="alkamy-ob-order-link" href={ item.editUrl }>
							{ item.title }
						</a>
					) : (
						<span>{ item.title }</span>
					),
			},
			{
				id: 'assignedTo',
				label: __( 'Assigned to', 'inline-order-editor-pro' ),
				enableGlobalSearch: true,
				enableSorting: false,
				getValue: ( { item } ) => formatAssignedSummary( item.assignedTo ),
				render: ( { item } ) =>
					item.assignedTo.length > 0 ? (
						<div className="alkamy-inv-badges">
							{ item.assignedTo.map( ( docLabel ) => (
								<span
									key={ docLabel }
									className="alkamy-inv-badge alkamy-inv-badge--enabled"
								>
									{ docLabel }
								</span>
							) ) }
						</div>
					) : (
						<span className="alkamy-inv-help">
							{ __( 'Unassigned', 'inline-order-editor-pro' ) }
						</span>
					),
			},
			{
				id: 'status',
				label: __( 'Status', 'inline-order-editor-pro' ),
				enableSorting: true,
				elements: [
					{
						value: 'publish',
						label: __( 'Published', 'inline-order-editor-pro' ),
					},
					{
						value: 'draft',
						label: __( 'Draft', 'inline-order-editor-pro' ),
					},
					{
						value: 'pending',
						label: __( 'Pending review', 'inline-order-editor-pro' ),
					},
				],
				getValue: ( { item } ) => item.status,
				render: ( { item } ) => (
					<span
						className={ `alkamy-inv-badge alkamy-inv-badge--${
							item.status === 'publish' ? 'enabled' : 'neutral'
						}` }
					>
						{ formatLayoutStatusLabel( item.status ) }
					</span>
				),
			},
			{
				id: 'modified',
				label: __( 'Updated', 'inline-order-editor-pro' ),
				enableSorting: true,
				getValue: ( { item } ) => item.modified,
				render: ( { item } ) => (
					<span className="alkamy-ob-tabular">
						{ formatModifiedDate( item.modified ) }
					</span>
				),
			},
		],
		[]
	);

	const actions = useMemo< Action< PdfLayoutItem >[] >( () => {
		const list: Action< PdfLayoutItem >[] = [
			{
				id: 'edit-layout',
				label: __( 'Edit layout', 'inline-order-editor-pro' ),
				isPrimary: true,
				isEligible: ( item ) => Boolean( item.editUrl ),
				callback: ( items ) => {
					const target = items[ 0 ];
					if ( target?.editUrl ) {
						window.location.assign( target.editUrl );
					}
				},
			},
			{
				id: 'preview-sample',
				label: __( 'Preview sample', 'inline-order-editor-pro' ),
				isEligible: ( item ) => Boolean( item.sampleUrl ),
				callback: ( items ) => {
					const target = items[ 0 ];
					if ( target?.sampleUrl ) {
						window.open( target.sampleUrl, '_blank', 'noopener,noreferrer' );
					}
				},
			},
		];

		if ( invoicingSettingsUrl ) {
			list.push( {
				id: 'assign-in-invoicing',
				label: __( 'Assign in Invoicing', 'inline-order-editor-pro' ),
				callback: () => {
					window.location.assign( invoicingSettingsUrl );
				},
			} );
		}

		return list;
	}, [ invoicingSettingsUrl ] );

	const { data, paginationInfo } = useMemo(
		() => filterSortAndPaginate( layouts, view, fields ),
		[ fields, layouts, view ]
	);

	if ( layouts.length === 0 ) {
		return (
			<div className="alkamy-inv-settings">
				<section className="alkamy-inv-section alkamy-inv-measure">
					<h2>{ __( 'No custom PDF layouts yet', 'inline-order-editor-pro' ) }</h2>
					<p>
						{ __(
							'Documents currently use the built-in Folio house layout. Create a block-based PDF layout to customise headers, columns, logos, and signatures.',
							'inline-order-editor-pro'
						) }
					</p>
					<div className="alkamy-ob-toolbar">
						{ newLayoutUrl && (
							<Button
								size="compact"
								variant="primary"
								href={ newLayoutUrl }
							>
								{ __( 'New PDF Layout', 'inline-order-editor-pro' ) }
							</Button>
						) }
						{ invoicingSettingsUrl && (
							<Button
								size="compact"
								variant="secondary"
								href={ invoicingSettingsUrl }
							>
								{ __( 'Documents & Layouts settings', 'inline-order-editor-pro' ) }
							</Button>
						) }
					</div>
				</section>
			</div>
		);
	}

	return (
		<div className="alkamy-inv-overview alkamy-ob-list">
			<DataViews< PdfLayoutItem >
				data={ data }
				fields={ fields }
				view={ view }
				onChangeView={ setView }
				actions={ actions }
				paginationInfo={ paginationInfo }
				getItemId={ ( item ) => String( item.id ) }
				defaultLayouts={ { table: {} } }
				config={ { perPageSizes: [ 10, 20, 50 ] } }
				empty={
					<p className="alkamy-ob-empty-message">
						{ __(
							'No PDF layouts match your current filter.',
							'inline-order-editor-pro'
						) }
					</p>
				}
			/>
		</div>
	);
}
