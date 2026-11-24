import os from 'os';
import { TXT, panel } from '../../../lib/tele/ui.js';
import { fmtUptime, mb } from '../../../lib/format.js';

const OS_NAME = { linux: 'Linux', win32: 'Windows', darwin: 'macOS', android: 'Android' };

export default {
	command: ['ping', 'speed', 'runtime', 'uptime'],
	description: 'Cek status keaktifan bot',
	category: 'utama',
	cooldown: 5,

	async run(ctx) {
		const start = Date.now();
		const msg = await ctx.reply('🏓 <i>Pong…</i>', TXT);
		const latency = Date.now() - start;

		const load = os.loadavg()[0];
		const card = panel(
			'🏓',
			'PONG!',
			[
				['Respon', `<code>${latency} ms</code>`],
				['Uptime bot', fmtUptime(process.uptime())],
				['RAM bot', `<code>${mb(process.memoryUsage().rss)} MB</code>`],
				['Server', `${OS_NAME[os.platform()] || os.platform()} ${os.arch()} · Node ${process.version}`],
				load > 0 && ['Beban CPU', `<code>${load.toFixed(2)}</code> (${os.cpus().length} core)`],
			],
			{ sub: 'Bot aktif dan siap dipakai' }
		);

		await ctx.telegram.editMessageText(ctx.chat.id, msg.message_id, undefined, card, TXT).catch(() => ctx.reply(card, TXT));
	},
};
