import { unlink } from 'fs/promises';
import path from 'path';
import { pluginsDirPath } from '../../../core/tele/plugins.js';

export default {
	command: 'delplugin',
	description: 'Hapus plugin. Contoh: /delplugin ping.js',
	category: 'owner',
	owner: true,

	async run(ctx, { bot }) {
		const name = ctx.text;
		if (!name) return ctx.reply(`Contoh: ${ctx.p}delplugin ping.js atau ${ctx.p}delplugin owner/ping.js`);
		// plugin inti: menu, serta semua plugin yang mengatur akses (folder owner)
		const core = ['menu.js', 'main/menu.js'];
		if (core.includes(name) || name.startsWith('owner/') || name.split('/').pop().startsWith('owner-')) {
			return ctx.reply('❌ Plugin inti gak boleh dihapus lewat command ini.');
		}
		if (!name.endsWith('.js') || name.includes('..') || path.isAbsolute(name)) {
			return ctx.reply('❌ Nama file gak valid.');
		}

		const target = path.join(pluginsDirPath(), name);
		try {
			await unlink(target);
			await bot.context.reloadPlugins();
			ctx.reply(`🗑️ Plugin *${name}* dihapus & reload selesai.`, {
				parse_mode: 'Markdown',
			});
		} catch (e) {
			ctx.reply(`❌ Gagal hapus: ${e.message}`);
		}
	},
};
