import {
	NodeConnectionTypes,
	type IDataObject,
	type IHookFunctions,
	type IHttpRequestOptions,
	type INodeType,
	type INodeTypeDescription,
	type IWebhookFunctions,
	type IWebhookResponseData,
} from 'n8n-workflow';
import { verifyNolviSignatureV2 } from './signature';

const CREDENTIAL = 'nolviApi';

type HookContext = IHookFunctions;

interface StoredEndpoint {
	webhookId?: string;
	secret?: string;
}

interface NolviWebhookEndpoint {
	id: string;
	url: string;
	events: string[];
	active: boolean;
}

/** Ids come from the API: refuse anything that could change the path of the DELETE call. */
const ENDPOINT_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function headerValue(value: string | string[] | undefined): string | undefined {
	return typeof value === 'string' ? value : undefined;
}

/** Calls the webhook routes of the Nolvi API. They answer raw JSON, without the `{ success, data }` envelope. */
async function nolviRequest(
	context: HookContext,
	method: 'GET' | 'POST' | 'DELETE',
	path: string,
	body?: IDataObject,
): Promise<unknown> {
	const credentials = await context.getCredentials(CREDENTIAL);
	const root = String(credentials.baseUrl)
		.replace(/\/+$/, '')
		.replace(/\/api\/v1$/, '');
	const options: IHttpRequestOptions = {
		method,
		url: `${root}/api/v1${path}`,
		json: true,
		...(body ? { body } : {}),
	};
	return await context.helpers.httpRequestWithAuthentication.call(context, CREDENTIAL, options);
}

/** Removes the endpoint in Nolvi, ignoring the outcome: used to clean up an endpoint we cannot use. */
async function deleteRemoteQuietly(context: HookContext, id: string): Promise<void> {
	if (!ENDPOINT_ID_PATTERN.test(id)) return;
	try {
		await nolviRequest(context, 'DELETE', `/webhooks/${id}`);
	} catch {
		// Nothing to do: the endpoint may already be gone, and the caller recreates its own.
	}
}

export class NolviTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nolvi Trigger',
		name: 'nolviTrigger',
		icon: { light: 'file:nolvi.svg', dark: 'file:nolvi.dark.svg' },
		group: ['trigger'],
		version: 1,
		subtitle: '={{ $parameter["events"].join(", ") }}',
		description: 'Starts a workflow when something happens in Nolvi',
		defaults: { name: 'Nolvi Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: CREDENTIAL, required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'Nolvi only delivers to an HTTPS address that resolves to a public IP. For an n8n instance on a private network, the operator of Nolvi must set WEBHOOK_ALLOW_PRIVATE_TARGETS=true.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['deal.created'],
				description: 'The events that start the workflow',
				options: [
					{
						name: 'Deal Created',
						value: 'deal.created',
						description: 'A deal is created in the Nolvi web application',
					},
					{
						name: 'Payment Received',
						value: 'payment.received',
						description: 'A payment moves to paid',
					},
					{
						name: 'Project Created',
						value: 'project.created',
						description: 'A project is created after a signature',
					},
					{
						name: 'Proposal Signed',
						value: 'proposal.signed',
						description: 'A client signs a proposal',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredEndpoint;
				if (!stored.webhookId) return false;

				const answer = await nolviRequest(this, 'GET', '/webhooks');
				const endpoints = Array.isArray(answer) ? (answer as NolviWebhookEndpoint[]) : [];
				const webhookUrl = this.getNodeWebhookUrl('default');
				const found = endpoints.some(
					(endpoint) => endpoint.id === stored.webhookId && endpoint.url === webhookUrl,
				);
				// Without its secret, an endpoint is useless: every delivery would be refused.
				if (found && stored.secret) return true;

				if (found) await deleteRemoteQuietly(this, stored.webhookId);
				delete stored.webhookId;
				delete stored.secret;
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredEndpoint;
				const created = (await nolviRequest(this, 'POST', '/webhooks', {
					url: this.getNodeWebhookUrl('default'),
					events: this.getNodeParameter('events') as string[],
				})) as { id?: string; secret?: string };
				if (!created.id || !created.secret || !ENDPOINT_ID_PATTERN.test(created.id)) {
					if (created.id) await deleteRemoteQuietly(this, created.id);
					return false;
				}

				// The secret is shown once, by this answer only.
				stored.webhookId = created.id;
				stored.secret = created.secret;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node') as StoredEndpoint;
				if (!stored.webhookId) return true;

				try {
					await nolviRequest(this, 'DELETE', `/webhooks/${encodeURIComponent(stored.webhookId)}`);
				} catch (error) {
					// 404: the endpoint is already gone, which is the goal.
					if ((error as { httpCode?: string }).httpCode !== '404') return false;
				}
				delete stored.webhookId;
				delete stored.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const response = this.getResponseObject();
		const stored = this.getWorkflowStaticData('node') as StoredEndpoint;

		const event = headerValue(request.headers['x-nolvi-event']);
		const isAuthentic = verifyNolviSignatureV2({
			rawBody: request.rawBody,
			timestamp: headerValue(request.headers['x-nolvi-timestamp']),
			event,
			signature: headerValue(request.headers['x-nolvi-signature-v2']),
			secret: stored.secret,
		});
		if (!isAuthentic) {
			response.status(401).send('Invalid signature').end();
			return { noWebhookResponse: true };
		}

		let payload: IDataObject;
		try {
			payload = JSON.parse(request.rawBody.toString('utf8')) as IDataObject;
		} catch {
			response.status(400).send('Invalid JSON').end();
			return { noWebhookResponse: true };
		}

		// `event` comes last: it is the signed header, so no payload field can override it.
		return { workflowData: [this.helpers.returnJsonArray({ ...payload, event })] };
	}
}
