import { TXT, notice, usage, bq, esc } from '../../../lib/tele/ui.js';

export default {
	command: ['base64', 'b64'],
	description: 'Encode / decode Base64. Contoh: /base64 enc halo dunia',
	usage: 'enc|dec <teks>',
	category: 'tools',

	async run(ctx) {
		const [mode = '', ...rest] = ctx.args;
		const m = mode.toLowerCase();
		const replied = ctx.message.reply_to_message;
		const input = (rest.join(' ') || replied?.text || '').trim();

		if (!['enc', 'encode', 'dec', 'decode'].includes(m) || !input) {
			return ctx.reply(usage(ctx, { title: 'BASE64', cmd: 'base64', args: 'enc|dec <teks>', desc: 'Ubah teks ke / dari Base64', examples: ['base64 enc halo dunia', 'base64 dec aGFsbyBkdW5pYQ=='], notes: ['Bisa juga balas pesan lalu ketik <code>base64 enc</code>.'] }), TXT);
		}
		if (m.startsWith('enc')) {
			return ctx.reply(bq(`<b>🔐 BASE64 ENCODE</b>\n<code>${esc(Buffer.from(input, 'utf8').toString('base64'))}</code>`), TXT);
		}
		const compact = input.replace(/\s+/g, '');
		if (!/^[A-Za-z0-9+/_-]+={0,2}$/.test(compact)) return ctx.reply(notice('err', 'BUKAN BASE64', 'Teks mengandung karakter yang tidak valid.'), TXT);
		const out = Buffer.from(compact.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
		await ctx.reply(bq(`<b>🔓 BASE64 DECODE</b>\n<code>${esc(out.slice(0, 3500))}</code>`), TXT);
	},
};
