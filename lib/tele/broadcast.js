export const broadcastState = { running: false };

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const errCode = (e) => e?.code ?? e?.response?.error_code;
export const errText = (e) => e?.description ?? e?.response?.description ?? e?.message ?? String(e);
const retryAfter = (e) => e?.parameters?.retry_after ?? e?.response?.parameters?.retry_after;

const GONE =
	/bot was blocked|user is deactivated|chat not found|bot was kicked|bot is not a member|have no rights to send|peer_id_invalid|group chat was upgraded/i;
export function isGone(e) {
	const code = errCode(e);
	return code === 403 || (code === 400 && GONE.test(errText(e)));
}

/**
 * @param {object}   o
 * @param {Array}    o.targets      [{ id, ... }]
 * @param {Function} o.send         async (target) => void  (throw kalau gagal)
 * @param {number}   [o.perSecond]
 * @param {Function} [o.onProgress] (stats) => void, dipanggil tiap gelombang selesai
 * @param {Function} [o.onBlocked]  (target, alasan) => void
 * @param {Function} [o.shouldStop] () => boolean
 * @param {Function} [o.sleep]      untuk tes
 */
export async function runBroadcast({
	targets,
	send,
	perSecond = 20,
	onProgress,
	onBlocked,
	shouldStop,
	maxRetry = 3,
	sleep = defaultSleep,
}) {
	const stats = { total: targets.length, sent: 0, blocked: 0, failed: 0, done: 0, stopped: false, errors: [] };
	const size = Math.max(1, Math.floor(perSecond));

	async function one(target) {
		for (let attempt = 0; ; attempt++) {
			try {
				await send(target);
				stats.sent++;
				return;
			} catch (e) {
				if (errCode(e) === 429 && attempt < maxRetry) {
					await sleep((retryAfter(e) ?? 1) * 1000 + 500);
					continue;
				}
				if (isGone(e)) {
					stats.blocked++;
					try {
						onBlocked?.(target, errText(e));
					} catch {
					}
					return;
				}
				stats.failed++;
				if (stats.errors.length < 5) stats.errors.push(`${target.id}: ${errText(e)}`);
				return;
			}
		}
	}

	for (let i = 0; i < targets.length; i += size) {
		if (shouldStop?.()) {
			stats.stopped = true;
			break;
		}
		const startedAt = Date.now();
		await Promise.all(targets.slice(i, i + size).map(one));
		stats.done = stats.sent + stats.blocked + stats.failed;
		onProgress?.(stats);

		const more = i + size < targets.length;
		const wait = 1000 - (Date.now() - startedAt);
		if (more && wait > 0) await sleep(wait);
	}
	stats.done = stats.sent + stats.blocked + stats.failed;
	return stats;
}
