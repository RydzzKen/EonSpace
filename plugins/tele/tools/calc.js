import { evaluate, formatNumber } from '../../../lib/calc.js';
import { TXT, notice, usage, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['calc', 'hitung', 'kalkulator'],
	description: 'Kalkulator. Contoh: /calc 2*(3+4)^2',
	usage: '<ekspresi>',
	category: 'tools',

	async run(ctx) {
		const input = (ctx.text || ctx.message.reply_to_message?.text || '').trim();
		if (!input) {
			return ctx.reply(
				usage(ctx, {
					title: 'KALKULATOR',
					cmd: 'calc',
					args: '<ekspresi>',
					desc: 'Hitung ekspresi matematika',
					examples: ['calc 12*(3+4)', 'calc 2^10', 'calc sqrt(144)+sin(pi/2)'],
					notes: ['Operator: <code>+ - * / % ^</code> dan kurung', 'Fungsi: sqrt, cbrt, abs, sin, cos, tan, log, ln, exp, round, floor, ceil, min, max, pow', 'Konstanta: <code>pi</code>, <code>e</code>', 'Pakai titik untuk desimal: <code>1.5</code>'],
				}),
				TXT
			);
		}
		try {
			const result = evaluate(input);
			await ctx.reply(notice('ok', 'HASIL', `<code>${esc(input)}</code>\n= <b>${esc(formatNumber(result))}</b>`), TXT);
		} catch (e) {
			await ctx.reply(notice('err', 'GAGAL MENGHITUNG', esc(e.message)), TXT);
		}
	},
};
