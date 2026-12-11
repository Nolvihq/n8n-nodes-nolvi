import type { INodeProperties } from 'n8n-workflow';

/**
 * Root of the public API, derived from the instance URL entered in the credential.
 * Trailing slashes and an accidental "/api/v1" suffix are removed.
 */
export const API_BASE_URL_EXPRESSION =
	"={{ $credentials.baseUrl.replace(/\\/+$/, '').replace(/\\/api\\/v1$/, '') + '/api/v1' }}";

/** Answers use the `{ success, data, meta }` envelope: keep `data` only. */
export const UNWRAP_DATA: NonNullable<INodeProperties['routing']>['output'] = {
	postReceive: [{ type: 'rootProperty', properties: { property: 'data' } }],
};
