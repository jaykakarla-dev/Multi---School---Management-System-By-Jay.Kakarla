/**
 * Browser WebCrypto RSA-OAEP-SHA256 helper for encrypting credentials
 * against the server's ephemeral SPKI public key before POST /api/v1/auth/encrypted-login.
 */
function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

export async function encryptCredentialsWithSpki(
  spkiBase64: string,
  payload: Record<string, unknown>
): Promise<string | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return null;
  }
  try {
    const key = await window.crypto.subtle.importKey(
      'spki',
      base64ToArrayBuffer(spkiBase64),
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['encrypt']
    );
    const encoded = new TextEncoder().encode(JSON.stringify(payload));
    const encrypted = await window.crypto.subtle.encrypt({ name: 'RSA-OAEP' }, key, encoded);
    return arrayBufferToBase64(encrypted);
  } catch {
    return null;
  }
}
