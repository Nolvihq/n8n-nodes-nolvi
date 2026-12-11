import type { IDataObject } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { Nolvi } from '../nodes/Nolvi/Nolvi.node';
import {
	listPagination,
	MAX_PAGE_SIZE,
	PAGINATION_CONTINUE_EXPRESSION,
	PAGINATION_REQUEST_EXPRESSION,
} from '../nodes/Nolvi/shared/pagination';
import { evaluate, listOperations } from './helpers';

type Query = Record<string, unknown>;

/** A Nolvi list endpoint: `{ success, data, meta }`, page from 1, limit from 1 to 100. */
function fakeList(total: number) {
	const calls: Query[] = [];
	const fetchPage = (qs: Query) => {
		calls.push(qs);
		const page = Number(qs.page ?? 1);
		const limit = Number(qs.limit ?? 20);
		const start = (page - 1) * limit;
		const data = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => ({
			id: start + i,
		}));
		return { success: true, data, meta: { total, page, limit } };
	};
	return { calls, fetchPage };
}

/**
 * Same loop as the "generic" pagination of n8n-core (RoutingNode.makeRequest): the request
 * expression replaces the query before each request, then the continue expression decides.
 */
function runGenericPagination(fetchPage: (qs: Query) => IDataObject, initialQs: Query) {
	const { pagination } = listPagination;
	if (!pagination || typeof pagination === 'function' || pagination.type !== 'generic') {
		throw new Error('The list pagination must be generic');
	}
	const items: unknown[] = [];
	let response: IDataObject = {};
	let shouldContinue = false;
	do {
		const qs = evaluate(PAGINATION_REQUEST_EXPRESSION, {
			$request: { qs: initialQs },
			$response: response,
		}) as Query;
		response = { body: fetchPage(qs) };
		items.push(...((response.body as { data: unknown[] }).data ?? []));
		shouldContinue = evaluate(PAGINATION_CONTINUE_EXPRESSION, { $response: response }) === true;
	} while (shouldContinue);
	return items;
}

describe('pagination mapping', () => {
	it('uses the expressions exported to the node', () => {
		const { pagination } = listPagination;
		if (!pagination || typeof pagination === 'function' || pagination.type !== 'generic') {
			throw new Error('generic pagination expected');
		}
		expect(pagination.properties.continue).toBe(PAGINATION_CONTINUE_EXPRESSION);
		expect((pagination.properties.request as { qs: unknown }).qs).toBe(
			PAGINATION_REQUEST_EXPRESSION,
		);
	});

	it('asks for the first page with the largest page size', () => {
		const qs = evaluate(PAGINATION_REQUEST_EXPRESSION, {
			$request: { qs: {} },
			$response: {},
		});
		expect(qs).toEqual({ limit: MAX_PAGE_SIZE, page: 1 });
	});

	it('moves to the next page from meta.page', () => {
		const qs = evaluate(PAGINATION_REQUEST_EXPRESSION, {
			$request: { qs: {} },
			$response: { body: { meta: { total: 250, page: 2, limit: 100 } } },
		});
		expect(qs).toEqual({ limit: 100, page: 3 });
	});

	it('keeps the filters of the first request on every page', () => {
		const qs = evaluate(PAGINATION_REQUEST_EXPRESSION, {
			$request: { qs: { q: 'acme', projectId: 'p1' } },
			$response: { body: { meta: { total: 250, page: 1, limit: 100 } } },
		});
		expect(qs).toEqual({ q: 'acme', projectId: 'p1', limit: 100, page: 2 });
	});

	it.each([
		[0, 1],
		[1, 1],
		[99, 1],
		[100, 1],
		[101, 2],
		[250, 3],
		[1000, 10],
	])('reads %i results in %i request(s), without gap or duplicate', (total, requests) => {
		const { calls, fetchPage } = fakeList(total);
		const items = runGenericPagination(fetchPage, { q: 'x' });
		expect(calls).toHaveLength(requests);
		expect(items.map((item) => (item as { id: number }).id)).toEqual(
			Array.from({ length: total }, (_, i) => i),
		);
		expect(calls.every((qs) => qs.q === 'x' && qs.limit === 100)).toBe(true);
	});

	it('stops when the answer has no meta', () => {
		expect(evaluate(PAGINATION_CONTINUE_EXPRESSION, { $response: { body: { data: [] } } })).toBe(
			false,
		);
		expect(evaluate(PAGINATION_CONTINUE_EXPRESSION, { $response: {} })).toBe(false);
	});
});

describe('Get Many operations', () => {
	const operations = listOperations(new Nolvi().description.properties).filter(
		(operation) => operation.value === 'getAll',
	);

	it('exist for contacts, deals, proposals, projects, invoices and time entries', () => {
		expect(operations.map((operation) => operation.resource).sort()).toEqual([
			'contact',
			'deal',
			'invoice',
			'project',
			'proposal',
			'timeEntry',
		]);
	});

	it.each(operations.map((operation) => [operation.resource, operation] as const))(
		'%s paginates and unwraps the data envelope',
		(_resource, operation) => {
			expect(operation.method).toBe('GET');
			expect(operation.routing?.operations).toBe(listPagination);
			expect(operation.routing?.output?.postReceive).toEqual([
				{ type: 'rootProperty', properties: { property: 'data' } },
			]);
		},
	);

	it('sends Limit as the limit parameter and Return All as the pagination switch', () => {
		const properties = new Nolvi().description.properties;
		const limit = properties.find((p) => p.name === 'limit' && p.displayOptions?.show?.resource?.[0] === 'deal');
		const returnAll = properties.find((p) => p.name === 'returnAll' && p.displayOptions?.show?.resource?.[0] === 'deal');
		expect(limit?.routing?.send).toEqual({ type: 'query', property: 'limit' });
		expect(limit?.typeOptions).toMatchObject({ minValue: 1, maxValue: MAX_PAGE_SIZE });
		expect(limit?.displayOptions?.show?.returnAll).toEqual([false]);
		expect(returnAll?.routing?.send).toEqual({ paginate: '={{ $value }}' });
	});
});
