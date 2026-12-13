const PIN_STORAGE_PREFIX = 'catatku_pin_hash_v1_';

function getPinStorageKey(userId: string | null): string {
  return `${PIN_STORAGE_PREFIX}${userId || 'guest'}`;
}

export async function hashPinCode(pin: string): Promise<string> {
  const clean = pin.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(`catatku:${clean}`);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback deterministic hash for non-HTTPS local preview
  let h = 2166136261;
  for (let i = 0; i < clean.length; i++) {
    h ^= clean.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv1a_${(h >>> 0).toString(16)}`;
}

export function hasPinConfigured(userId: string | null): boolean {
  try {
    return Boolean(localStorage.getItem(getPinStorageKey(userId)));
  } catch {
    return false;
  }
}

export async function saveUserPin(userId: string | null, pin: string): Promise<void> {
  const hash = await hashPinCode(pin);
  localStorage.setItem(getPinStorageKey(userId), hash);
}

export function clearUserPin(userId: string | null): void {
  try {
    localStorage.removeItem(getPinStorageKey(userId));
  } catch {
    // Ignore
  }
}

export async function verifyUserPin(userId: string | null, pin: string): Promise<boolean> {
  try {
    const expected = localStorage.getItem(getPinStorageKey(userId));
    if (!expected) return true;
    const actual = await hashPinCode(pin);
    return actual === expected;
  } catch {
    return false;
  }
}
