import axios from 'axios';
import * as cheerio from 'cheerio';
import { writeFile, mkdir } from 'node:fs/promises';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { bq, esc } from '../../../lib/tele/ui.js';

const SAFARI_MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1";

async function direct(url) {
  try {
    const cleanUrlMatch = url.match(/https?:\/\/[^\s]+/i);
    const cleanUrl = cleanUrlMatch ? cleanUrlMatch[0].split("?")[0] : url.split("?")[0];
    const shortcodeMatch = cleanUrl.match(/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/i);
    if (!shortcodeMatch) throw new Error("URL Instagram tidak valid.");

    const shortcode = shortcodeMatch[1];
    const embedUrl = `https://www.instagram.com/p/${shortcode}/embed/captioned/`;

    const res = await axios.get(embedUrl, {
      headers: { "User-Agent": SAFARI_MOBILE_UA, Accept: "text/html,application/xhtml+xml" },
      timeout: 10000,
    });

    const htmlText = typeof res.data === "string" ? res.data : String(res.data);
    const unescaped = htmlText.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    const idx = unescaped.indexOf('"shortcode_media":');
    if (idx === -1) throw new Error("Media tidak ditemukan pada embed Instagram.");

    const start = idx + '"shortcode_media":'.length;
    let depth = 0;
    let end = -1;

    for (let i = start; i < unescaped.length; i++) {
      const char = unescaped[i];
      if (char === "{") depth++;
      else if (char === "}") {
        depth--;
        if (depth === 0) { end = i + 1; break; }
      }
    }

    if (end === -1) throw new Error("Gagal mengurai JSON media Instagram.");

    const media = JSON.parse(unescaped.slice(start, end));
    const caption = media.edge_media_to_caption?.edges?.[0]?.node?.text || `Instagram Media (${shortcode})`;
    const downloads = [];

    if (media.edge_sidecar_to_children?.edges?.length) {
      media.edge_sidecar_to_children.edges.forEach((edge, i) => {
        const n = edge.node;
        const mediaUrl = n.video_url || n.display_url;
        if (mediaUrl) {
          downloads.push({
            type: n.is_video ? "video" : "image",
            quality: n.is_video ? "HD" : `Photo ${i + 1}`,
            url: mediaUrl.replace(/\\/g, ''),
          });
        }
      });
    } else {
      const mediaUrl = media.video_url || media.display_url;
      if (mediaUrl) {
        downloads.push({
          type: media.is_video ? "video" : "image",
          quality: "HD",
          url: mediaUrl.replace(/\\/g, ''),
        });
      }
    }

    if (downloads.length === 0) throw new Error("Link download tidak ditemukan.");

    return {
      status: true,
      result: {
        title: caption.slice(0, 90),
        type: media.is_video ? "video" : "image",
        author: {
          name: media.owner?.full_name || media.owner?.username || "Instagram Creator",
          username: media.owner?.username ? `@${media.owner.username}` : "",
        },
        downloads,
      },
    };
  } catch (error) {
    return { status: false, message: error.message };
  }
}

async function indown(url) {
  try {
    const cleanUrl = url.split("?")[0];
    const payload = new URLSearchParams();
    payload.append("q", cleanUrl);
    payload.append("vt", "reel");
    payload.append("t", "media");
    payload.append("lang", "en");
    payload.append("v", "v2");

    const res = await axios.post("https://indown.net/api/ajaxSearch", payload.toString(), {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        "X-Requested-With": "XMLHttpRequest",
        Origin: "https://indown.net",
        Referer: "https://indown.net/",
      },
      timeout: 15000,
    });

    const json = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
    if (!json || json.status !== "ok" || !json.data) {
      throw new Error(json?.mess?.replace(/<[^>]+>/g, "").trim() || "Gagal memproses di indown.net");
    }

    const $ = cheerio.load(json.data);
    const downloads = [];
    let thumbnail = null;

    $(".download-items").each((_, el) => {
      const thumb = $(el).find("img").attr("src");
      if (thumb && !thumbnail) thumbnail = thumb;

      $(el).find("a[href*='download'], a.abutton, a.btn, a[href*='snapcdn'], a[href*='rapidcdn'], a[href*='cdninstagram']").each((_, a) => {
        const href = $(a).attr("href");
        if (href && href.startsWith("http") && !downloads.some((d) => d.url === href)) {
          const text = $(a).text().trim().toUpperCase();
          const isVideo = text.includes("VIDEO") || text.includes("MP4") || text.includes("REEL") || /\.(mp4|mov)(\?|$)/i.test(href);
          downloads.push({
            type: isVideo ? "video" : "image",
            url: href.replace(/\\/g, ''),
            quality: isVideo ? "HD" : "Photo",
          });
        }
      });
    });

    if (downloads.length === 0) throw new Error("Tidak ada link media ditemukan di indown.");

    return {
      status: true,
      result: { title: "Instagram Media", thumbnail, downloads },
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

function unescapeJsString(raw) {
  return raw.replace(/\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|[\s\S])/g, (_, c) => {
    if (c.length > 1) return String.fromCharCode(parseInt(c.slice(1), 16));
    const map = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", 0: "\0" };
    return map[c] ?? c;
  });
}

function unpackSnapSave(data) {
  if (typeof data !== "string") return null;
  const m = data.match(/eval\(function\(\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*,\s*\w+\s*\)\s*\{[\s\S]*?\}\s*\(\s*"([\s\S]*?)"\s*,\s*(\d+)\s*,\s*"([\s\S]*?)"\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)\s*\)/);
  if (!m) return null;
  const h = m[1], n = m[3], t = parseInt(m[4], 10), e = parseInt(m[5], 10);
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
  try { return decodeURIComponent(escape(out)); } catch (_) { return out; }
}

function extractHtmlFromScript(str) {
  if (typeof str !== "string") return "";
  let matched = "";
  const idxDouble = str.indexOf('innerHTML = "');
  if (idxDouble !== -1) {
    const start = idxDouble + 'innerHTML = "'.length;
    const lastQuote = str.lastIndexOf('";');
    matched = unescapeJsString(str.slice(start, lastQuote !== -1 ? lastQuote : str.lastIndexOf('"')));
  }
  if (!matched) {
    const idxSingle = str.indexOf("innerHTML = '");
    if (idxSingle !== -1) {
      const start = idxSingle + "innerHTML = '".length;
      const lastQuote = str.lastIndexOf("';");
      matched = unescapeJsString(str.slice(start, lastQuote !== -1 ? lastQuote : str.lastIndexOf("'")));
    }
  }
  return matched;
}

function cleanUrlString(input) {
  if (!input) return null;
  let raw = input.trim().replace(/^["'\\]+|["'\\]+$/g, "");
  if (raw.startsWith("//")) raw = "https:" + raw;
  return raw.startsWith("http") ? raw : null;
}

async function snapsave(url) {
  try {
    const cleanUrl = url.trim().split("?")[0];
    const res = await axios.post("https://snapsave.app/action.php", `url=${encodeURIComponent(cleanUrl)}`, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36",
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        Origin: "https://snapsave.app",
        Referer: "https://snapsave.app/",
      },
      timeout: 5000,
    });

    let htmlContent = "";
    const rawData = res.data;
    if (typeof rawData === "string" && rawData.trim().startsWith("<")) {
      htmlContent = rawData;
    } else if (typeof rawData === "string") {
      const unpackedScript = unpackSnapSave(rawData);
      htmlContent = (unpackedScript && extractHtmlFromScript(unpackedScript)) || extractHtmlFromScript(rawData);
    }

    if (!htmlContent) throw new Error("Respons kosong dari SnapSave.");

    const $ = cheerio.load(htmlContent);
    const downloads = [];
    const seen = new Set();

    $(".download-items, .download-box, table tbody tr").each((_, item) => {
      $(item).find("a.abutton, .download-items__btn a, a[href*='rapidcdn'], a[href*='snapcdn'], a.btn-download, a[href^='http']").each((_, a) => {
        const rawHref = cleanUrlString($(a).attr("href"));
        if (!rawHref || rawHref.includes("snapsave.app") || seen.has(rawHref)) return;
        seen.add(rawHref);

        const btnText = $(a).text().trim().toLowerCase();
        const isPhoto = btnText.includes("photo") || btnText.includes("image") || rawHref.includes("/image");
        downloads.push({
          quality: isPhoto ? "photo" : "HD",
          type: isPhoto ? "image" : "video",
          url: rawHref.replace(/\\/g, ''),
        });
      });
    });

    if (downloads.length === 0) throw new Error("Tidak ada link download dari SnapSave.");

    return {
      status: true,
      result: { title: "Instagram Media", downloads },
    };
  } catch (err) {
    return { status: false, message: err.message };
  }
}

const providers = { direct, indown, snapsave };

async function auto(url, order = ['direct', 'indown', 'snapsave']) {
  const errors = [];
  for (const name of order) {
    const fn = providers[name];
    if (!fn) continue;
    const res = await fn(url);
    if (res?.status) return { ...res, provider: name };
    errors.push(`${name}: ${res?.message || "gagal"}`);
  }
  return { status: false, message: errors[errors.length - 1] || "Gagal mengambil media Instagram.", errors };
}


export default {
    command: ['instagram', 'ig', 'igdl'],
    description: 'Mengunduh foto, video, atau reel dari Instagram secara otomatis.',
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
                    `<b>📸 INSTAGRAM DOWNLOADER</b>\n\n` +
                    `Silakan masukkan link/URL postingan atau reel Instagram!\n\n` +
                    `<b>Contoh:</b>\n<code>/ig https://www.instagram.com/reel/...</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang mengunduh media dari Instagram...</i>', { parse_mode: 'HTML' });
        const TMP_DIR = join(process.cwd(), 'tmp');
        await mkdir(TMP_DIR, { recursive: true });
        let outPath = null;

        try {
            const scrape = await auto(targetUrl);

            if (!scrape.status) {
                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
                return ctx.reply(bq(`❌ <b>Gagal mengunduh media Instagram:</b>\n${esc(scrape.message)}`), { parse_mode: 'HTML' });
            }

            const { title, author, downloads } = scrape.result;
            const authorName = author?.name || 'Instagram Creator';
            const authorHandle = author?.username ? `(${author.username})` : '';

            let caption = [
                '📸 <b>INSTAGRAM DOWNLOADER</b>',
                '',
                `📌 <b>Judul:</b> ${esc(title || 'Instagram Media')}`,
                author?.name ? `👤 <b>Author:</b> ${esc(authorName)} ${esc(authorHandle)}` : '',
                `🔗 <b>URL:</b> ${esc(targetUrl)}`
            ].filter(Boolean).join('\n');

            const formattedDownloads = downloads.map(d => ({
                ...d,
                type: (d.type === 'photo' || d.type === 'image') ? 'image' : 'video',
                url: d.url ? d.url.replace(/\\/g, '') : ''
            }));

            const videos = formattedDownloads.filter(d => d.type === 'video');
            const images = formattedDownloads.filter(d => d.type === 'image');

            if (videos.length > 0) {
                const cleanVideoUrl = videos[0].url.replace(/\\/g, '');
                const videoRes = await axios.get(cleanVideoUrl, {
                    responseType: 'arraybuffer',
                    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }
                });
                outPath = join(TMP_DIR, `ig-${Date.now()}.mp4`);
                await writeFile(outPath, Buffer.from(videoRes.data));

                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

                await ctx.replyWithVideo(
                    { source: outPath },
                    { caption: bq(caption), parse_mode: 'HTML' }
                );
            } else if (images.length > 0) {
                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
                if (images.length === 1) {
                    return ctx.replyWithPhoto(
                        { url: images[0].url },
                        { caption: bq(caption), parse_mode: 'HTML' }
                    );
                } else {
                    const mediaGroup = images.slice(0, 10).map((img, idx) => ({
                        type: 'photo',
                        media: img.url,
                        caption: idx === 0 ? bq(caption) : undefined,
                        parse_mode: idx === 0 ? 'HTML' : undefined
                    }));
                    return ctx.replyWithMediaGroup(mediaGroup);
                }
            } else {
                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
                return ctx.reply(bq('❌ <b>Tidak ada media yang dapat diunduh dari link tersebut.</b>'), { parse_mode: 'HTML' });
            }

            if (outPath && existsSync(outPath)) unlinkSync(outPath);

        } catch (e) {
            if (outPath && existsSync(outPath)) unlinkSync(outPath);
            console.error('[Instagram Downloader Error]:', e);
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
            return ctx.reply(
                bq(`❌ <b>Terjadi kesalahan sistem:</b>\n${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            );
        }
    }
};
