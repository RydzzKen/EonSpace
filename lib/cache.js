export function createCache({ ttl = 60_000, max = 500 } = {}) {
	const map = new Map(); // key -> { value, expires }
	const inflight = new Map(); // key -> Promise

	const sweeper = setInterval(() => {
		const now = Date.now();
		for (const [key, entry] of map) if (entry.expires <= now) map.delete(key);
	}, Math.max(ttl, 10_000));
	sweeper.unref?.();

	const api = {
		get(key) {
			const entry = map.get(key);
			if (!entry) return undefined;
			if (entry.expires <= Date.now()) {
				map.delete(key);
				return undefined;
			}
			return entry.value;
		},
		has: (key) => api.get(key) !== undefined,
		set(key, value, ttlMs = ttl) {
			map.delete(key);
			map.set(key, { value, expires: Date.now() + ttlMs });
			while (map.size > max) map.delete(map.keys().next().value);
			return value;
		},
		delete: (key) => map.delete(key),
		clear: () => map.clear(),
		get size() {
			return map.size;
		},
		async wrap(key, fn, ttlMs = ttl) {
			const hit = api.get(key);
			if (hit !== undefined) return hit;
			if (inflight.has(key)) return inflight.get(key);
			const job = (async () => api.set(key, await fn(), ttlMs))().finally(() => inflight.delete(key));
			inflight.set(key, job);
			return job;
		},
	};
	return api;
}
