export function createCooldown({ sweepEvery = 60_000 } = {}) {
	const map = new Map();

	const sweeper = setInterval(() => {
		const now = Date.now();
		for (const [key, until] of map) if (until <= now) map.delete(key);
	}, sweepEvery);
	sweeper.unref?.();

	const left = (key) => Math.max(0, Math.ceil(((map.get(key) || 0) - Date.now()) / 1000));

	return {
		left,
		hit(key, seconds) {
			if (!seconds || seconds <= 0) return 0;
			const remaining = left(key);
			if (remaining > 0) return remaining;
			map.set(key, Date.now() + seconds * 1000);
			return 0;
		},
		reset: (key) => map.delete(key),
		clear: () => map.clear(),
		get size() {
			return map.size;
		},
	};
}
