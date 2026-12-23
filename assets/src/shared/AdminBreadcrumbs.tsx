import { __ } from '@wordpress/i18n';

export interface AdminBreadcrumbItem {
	label: string;
	href?: string;
}

export interface AdminBreadcrumbsProps {
	items: ReadonlyArray< AdminBreadcrumbItem >;
}

/**
 * Server-routed breadcrumb header ending in the single Page `<h1>`.
 * Avoids `@wordpress/admin-ui` `<Breadcrumbs>` which requires `@wordpress/route`.
 */
export function AdminBreadcrumbs( { items }: AdminBreadcrumbsProps ) {
	if ( items.length === 0 ) {
		return null;
	}

	return (
		<nav
			className="alkamy-admin-breadcrumbs"
			aria-label={ __( 'Breadcrumbs', 'inline-order-editor-pro' ) }
		>
			<ol className="alkamy-admin-breadcrumbs__list">
				{ items.map( ( item, index ) => {
					const isLast = index === items.length - 1;
					return (
						<li
							key={ `${ item.label }-${ index }` }
							className="alkamy-admin-breadcrumbs__item"
						>
							{ isLast ? (
								<h1 className="alkamy-admin-breadcrumbs__current">
									{ item.label }
								</h1>
							) : (
								<>
									{ item.href ? (
										<a
											className="alkamy-admin-breadcrumbs__link"
											href={ item.href }
										>
											{ item.label }
										</a>
									) : (
										<span className="alkamy-admin-breadcrumbs__text">
											{ item.label }
										</span>
									) }
									<span
										className="alkamy-admin-breadcrumbs__separator"
										aria-hidden="true"
									>
										›
									</span>
								</>
							) }
						</li>
					);
				} ) }
			</ol>
		</nav>
	);
}
