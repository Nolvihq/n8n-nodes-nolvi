import type { INodeProperties } from 'n8n-workflow';

/** Required "ID" field of the Get (and Update) operations, used in the URL path. */
export function idField(
	resource: string,
	name: string,
	displayName: string,
	operations: string[],
): INodeProperties {
	return {
		displayName,
		name,
		type: 'string',
		required: true,
		default: '',
		description: 'UUID of the record',
		displayOptions: { show: { resource: [resource], operation: operations } },
	};
}

/** Builds the `show` condition of a field for one resource and a list of operations. */
export function showFor(resource: string, operations: string[]) {
	return { show: { resource: [resource], operation: operations } };
}

/** The API expects plain dates (`YYYY-MM-DD`), n8n date fields hold an ISO date-time. */
export const TO_PLAIN_DATE = '={{ String($value).substring(0, 10) }}';

export const DEAL_STATUS_OPTIONS = [
	{ name: 'Lead', value: 'LEAD' },
	{ name: 'Lost', value: 'LOST' },
	{ name: 'Proposal Sent', value: 'PROPOSAL_SENT' },
	{ name: 'Won', value: 'WON' },
];
