import axios from 'axios';
import { bq, esc } from '../../../lib/tele/ui.js';

async function ipLookup(query) {
    try {
        const response = await axios.get(`https://whoisjson.com/api/v1/whois?domain=${encodeURIComponent(query)}`, {
            headers: {
                'Authorization': 'Token=557187f3affef2235eb0ed83a407200a08450e81deb4adead2b278af003754ca'
            }
        });

        const data = response.data;
        let result = '<b>Hasil Pencarian Domain (WHOIS):</b>\n\n';

        for (const [key, value] of Object.entries(data)) {
            const formattedKey = key.charAt(0).toUpperCase() + key.slice(1);
            if (Array.isArray(value)) {
                result += `<b>${esc(formattedKey)}:</b> ${esc(value.join(', '))}\n`;
            } else {
                result += `<b>${esc(formattedKey)}:</b> ${esc(String(value || 'N/A'))}\n`;
            }
        }

        return result;
    } catch (error) {
        throw new Error(error.response?.data?.message || error.message);
    }
}

export default {
    command: ['iplookup', 'whois', 'domain'],
    description: 'Melakukan pencarian informasi WHOIS domain.',
    category: 'internet',

    async run(ctx) {
        const text = ctx.message?.text || '';
        const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
        const args = text.split(/\s+/).slice(1);
        const query = (args.join(' ') || quotedText || '').trim();

        if (!query) {
            return ctx.reply(
                bq(
                    `<b>🔍 DOMAIN WHOIS LOOKUP</b>\n\n` +
                    `Silakan masukkan domain yang ingin dicari!\n\n` +
                    `<b>Contoh:</b>\n<code>/iplookup google.com</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang mencari informasi domain...</i>', { parse_mode: 'HTML' });

        try {
            const resultText = await ipLookup(query);
            
            // Hapus pesan loading
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            // Kirim hasil lookup
            return ctx.reply(bq(resultText), { parse_mode: 'HTML', disable_web_page_preview: true });

        } catch (err) {
            console.error('[IPLookup Error]:', err);
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                statusMsg.message_id,
                null,
                bq(`❌ <b>Gagal melakukan lookup:</b>\n${esc(err.message || String(err))}`),
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
    }
};
