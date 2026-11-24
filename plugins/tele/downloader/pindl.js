import axios from 'axios';
import * as cheerio from 'cheerio';
import { bq, esc, truncate } from '../../../lib/tele/ui.js';

async function pindl(url) {
    try {
        let a = await axios.get(url, {
            headers: {
                'User-Agent': "Mozilla/5.0 (Linux; Android 12; SAMSUNG SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/17.0 Chrome/96.0.4664.104 Mobile Safari/537.36",
                'Accept-Language': 'id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7',
            }
        });

        let $ = cheerio.load(a.data);
        let x = $('script[data-test-id="leaf-snippet"]').text();
        let y = $('script[data-test-id="video-snippet"]').text();

        let g = {
            status: true,
            isVideo: y ? true : false,
            info: x ? JSON.parse(x) : null,
            image: x ? JSON.parse(x).image : '',
            video: y ? JSON.parse(y).contentUrl : ''
        };

        return g;
    } catch (e) {
        return {
            status: false,
            mess: "failed download"
        };
    }
}

export default {
    command: ['pindl', 'pinterest'],
    description: 'Download foto atau video dari link Pinterest. Contoh: /pindl <url>',
    category: 'downloader',

    async run(ctx) {
        // Mengambil teks argumen setelah command
        const text = ctx.text;
        
        if (!text) {
            return ctx.reply(
                bq(`<b>⚠️ FORMAT SALAH</b>\nKirimkan link Pinterest setelah perintah.\nContoh: <code>${ctx.p}pindl https://pin.it/...</code>`),
                { parse_mode: 'HTML' }
            );
        }

        // Validasi sederhana apakah itu link pinterest
        if (!/^https?:\/\/(pin\.it|www\.pinterest\.\w+|pinterest\.\w+)/i.test(text)) {
            return ctx.reply(
                bq(`<b>⚠️ LINK TIDAK VALID</b>\nPastikan tautan yang dimasukkan adalah link resmi dari Pinterest.`),
                { parse_mode: 'HTML' }
            );
        }

        const processingMsg = await ctx.reply(
            bq(`⏳ <b>Sedang memproses…</b>\nMengambil data dari Pinterest.`),
            { parse_mode: 'HTML' }
        );

        try {
            const result = await pindl(text);

            if (!result.status) {
                return ctx.telegram.editMessageText(
                    ctx.chat.id,
                    processingMsg.message_id,
                    undefined,
                    bq(`<b>❌ GAGAL MENGUNDUH</b>\nPastikan link aktif, publik, dan dapat diakses.`),
                    { parse_mode: 'HTML' }
                );
            }

            // Hapus pesan loading
            await ctx.telegram.deleteMessage(ctx.chat.id, processingMsg.message_id).catch(() => {});

            if (result.isVideo && result.video) {
                await ctx.replyWithVideo(result.video, {
                    caption: bq(`✅ <b>Video Pinterest berhasil diunduh</b>`),
                    parse_mode: 'HTML'
                });
            } else if (result.image) {
                await ctx.replyWithPhoto(result.image, {
                    caption: bq(`✅ <b>Foto Pinterest berhasil diunduh</b>`),
                    parse_mode: 'HTML'
                });
            } else {
                await ctx.reply(
                    bq(`<b>⚠️ TIDAK ADA MEDIA</b>\nMedia tidak ditemukan pada tautan tersebut.`),
                    { parse_mode: 'HTML' }
                );
            }
        } catch (e) {
            console.error('[pindl plugin error]:', e);
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                processingMsg.message_id,
                undefined,
                bq(`<b>❌ TERJADI KESALAHAN</b>\nGagal memproses permintaan unduhan.`),
                { parse_mode: 'HTML' }
            ).catch(() => {
                ctx.reply(bq(`<b>❌ TERJADI KESALAHAN</b>`), { parse_mode: 'HTML' });
            });
        }
    }
};
