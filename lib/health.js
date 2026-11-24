import { monitorEventLoopDelay } from 'perf_hooks';

let histogram = null;

export function startHealthMonitor() {
	if (histogram) return;
	histogram = monitorEventLoopDelay({ resolution: 20 });
	histogram.enable();
	setInterval(() => histogram.reset(), 5 * 60_000).unref?.();
}

export function healthSnapshot() {
	const mem = process.memoryUsage();
	const ns = (v) => (Number.isFinite(v) ? Math.round(v / 1e4) / 100 : 0);
	return {
		uptime: process.uptime(),
		rss: mem.rss,
		heapUsed: mem.heapUsed,
		heapTotal: mem.heapTotal,
		lagMean: histogram ? ns(histogram.mean) : null,
		lagP99: histogram ? ns(histogram.percentile(99)) : null,
		lagMax: histogram ? ns(histogram.max) : null,
	};
}
