import type { IExecuteSingleFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { NolviApi } from '../credentials/NolviApi.credentials';
import { Nolvi } from '../nodes/Nolvi/Nolvi.node';
import { parseProposalBody } from '../nodes/Nolvi/resources/proposal';
import { TO_PLAIN_DATE } from '../nodes/Nolvi/resources/shared';
import { evaluate, listOperations } from './helpers';

const description = new Nolvi().description;

describe('operations', () => {
	const found = listOperations(description.properties).map((operation) => ({
		resource: operation.resource,
		operation: operation.value,
		method: operation.method,
		url: operation.routing?.request?.url,
	}));

	// Exact list: adding an operation (above all one that issues, sends, signs, deletes or
	// transmits a business document) must be a deliberate change of this test.
	it('are exactly the ones of the public API that the project allows', () => {
		expect(found).toEqual([
			{ resource: 'contact', operation: 'create', method: 'POST', url: '/contacts' },
			{ resource: 'contact', operation: 'get', method: 'GET', url: expect.stringContaining('/contacts/') },
			{ resource: 'contact', operation: 'getAll', method: 'GET', url: '/contacts' },
			{ resource: 'deal', operation: 'create', method: 'POST', url: '/deals' },
			{ resource: 'deal', operation: 'get', method: 'GET', url: expect.stringContaining('/deals/') },
			{ resource: 'deal', operation: 'getAll', method: 'GET', url: '/deals' },
			{ resource: 'deal', operation: 'update', method: 'PATCH', url: expect.stringContaining('/deals/') },
			{ resource: 'proposal', operation: 'create', method: 'POST', url: '/proposals' },
			{ resource: 'proposal', operation: 'get', method: 'GET', url: expect.stringContaining('/proposals/') },
			{ resource: 'proposal', operation: 'getAll', method: 'GET', url: '/proposals' },
			{ resource: 'project', operation: 'get', method: 'GET', url: expect.stringContaining('/projects/') },
			{ resource: 'project', operation: 'getAll', method: 'GET', url: '/projects' },
			{ resource: 'invoice', operation: 'get', method: 'GET', url: expect.stringContaining('/invoices/') },
			{ resource: 'invoice', operation: 'getAll', method: 'GET', url: '/invoices' },
			{ resource: 'timeEntry', operation: 'create', method: 'POST', url: '/time-entries' },
			{ resource: 'timeEntry', operation: 'getAll', method: 'GET', url: '/time-entries' },
		]);
	});

	it('never delete, and never write to invoices, projects or webhooks', () => {
		expect(found.some((operation) => operation.method === 'DELETE')).toBe(false);
		expect(
			found.filter(
				(operation) =>
					['invoice', 'project'].includes(operation.resource) && operation.method !== 'GET',
			),
		).toEqual([]);
		expect(found.some((operation) => String(operation.url).includes('webhooks'))).toBe(false);
	});

	it('unwrap the data envelope on every operation', () => {
		for (const operation of listOperations(description.properties)) {
			expect(operation.routing?.output?.postReceive).toEqual([
				{ type: 'rootProperty', properties: { property: 'data' } },
			]);
		}
	});
});

describe('base URL', () => {
	const expression = description.requestDefaults?.baseURL as string;

	it.each([
		['https://nolvi.example.com', 'https://nolvi.example.com/api/v1'],
		['https://nolvi.example.com/', 'https://nolvi.example.com/api/v1'],
		['https://nolvi.example.com///', 'https://nolvi.example.com/api/v1'],
		['https://nolvi.example.com/api/v1', 'https://nolvi.example.com/api/v1'],
		['https://nolvi.example.com/api/v1/', 'https://nolvi.example.com/api/v1'],
		['https://example.com/nolvi', 'https://example.com/nolvi/api/v1'],
	])('turns %s into %s', (baseUrl, expected) => {
		expect(evaluate(expression, { $credentials: { baseUrl } })).toBe(expected);
	});
});

describe('NolviApi credential', () => {
	const credential = new NolviApi();

	it('sends the key as a Bearer token', () => {
		expect(credential.authenticate).toEqual({
			type: 'generic',
			properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } },
		});
	});

	it('masks the key', () => {
		const apiKey = credential.properties.find((property) => property.name === 'apiKey');
		expect(apiKey?.typeOptions).toEqual({ password: true });
	});

	it('tests the key with a light authenticated read', () => {
		const request = credential.test.request;
		expect(request.method ?? 'GET').toBe('GET');
		expect(request.url).toBe('/contacts');
		expect(request.qs).toEqual({ limit: 1 });
		expect(evaluate(request.baseURL as string, { $credentials: { baseUrl: 'https://n.example/' } })).toBe(
			'https://n.example/api/v1',
		);
	});
});

describe('parseProposalBody', () => {
	const context = { getNode: () => ({ name: 'Nolvi' }) } as unknown as IExecuteSingleFunctions;
	const run = (bodyJson: unknown) =>
		parseProposalBody.call(context, {
			url: '/proposals',
			body: { dealId: 'd', title: 't', bodyJson },
		} as IHttpRequestOptions);
	const doc = { type: 'doc', content: [] };

	it('parses the JSON text of the editor', async () => {
		const options = await run(JSON.stringify(doc));
		expect(options.body).toEqual({ dealId: 'd', title: 't', bodyJson: doc });
	});

	it('keeps an object coming from an expression', async () => {
		const options = await run(doc);
		expect((options.body as { bodyJson: unknown }).bodyJson).toEqual(doc);
	});

	it.each(['{not json', '[1]', '"text"', 'null', '12', undefined])(
		'refuses %j',
		async (value) => {
			await expect(run(value)).rejects.toThrow(/Body/);
		},
	);
});

describe('request expressions', () => {
	const operations = listOperations(description.properties);

	it('sends a plain date to the API', () => {
		expect(evaluate(TO_PLAIN_DATE, { $value: '2026-04-06T00:00:00.000Z' })).toBe('2026-04-06');
		expect(evaluate(TO_PLAIN_DATE, { $value: '2026-04-06' })).toBe('2026-04-06');
	});

	it('puts the escaped id in the path of every Get and Update operation', () => {
		const withId = operations.filter((operation) => String(operation.routing?.request?.url).startsWith('='));
		expect(withId).toHaveLength(6);
		for (const operation of withId) {
			const url = evaluate(operation.routing?.request?.url as string, {
				$parameter: Object.fromEntries(
					['contactId', 'dealId', 'proposalId', 'projectId', 'invoiceId'].map((name) => [name, 'a/b c']),
				),
			});
			expect(url).toMatch(/^\/[a-z]+\/a%2Fb%20c$/);
		}
	});

	it('sends the overdue filter as the strings the API expects', () => {
		const invoiceFilters = description.properties.find(
			(property) => property.name === 'filters' && property.displayOptions?.show?.resource?.[0] === 'invoice',
		);
		const overdue = (invoiceFilters?.options as Array<{ name: string; routing: { send: { value: string } } }>).find(
			(option) => option.name === 'overdueOnly',
		);
		const expression = overdue?.routing.send.value as string;
		expect(evaluate(expression, { $value: true })).toBe('true');
		expect(evaluate(expression, { $value: false })).toBe('false');
	});
});
