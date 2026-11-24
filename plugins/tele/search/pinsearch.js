import axios from 'axios';
import { btn, keyboard, bq, esc, stack } from '../../../lib/tele/ui.js';

// Gunakan global agar cache TIDAK terhapus/reset saat /reload
global.pinCache = global.pinCache || new Map();

/** Scraper Pinterest menggunakan API Publik / API alternatif */
async function searchPinterest(query) {
    try {
        // Coba Endpoint 1: Pinterest Public API
        const res1 = await axios.get(`https://www.pinterest.com/resource/BaseSearchResource/get/`, {
            params: {
                data: JSON.stringify({
                    options: {
                        isPrefetch: false,
                        query: query,
                        scope: 'pins',
                        no_fetch_context_on_resource_hit: false
                    },
                    context: {}
                })
            },
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'X-Pinterest-PWS-Handler': 'www/[username]/[slug].js',
                'X-Requested-With': 'XMLHttpRequest'
            },
            timeout: 8000
        }).catch(() => null);

        let pins = res1?.data?.resource_response?.data?.results || [];

        // Jika Endpoint 1 diblokir/kosong, gunakan API Scraper Cadangan
        if (!pins.length) {
            const res2 = await axios.get(`https://api.agatz.xyz/api/pinterest?message=${encodeURIComponent(query)}`, {
                timeout: 10000
            }).catch(() => null);

            if (res2?.data?.status === 200 && Array.isArray(res2?.data?.data)) {
                return res2.data.data.map((item, idx) => ({
                    id: String(idx),
                    title: item.title || query,
                    url: item.images || item.image || item.direct_link,
                    link: item.link || `https://www.pinterest.com/search/pins/?q=${encodeURIComponent(query)}`
                })).filter(x => x.url);
            }
        }

        const results = [];
        for (const pin of pins) {
            const img = pin.images?.orig?.url || pin.images?.['736x']?.url || pin.images?.['474x']?.url;
            if (img) {
                results.push({
                    id: pin.id || String(Math.random()),
                    title: pin.title || pin.grid_title || pin.description || query,
                    url: img,
                    link: `https://www.pinterest.com/pin/${pin.id}/`
                });
            }
        }

        return results;
    } catch (e) {
        console.error('[pinsearch scraper error]:', e.message);
        return [];
    }
}

export default {
    command: ['pinsearch', 'pin', 'pinterestsearch'],
    description: 'Cari gambar di Pinterest. Contoh: /pin freya jkt48',
    category: 'search',

    async run(ctx) {
        const text = ctx.text;

        if (!text) {
            return ctx.reply(
                bq(`<b>⚠️ QUERY KOSONG</b>\nKetik kata kunci yang ingin dicari.\n\nContoh: <code>${ctx.p}pin freya jkt48</code>`),
                { parse_mode: 'HTML' }
            );
        }

        const waitMsg = await ctx.reply(
            bq(`🔍 <b>Mencari gambar "${esc(text)}"...</b>`),
            { parse_mode: 'HTML' }
        );

        const results = await searchPinterest(text);

        // Hapus pesan "mencari..."
        await ctx.telegram.deleteMessage(ctx.chat.id, waitMsg.message_id).catch(() => {});

        if (!results.length) {
            return ctx.reply(
                bq(`<b>❌ TIDAK DITEMUKAN</b>\nTidak ada hasil pencarian untuk "<code>${esc(text)}</code>".`),
                { parse_mode: 'HTML' }
            );
        }

        const item = results[0];
        const caption = stack(
            bq(`🖼️ <b>PINTEREST SEARCH</b>\n<i>Query: ${esc(text)}</i>`),
            bq(`<b>Title:</b> ${esc(item.title)}`),
            bq(`📌 1 dari ${results.length} hasil`)
        );

        // Kirim foto pertama terlebih dahulu untuk mendapatkan ID pesan
        const sentMsg = await ctx.replyWithPhoto(item.url, {
            caption,
            parse_mode: 'HTML'
        });

        // Simpan sesi pencarian berdasarkan (chatId:messageId)
        const cacheKey = `${ctx.chat.id}:${sentMsg.message_id}`;
        global.pinCache.set(cacheKey, { query: text, results, index: 0 });

        // Pasang inline keyboard navigasi setelah pesan terkirim
        const replyMarkup = keyboard([
            [
                btn.cb('◀️ Prev', `pin:nav:${cacheKey}:prev`),
                btn.cb('Next ▶️', `pin:nav:${cacheKey}:next`)
            ],
            [
                btn.url('🔗 Buka di Pinterest', item.link),
                btn.cb('📦 Kirim 5 Album', `pin:album:${cacheKey}`)
            ]
        ]);

        await ctx.telegram.editMessageReplyMarkup(
            ctx.chat.id,
            sentMsg.message_id,
            undefined,
            replyMarkup
        ).catch(() => {});
    },

    action: /^pin:/,
    async onAction(ctx) {
        const data = ctx.callbackQuery.data.split(':');
        const type = data[1];
        const cacheKey = `${data[2]}:${data[3]}`;
        const dir = data[4];

        const session = global.pinCache.get(cacheKey);

        if (!session) {
            return ctx.answerCbQuery('Sesi pencarian ini sudah kadaluarsa. Silakan cari ulang dengan /pin', { show_alert: true });
        }

        // ── 1. Fitur Kirim 5 Gambar Sebagai Album ──
        if (type === 'album') {
            await ctx.answerCbQuery('📦 Mengirim 5 gambar album...');
            const albumItems = session.results.slice(0, 5).map((item) => ({
                type: 'photo',
                media: item.url,
                caption: `📌 <a href="${item.link}">${esc(item.title)}</a>`,
                parse_mode: 'HTML'
            }));

            return ctx.replyWithMediaGroup(albumItems);
        }

        // ── 2. Fitur Navigasi Next / Prev ──
        if (type === 'nav') {
            if (dir === 'next') {
                session.index = (session.index + 1) % session.results.length;
            } else if (dir === 'prev') {
                session.index = (session.index - 1 + session.results.length) % session.results.length;
            }

            const item = session.results[session.index];
            const caption = stack(
                bq(`🖼️ <b>PINTEREST SEARCH</b>\n<i>Query: ${esc(session.query)}</i>`),
                bq(`<b>Title:</b> ${esc(item.title)}`),
                bq(`📌 ${session.index + 1} dari ${session.results.length} hasil`)
            );

            const replyMarkup = keyboard([
                [
                    btn.cb('◀️ Prev', `pin:nav:${cacheKey}:prev`),
                    btn.cb('Next ▶️', `pin:nav:${cacheKey}:next`)
                ],
                [
                    btn.url('🔗 Buka di Pinterest', item.link),
                    btn.cb('📦 Kirim 5 Album', `pin:album:${cacheKey}`)
                ]
            ]);

            await ctx.answerCbQuery();

            try {
                await ctx.telegram.editMessageMedia(
                    ctx.chat.id,
                    ctx.callbackQuery.message.message_id,
                    undefined,
                    {
                        type: 'photo',
                        media: item.url,
                        caption,
                        parse_mode: 'HTML'
                    },
                    { reply_markup: replyMarkup }
                );
            } catch (e) {
                // Jika gambar gagal diedit
                console.error('[pin edit media error]:', e.message);
            }
        }
    }
};
