import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import axios from 'axios';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
    command: ['fakedana', 'fakedan'],
    description: 'Membuat gambar screenshot fake saldo DANA dengan nominal custom.',
    category: 'maker',

    async run(ctx) {
        const text = ctx.message?.text || '';
        const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
        const args = text.split(/\s+/).slice(1);
        const nominal = (args.join(' ') || quotedText || '').trim();

        if (!nominal) {
            return ctx.reply(
                bq(
                    `<b>💸 FAKE SALDO DANA MAKER</b>\n\n` +
                    `Format salah! Silakan masukkan nominal saldo.\n\n` +
                    `<b>Contoh:</b>\n<code>/fakedana 50.000</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Memproses Fake Saldo DANA...</i>', { parse_mode: 'HTML' });

        try {
            const ASSETS_DIR = join(process.cwd(), 'assets', 'fakedana');
            const FONTS_DIR = join(ASSETS_DIR, 'fonts');
            const FONT_PATH = join(FONTS_DIR, 'PlusJakartaSans-SemiBold.ttf');
            const BG_LOCAL = join(ASSETS_DIR, 'fkedana.png');
            const EYE_LOCAL = join(ASSETS_DIR, 'eye_icon.jpg');
            const TMP_DIR = join(process.cwd(), 'tmp');

            const TTF_URL = 'https://cdn.jsdelivr.net/fontsource/fonts/plus-jakarta-sans@latest/latin-600-normal.ttf';
            const BG_URL = 'https://raw.githubusercontent.com/ryyntwx/Image-rinn/refs/heads/main/fkedana.png';
            const EYE_URL = 'https://raw.githubusercontent.com/ryyntwx/Image-rinn/refs/heads/main/IMG-20260726-WA1031.jpg';

            await mkdir(FONTS_DIR, { recursive: true });
            await mkdir(TMP_DIR, { recursive: true });

            if (!existsSync(FONT_PATH)) {
                const fontRes = await axios.get(TTF_URL, { 
                    responseType: 'arraybuffer',
                    headers: { 'User-Agent': 'Mozilla/5.0' } 
                });
                await writeFile(FONT_PATH, Buffer.from(fontRes.data));
            }

            GlobalFonts.registerFromPath(FONT_PATH, 'DANA');

            if (!existsSync(BG_LOCAL)) {
                const bgRes = await axios.get(BG_URL, { responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0' } });
                await writeFile(BG_LOCAL, Buffer.from(bgRes.data));
            }

            if (!existsSync(EYE_LOCAL)) {
                const eyeRes = await axios.get(EYE_URL, { responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0' } });
                await writeFile(EYE_LOCAL, Buffer.from(eyeRes.data));
            }

            const bgImg = await loadImage(BG_LOCAL);
            const eyeImg = await loadImage(EYE_LOCAL);

            const canvas = createCanvas(bgImg.width, bgImg.height);
            const ctxCanvas = canvas.getContext('2d');

            ctxCanvas.drawImage(bgImg, 0, 0, canvas.width, canvas.height);

            const valX = 138;
            const valY = 52;
            const maxFontSize = 37;
            const eyeGap = 7;
            const eyeScale = 1.3;

            const inputSaldo = nominal;

            let currentFontSize = maxFontSize;
            const maxAllowedWidth = canvas.width - valX - 100;

            ctxCanvas.font = `600 ${currentFontSize}px DANA`;
            let textWidth = ctxCanvas.measureText(inputSaldo).width;

            while (textWidth > maxAllowedWidth && currentFontSize > 16) {
                currentFontSize -= 2;
                ctxCanvas.font = `600 ${currentFontSize}px DANA`;
                textWidth = ctxCanvas.measureText(inputSaldo).width;
            }

            // Tulis nominal saldo
            ctxCanvas.fillStyle = '#FFFFFF';
            ctxCanvas.textAlign = 'left';
            ctxCanvas.textBaseline = 'top';
            ctxCanvas.fillText(inputSaldo, valX, valY);

            // Render ikon mata di dekat teks saldo
            const eyeHeight = currentFontSize * eyeScale;
            const eyeWidth = (eyeImg.width / eyeImg.height) * eyeHeight;
            const eyeX = valX + textWidth + eyeGap;
            const eyeY = valY + (currentFontSize - eyeHeight) / 2;

            ctxCanvas.drawImage(eyeImg, eyeX, eyeY, eyeWidth, eyeHeight);

            const outPath = join(TMP_DIR, `fakedana-${Date.now()}.png`);
            await writeFile(outPath, await canvas.encode('png'));

            // Kirim hasil gambar ke Telegram
            await ctx.replyWithPhoto(
                { source: outPath },
                {
                    caption: bq(
                        `— <b>FAKE SALDO DANA</b> —\n\n` +
                        `✎ <b>Nominal:</b> Rp ${esc(inputSaldo)}`
                    ),
                    parse_mode: 'HTML'
                }
            );

            if (existsSync(outPath)) unlinkSync(outPath);

        } catch (e) {
            console.error('[FakeDana Error]:', e);
            // Gunakan fallback edit message jika fungsi edit tersedia, atau abaikan
            if (ctx.telegram?.editMessageText) {
                await ctx.telegram.editMessageText(
                    ctx.chat.id,
                    statusMsg.message_id,
                    null,
                    bq(`❌ <b>Gagal membuat canvas Fake DANA:</b>\n${esc(e.message || String(e))}`),
                    { parse_mode: 'HTML' }
                ).catch(() => {});
            } else {
                await ctx.reply(bq(`❌ <b>Gagal membuat canvas Fake DANA:</b>\n${esc(e.message || String(e))}`), { parse_mode: 'HTML' });
            }
        }
    }
};
