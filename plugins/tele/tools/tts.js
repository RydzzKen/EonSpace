import config from '../../../config.js';
import { getBuffer, httpError } from '../../../lib/http.js';
import { LANGS, langCode, googleLang } from '../../../lib/tele/langs.js';
import { TXT, notice, usage, esc } from '../../../lib/tele/ui.js';

const MAX = 200;

export default {
	command: ['tts', 'suara', 'texttospeech'],
	description: 'Ubah teks jadi suara. Contoh: /tts id Halo semuanya',
	usage: '[kode bahasa] <teks>',
	category: 'tools',
	cooldown: 6,

	async run(ctx) {
		let args = ctx.args;
		let lang = null;
		if (args[0] && langCode(args[0]) && (args.length > 1 || ctx.message.reply_to_message)) {
			lang = langCode(args[0]);
			args = args.slice(1);
		}
		lang ||= langCode(config.tools?.ttsLang) || 'id';
		const replied = ctx.message.reply_to_message;
		const text = (args.join(' ') || replied?.text || replied?.caption || '').replace(/\s+/g, ' ').trim();

		if (!text) {
			return ctx.reply(usage(ctx, { title: 'TEKS KE SUARA', cmd: 'tts', args: '[kode bahasa] <teks>', desc: `Tanpa kode bahasa dipakai bahasa ${LANGS[lang]}`, examples: ['tts Halo semuanya', 'tts en Good morning', 'tts ja こんにちは'], notes: [`Maksimal ${MAX} karakter.`] }), TXT);
		}
		if (text.length > MAX) return ctx.reply(notice('warn', 'TERLALU PANJANG', `Maksimal ${MAX} karakter, kamu menulis ${text.length}.`), TXT);

		try {
			const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${googleLang(lang)}&q=${encodeURIComponent(text)}`;
			const { buffer, type } = await getBuffer(url, { headers: { Referer: 'https://translate.google.com/' } });
			if (!/audio|octet/i.test(type) || buffer.length < 200) throw new Error('Server tidak mengembalikan audio.');
			await ctx.replyWithAudio({ source: buffer, filename: 'tts.mp3' }, { title: 'Text to Speech', performer: config.botName, caption: `<blockquote>🔊 <b>${esc(LANGS[lang])}</b>\n${esc(text)}</blockquote>`, parse_mode: 'HTML' });
		} catch (e) {
			await ctx.reply(notice('err', 'GAGAL MEMBUAT SUARA', esc(httpError(e))), TXT);
		}
	},
};
