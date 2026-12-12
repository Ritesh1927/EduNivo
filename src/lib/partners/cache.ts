// Tiny per-instance TTL cache for read-heavy Partner analytics. Writes
// that change the numbers call clearPartnerCache(), and the TTL bounds
// staleness across serverless instances.

const store = new Map<string, { at: number; value: unknown }>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  store.set(key, { at: Date.now(), value });
  if (store.size > 500) store.delete(store.keys().next().value as string);
  return value;
}

export function clearPartnerCache() {
  store.clear();
}
