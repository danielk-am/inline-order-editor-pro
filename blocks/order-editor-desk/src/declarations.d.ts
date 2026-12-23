declare module '@wordpress/block-editor' {
	import type { ComponentType, HTMLAttributes, ReactNode } from 'react';

	export function useBlockProps(
		props?: Record< string, unknown >
	): HTMLAttributes< HTMLDivElement > & Record< string, unknown >;

	export namespace useBlockProps {
		export function save(
			props?: Record< string, unknown >
		): HTMLAttributes< HTMLDivElement > & Record< string, unknown >;
	}

	export interface InspectorControlsProps {
		group?: 'default' | 'advanced' | 'styles' | 'color' | 'typography' | 'dimensions' | 'border' | 'list' | 'settings';
		children?: ReactNode;
	}

	export const InspectorControls: ComponentType< InspectorControlsProps >;
}
