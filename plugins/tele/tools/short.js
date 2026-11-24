import { http, httpError } from '../../../lib/http.js';
import { TXT, notice, usage, btn, keyboard, esc } from '../../../lib/tele/ui.js';

const isUrl = (s) => /^https?:\/\/[^\s.]+\.[^\s]{2,}$/i.test(s);

export default {
	command: ['short', 'shortlink', 'tinyurl'],
	description: 'Pendekkan link panjang. Contoh: /short https://contoh.com/halaman/panjang',
	usage: '<link>',
	category: 'tools',
	cooldown: 5,

	async run(ctx) {
		const url = (ctx.text || ctx.message.reply_to_message?.text || '').trim().split(/\s+/)[0] || '';
		if (!isUrl(url)) {
			return ctx.reply(usage(ctx, { title: 'PENDEK LINK', cmd: 'short', args: '<link>', desc: 'Ubah link panjang jadi pendek', examples: ['short https://contoh.com/halaman/panjang'], notes: ['Link harus diawali <code>http://</code> atau <code>https://</code>.'] }), TXT);
		}

		const providers = [
			async () => (await http.get('https://tinyurl.com/api-create.php', { params: { url }, responseType: 'text' })).data,
			async () => (await http.get('https://is.gd/create.php', { params: { format: 'simple', url }, responseType: 'text' })).data,
		];
		let lastError;
		for (const run of providers) {
			try {
				const short = String(await run()).trim();
				if (!/^https?:\/\//i.test(short)) throw new Error(short.slice(0, 120) || 'Balasan server tidak valid.');
				return ctx.reply(notice('ok', 'LINK DIPENDEKKAN', `<code>${esc(short)}</code>`), {
					...TXT,
					reply_markup: keyboard([[btn.url('🔗 Buka', short, 'primary')]]),
				});
			} catch (e) {
				lastError = e;
			}
		}
		await ctx.reply(notice('err', 'GAGAL MEMENDEKKAN', esc(httpError(lastError))), TXT);
	},
};
