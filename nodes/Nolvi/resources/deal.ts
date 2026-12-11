import type { INodeProperties } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { DEAL_STATUS_OPTIONS, idField, showFor } from './shared';

const amountField = (description: string): INodeProperties => ({
	displayName: 'Amount',
	name: 'amount',
	type: 'number',
	typeOptions: { minValue: 0, numberPrecision: 2 },
	default: 0,
	description,
	routing: { send: { type: 'body', property: 'amount' } },
});

export const dealDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['deal'] } },
		default: 'getAll',
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a deal',
				description: 'Create a deal for an existing contact. No webhook event is emitted for it.',
				routing: { request: { method: 'POST', url: '/deals' }, output: UNWRAP_DATA },
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a deal',
				routing: {
					request: { method: 'GET', url: '=/deals/{{ encodeURIComponent($parameter.dealId) }}' },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many deals',
				routing: {
					request: { method: 'GET', url: '/deals' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Update',
				value: 'update',
				action: 'Update a deal',
				description: 'Change the title, the status or the amount of a deal',
				routing: {
					request: { method: 'PATCH', url: '=/deals/{{ encodeURIComponent($parameter.dealId) }}' },
					output: UNWRAP_DATA,
				},
			},
		],
	},

	idField('deal', 'dealId', 'Deal ID', ['get', 'update']),

	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		description: 'Title of the deal (up to 200 characters)',
		displayOptions: showFor('deal', ['create']),
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Contact ID',
		name: 'contactId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of an existing contact',
		displayOptions: showFor('deal', ['create']),
		routing: { send: { type: 'body', property: 'contactId' } },
	},
	{
		displayName: 'Status',
		name: 'status',
		type: 'options',
		required: true,
		default: 'LEAD',
		options: DEAL_STATUS_OPTIONS,
		displayOptions: showFor('deal', ['create']),
		routing: { send: { type: 'body', property: 'status' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('deal', ['create']),
		options: [amountField('Amount of the deal, excluding VAT')],
	},

	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description: 'At least one field is required',
		displayOptions: showFor('deal', ['update']),
		options: [
			amountField('New amount of the deal, with at most two decimals'),
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'LEAD',
				options: DEAL_STATUS_OPTIONS,
				description: 'Moving a deal to Lost also records the lost outcome of its pending proposal',
				routing: { send: { type: 'body', property: 'status' } },
			},
			{
				displayName: 'Title',
				name: 'title',
				type: 'string',
				default: '',
				routing: { send: { type: 'body', property: 'title' } },
			},
		],
	},

	...returnAllAndLimit('deal'),
];
