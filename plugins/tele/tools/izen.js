import { bq, esc } from '../../../lib/tele/ui.js';

export default {
    command: ['izen', 'skiplink'],
    description: 'Bypass / lewati shortlink IzenLOL. Contoh: /izen https://sfl.gl/xxxxx',
    category: 'tools',

    async run(ctx) {
        // Mengambil argumen link setelah perintah
        const text = ctx.text;

        if (!text) {
            return ctx.reply(
                bq(`<b>⚠️ FORMAT SALAH</b>\nMasukkan link shortlink setelah perintah.\n\nContoh: <code>${ctx.p}izen https://sfl.gl/xxxxx</code>`),
                { parse_mode: 'HTML' }
            );
        }

        const waitMsg = await ctx.reply(
            bq(`⏳ <b>Memproses bypass link...</b>`),
            { parse_mode: 'HTML' }
        );

        try {
            const api = `https://anabot.my.id/api/tools/izenLOL?url=${encodeURIComponent(text)}&apikey=freeApikey`;
            const res = await fetch(api);

            if (!res.ok) {
                throw new Error(`HTTP Error Status: ${res.status}`);
            }

            const json = await res.json();

            // Memastikan data hasil API tersedia
            const resultUrl = json?.data?.result?.result || json?.data?.result || json?.result;

            if (!resultUrl) {
                throw new Error(json?.message || json?.msg || 'Gagal melewati shortlink.');
            }

            // Hapus pesan loading
            await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

            // Kirim hasil link yang sudah di-bypass
            await ctx.reply(
                bq(
                    `<b>🔓 SKIPLINK / BYPASS RESULT</b>\n\n` +
                    `<b>Link Asli:</b>\n<code>${esc(resultUrl)}</code>`
                ),
                { 
                    parse_mode: 'HTML',
                    link_preview_options: { is_disabled: false }
                }
            );
        } catch (e) {
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                waitMsg.message_id,
                undefined,
                bq(`<b>❌ GAGAL BYPASS</b>\n${esc(e.message)}`),
                { parse_mode: 'HTML' }
            ).catch(() => {
                ctx.reply(bq(`<b>❌ GAGAL BYPASS:</b> ${esc(e.message)}`), { parse_mode: 'HTML' });
            });
        }
    }
};
