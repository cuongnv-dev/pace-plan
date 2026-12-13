import { installWebCrypto } from '../webCrypto';

// Jest runs on Node, whose WebCrypto stands in for expo-crypto's native one.
const mockWebCrypto = globalThis.crypto;

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  digest: (_alg: string, data: BufferSource) => mockWebCrypto.subtle.digest('SHA-256', data),
  getRandomValues: (a: Uint32Array<ArrayBuffer>) => mockWebCrypto.getRandomValues(a),
}));

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

// Hermes has no WebCrypto: without it supabase-js sends a plain PKCE challenge and a Math.random verifier.
describe('webCrypto polyfill', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
    installWebCrypto();
  });
  afterEach(() => original && Object.defineProperty(globalThis, 'crypto', original));

  it('gives supabase-js a SHA-256 digest, so the PKCE challenge is S256', async () => {
    const hash = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'));
    expect(hex(hash)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('refuses any other algorithm instead of hashing with the wrong one', async () => {
    await expect(globalThis.crypto.subtle.digest('SHA-1', new Uint8Array(1))).rejects.toThrow('SHA-1');
  });

  it('gives secure random values for the PKCE verifier', () => {
    const a = globalThis.crypto.getRandomValues(new Uint32Array(56));
    expect(a.some((n) => n !== 0)).toBe(true);
  });

  it('keeps a native WebCrypto when the platform has one', () => {
    Object.defineProperty(globalThis, 'crypto', { value: mockWebCrypto, configurable: true, writable: true });
    installWebCrypto();
    expect(globalThis.crypto.subtle).toBe(mockWebCrypto.subtle);
  });
});
