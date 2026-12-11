import type { IDataObject, INodeProperties, IN8nRequestOperations } from 'n8n-workflow';

/** Largest page size the API accepts (`limit` from 1 to 100). */
export const MAX_PAGE_SIZE = 100;

/**
 * n8n "generic" pagination. The request expression runs before every request (with an empty
 * `$response` for the first page), the continue expression after every response.
 * `meta` is `{ total, page, limit }`: more pages remain while `page * limit < total`.
 * `request.qs` replaces the whole query string, so `$request.qs` is copied to keep the filters.
 */
export const PAGINATION_REQUEST_EXPRESSION = `={{ ({ ...$request.qs, limit: ${MAX_PAGE_SIZE}, page: $response.body && $response.body.meta ? $response.body.meta.page + 1 : 1 }) }}`;

export const PAGINATION_CONTINUE_EXPRESSION =
	'={{ !!($response.body && $response.body.meta) && $response.body.meta.page * $response.body.meta.limit < $response.body.meta.total }}';

export const listPagination: IN8nRequestOperations = {
	pagination: {
		type: 'generic',
		properties: {
			continue: PAGINATION_CONTINUE_EXPRESSION,
			// The type wants an object, the expression returns one: n8n evaluates it at runtime.
			request: { qs: PAGINATION_REQUEST_EXPRESSION as unknown as IDataObject },
		},
	},
};

/** "Return All" and "Limit" fields shared by every "Get Many" operation. */
export function returnAllAndLimit(resource: string): INodeProperties[] {
	const show = { resource: [resource], operation: ['getAll'] };
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: { show },
			routing: { send: { paginate: '={{ $value }}' } },
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			default: 50,
			typeOptions: { minValue: 1, maxValue: MAX_PAGE_SIZE },
			description: 'Max number of results to return',
			displayOptions: { show: { ...show, returnAll: [false] } },
			routing: { send: { type: 'query', property: 'limit' } },
		},
	];
}
