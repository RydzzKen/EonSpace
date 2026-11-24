import axios from 'axios';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { writeFile, mkdir, readFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { bq, esc } from '../../../lib/tele/ui.js';

const TMP_DIR = join(process.cwd(), 'tmp');
const FONTS_DIR = join(TMP_DIR, 'fonts');

const APPLE_EMOJI_JSON_URL   = 'https://media.githubusercontent.com/media/Ditzzx-vibecoder/entahlah/main/emoji-apple.json';
const APPLE_EMOJI_JSON_LOCAL = join(FONTS_DIR, 'emoji-apple-image.json');
const RIN_BG_URL = 'https://raw.githubusercontent.com/ryyntwx/allimagerin/refs/heads/main/iqc-hytam.png';
const RIN_BG_LOCAL = join(TMP_DIR, 'iqc-hytam.png');

let appleEmojiMap = null;
const emojiImageCache = new Map();

async function downloadFile(url) {
    const res = await axios.get(url, { responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0' }, maxRedirects: 5 });
    return Buffer.from(res.data);
}

function emojiToUnicode(emoji) {
    return [...emoji].map(c => c.codePointAt(0).toString(16).padStart(4, '0')).join('-');
}

async function loadAppleEmojiMap() {
    if (appleEmojiMap) return appleEmojiMap;
    await mkdir(FONTS_DIR, { recursive: true });
    if (!existsSync(APPLE_EMOJI_JSON_LOCAL)) {
        const buf = await downloadFile(APPLE_EMOJI_JSON_URL);
        await writeFile(APPLE_EMOJI_JSON_LOCAL, buf);
    }
    const raw = await readFile(APPLE_EMOJI_JSON_LOCAL, 'utf-8');
    appleEmojiMap = JSON.parse(raw);
    return appleEmojiMap;
}

async function getEmojiImage(emoji) {
    if (emojiImageCache.has(emoji)) return emojiImageCache.get(emoji);
    const map = await loadAppleEmojiMap();
    const base = emojiToUnicode(emoji);
    const variants = [
        base,
        base.replace(/-fe0f/gi, ''),
        `${base.replace(/-fe0f/gi, '')}-fe0f`,
        base.toUpperCase(),
        base.replace(/-fe0f/gi, '').toUpperCase(),
        base.replace(/-fe0f/gi, '').toUpperCase() + '-FE0F',
    ];
    let b64 = null;
    for (const v of variants) {
        if (map[v]) { b64 = map[v]; break; }
    }
    if (!b64) return null;
    const buf = Buffer.from(b64, 'base64');
    const img = await loadImage(buf);
    emojiImageCache.set(emoji, img);
    return img;
}

async function drawAppleEmoji(ctx, emoji, x, y, size) {
    const img = await getEmojiImage(emoji);
    if (!img) {
        ctx.fillText(emoji, x, y);
        return;
    }
    ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
}

const EMOJI_REGEX = /(\p{Emoji_Modifier_Base}\p{Emoji_Modifier}|\p{Emoji_Presentation}\uFE0F?|\p{Emoji}\uFE0F|[\u{1F1E0}-\u{1F1FF}]{2}|\p{Extended_Pictographic}\uFE0F?)/gu;

function measureTextCustom(ctx, text, fontSize) {
    const parts = text.split(EMOJI_REGEX);
    let totalWidth = 0;
    for (const part of parts) {
        if (!part) continue;
        EMOJI_REGEX.lastIndex = 0;
        if (EMOJI_REGEX.test(part)) {
            totalWidth += fontSize * 1.05;
        } else {
            totalWidth += ctx.measureText(part).width;
        }
        EMOJI_REGEX.lastIndex = 0;
    }
    return totalWidth;
}

async function drawTextWithEmojis(ctx, text, x, y, fontSize) {
    const parts = text.split(EMOJI_REGEX);
    let currentX = x;
    for (const part of parts) {
        if (!part) continue;
        EMOJI_REGEX.lastIndex = 0;
        if (EMOJI_REGEX.test(part)) {
            const emojiSize = fontSize * 1.05;
            const emojiCX = currentX + emojiSize / 2;
            const emojiCY = y;
            await drawAppleEmoji(ctx, part, emojiCX, emojiCY, emojiSize);
            currentX += emojiSize;
        } else {
            ctx.fillText(part, currentX, y);
            currentX += ctx.measureText(part).width;
        }
        EMOJI_REGEX.lastIndex = 0;
    }
}

function wrapText(ctx, text, maxWidth, fontSize) {
    ctx.font = `${fontSize}px InterRegular`;
    const words = text.split(" ");
    const lines = [];
    let cur = "";
    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        if (word.includes('\n')) {
            const parts = word.split('\n');
            for (let j = 0; j < parts.length; j++) {
                const test = cur + (cur ? " " : "") + parts[j];
                if (measureTextCustom(ctx, test, fontSize) > maxWidth && cur) {
                    lines.push(cur); cur = parts[j];
                } else { cur = test; }
                if (j < parts.length - 1) { lines.push(cur); cur = ""; }
            }
            continue;
        }
        const test = cur + (cur ? " " : "") + word;
        if (measureTextCustom(ctx, test, fontSize) > maxWidth && i > 0) {
            lines.push(cur); cur = word;
        } else { cur = test; }
    }
    if (cur) lines.push(cur);
    return lines;
}

export default {
    command: ['iqc', 'iosquote'],
    description: 'Membuat gambar quote ala iOS chat bubble (IQC).',
    category: 'maker',

    async run(ctx) {
        const message = ctx.message;
        const replyMsg = message?.reply_to_message;
        const text = message?.text || '';
        const args = text.split(/\s+/).slice(1).join(' ');
        
        const photoObj = message?.photo || replyMsg?.photo;
        const mime = photoObj ? 'image' : '';

        if (!args && !photoObj) {
            return ctx.reply(
                bq(
                    `<b>🍎 IOS QUOTE CHAT (IQC)</b>\n\n` +
                    `<b>Format Penggunaan:</b>\n` +
                    `1. Teks biasa: <code>/iqc Halo dunia</code>\n` +
                    `2. Custom Jam: <code>/iqc 16.34 | Halo dunia</code>\n` +
                    `3. Gambar + Jam: Kirim/reply gambar dengan caption <code>/iqc 16.34 | Teks caption</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang merender IQC canvas...</i>', { parse_mode: 'HTML' });

        try {
            let imgUrl = null;
            if (photoObj && photoObj.length > 0) {
                const fileId = photoObj[photoObj.length - 1].file_id;
                const fileLink = await ctx.telegram.getFileLink(fileId);
                const imgRes = await fetch(fileLink.href);
                if (imgRes.ok) {
                    imgUrl = Buffer.from(await imgRes.arrayBuffer());
                }
            }

            let timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }).replace(':', '.');
            let txt = args ? args.trim() : "";

            if (args && args.includes('|')) {
                const splitText = args.split('|');
                timeStr = splitText[0].trim();
                txt = splitText.slice(1).join('|').trim();
            }

            const RIN_FONTS = [
                { url: 'https://fonts.gstatic.com/s/inter/v18/UcCO3FwrK3iLTeHuS_nVMrMxCp50SjIw2boKoduKmMEVuLyfAZ9hiJ-Ek-_EeA.woff2', file: 'Inter-Regular.ttf' }
            ];

            const BG_W = 941;
            const BG_H = 1671;

            await mkdir(FONTS_DIR, { recursive: true });
            await mkdir(TMP_DIR, { recursive: true });

            let emojis = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

            for (const f of RIN_FONTS) {
                const dest = join(FONTS_DIR, f.file);
                if (!existsSync(dest)) await writeFile(dest, await downloadFile(f.url));
                GlobalFonts.registerFromPath(dest, 'InterRegular');
            }

            if (!existsSync(RIN_BG_LOCAL)) {
                await writeFile(RIN_BG_LOCAL, await downloadFile(RIN_BG_URL));
            }

            await loadAppleEmojiMap();

            const canvas = createCanvas(BG_W, BG_H);
            const canvasCtx = canvas.getContext('2d');
            const bgImg = await loadImage(RIN_BG_LOCAL);
            canvasCtx.drawImage(bgImg, 0, 0, BG_W, BG_H);

            const PERMANENT_TIME_X = 463;
            const PERMANENT_TIME_Y = 8;
            const PERMANENT_TIME_SIZE = 27;

            canvasCtx.fillStyle = "#ffffff";
            canvasCtx.font = `${PERMANENT_TIME_SIZE}px InterRegular`;
            canvasCtx.textAlign = "center";
            canvasCtx.textBaseline = "top";
            canvasCtx.fillText(timeStr, PERMANENT_TIME_X, PERMANENT_TIME_Y);

            const chatFontSize = 30;
            const maxWidthLimit = 530;
            const minBubbleWidth = 280;
            const lineHeight = chatFontSize + 14;
            const paddingX = 30;
            const paddingY = 20;
            const rad = 28;
            const fixedX = 35;
            const fixedBaseY = 946;

            canvasCtx.font = `22px InterRegular`;
            const timeWidth = canvasCtx.measureText(timeStr).width;

            let finalY, finalBubbleHeight, bubbleW;

            if (!imgUrl) {
                canvasCtx.font = `${chatFontSize}px InterRegular`;
                const chatLines = wrapText(canvasCtx, txt, maxWidthLimit, chatFontSize);

                let longestW = 0;
                chatLines.forEach(l => {
                    const w = measureTextCustom(canvasCtx, l.trim(), chatFontSize);
                    if (w > longestW) longestW = w;
                });

                bubbleW = longestW + (paddingX * 2);
                bubbleW = Math.max(bubbleW, timeWidth + 75);
                bubbleW = Math.max(bubbleW, 180);

                const spaceTimeY = 12;
                finalBubbleHeight = (chatLines.length * lineHeight) + paddingY + spaceTimeY + 22;
                finalY = fixedBaseY - finalBubbleHeight;

                canvasCtx.fillStyle = "#1c1c1e";
                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + rad, finalY);
                canvasCtx.lineTo(fixedX + bubbleW - rad, finalY);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY, fixedX + bubbleW, finalY + rad);
                canvasCtx.lineTo(fixedX + bubbleW, finalY + finalBubbleHeight - rad);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY + finalBubbleHeight, fixedX + bubbleW - rad, finalY + finalBubbleHeight);
                canvasCtx.lineTo(fixedX + rad, finalY + finalBubbleHeight);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY + finalBubbleHeight, fixedX + 8, finalY + finalBubbleHeight - 8);
                canvasCtx.lineTo(fixedX + 8, finalY + rad);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY, fixedX + rad, finalY);
                canvasCtx.closePath();
                canvasCtx.fill();

                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + 12, finalY + finalBubbleHeight - 20);
                canvasCtx.quadraticCurveTo(fixedX - 2, finalY + finalBubbleHeight - 4, fixedX - 8, finalY + finalBubbleHeight);
                canvasCtx.quadraticCurveTo(fixedX + 6, finalY + finalBubbleHeight, fixedX + 22, finalY + finalBubbleHeight - 2);
                canvasCtx.closePath();
                canvasCtx.fill();

                canvasCtx.save();
                canvasCtx.fillStyle = "#ffffff";
                canvasCtx.font = `${chatFontSize}px InterRegular`;
                canvasCtx.textAlign = "left";
                canvasCtx.textBaseline = "middle";
                for (let i = 0; i < chatLines.length; i++) {
                    const lineY = finalY + paddingY + (i * lineHeight) + (chatFontSize / 2);
                    await drawTextWithEmojis(canvasCtx, chatLines[i].trim(), fixedX + paddingX, lineY, chatFontSize);
                }
                canvasCtx.restore();

                canvasCtx.fillStyle = "#727278";
                canvasCtx.font = `22px InterRegular`;
                canvasCtx.textAlign = "right";
                canvasCtx.textBaseline = "top";
                canvasCtx.fillText(timeStr, fixedX + bubbleW - 22, finalY + finalBubbleHeight - 38);

            } else {
                const imgObj = await loadImage(imgUrl);

                const imgAspect = imgObj.width / imgObj.height;
                bubbleW = Math.min(Math.max(imgObj.width, minBubbleWidth), maxWidthLimit);
                let imgDrawH = Math.round(bubbleW / imgAspect);
                bubbleW = Math.max(bubbleW, timeWidth + 75);

                let captionLines = [];
                if (txt) {
                    canvasCtx.font = `${chatFontSize}px InterRegular`;
                    captionLines = wrapText(canvasCtx, txt, bubbleW - paddingX * 2, chatFontSize);
                }

                const captionH = captionLines.length > 0
                    ? paddingY + (captionLines.length * lineHeight)
                    : 0;
                const timeRowH = 28;
                finalBubbleHeight = imgDrawH + captionH + timeRowH + (captionLines.length > 0 ? 4 : 0);
                finalY = fixedBaseY - finalBubbleHeight;

                canvasCtx.fillStyle = "#1c1c1e";
                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + rad, finalY);
                canvasCtx.lineTo(fixedX + bubbleW - rad, finalY);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY, fixedX + bubbleW, finalY + rad);
                canvasCtx.lineTo(fixedX + bubbleW, finalY + finalBubbleHeight - rad);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY + finalBubbleHeight, fixedX + bubbleW - rad, finalY + finalBubbleHeight);
                canvasCtx.lineTo(fixedX + rad, finalY + finalBubbleHeight);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY + finalBubbleHeight, fixedX + 8, finalY + finalBubbleHeight - 8);
                canvasCtx.lineTo(fixedX + 8, finalY + rad);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY, fixedX + rad, finalY);
                canvasCtx.closePath();
                canvasCtx.fill();

                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + 12, finalY + finalBubbleHeight - 20);
                canvasCtx.quadraticCurveTo(fixedX - 2, finalY + finalBubbleHeight - 4, fixedX - 8, finalY + finalBubbleHeight);
                canvasCtx.quadraticCurveTo(fixedX + 6, finalY + finalBubbleHeight, fixedX + 22, finalY + finalBubbleHeight - 2);
                canvasCtx.closePath();
                canvasCtx.fill();

                canvasCtx.save();
                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + rad, finalY);
                canvasCtx.lineTo(fixedX + bubbleW - rad, finalY);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY, fixedX + bubbleW, finalY + rad);
                canvasCtx.lineTo(fixedX + bubbleW, finalY + imgDrawH);
                canvasCtx.lineTo(fixedX + 8, finalY + imgDrawH);
                canvasCtx.lineTo(fixedX + 8, finalY + rad);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY, fixedX + rad, finalY);
                canvasCtx.closePath();
                canvasCtx.clip();
                canvasCtx.drawImage(imgObj, fixedX, finalY, bubbleW, imgDrawH);
                canvasCtx.beginPath();
                canvasCtx.moveTo(fixedX + 8, finalY + imgDrawH);
                canvasCtx.lineTo(fixedX + 8, finalY + rad);
                canvasCtx.quadraticCurveTo(fixedX + 8, finalY, fixedX + rad, finalY);
                canvasCtx.lineTo(fixedX + bubbleW - rad, finalY);
                canvasCtx.quadraticCurveTo(fixedX + bubbleW, finalY, fixedX + bubbleW, finalY + rad);
                canvasCtx.lineTo(fixedX + bubbleW, finalY + imgDrawH);
                canvasCtx.strokeStyle = "#1c1c1e";
                canvasCtx.lineWidth = 18;
                canvasCtx.stroke();
                canvasCtx.restore();

                if (captionLines.length > 0) {
                    canvasCtx.save();
                    canvasCtx.fillStyle = "#ffffff";
                    canvasCtx.font = `${chatFontSize}px InterRegular`;
                    canvasCtx.textAlign = "left";
                    canvasCtx.textBaseline = "middle";
                    for (let i = 0; i < captionLines.length; i++) {
                        const lineY = finalY + imgDrawH + paddingY + (i * lineHeight) + (chatFontSize / 2);
                        await drawTextWithEmojis(canvasCtx, captionLines[i].trim(), fixedX + paddingX, lineY, chatFontSize);
                    }
                    canvasCtx.restore();
                }

                canvasCtx.fillStyle = "#727278";
                canvasCtx.font = `22px InterRegular`;
                canvasCtx.textAlign = "right";
                canvasCtx.textBaseline = "middle";
                canvasCtx.fillText(timeStr, fixedX + bubbleW - 22, finalY + finalBubbleHeight - timeRowH);
            }

            const emojiSize = Math.round(54 * 1.03);
            const emCardH = emojiSize + Math.round(44 * 1.03);
            const emCardW = Math.round(530 * 1.03);
            const emCardX = fixedX + 8;
            const emCardY = finalY - emCardH - 18;

            canvasCtx.fillStyle = "#1c1c1e";
            canvasCtx.beginPath();
            canvasCtx.roundRect(emCardX, emCardY, emCardW, emCardH, [emCardH / 2]);
            canvasCtx.fill();

            const startX = emCardX + 55;
            const spacingX = 76;
            const emojiCY = emCardY + (emCardH / 2) + 2;

            for (let i = 0; i < Math.min(emojis.length, 6); i++) {
                await drawAppleEmoji(canvasCtx, emojis[i], startX + (i * spacingX), emojiCY, emojiSize);
            }

            canvasCtx.fillStyle = "#8e8e93";
            canvasCtx.font = `${Math.round(36 * 1.03)}px InterRegular`;
            canvasCtx.textAlign = "center";
            canvasCtx.textBaseline = "middle";
            canvasCtx.fillText("+", startX + (6 * spacingX) - 8, emCardY + (emCardH / 2) - 2);

            const rinOut = join(TMP_DIR, `rinchat-${Date.now()}.png`);
            await writeFile(rinOut, await canvas.encode('png'));

            // Hapus pesan loading
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            // Kirim hasil render canvas IQC
            await ctx.replyWithPhoto(
                { source: rinOut },
                {
                    caption: bq('💬 <b>iOS Quote Chat Created!</b>'),
                    parse_mode: 'HTML'
                }
            );

            if (existsSync(rinOut)) {
                await unlink(rinOut);
            }

        } catch (e) {
            console.error('[IQC Plugin Error]:', e);
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                statusMsg.message_id,
                null,
                bq(`❌ <b>Terjadi kesalahan saat memproses IQC:</b>\n${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
    }
};
