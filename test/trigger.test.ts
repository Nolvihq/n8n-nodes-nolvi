import { createHmac } from 'node:crypto';
import { NodeApiError, type IHookFunctions, type IWebhookFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import { NolviTrigger } from '../nodes/NolviTrigger/NolviTrigger.node';

const SECRET = 'a'.repeat(64);
const WEBHOOK_URL = 'https://n8n.example.com/webhook/abc/webhook';
const trigger = new NolviTrigger();

/** The error n8n throws for a failed API call, with the HTTP status of the answer. */
const apiError = (status: number) =>
	new NodeApiError(
		{ id: '1', name: 'Nolvi Trigger', type: 'n8n-nodes-nolvi.nolviTrigger', typeVersion: 1, position: [0, 0], parameters: {} },
		{ response: { status, statusText: 'error', data: {} }, message: `status ${status}` },
	);

interface Store {
	webhookId?: string;
	secret?: string;
}

function hookContext(options: {
	store?: Store;
	events?: string[];
	request: (method: string, url: string, body?: unknown) => unknown;
}) {
	const store = options.store ?? {};
	const httpRequestWithAuthentication = vi.fn(async (_credential: string, req: { method: string; url: string; body?: unknown }) =>
		options.request(req.method, req.url, req.body),
	);
	const context = {
		getWorkflowStaticData: () => store,
		getNodeWebhookUrl: () => WEBHOOK_URL,
		getNodeParameter: () => options.events ?? ['deal.created', 'payment.received'],
		getCredentials: async () => ({ baseUrl: 'https://nolvi.example.com/', apiKey: 'nolvi_live_x' }),
		helpers: { httpRequestWithAuthentication },
	} as unknown as IHookFunctions;
	return { context, store, httpRequestWithAuthentication };
}

describe('webhook lifecycle', () => {
	const methods = trigger.webhookMethods.default;

	it('subscribes on activation and keeps the id and the secret', async () => {
		const { context, store, httpRequestWithAuthentication } = hookContext({
			request: () => ({ id: 'wh-1', url: WEBHOOK_URL, events: [], active: true, secret: SECRET }),
		});

		await expect(methods.create.call(context)).resolves.toBe(true);

		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'nolviApi',
			expect.objectContaining({
				method: 'POST',
				url: 'https://nolvi.example.com/api/v1/webhooks',
				body: { url: WEBHOOK_URL, events: ['deal.created', 'payment.received'] },
			}),
		);
		expect(store).toEqual({ webhookId: 'wh-1', secret: SECRET });
	});

	it('fails when the answer carries no secret', async () => {
		const { context, store } = hookContext({ request: () => ({ id: 'wh-1' }) });
		await expect(methods.create.call(context)).resolves.toBe(false);
		expect(store).toEqual({});
	});

	it('unsubscribes on deactivation and forgets the secret', async () => {
		const { context, store, httpRequestWithAuthentication } = hookContext({
			store: { webhookId: 'wh 1', secret: SECRET },
			request: () => ({ success: true }),
		});

		await expect(methods.delete.call(context)).resolves.toBe(true);

		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'nolviApi',
			expect.objectContaining({ method: 'DELETE', url: 'https://nolvi.example.com/api/v1/webhooks/wh%201' }),
		);
		expect(store).toEqual({});
	});

	it('treats a 404 on deactivation as already deleted', async () => {
		const { context, store } = hookContext({
			store: { webhookId: 'wh-1', secret: SECRET },
			request: () => {
				throw apiError(404);
			},
		});
		await expect(methods.delete.call(context)).resolves.toBe(true);
		expect(store).toEqual({});
	});

	it('keeps the subscription data and reports a failure on any other error', async () => {
		const { context, store } = hookContext({
			store: { webhookId: 'wh-1', secret: SECRET },
			request: () => {
				throw apiError(429);
			},
		});
		await expect(methods.delete.call(context)).resolves.toBe(false);
		expect(store).toEqual({ webhookId: 'wh-1', secret: SECRET });
	});

	it('does not call the API on deactivation when nothing was created', async () => {
		const { context, httpRequestWithAuthentication } = hookContext({ request: () => ({}) });
		await expect(methods.delete.call(context)).resolves.toBe(true);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});

	it('finds the stored endpoint among the endpoints of the instance', async () => {
		const { context } = hookContext({
			store: { webhookId: 'wh-1', secret: SECRET },
			request: () => [{ id: 'wh-1', url: WEBHOOK_URL, events: ['deal.created'], active: true }],
		});
		await expect(methods.checkExists.call(context)).resolves.toBe(true);
	});

	it('forgets an endpoint that was removed in Nolvi', async () => {
		const { context, store } = hookContext({
			store: { webhookId: 'wh-1', secret: SECRET },
			request: () => [{ id: 'other', url: WEBHOOK_URL, events: [], active: true }],
		});
		await expect(methods.checkExists.call(context)).resolves.toBe(false);
		expect(store).toEqual({});
	});

	it('recreates an endpoint whose secret was lost, and removes the old one', async () => {
		const { context, store, httpRequestWithAuthentication } = hookContext({
			store: { webhookId: 'wh-1' },
			request: (method) =>
				method === 'GET' ? [{ id: 'wh-1', url: WEBHOOK_URL, events: [], active: true }] : { success: true },
		});
		await expect(methods.checkExists.call(context)).resolves.toBe(false);
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'nolviApi',
			expect.objectContaining({ method: 'DELETE', url: 'https://nolvi.example.com/api/v1/webhooks/wh-1' }),
		);
		expect(store).toEqual({});
	});

	it('does not trust a malformed answer of the API', async () => {
		const { context } = hookContext({
			store: { webhookId: 'wh-1', secret: SECRET },
			request: () => ({ unexpected: true }),
		});
		await expect(methods.checkExists.call(context)).resolves.toBe(false);
	});

	it('refuses an endpoint id that could change the path of a later call', async () => {
		const { context, store, httpRequestWithAuthentication } = hookContext({
			request: (method) => (method === 'POST' ? { id: '..', secret: SECRET } : {}),
		});
		await expect(methods.create.call(context)).resolves.toBe(false);
		expect(store).toEqual({});
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
	});

	it('does not look for an endpoint it never created', async () => {
		const { context, httpRequestWithAuthentication } = hookContext({ request: () => [] });
		await expect(methods.checkExists.call(context)).resolves.toBe(false);
		expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
	});
});

describe('webhook delivery', () => {
	const BODY = JSON.stringify({ dealId: 'd1', orgId: 'o1', title: 'Site', status: 'LEAD' });

	function sign(body: string, event: string, timestamp: string, secret = SECRET) {
		return 'sha256=' + createHmac('sha256', secret).update(`${timestamp}.${event}.${body}`).digest('hex');
	}

	function deliver(options: {
		rawBody?: string;
		headers?: Record<string, string | string[] | undefined>;
		secret?: string;
	}) {
		const response = { status: vi.fn(), send: vi.fn(), end: vi.fn() };
		response.status.mockReturnValue(response);
		response.send.mockReturnValue(response);
		const context = {
			getWorkflowStaticData: () => ({ webhookId: 'wh-1', secret: options.secret ?? SECRET }),
			getRequestObject: () => ({
				headers: options.headers ?? {},
				rawBody: options.rawBody === undefined ? undefined : Buffer.from(options.rawBody),
			}),
			getResponseObject: () => response,
			helpers: { returnJsonArray: (data: object) => [{ json: data }] },
		} as unknown as IWebhookFunctions;
		return { context, response };
	}

	const headersWithoutV2Signature = () => {
		const headers: Record<string, string | undefined> = { ...signedHeaders() };
		delete headers['x-nolvi-signature-v2'];
		return headers;
	};

	const signedHeaders = (body = BODY, event = 'deal.created') => {
		const timestamp = String(Date.now());
		return {
			'x-nolvi-event': event,
			'x-nolvi-timestamp': timestamp,
			'x-nolvi-signature-v2': sign(body, event, timestamp),
		};
	};

	it('starts the workflow with the payload and the event of a valid delivery', async () => {
		const { context, response } = deliver({ rawBody: BODY, headers: signedHeaders() });

		const result = await trigger.webhook.call(context);

		expect(result.workflowData).toEqual([
			[{ json: { dealId: 'd1', orgId: 'o1', title: 'Site', status: 'LEAD', event: 'deal.created' } }],
		]);
		expect(response.status).not.toHaveBeenCalled();
	});

	it('signs the event: the signed header wins over a payload field', async () => {
		const body = JSON.stringify({ event: 'forged' });
		const { context } = deliver({ rawBody: body, headers: signedHeaders(body, 'payment.received') });
		const result = await trigger.webhook.call(context);
		expect(result.workflowData?.[0][0].json.event).toBe('payment.received');
	});

	const rejected: Array<[string, () => ReturnType<typeof deliver>]> = [
		['an absent signature', () => deliver({ rawBody: BODY, headers: headersWithoutV2Signature() })],
		['the legacy signature only', () => deliver({
			rawBody: BODY,
			headers: { ...headersWithoutV2Signature(), 'x-nolvi-signature': sign(BODY, '', '') },
		})],
		['a wrong signature', () => deliver({
			rawBody: BODY,
			headers: { ...signedHeaders(), 'x-nolvi-signature-v2': 'sha256=' + '0'.repeat(64) },
		})],
		['a modified body', () => deliver({ rawBody: BODY.replace('Site', 'Hack'), headers: signedHeaders() })],
		['a relabelled event', () => deliver({
			rawBody: BODY,
			headers: { ...signedHeaders(), 'x-nolvi-event': 'payment.received' },
		})],
		['an old delivery', () => {
			const timestamp = String(Date.now() - 10 * 60 * 1000);
			return deliver({
				rawBody: BODY,
				headers: {
					'x-nolvi-event': 'deal.created',
					'x-nolvi-timestamp': timestamp,
					'x-nolvi-signature-v2': sign(BODY, 'deal.created', timestamp),
				},
			});
		}],
		['a signature made with another secret', () => deliver({ rawBody: BODY, headers: signedHeaders(), secret: 'b'.repeat(64) })],
		['a missing raw body', () => deliver({ headers: signedHeaders() })],
		['a repeated header', () => deliver({
			rawBody: BODY,
			headers: { ...signedHeaders(), 'x-nolvi-signature-v2': [signedHeaders()['x-nolvi-signature-v2']] },
		})],
	];

	it.each(rejected)('answers 401 and starts nothing on %s', async (_name, build) => {
		const { context, response } = build();

		const result = await trigger.webhook.call(context);

		expect(response.status).toHaveBeenCalledWith(401);
		expect(result).toEqual({ noWebhookResponse: true });
	});

	it('answers 400 when a signed body is not JSON', async () => {
		const body = 'not json';
		const { context, response } = deliver({ rawBody: body, headers: signedHeaders(body) });
		const result = await trigger.webhook.call(context);
		expect(response.status).toHaveBeenCalledWith(400);
		expect(result).toEqual({ noWebhookResponse: true });
	});
});

describe('description', () => {
	it('offers the four events of the API', () => {
		const events = trigger.description.properties.find((property) => property.name === 'events');
		expect((events?.options as Array<{ value: string }>).map((option) => option.value).sort()).toEqual([
			'deal.created',
			'payment.received',
			'project.created',
			'proposal.signed',
		]);
	});
});
