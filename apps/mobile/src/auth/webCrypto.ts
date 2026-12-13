import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

type WritableCrypto = { getRandomValues?: Crypto['getRandomValues']; subtle?: SubtleCrypto };

/**
 * Hermes has no WebCrypto. Without it supabase-js sends a plain PKCE challenge (no S256) and builds the
 * verifier with Math.random. Fill in the two calls it uses from expo-crypto (native, secure); keep any native one.
 */
export function installWebCrypto() {
  const c = (globalThis.crypto ??= {} as Crypto) as WritableCrypto;
  c.getRandomValues ??= getRandomValues as Crypto['getRandomValues'];
  c.subtle ??= {
    digest: async (algorithm: AlgorithmIdentifier, data: BufferSource) => {
      const name = typeof algorithm === 'string' ? algorithm : algorithm.name;
      if (name !== 'SHA-256') throw new Error(`webCrypto polyfill: ${name} is not supported`);
      return digest(CryptoDigestAlgorithm.SHA256, data);
    },
  } as SubtleCrypto;
}

installWebCrypto();
