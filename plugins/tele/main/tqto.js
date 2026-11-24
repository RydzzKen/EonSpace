import config from '../../../config.js';
import { btn, keyboard, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['owner', 'creator', 'dev', 'tqto'],
	description: 'Info pembuat bot ini',
	category: 'utama',
	noPrefix: false, // "owner" sering muncul di obrolan biasa

	async run(ctx, { plugins }) {
		const menu = plugins?.get('main/menu.js');
		if (menu?.showInfo) return menu.showInfo(ctx, { plugins });

		await ctx.reply(
			`👨‍💻 <b>Tentang ${esc(config.botName)}</b>\n\n` +
				`Bot ini dibuat &amp; dikembangin sama <b>${esc(config.author)}</b>.`,
			{
				parse_mode: 'HTML',
				reply_markup: keyboard([
					[
						btn.url('Telegram', config.telegram, 'primary'),
						btn.url('Instagram', config.instagram, 'danger'),
					],
				]),
			}
		);
	},
};
