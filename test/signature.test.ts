import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TOLERANCE_MS, verifyNolviSignatureV2 } from '../nodes/NolviTrigger/signature';

// Test vector published in docs/api/README.md of Nolvi.
const SECRET = 'nolvi_test_secret';
const TIMESTAMP = '1733568000000';
const EVENT = 'deal.created';
const BODY = '{"event":"deal.created"}';
const SIGNATURE_V2 = 'sha256=786413c677038c42551d865e53c43e79674299460f5ff9aadc982e7109253495';
const NOW_MS = Number(TIMESTAMP);

const valid = {
	rawBody: Buffer.from(BODY),
	timestamp: TIMESTAMP,
	event: EVENT,
	signature: SIGNATURE_V2,
	secret: SECRET,
	nowMs: NOW_MS,
};

describe('verifyNolviSignatureV2', () => {
	it('accepts the published test vector', () => {
		expect(verifyNolviSignatureV2(valid)).toBe(true);
	});

	it('accepts a raw body given as a string', () => {
		expect(verifyNolviSignatureV2({ ...valid, rawBody: BODY })).toBe(true);
	});

	it('accepts a signature computed independently', () => {
		const body = '{"dealId":"d1","title":"Café"}';
		const signature =
			'sha256=' +
			createHmac('sha256', 's3cret').update(`1700000000000.deal.created.${body}`).digest('hex');
		expect(
			verifyNolviSignatureV2({
				rawBody: Buffer.from(body, 'utf8'),
				timestamp: '1700000000000',
				event: 'deal.created',
				signature,
				secret: 's3cret',
				nowMs: 1700000000000,
			}),
		).toBe(true);
	});

	it('rejects a wrong signature of the right length', () => {
		const wrong = SIGNATURE_V2.slice(0, -1) + (SIGNATURE_V2.endsWith('5') ? '6' : '5');
		expect(verifyNolviSignatureV2({ ...valid, signature: wrong })).toBe(false);
	});

	it('rejects a signature of another length without throwing', () => {
		expect(verifyNolviSignatureV2({ ...valid, signature: 'sha256=abcd' })).toBe(false);
		expect(verifyNolviSignatureV2({ ...valid, signature: `${SIGNATURE_V2}00` })).toBe(false);
	});

	it.each([undefined, ''])('rejects an absent signature (%j)', (signature) => {
		expect(verifyNolviSignatureV2({ ...valid, signature })).toBe(false);
	});

	it('rejects a modified body', () => {
		expect(
			verifyNolviSignatureV2({ ...valid, rawBody: Buffer.from('{"event":"deal.created" }') }),
		).toBe(false);
	});

	it('rejects a relabelled event', () => {
		expect(verifyNolviSignatureV2({ ...valid, event: 'payment.received' })).toBe(false);
	});

	it('rejects another timestamp than the signed one', () => {
		expect(verifyNolviSignatureV2({ ...valid, timestamp: String(NOW_MS + 1) })).toBe(false);
	});

	it('rejects another secret', () => {
		expect(verifyNolviSignatureV2({ ...valid, secret: 'other' })).toBe(false);
	});

	it.each([
		['rawBody', undefined],
		['timestamp', undefined],
		['event', undefined],
		['secret', undefined],
		['secret', ''],
	])('rejects when %s is missing (%j)', (field, value) => {
		expect(verifyNolviSignatureV2({ ...valid, [field]: value })).toBe(false);
	});

	it('rejects a non numeric timestamp', () => {
		expect(verifyNolviSignatureV2({ ...valid, timestamp: 'yesterday' })).toBe(false);
	});

	it('accepts a delivery at the edge of the tolerance and rejects one past it', () => {
		expect(verifyNolviSignatureV2({ ...valid, nowMs: NOW_MS + TOLERANCE_MS })).toBe(true);
		expect(verifyNolviSignatureV2({ ...valid, nowMs: NOW_MS + TOLERANCE_MS + 1 })).toBe(false);
		expect(verifyNolviSignatureV2({ ...valid, nowMs: NOW_MS - TOLERANCE_MS - 1 })).toBe(false);
	});
});
