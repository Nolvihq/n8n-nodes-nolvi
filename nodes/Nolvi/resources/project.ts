import type { INodeProperties } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { idField } from './shared';

export const projectDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['project'] } },
		default: 'getAll',
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get a project',
				description: 'Get a project with its payments',
				routing: {
					request: { method: 'GET', url: '=/projects/{{ encodeURIComponent($parameter.projectId) }}' },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many projects',
				routing: {
					request: { method: 'GET', url: '/projects' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
		],
	},

	idField('project', 'projectId', 'Project ID', ['get']),
	...returnAllAndLimit('project'),
];
