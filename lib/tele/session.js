const DEFAULT_TTL = 5 * 60 * 1000;

export function createSessionStore({ ttl = DEFAULT_TTL, sweepEvery = 30_000 } = {}) {
	const map = new Map();

	const sweeper = setInterval(() => {
		const now = Date.now();
		for (const [key, entry] of map) if (entry.expires <= now) map.delete(key);
	}, sweepEvery);
	sweeper.unref?.();

	return {
		get(key) {
			const entry = map.get(key);
			if (!entry) return null;
			if (entry.expires <= Date.now()) {
				map.delete(key);
				return null;
			}
			return entry.data;
		},
		set(key, data, ttlMs = ttl) {
			map.set(key, { data, expires: Date.now() + ttlMs });
			return data;
		},
		touch(key, ttlMs = ttl) {
			const entry = map.get(key);
			if (entry) entry.expires = Date.now() + ttlMs;
		},
		delete(key) {
			return map.delete(key);
		},
		get size() {
			return map.size;
		},
	};
}

export const sessions = createSessionStore();
