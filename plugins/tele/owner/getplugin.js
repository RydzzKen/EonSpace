import { readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadPlugins, pluginsDirPath } from '../../../core/tele/plugins.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url)); // .../plugins

const TELEGRAM_TEXT_LIMIT = 3500;

export default {
	command: ['getplugin', 'gp'],
	description: 'Lihat source code plugin. Contoh: /getplugin ping',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const rawInput = ctx.text;
		if (!rawInput) {
			return ctx.reply(`Contoh:\n${ctx.p}getplugin ping\n${ctx.p}getplugin owner/backup`);
		}

		const name = rawInput.endsWith('.js') ? rawInput : `${rawInput}.js`;

		if (name.includes('..') || path.isAbsolute(name)) {
			return ctx.reply('❌ Path gak valid.');
		}
		const plugins = await loadPlugins();
		const available = [...plugins.keys()];

		if (!available.includes(name)) {
			const list = available.map((v) => `• ${v}`).join('\n');
			return ctx.reply(
				`❌ *Plugin Tidak Ditemukan*\n\n${list}`,
				{ parse_mode: 'Markdown' }
			);
		}

		try {
			const target = path.join(pluginsDirPath(), name);
			const source = (await readFile(target, 'utf-8')).trim() || 'Plugin kosong.';

			if (source.length <= TELEGRAM_TEXT_LIMIT) {
				await ctx.reply(
					`📄 *Get Plugin*\nPlugin: \`${name}\`\n\n\`\`\`js\n${source}\n\`\`\``,
					{ parse_mode: 'Markdown' }
				);
			} else {
			
				await ctx.replyWithDocument(
					{ source: target, filename: path.basename(name) },
					{ caption: `📄 ${name} (terlalu panjang buat ditampilin langsung)` }
				);
			}
		} catch (e) {
			ctx.reply(`❌ Gagal baca plugin: ${e.message}`);
		}
	},
};
