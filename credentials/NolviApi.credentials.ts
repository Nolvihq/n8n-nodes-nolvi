import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { API_BASE_URL_EXPRESSION } from '../nodes/Nolvi/shared/api';

export class NolviApi implements ICredentialType {
	name = 'nolviApi';

	displayName = 'Nolvi API';

	icon: Icon = { light: 'file:nolvi.svg', dark: 'file:nolvi.dark.svg' };

	documentationUrl = 'https://github.com/Nolvihq/n8n-nodes-nolvi#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Instance URL',
			name: 'baseUrl',
			type: 'string',
			default: '',
			placeholder: 'https://nolvi.example.com',
			required: true,
			description: 'Public address of your Nolvi instance, without /api/v1',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description:
				'Key created in Nolvi under Settings, API and webhooks. It looks like nolvi_live_... and acts with the role of the user who created it.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// A light authenticated read: one contact at most.
	test: ICredentialTestRequest = {
		request: {
			baseURL: API_BASE_URL_EXPRESSION,
			url: '/contacts',
			qs: { limit: 1 },
		},
	};
}
