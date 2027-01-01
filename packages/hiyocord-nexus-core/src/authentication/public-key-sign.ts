/**
 * Public key signature for Nexus-ServiceWorker authentication
 * Replaces HMAC-based authentication with asymmetric cryptography
 */

import { getAlgorithm, type AlgorithmName } from './signature-algorithm';

/**
 * Concatenate multiple Uint8Arrays
 */
const concatBuffers = (buffers: Uint8Array[]) => {
  const totalLength = buffers.reduce((sum, b) => sum + b.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const b of buffers) {
    result.set(b, offset);
    offset += b.length;
  }
  return result;
};

/** Headers covered by the signature */
const SIGNED_HEADERS = [
  'x-hiyocord-algorithm',
  'x-hiyocord-manifest-id',
  'x-hiyocord-timestamp',
  'x-signature-ed25519',
  'x-signature-timestamp',
];

/** What the request does. A `Request` can be passed as is */
export type RequestTarget = Pick<Request, 'method' | 'url'>;

/**
 * Create signing payload from target, headers and body
 *
 * The target is included so that a signature cannot be reused for another operation or another service.
 * The scheme is not included because TLS may be terminated in front of the receiver.
 */
export const createSigningPayload = (
  { method, url }: RequestTarget,
  headers: Record<string, string>,
  body: ArrayBuffer | undefined
): ArrayBuffer => {
  const { host, pathname, search } = new URL(url);
  const values = new Map(Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]));
  const head = [
    `${method.toUpperCase()} ${host}${pathname}${search}`,
    ...SIGNED_HEADERS.map(key => `${key}:${values.get(key) ?? ''}`),
  ].join('\n');
  return concatBuffers([new TextEncoder().encode(`${head}\n\n`), new Uint8Array(body ?? new ArrayBuffer(0))]).buffer;
};

/**
 * Sign request with private key
 * @param algorithm Algorithm name (e.g., "ed25519")
 * @param privateKey Base64-encoded private key
 * @param target Method and URL of the request
 * @param headers Request headers
 * @param body Request body
 * @returns Headers with signature and metadata
 */
export const signRequest = async (
  algorithm: AlgorithmName,
  privateKey: string,
  target: RequestTarget,
  headers: Record<string, string>,
  body: ArrayBuffer | undefined
): Promise<Record<string, string>> => {
  const headersWithTimestamp = {
    ...headers,
    'X-Hiyocord-Timestamp': Date.now().toString(),
    'X-Hiyocord-Algorithm': algorithm,
  };

  const payload = createSigningPayload(target, headersWithTimestamp, body);
  const signature = await getAlgorithm(algorithm).sign(privateKey, payload);

  return {
    ...headersWithTimestamp,
    'X-Hiyocord-Signature': signature,
  };
};

/**
 * Verify request signature with public key
 * @param algorithm Algorithm name (e.g., "ed25519")
 * @param publicKey Base64-encoded public key
 * @param target Method and URL of the received request
 * @param headers Request headers (must include X-Hiyocord-Signature, X-Hiyocord-Timestamp)
 * @param body Request body
 * @returns true if signature is valid
 */
export const verifyRequest = async (
  algorithm: AlgorithmName,
  publicKey: string,
  target: RequestTarget,
  headers: Record<string, string>,
  body: ArrayBuffer | undefined
): Promise<boolean> => {
  const getHeader = (name: string) => Object.entries(headers)
      .filter(([k, _]) => k.toLowerCase() === name.toLowerCase())
      .map(([_, v]) => v)
      .find(() => true);
  const signature = getHeader("x-hiyocord-signature");
  const timestamp = getHeader("x-hiyocord-timestamp");

  if (!signature || !timestamp) {
    console.warn(`rejected request with missing signature or timestamp: timestamp=${timestamp} signature=${signature}`);
    return false;
  }

  // Verify timestamp (prevent replay attacks - 60 second window)
  const now = Date.now();
  const requestTime = parseInt(timestamp, 10);
  if (isNaN(requestTime) || Math.abs(now - requestTime) > 60_000) {
    console.warn(`rejected request with invalid timestamp: ${timestamp}`);
    return false;
  }

  try {
    const payload = createSigningPayload(target, headers, body);
    const algo = getAlgorithm(algorithm);
    return await algo.verify(publicKey, signature, payload);
  } catch {
    return false;
  }
};
