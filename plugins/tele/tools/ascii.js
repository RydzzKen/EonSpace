import * as ch from 'cheerio';
import { bq, esc } from '../../../lib/tele/ui.js';

export default {
    command: ['imagetoasci', 'imgascii', 'ascii'],
    description: 'Mengubah gambar (reply foto atau URL) menjadi seni ASCII.',
    category: 'tools',

    async run(ctx) {
        const message = ctx.message;
        const replyMsg = message?.reply_to_message;
        const text = message?.text || '';
        const args = text.split(/\s+/).slice(1).join(' ').trim();

        // Ambil objek foto dari pesan langsung atau pesan yang di-reply
        const photoObj = message?.photo || replyMsg?.photo;

        let buffer = null;
        let sourceUrl = null;

        if (photoObj && photoObj.length > 0) {
            // Ambil resolusi foto tertinggi
            const highestPhoto = photoObj[photoObj.length - 1];
            try {
                const fileLink = await ctx.telegram.getFileLink(highestPhoto.file_id);
                const res = await fetch(fileLink.href);
                if (res.ok) {
                    buffer = Buffer.from(await res.arrayBuffer());
                }
            } catch (e) {
                console.error('Gagal download foto:', e);
            }
        } else if (args && args.startsWith('http')) {
            sourceUrl = args;
            try {
                const r = await fetch(sourceUrl);
                if (!r.ok) {
                    return ctx.reply(bq(`🍂 <b>Gagal ambil gambar!</b>\nStatus: ${r.status} ${r.statusText}`), { parse_mode: 'HTML' });
                }
                buffer = Buffer.from(await r.arrayBuffer());
            } catch {
                buffer = null;
            }
        }

        if (!buffer && !sourceUrl) {
            return ctx.reply(
                bq(
                    `<b>🎨 IMAGE TO ASCII ART</b>\n\n` +
                    `🍂 Butuh input gambar!\n\n` +
                    `<b>Contoh:</b>\n` +
                    `• Kirim/reply gambar dengan caption <code>/ascii</code>\n` +
                    `• Atau gunakan URL: <code>/ascii https://example.com/image.jpg</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang mengonversi gambar ke ASCII Art...</i>', { parse_mode: 'HTML' });

        try {
            const size = buffer ? buffer.length : 0;
            let width = 60;
            if (size && size < 150_000) width = 50;
            else if (size && size < 350_000) width = 65;
            else if (size && size < 700_000) width = 80;
            else width = 100;

            const siteBase = "https://www.text-image.com";
            const asciiPage = "/convert/ascii.html";

            const getHeaders = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "en-US,en;q=0.9"
            };

            const getController = new AbortController();
            const getTimeout = setTimeout(() => getController.abort(), 10000);
            const getRes = await fetch(siteBase + asciiPage, {
                method: "GET",
                signal: getController.signal,
                headers: getHeaders
            });
            clearTimeout(getTimeout);

            const setCookie = getRes.headers.get("set-cookie") ?? "";
            const initialHtml = await getRes.text();

            const buildForm = (w, useImageUrlOnly = false) => {
                const f = new FormData();
                f.append("format", "ascii");
                f.append("width", String(w));
                f.append("textcolor", "#000000");
                f.append("bgcolor", "#ffffff");
                f.append("invert", "0");
                f.append("contrast", "1");
                if (!useImageUrlOnly && buffer) f.append("image", new Blob([buffer], { type: "image/jpeg" }), "image.jpg");
                if (sourceUrl) f.append("imageurl", sourceUrl);
                return f;
            };

            const postHeadersBase = {
                Origin: siteBase,
                Referer: siteBase + asciiPage,
                "User-Agent": getHeaders["User-Agent"],
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": getHeaders["Accept-Language"]
            };

            const tryConvert = async (form) => {
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), 25000);
                const headers = { ...postHeadersBase };
                if (setCookie) headers.Cookie = setCookie.split(",").map(s => s.split(";")[0]).join("; ");
                const res = await fetch(siteBase + "/convert/result.cgi", {
                    method: "POST",
                    body: form,
                    signal: controller.signal,
                    headers
                });
                clearTimeout(timeout);
                const textResult = await res.text();
                return { ok: res.ok, status: res.status, text: textResult };
            };

            let res = await tryConvert(buildForm(width, false));
            if ((!res.ok || !res.text.includes('id="tiresult"')) && width !== 65) {
                res = await tryConvert(buildForm(65, false));
            }
            if ((!res.ok || !res.text.includes('id="tiresult"')) && sourceUrl) {
                res = await tryConvert(buildForm(width, true));
            }

            // Hapus pesan loading terlebih dahulu
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            if (!res.ok || !res.text.includes('id="tiresult"')) {
                const html = res.text || "";
                if (html.includes("Error:")) {
                    const cleanErr = html.split("Error:")[1].split("<")[0].trim();
                    return ctx.reply(bq(`🍂 <b>Gagal convert — gambar tidak dapat diproses!</b>\nAlasan: ${esc(cleanErr)}`), { parse_mode: 'HTML' });
                }
                return ctx.reply(bq(`🍂 <b>Gagal convert — hasil kosong!</b>\nWidth: ${width}\nStatus: ${res.status}`), { parse_mode: 'HTML' });
            }

            const $ = ch.load(res.text);
            const ascii = $("#tiresult").text().trim();
            const share = $("#sharebutton").parent().find("a").attr("href") ?? null;

            if (!ascii) {
                return ctx.reply(bq(`🍂 <b>Gagal convert — hasil kosong!</b>\nWidth: ${width}`), { parse_mode: 'HTML' });
            }

            let out = `✨ <b>Image To Ascii (Auto-Width)</b> ✨\n\n`;
            out += `🖼️ <b>Width otomatis:</b> ${width}\n\n`;
            out += `📄 <b>Hasil ASCII:</b>\n<pre>${esc(ascii)}</pre>`;
            if (share) out += `\n🔗 <b>Share Link:</b> ${esc(share)}`;

            return ctx.reply(bq(out), { parse_mode: 'HTML', disable_web_page_preview: true });

        } catch (e) {
            console.error('[Ascii Plugin Error]:', e);
            await ctx.telegram.editMessageText(
                ctx.chat.id,
                statusMsg.message_id,
                null,
                bq(`🍂 <b>Terjadi kesalahan saat memproses gambar!</b>\nError: ${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            ).catch(() => {});
        }
    }
};
