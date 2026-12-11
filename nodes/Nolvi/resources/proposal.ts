import type {
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INodeProperties,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { UNWRAP_DATA } from '../shared/api';
import { listPagination, returnAllAndLimit } from '../shared/pagination';
import { idField, showFor } from './shared';

const EXAMPLE_BODY = JSON.stringify(
	{
		type: 'doc',
		content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Scope of the work' }] }],
	},
	null,
	2,
);

/**
 * "Body" is a JSON field: the editor hands it over as text, an expression may hand over an object.
 * The API only accepts a JSON object (a ProseMirror document).
 */
export async function parseProposalBody(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body = (requestOptions.body ?? {}) as Record<string, unknown>;
	let bodyJson = body.bodyJson;
	if (typeof bodyJson === 'string') {
		try {
			bodyJson = JSON.parse(bodyJson);
		} catch {
			throw new NodeOperationError(this.getNode(), 'Body is not valid JSON');
		}
	}
	if (typeof bodyJson !== 'object' || bodyJson === null || Array.isArray(bodyJson)) {
		throw new NodeOperationError(this.getNode(), 'Body must be a JSON object');
	}
	return { ...requestOptions, body: { ...body, bodyJson } };
}

// Drafts only on purpose: the node never sends or signs a proposal.
export const proposalDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['proposal'] } },
		default: 'getAll',
		options: [
			{
				name: 'Create Draft',
				value: 'create',
				action: 'Create a draft proposal',
				description: 'Create a proposal in draft status for a deal. It is never sent or signed.',
				routing: {
					request: { method: 'POST', url: '/proposals' },
					send: { preSend: [parseProposalBody] },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get a proposal',
				routing: {
					request: { method: 'GET', url: '=/proposals/{{ encodeURIComponent($parameter.proposalId) }}' },
					output: UNWRAP_DATA,
				},
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many proposals',
				routing: {
					request: { method: 'GET', url: '/proposals' },
					operations: listPagination,
					output: UNWRAP_DATA,
				},
			},
		],
	},

	idField('proposal', 'proposalId', 'Proposal ID', ['get']),

	{
		displayName: 'Deal ID',
		name: 'dealId',
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of the deal the proposal belongs to',
		displayOptions: showFor('proposal', ['create']),
		routing: { send: { type: 'body', property: 'dealId' } },
	},
	{
		displayName: 'Title',
		name: 'title',
		type: 'string',
		required: true,
		default: '',
		description: 'Title of the proposal (up to 200 characters)',
		displayOptions: showFor('proposal', ['create']),
		routing: { send: { type: 'body', property: 'title' } },
	},
	{
		displayName: 'Body',
		name: 'bodyJson',
		type: 'json',
		required: true,
		default: EXAMPLE_BODY,
		description: 'Rich text document of the proposal, as a ProseMirror JSON object',
		displayOptions: showFor('proposal', ['create']),
		routing: { send: { type: 'body', property: 'bodyJson' } },
	},

	...returnAllAndLimit('proposal'),
];
