/**
 * Persistent cache for content JSON (lessons, question banks, flashcards) in
 * the browser's Cache Storage — far roomier than localStorage (which is capped
 * around 5 MB and already holds learner progress) and asynchronous, so it never
 * blocks the page.
 *
 * - `cachedJson`: stale-while-revalidate. A cached copy is returned instantly;
 *   the file is re-checked with the server in the background (at most once per
 *   session) and the cache updated, so a new deployment shows up on the next
 *   visit.
 * - `networkFirstJson`: for the manifest — always fresh when online, cached copy
 *   as a fallback.
 * - `prefetch`: quietly downloads files that aren't cached yet.
 *
 * Everything degrades to plain fetch when Cache Storage isn't available.
 */

/**
 * Bump when new code can't read the content files already on learners' devices.
 * v2: explanations name options as [[b]] instead of by a fixed letter.
 */
export const CONTENT_CACHE_NAME = 'dp800-content-v2';
const OLD_CACHE_NAMES = ['dp800-content-v1'];

let cachePromise: Promise<Cache | null> | null = null;
const revalidated = new Set<string>();

function openCache(): Promise<Cache | null> {
  if (!cachePromise) {
    cachePromise = (async () => {
      try {
        if (!('caches' in globalThis)) return null;
        for (const name of OLD_CACHE_NAMES) void caches.delete(name).catch(() => false);
        return await caches.open(CONTENT_CACHE_NAME);
      } catch {
        return null; // e.g. storage blocked in private mode
      }
    })();
  }
  return cachePromise;
}

async function fetchOk(url: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res;
}

async function store(cache: Cache | null, url: string, res: Response): Promise<void> {
  if (!cache) return;
  try {
    await cache.put(url, res);
  } catch {
    // quota exceeded or similar — the app still works from the network
  }
}

function revalidate(cache: Cache, url: string): void {
  if (revalidated.has(url)) return;
  revalidated.add(url);
  void fetchOk(url, { cache: 'no-cache' })
    .then((res) => store(cache, url, res))
    .catch(() => revalidated.delete(url));
}

/** JSON from the cache if present (refreshed in the background), else from the network. */
export async function cachedJson<T>(url: string): Promise<T> {
  const cache = await openCache();
  if (cache) {
    try {
      const hit = await cache.match(url);
      if (hit) {
        revalidate(cache, url);
        return (await hit.json()) as T;
      }
    } catch {
      // fall through to the network
    }
  }
  // no-cache: the browser's HTTP cache may still hold a file from before a deployment.
  const res = await fetchOk(url, { cache: 'no-cache' });
  void store(cache, url, res.clone());
  revalidated.add(url);
  return (await res.json()) as T;
}

/** JSON from the network (cached for offline use), falling back to the cached copy. */
export async function networkFirstJson<T>(url: string): Promise<T> {
  const cache = await openCache();
  try {
    const res = await fetchOk(url, { cache: 'no-cache' });
    void store(cache, url, res.clone());
    return (await res.json()) as T;
  } catch (e) {
    const hit = cache ? await cache.match(url).catch(() => undefined) : undefined;
    if (hit) return (await hit.json()) as T;
    throw e;
  }
}

/** Download, a few at a time, the URLs that aren't cached yet. Resolves to how many were fetched. */
export async function prefetch(urls: readonly string[], concurrency = 2): Promise<number> {
  const cache = await openCache();
  if (!cache) return 0;
  const missing: string[] = [];
  for (const url of urls) {
    if (!(await cache.match(url).catch(() => undefined))) missing.push(url);
  }
  let next = 0;
  let fetched = 0;
  const worker = async () => {
    while (next < missing.length) {
      const url = missing[next++];
      try {
        await store(cache, url, await fetchOk(url, { cache: 'no-cache' }));
        revalidated.add(url);
        fetched++;
      } catch {
        // skip; it will be fetched on demand
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, worker));
  return fetched;
}
