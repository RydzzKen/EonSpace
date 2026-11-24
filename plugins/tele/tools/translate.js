import { translate } from 'bing-translate-api';
import { bq, esc } from '../../../lib/tele/ui.js';

const LANGUAGES = {
  'id': 'Indonesia',
  'en': 'Inggris',
  'ja': 'Jepang',
  'ko': 'Korea',
  'zh-Hans': 'Mandarin',
  'ar': 'Arab',
  'ms': 'Melayu',
  'th': 'Thailand',
  'vi': 'Vietnam',
  'hi': 'Hindi',
  'jv': 'Jawa',
  'su': 'Sunda',
  'es': 'Spanyol',
  'fr': 'Prancis',
  'de': 'Jerman',
  'it': 'Italia',
  'ru': 'Rusia',
  'pt': 'Portugis',
  'nl': 'Belanda',
  'tr': 'Turki',
  'fil': 'Filipina',
  'uk': 'Ukraina'
};

export default {
    command: ['translate', 'tr'],
    description: 'Menerjemahkan teks ke berbagai bahasa menggunakan Bing Translate.',
    category: 'tools',

    async run(ctx) {
        const textMsg = ctx.message?.text || '';
        const replyMsg = ctx.message?.reply_to_message;
        const quotedText = replyMsg?.text || replyMsg?.caption || '';
        const args = textMsg.split(/\s+/).slice(1);

        let lang;
        let text;

        if (args[0] && (args[0].length === 2 || LANGUAGES[args[0]])) {
            lang = args[0];
            text = args.slice(1).join(' ');
        } else {
            lang = 'id';
            text = args.join(' ');
        }

        if (!text && quotedText) {
            text = quotedText;
        }

        if (!text) {
            let langList = Object.entries(LANGUAGES)
                .map(([code, name]) => `• <code>${code}</code> : ${esc(name)}`)
                .join('\n');

            return ctx.reply(
                bq(
                    `<b>🌐 TRANSLATOR TOOL</b>\n\n` +
                    `<b>Format Penggunaan:</b>\n` +
                    `<code>/translate &lt;kode_bahasa&gt; &lt;teks&gt;</code>\n` +
                    `atau <b>reply pesan</b> yang ingin diterjemahkan.\n\n` +
                    `<b>Contoh:</b>\n` +
                    `<code>/translate en Selamat pagi</code>\n` +
                    `<code>/translate id</code> (balas pesan)\n\n` +
                    `<b>Kode Bahasa yang Tersedia:</b>\n${langList}`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang menerjemahkan teks...</i>', { parse_mode: 'HTML' });

        try {
            let res = await translate(text, null, lang, false);
            
            let fromLang = res?.language?.from ? res.language.from : 'Auto';
            let resultText = res?.translation || res?.text;

            if (!resultText) throw new Error('Hasil terjemahan kosong');

            // Hapus pesan loading
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            let replyText = [
                '🌐 <b>HASIL TERJEMAHAN</b>',
                '',
                `• <b>Dari:</b> ${esc(fromLang.toUpperCase())}`,
                `• <b>Ke:</b> ${esc(lang.toUpperCase())}`,
                `• <b>Hasil:</b>\n<pre>${esc(resultText)}</pre>`
            ].join('\n');

            return ctx.reply(bq(replyText), { parse_mode: 'HTML' });

        } catch (e) {
            console.error('[Translate Error]:', e);
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                statusMsg.message_id,
                null,
                bq(`❌ <b>Gagal menerjemahkan teks:</b>\n${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
    }
};
