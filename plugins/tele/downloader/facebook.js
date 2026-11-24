import axios from 'axios';
import * as cheerio from 'cheerio';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { bq, esc } from '../../../lib/tele/ui.js';


function unpackSnapSave(data) {
  if (typeof data !== "string") return null;
  const m = data.match(
    /eval\(function\(\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*\)\s*\{[\s\S]*?\}\s*\(\s*"([\s\S]*?)"\s*,\s*(\d+)\s*,\s*"([\s\S]*?)"\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)\s*\)/,
  );
  if (!m) return null;

  const h = m[1];
  const n = m[3];
  const t = parseInt(m[4], 10);
  const e = parseInt(m[5], 10);
  const delimiter = n[e];

  let out = "";
  for (const part of h.split(delimiter)) {
    if (part === "") continue;
    let val = 0;
    for (let j = 0; j < part.length; j++) {
      val += n.indexOf(part[j]) * Math.pow(e, part.length - 1 - j);
    }
    out += String.fromCharCode(val - t);
  }

  try {
    return decodeURIComponent(escape(out));
  } catch (_) {
    return out;
  }
}

function extractFinalUrl(input) {
  if (!input) return null;
  let raw = input.trim().replace(/^["'\\]+|["'\\]+$/g, "");
  let isRender = false;

  if (raw.includes("get_progressApi")) {
    isRender = true;
    const tokenMatch = raw.match(/token=([^&'"]+)/);
    if (tokenMatch) raw = tokenMatch[1];
  }

  if (raw.includes(".") && !raw.startsWith("http")) {
    try {
      const payloadPart = raw.split(".")[1];
      if (payloadPart) {
        const payload = JSON.parse(Buffer.from(payloadPart, "base64").toString());
        if (payload.video_url) return { url: payload.video_url, isRender: true };
        if (payload.url) return { url: payload.url, isRender: false };
      }
    } catch (e) {}
  }

  if (raw.startsWith("//")) return { url: "https:" + raw, isRender };
  if (raw.startsWith("/")) return { url: "https://snapsave.app" + raw, isRender };

  return { url: raw, isRender };
}

async function snapsave(url) {
  try {
    const headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      Origin: "https://snapsave.app",
      Referer: "https://snapsave.app/id",
    };

    let finalUrl = url.trim();
    const FB_HOST = /^https?:\/\/(?:[\w-]+\.)*(?:facebook\.com|fb\.watch|fb\.me|fb\.com)(?:[/:?#]|$)/i;
    try {
      if (!FB_HOST.test(finalUrl)) throw new Error("skip redirect");
      const redirectCheck = await axios.get(finalUrl, { headers, maxRedirects: 5, timeout: 5000 });
      finalUrl = redirectCheck.request.res.responseUrl || finalUrl;
    } catch (e) {}

    const r1 = await axios.get("https://snapsave.app/id", { headers, timeout: 5000 });
    const cookies = r1.headers["set-cookie"];
    const cookieStr = cookies ? cookies.map((c) => c.split(";")[0]).join("; ") : "";

    const params = new URLSearchParams();
    params.append("url", finalUrl);

    const response = await axios.post("https://snapsave.app/action.php?lang=id", params.toString(), {
      headers: {
        ...headers,
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: cookieStr,
      },
      timeout: 5000,
    });

    const decodedHtml = unpackSnapSave(response.data) ?? response.data;
    const $ = cheerio.load(decodedHtml);
    const downloads = [];

    $("table tbody tr").each((i, el) => {
      const quality = $(el).find("td.video-quality").length
        ? $(el).find("td.video-quality").text().trim()
        : $(el).find("td").eq(0).text().trim();
      const renderStatus = $(el).find("td").eq(1).text().trim().toLowerCase();
      const linkAttr = $(el).find("a.btn-download").attr("href") || $(el).find("button").attr("onclick") || $(el).find("a").attr("href");

      const extracted = extractFinalUrl(linkAttr);

      if (extracted && extracted.url.startsWith("http")) {
        const hasAudio = renderStatus === "no" || renderStatus === "tidak" || !extracted.isRender;
        downloads.push({
          quality: quality || "Normal",
          url: extracted.url.replace(/\\/g, ''),
          hasAudio: hasAudio,
          type: "video",
        });
      }
    });

    if (downloads.length === 0) throw new Error("Gagal mengekstrak link download Facebook.");

    const sorted = downloads.sort((a, b) => {
      if (a.hasAudio && !b.hasAudio) return -1;
      if (!a.hasAudio && b.hasAudio) return 1;
      const aVal = a.quality.toLowerCase();
      const bVal = b.quality.toLowerCase();
      if (aVal.includes("hd") || aVal.includes("720")) return -1;
      if (bVal.includes("hd") || bVal.includes("720")) return 1;
      return 0;
    });

    return {
      status: true,
      result: {
        title: "Facebook Video",
        thumbnail: "",
        type: "video",
        downloads: sorted,
      },
    };
  } catch (error) {
    return { status: false, message: error.message };
  }
}


export default {
    command: ['facebook', 'fb', 'fbdl'],
    description: 'Mengunduh video atau reel dari Facebook secara otomatis, untuk foto/gambar tidak support',
    category: 'downloader',

    async run(ctx) {
        const text = ctx.message?.text || '';
        const quotedText = ctx.message?.reply_to_message?.text || ctx.message?.reply_to_message?.caption || '';
        const args = text.split(/\s+/).slice(1);
        let targetUrl = (args.join(' ') || quotedText || '').trim();

        if (!/^https?:\/\//i.test(targetUrl)) {
            const matched = (text + ' ' + quotedText).match(/https?:\/\/\S+/i);
            targetUrl = matched ? matched[0] : '';
        }

        if (!targetUrl) {
            return ctx.reply(
                bq(
                    `<b>📘 FACEBOOK DOWNLOADER</b>\n\n` +
                    `Silakan masukkan link/URL video atau reel Facebook!\n\n` +
                    `<b>Contoh:</b>\n<code>/fb https://fb.watch/...</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang mengunduh video dari Facebook...</i>', { parse_mode: 'HTML' });
        const TMP_DIR = join(process.cwd(), 'tmp');
        await mkdir(TMP_DIR, { recursive: true });
        let outPath = null;

        try {
            const scrape = await snapsave(targetUrl);

            if (!scrape.status || !scrape.result?.downloads?.length) {
                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
                return ctx.reply(bq(`❌ <b>Gagal mengunduh video Facebook:</b>\n${esc(scrape.message || 'Link tidak valid')}`), { parse_mode: 'HTML' });
            }

            const bestVideo = scrape.result.downloads[0];
            const cleanVideoUrl = bestVideo.url.replace(/\\/g, '');

            // Download video ke folder tmp server
            const videoRes = await axios.get(cleanVideoUrl, {
                responseType: 'arraybuffer',
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
            });

            outPath = join(TMP_DIR, `fb-${Date.now()}.mp4`);
            await writeFile(outPath, Buffer.from(videoRes.data));

            let caption = [
                '📘 <b>FACEBOOK DOWNLOADER</b>',
                '',
                `📌 <b>Judul:</b> ${esc(scrape.result.title || 'Facebook Video')}`,
                `🎞️ <b>Kualitas:</b> ${esc(bestVideo.quality)}`,
                `🔗 <b>URL:</b> ${esc(targetUrl)}`
            ].join('\n');

            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            await ctx.replyWithVideo(
                { source: outPath },
                { caption: bq(caption), parse_mode: 'HTML' }
            );

            if (outPath && existsSync(outPath)) unlinkSync(outPath);

        } catch (e) {
            if (outPath && existsSync(outPath)) unlinkSync(outPath);
            console.error('[Facebook Downloader Error]:', e);
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
            return ctx.reply(
                bq(`❌ <b>Terjadi kesalahan sistem:</b>\n${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            );
        }
    }
};
