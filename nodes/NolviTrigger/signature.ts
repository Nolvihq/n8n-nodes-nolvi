import { createHmac, timingSafeEqual } from 'node:crypto';

/** A delivery whose timestamp is further than this from the local clock is rejected (replay guard). */
export const TOLERANCE_MS = 5 * 60 * 1000;

export interface SignatureInput {
	/** Body exactly as received, before any JSON parsing. */
	rawBody: Buffer | string | undefined;
	/** Value of `X-Nolvi-Timestamp`: Unix time in milliseconds. */
	timestamp: string | undefined;
	/** Value of `X-Nolvi-Event`, exactly as received. */
	event: string | undefined;
	/** Value of `X-Nolvi-Signature-V2`: `sha256=` and the hex HMAC. */
	signature: string | undefined;
	/** Signing secret returned once when the endpoint was created. Used as plain text. */
	secret: string | undefined;
	nowMs?: number;
}

/**
 * Checks `X-Nolvi-Signature-V2` = "sha256=" + hex(HMAC-SHA256(secret, `${timestamp}.${event}.${rawBody}`)).
 * Anything missing or wrong answers false, never throws.
 */
export function verifyNolviSignatureV2(input: SignatureInput): boolean {
	const { rawBody, timestamp, event, signature, secret, nowMs = Date.now() } = input;
	if (!rawBody || !timestamp || !event || !signature || !secret) return false;

	const sentMs = Number(timestamp);
	if (!Number.isFinite(sentMs) || Math.abs(nowMs - sentMs) > TOLERANCE_MS) return false;

	const expected =
		'sha256=' +
		createHmac('sha256', secret).update(`${timestamp}.${event}.`).update(rawBody).digest('hex');
	const received = Buffer.from(signature);
	const wanted = Buffer.from(expected);
	if (received.length !== wanted.length) return false;
	return timingSafeEqual(received, wanted);
}
