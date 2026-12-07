const enc = new TextEncoder();
const dec = new TextDecoder();

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  bytes.forEach((b) => binary += String.fromCharCode(b));
  return btoa(binary);
}
function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
function randomBytes(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length));
}

async function derivePasswordKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]
  );
}

export type EncryptedPackage = {
  version: 1;
  algorithm: "AES-256-GCM";
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  originalName?: string;
  mimeType?: string;
};

export async function encryptBytes(data: ArrayBuffer, password: string, metadata: { originalName?: string; mimeType?: string } = {}): Promise<EncryptedPackage> {
  if (password.length < 10) throw new Error("Use a passphrase with at least 10 characters.");
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await derivePasswordKey(password, salt);
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
  return {
    version: 1, algorithm: "AES-256-GCM", kdf: "PBKDF2-SHA-256", iterations: 310000,
    salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)),
    ...metadata
  };
}

export async function decryptBytes(pkg: EncryptedPackage, password: string): Promise<ArrayBuffer> {
  if (pkg.version !== 1 || pkg.algorithm !== "AES-256-GCM" || pkg.kdf !== "PBKDF2-SHA-256") {
    throw new Error("Unsupported or invalid encrypted package.");
  }
  const key = await derivePasswordKey(password, fromBase64(pkg.salt));
  try {
    return await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(pkg.iv) }, key, fromBase64(pkg.ciphertext));
  } catch {
    throw new Error("Decryption failed. Check your password or file integrity.");
  }
}

export async function generateRsaKeyPair(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["encrypt", "decrypt"]
  ) as CryptoKeyPair;
  const pub = await crypto.subtle.exportKey("spki", pair.publicKey);
  const priv = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  return {
    publicKey: toBase64(new Uint8Array(pub)),
    privateKey: toBase64(new Uint8Array(priv))
  };
}

export async function wrapWithPublicKey(data: ArrayBuffer, publicKeyBase64: string): Promise<string> {
  const key = await crypto.subtle.importKey("spki", fromBase64(publicKeyBase64), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
  const encrypted = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, data);
  return toBase64(new Uint8Array(encrypted));
}
export async function unwrapWithPrivateKey(ciphertext: string, privateKeyBase64: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey("pkcs8", fromBase64(privateKeyBase64), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"]);
  return crypto.subtle.decrypt({ name: "RSA-OAEP" }, key, fromBase64(ciphertext));
}

export async function protectPrivateKey(privateKeyBase64: string, passphrase: string): Promise<EncryptedPackage> {
  return encryptBytes(enc.encode(privateKeyBase64).buffer, passphrase, { originalName: "private-key.pk8" });
}
export async function unlockPrivateKey(pkg: EncryptedPackage, passphrase: string): Promise<string> {
  return dec.decode(await decryptBytes(pkg, passphrase));
}

export function packageToFile(pkg: EncryptedPackage, filename: string): void {
  const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
export async function readPackage(file: File): Promise<EncryptedPackage> {
  const value = JSON.parse(await file.text()) as EncryptedPackage;
  if (!value || typeof value.ciphertext !== "string" || typeof value.salt !== "string" || typeof value.iv !== "string") {
    throw new Error("This is not a supported encrypted package.");
  }
  return value;
}
export function downloadBytes(data: ArrayBuffer, filename: string, mime = "application/octet-stream"): void {
  const url = URL.createObjectURL(new Blob([data], { type: mime }));
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
export function bytesToText(data: ArrayBuffer): string { return dec.decode(data); }
export function textToBuffer(value: string): ArrayBuffer { return enc.encode(value).buffer; }
