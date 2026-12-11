import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { contactDescription } from './resources/contact';
import { dealDescription } from './resources/deal';
import { invoiceDescription } from './resources/invoice';
import { projectDescription } from './resources/project';
import { proposalDescription } from './resources/proposal';
import { timeEntryDescription } from './resources/timeEntry';
import { API_BASE_URL_EXPRESSION } from './shared/api';

export class Nolvi implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Nolvi',
		name: 'nolvi',
		icon: { light: 'file:nolvi.svg', dark: 'file:nolvi.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{ $parameter["operation"] + ": " + $parameter["resource"] }}',
		description: 'Work with contacts, deals, proposal drafts, projects, invoices and time entries in Nolvi',
		defaults: { name: 'Nolvi' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'nolviApi', required: true }],
		requestDefaults: {
			baseURL: API_BASE_URL_EXPRESSION,
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				default: 'contact',
				options: [
					{ name: 'Contact', value: 'contact' },
					{ name: 'Deal', value: 'deal' },
					{ name: 'Invoice', value: 'invoice' },
					{ name: 'Project', value: 'project' },
					{ name: 'Proposal', value: 'proposal' },
					{ name: 'Time Entry', value: 'timeEntry' },
				],
			},
			...contactDescription,
			...dealDescription,
			...proposalDescription,
			...projectDescription,
			...invoiceDescription,
			...timeEntryDescription,
		],
	};
}
