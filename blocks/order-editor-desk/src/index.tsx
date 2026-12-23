import { registerBlockType, type BlockConfiguration } from '@wordpress/blocks';
import metadata from './block.json';
import Edit, { type SalesDeskBlockAttributes } from './edit';
import './editor.scss';
import './style.scss';

registerBlockType(
	metadata as unknown as BlockConfiguration< SalesDeskBlockAttributes >,
	{
		edit: Edit,
		save: () => null,
	}
);
