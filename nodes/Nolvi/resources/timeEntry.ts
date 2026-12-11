import type { INodeProperties } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { showFor, TO_PLAIN_DATE } from './shared';

export const timeEntryDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['timeEntry'] } },
		default: 'getAll',
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Log time on a project',
				description:
					'Log time on an active project, in the name of the user who created the API key. The entry is created as a draft.',
				routing: { request: { method: 'POST', url: '/time-entries' }, output: UNWRAP_DATA },
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many time entries',
				description: 'Get the time entries of the user who created the API key',
				routing: {
					request: { method: 'GET', url: '/time-entries' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
		],
	},

	{
		displayName: 'Project ID',
		name: 'projectId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of an active project',
		displayOptions: showFor('timeEntry', ['create']),
		routing: { send: { type: 'body', property: 'projectId' } },
	},
	{
		displayName: 'Date',
		name: 'date',
		type: 'dateTime',
		required: true,
		default: '',
		description: 'Day of the work. Only the date part is used.',
		displayOptions: showFor('timeEntry', ['create']),
		routing: { send: { type: 'body', property: 'date', value: TO_PLAIN_DATE } },
	},
	{
		displayName: 'Duration (Minutes)',
		name: 'durationMinutes',
		type: 'number',
		required: true,
		default: 60,
		typeOptions: { minValue: 1, maxValue: 1440 },
		description: 'Time spent, from 1 to 1440 minutes',
		displayOptions: showFor('timeEntry', ['create']),
		routing: { send: { type: 'body', property: 'durationMinutes' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('timeEntry', ['create']),
		options: [
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				default: '',
				description: 'What was done (up to 2000 characters)',
				routing: { send: { type: 'body', property: 'description' } },
			},
		],
	},

	...returnAllAndLimit('timeEntry'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		description: 'From and To go together and cover at most 12 months',
		displayOptions: showFor('timeEntry', ['getAll']),
		options: [
			{
				displayName: 'From',
				name: 'from',
				type: 'dateTime',
				default: '',
				description: 'First day of the period. Send it together with To.',
				routing: { send: { type: 'query', property: 'from', value: TO_PLAIN_DATE } },
			},
			{
				displayName: 'Project ID',
				name: 'projectId',
				type: 'string',
				default: '',
				description: 'Only the entries of this project (UUID)',
				routing: { send: { type: 'query', property: 'projectId' } },
			},
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'DRAFT',
				options: [
					{ name: 'Approved', value: 'APPROVED' },
					{ name: 'Draft', value: 'DRAFT' },
					{ name: 'Rejected', value: 'REJECTED' },
					{ name: 'Submitted', value: 'SUBMITTED' },
				],
				description: 'Only the entries in this approval status',
				routing: { send: { type: 'query', property: 'status' } },
			},
			{
				displayName: 'To',
				name: 'to',
				type: 'dateTime',
				default: '',
				description: 'Last day of the period. Send it together with From.',
				routing: { send: { type: 'query', property: 'to', value: TO_PLAIN_DATE } },
			},
			{
				displayName: 'User ID',
				name: 'userId',
				type: 'string',
				default: '',
				description: 'Another member whose entries to read. Reserved to owner keys.',
				routing: { send: { type: 'query', property: 'userId' } },
			},
		],
	},
];
