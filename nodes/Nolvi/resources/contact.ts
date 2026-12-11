import type { INodeProperties } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { idField, showFor } from './shared';

export const contactDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['contact'] } },
		default: 'getAll',
		options: [
			{
				name: 'Create',
				value: 'create',
				action: 'Create a contact',
				description:
					'Create a contact. When the email already exists, the existing contact is returned with created set to false.',
				routing: { request: { method: 'POST', url: '/contacts' }, output: UNWRAP_DATA },
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a contact',
				routing: {
					request: { method: 'GET', url: '=/contacts/{{ encodeURIComponent($parameter.contactId) }}' },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many contacts',
				routing: {
					request: { method: 'GET', url: '/contacts' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
		],
	},

	idField('contact', 'contactId', 'Contact ID', ['get']),

	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		description: 'Full name of the contact (up to 200 characters)',
		displayOptions: showFor('contact', ['create']),
		routing: { send: { type: 'body', property: 'name' } },
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		placeholder: 'name@email.com',
		required: true,
		default: '',
		description: 'Email address. It identifies the contact in your organization.',
		displayOptions: showFor('contact', ['create']),
		routing: { send: { type: 'body', property: 'email' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor('contact', ['create']),
		options: [
			{
				displayName: 'City',
				name: 'city',
				type: 'string',
				default: '',
				description: 'City of the client company. Used only together with the SIREN.',
				routing: { send: { type: 'body', property: 'city' } },
			},
			{
				displayName: 'Organization Name',
				name: 'organizationName',
				type: 'string',
				default: '',
				description: 'Name of the client company, used with the SIREN',
				routing: { send: { type: 'body', property: 'organizationName' } },
			},
			{
				displayName: 'SIREN or SIRET',
				name: 'siren',
				type: 'string',
				default: '',
				description:
					'French company number (9 or 14 digits) with a valid check digit. A valid number also creates the client company.',
				routing: { send: { type: 'body', property: 'siren' } },
			},
		],
	},

	...returnAllAndLimit('contact'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor('contact', ['getAll']),
		options: [
			{
				displayName: 'Search',
				name: 'q',
				type: 'string',
				default: '',
				description: 'Text searched in the name and the email (case-insensitive, up to 200 characters)',
				routing: { send: { type: 'query', property: 'q' } },
			},
		],
	},
];
