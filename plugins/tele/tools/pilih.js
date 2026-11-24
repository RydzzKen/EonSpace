import { TXT, usage, notice, bq, esc, truncate } from '../../../lib/tele/ui.js';
import { splitOptions } from '../../../lib/args.js';
import { pick, uniq } from '../../../lib/utils.js';
import { textOrReply } from '../../../lib/tele/telegram.js';

export default {
	command: ['pilih', 'pick', 'choose'],
	description: 'Bot memilihkan satu dari beberapa pilihan. Contoh: /pilih nasi goreng | mie ayam | soto',
	usage: '<pilihan 1> | <pilihan 2> | ...',
	category: 'tools',
	cooldown: 2,

	async run(ctx) {
		const seen = new Set();
		const options = splitOptions(textOrReply(ctx)).filter((o) => !seen.has(o.toLowerCase()) && seen.add(o.toLowerCase()));

		if (options.length < 2) {
			return ctx.reply(
				usage(ctx, {
					title: 'PILIH',
					cmd: 'pilih',
					args: '<a> | <b> | <c>',
					desc: 'Bingung memutuskan? Biar bot yang memilih',
					examples: ['pilih nasi goreng | mie ayam | soto', 'pilih tidur atau main game'],
					notes: ['Pisahkan pilihan dengan <code>|</code>, koma, atau kata <code>atau</code>. Minimal 2 pilihan.'],
				}),
				TXT
			);
		}
		if (options.length > 20) return ctx.reply(notice('warn', 'TERLALU BANYAK PILIHAN', 'Maksimal 20 pilihan.'), TXT);

		const chosen = pick(options);
		await ctx.reply(bq(`<b>🎯 AKU PILIH</b>\n<b>${esc(truncate(chosen, 150))}</b>`) + '\n' + bq(`Dari ${options.length} pilihan: ${options.map((o) => esc(truncate(o, 30))).join(', ')}`, { expandable: true }), TXT);
	},
};
