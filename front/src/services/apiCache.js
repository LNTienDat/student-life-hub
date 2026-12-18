// TTL mặc định: 3 phút (180000ms)
const DEFAULT_TTL = 180000;
const MAX_CACHE_ENTRIES = 120;
const cache = new Map();

export function peekCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  // Refresh insertion order for basic LRU eviction
  cache.delete(key);
  cache.set(key, entry);
  return {
    value: entry.value,
    stale: Date.now() > entry.expiresAt,
    updatedAt: entry.updatedAt,
  };
}

export function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.value;
}

export function setCache(key, value, ttl = DEFAULT_TTL) {
  if (cache.has(key)) cache.delete(key);
  else if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  const now = Date.now();
  cache.set(key, { value, updatedAt: now, expiresAt: now + ttl });
}

export function clearCache(key) {
  if (key) {
    cache.delete(key);
  } else {
    cache.clear();
  }
}

export function clearCachePrefix(prefix) {
  if (!prefix) {
    cache.clear();
    return;
  }
  for (const key of [...cache.keys()]) {
    if (String(key).startsWith(prefix)) {
      cache.delete(key);
    }
  }
}
