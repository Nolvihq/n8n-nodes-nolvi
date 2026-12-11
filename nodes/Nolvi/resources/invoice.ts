import type { INodeProperties } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { idField, showFor } from './shared';

// Read only on purpose: the node never issues, sends, deletes or transmits an invoice or a credit note.
export const invoiceDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['invoice'] } },
		default: 'getAll',
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get an invoice',
				description: 'Get an invoice or a credit note with its lines and totals',
				routing: {
					request: { method: 'GET', url: '=/invoices/{{ encodeURIComponent($parameter.invoiceId) }}' },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many invoices',
				description: 'Get invoices and credit notes',
				routing: {
					request: { method: 'GET', url: '/invoices' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
		],
	},

	idField('invoice', 'invoiceId', 'Invoice ID', ['get']),
	...returnAllAndLimit('invoice'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor('invoice', ['getAll']),
		options: [
			{
				displayName: 'Overdue Only',
				name: 'overdueOnly',
				type: 'boolean',
				default: true,
				description: 'Whether to keep only the overdue invoices',
				routing: {
					send: { type: 'query', property: 'overdueOnly', value: '={{ $value ? "true" : "false" }}' },
				},
			},
			{
				displayName: 'Project ID',
				name: 'projectId',
				type: 'string',
				default: '',
				description: 'Only the invoices of this project (UUID)',
				routing: { send: { type: 'query', property: 'projectId' } },
			},
		],
	},
];
