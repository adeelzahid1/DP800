import { CONTENT_CACHE_NAME, cachedJson, networkFirstJson, prefetch } from './content-cache';

describe('content-cache', () => {
  let n = 0;
  /** Unique URL per test: the module remembers which URLs it already revalidated. */
  const url = () => `content/__spec-${Date.now()}-${n++}.json`;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const flush = () => new Promise((r) => setTimeout(r, 20));

  let cache: Cache;
  beforeEach(async () => {
    cache = await caches.open(CONTENT_CACHE_NAME);
  });
  afterEach(async () => {
    for (const req of await cache.keys()) {
      if (req.url.includes('__spec-')) await cache.delete(req);
    }
  });

  it('fetches on a miss and stores the response', async () => {
    const u = url();
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async () => json({ v: 1 }));
    expect(await cachedJson<{ v: number }>(u)).toEqual({ v: 1 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    await flush();
    expect(await (await cache.match(u))?.json()).toEqual({ v: 1 });
  });

  it('serves a cached copy instantly and refreshes it in the background once', async () => {
    const u = url();
    await cache.put(u, json({ v: 'old' }));
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async () => json({ v: 'new' }));
    expect(await cachedJson<{ v: string }>(u)).toEqual({ v: 'old' });
    await flush();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await (await cache.match(u))?.json()).toEqual({ v: 'new' });
    // Same session: no second revalidation.
    expect(await cachedJson<{ v: string }>(u)).toEqual({ v: 'new' });
    await flush();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps the cached copy when the refresh fails', async () => {
    const u = url();
    await cache.put(u, json({ v: 'old' }));
    spyOn(window, 'fetch').and.callFake(async () => json({}, 500));
    expect(await cachedJson<{ v: string }>(u)).toEqual({ v: 'old' });
    await flush();
    expect(await (await cache.match(u))?.json()).toEqual({ v: 'old' });
  });

  it('rejects on an HTTP error with nothing cached, and caches nothing', async () => {
    const u = url();
    spyOn(window, 'fetch').and.callFake(async () => json({}, 404));
    await expectAsync(cachedJson(u)).toBeRejected();
    expect(await cache.match(u)).toBeUndefined();
  });

  it('networkFirstJson prefers the network and falls back to the cache offline', async () => {
    const u = url();
    await cache.put(u, json({ v: 'cached' }));
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async () => json({ v: 'fresh' }));
    expect(await networkFirstJson<{ v: string }>(u)).toEqual({ v: 'fresh' });
    await flush();
    fetchSpy.and.callFake(async () => {
      throw new TypeError('offline');
    });
    expect(await networkFirstJson<{ v: string }>(u)).toEqual({ v: 'fresh' });
  });

  it('prefetch downloads only what is missing', async () => {
    const have = url();
    const missingA = url();
    const missingB = url();
    await cache.put(have, json({ v: 0 }));
    const fetchSpy = spyOn(window, 'fetch').and.callFake(async () => json({ v: 1 }));
    expect(await prefetch([have, missingA, missingB])).toBe(2);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(await cache.match(missingA)).toBeDefined();
    expect(await cache.match(missingB)).toBeDefined();
  });
});
