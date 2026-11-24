import { TXT, notice, esc } from '../../../lib/tele/ui.js';
import { getLoadReport } from '../../../core/tele/plugins.js';

export default {
	command: ['reload', 'refresh'],
	description: 'Muat ulang semua plugin dan perbarui daftar command',
	category: 'owner',
	owner: true,
	cooldown: 5,

	async run(ctx, { bot }) {
		const started = Date.now();
		const plugins = await bot.context.reloadPlugins();
		const { failed } = getLoadReport();
		const summary = `<b>${plugins.size}</b> plugin · <b>${bot.context.registry.size}</b> command · ${Date.now() - started} ms`;
		if (!failed.length) return ctx.reply(notice('ok', 'RELOAD SELESAI', summary), TXT);
		const lines = failed.slice(0, 5).map((f) => `• <code>${esc(f.file)}</code>: ${esc(f.error)}`).join('\n');
		await ctx.reply(notice('warn', 'RELOAD SELESAI, ADA YANG GAGAL', `${summary}\n<b>${failed.length}</b> plugin gagal dimuat:\n${lines}`), TXT);
	},
};
