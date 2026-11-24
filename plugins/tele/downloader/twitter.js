import axios from 'axios';
import * as cheerio from 'cheerio';
import { bq, esc } from '../../../lib/tele/ui.js';


async function direct(url) {
  try {
    const idMatch = url.match(/status(?:es)?\/(\d+)/i);
    if (!idMatch) throw new Error("URL Twitter/X tidak valid.");

    const tweetId = idMatch[1];
    const res = await axios.get(`https://api.fxtwitter.com/status/${tweetId}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      timeout: 10000,
    });

    if (res.data?.code !== 200 || !res.data?.tweet) {
      throw new Error(res.data?.message || "Gagal mengambil detail tweet.");
    }

    const tweet = res.data.tweet;
    const author = tweet.author?.name || tweet.author?.screen_name || "Twitter User";
    const text = tweet.text || "";
    const title = text.replace(/https:\/\/t\.co\/\S+/g, "").trim() || `${author}'s Tweet`;

    const downloads = [];

    if (tweet.media?.videos?.length) {
      tweet.media.videos.forEach((v) => {
        downloads.push({
          type: "video",
          quality: `${v.width || ""}x${v.height || ""}`.trim() || "HD",
          url: v.url,
        });
      });
    }

    if (tweet.media?.photos?.length) {
      tweet.media.photos.forEach((p, idx) => {
        downloads.push({
          type: "image",
          quality: `Photo ${idx + 1}`,
          url: p.url,
        });
      });
    }

    if (downloads.length === 0 && tweet.media?.all?.length) {
      tweet.media.all.forEach((m, idx) => {
        downloads.push({
          type: m.type === "photo" ? "image" : "video",
          quality: `Media ${idx + 1}`,
          url: m.url,
        });
      });
    }

    if (downloads.length === 0) throw new Error("Tidak ditemukan media pada tweet ini.");

    return {
      status: true,
      result: {
        title: title.slice(0, 90),
        type: downloads.some((d) => d.type === "video") ? "video" : "image",
        author: {
          name: author,
          username: tweet.author?.screen_name ? `@${tweet.author.screen_name}` : "",
        },
        downloads,
      },
    };
  } catch (error) {
    return { status: false, message: error.message };
  }
}

const userAgents = [
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
];

async function tweeload(url) {
  try {
    const cleanUrl = url.replace(/https:\/\/(fixupx|fxtwitter|vxtwitter|nitter|twitter)\.com/g, "https://x.com");
    const userAgent = userAgents[Math.floor(Math.random() * userAgents.length)];
    const client = axios.create({
      baseURL: "https://tweeload.com",
      headers: { "User-Agent": userAgent, Referer: "https://tweeload.com/" },
    });

    const response1 = await client.get("/en");
    const cookies = response1.headers["set-cookie"];
    const cookieHeader = cookies ? cookies.map((c) => c.split(";")[0]).join("; ") : "";

    const params = new URLSearchParams();
    params.append("url", cleanUrl);

    const { data: html } = await client.post("/en/download", params.toString(), {
      headers: { Cookie: cookieHeader, "Content-Type": "application/x-www-form-urlencoded" },
    });

    const $ = cheerio.load(html);
    const downloads = [];
    const name = $(".download__item__info__user__name").first().text().trim();
    const handle = $(".download__item__info__user__handle").first().text().trim();

    let mediaType = "video";
    $(".download__item__info__actions tbody tr").each((i, el) => {
      const $tds = $(el).find("td");
      const quality = $tds.eq(0).text().trim();
      const downloadUrl = $(el).find("a.download__item__info__actions__button").attr("href");

      if (downloadUrl) {
        if (downloadUrl.includes("/image?")) mediaType = "image";
        downloads.push({ type: mediaType, quality, url: downloadUrl });
      }
    });

    if (downloads.length === 0) throw new Error("Gagal mengekstrak link download dari tweeload.");

    return {
      status: true,
      result: {
        title: name ? `${name} on Twitter` : "Twitter Media",
        type: mediaType,
        user: { name: name || "Twitter User", handle: handle || "@" },
        downloads,
      },
    };
  } catch (error) {
    return { status: false, message: error.message };
  }
}

async function tvd(url) {
  try {
    const normalizedUrl = url.replace(/https:\/\/(x|fxtwitter|vxtwitter|nitter)\.com/g, "https://twitter.com");
    const client = axios.create({
      baseURL: "https://twittervideodownloader.com",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        Referer: "https://twittervideodownloader.com/",
      },
      timeout: 10000,
    });

    const res1 = await client.get("/");
    const $1 = cheerio.load(res1.data);
    const csrf = $1('input[name="csrfmiddlewaretoken"]').val();
    const gql = $1('input[name="gql"]').val();
    const cookies = res1.headers["set-cookie"] ? res1.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ") : "";

    if (!csrf) throw new Error("CSRF token tidak ditemukan.");

    const payload = new URLSearchParams();
    payload.append("tweet", normalizedUrl);
    payload.append("csrfmiddlewaretoken", csrf);
    payload.append("gql", gql || "");

    const { data: html } = await client.post("/download", payload.toString(), {
      headers: { Cookie: cookies, "Content-Type": "application/x-www-form-urlencoded" },
    });

    const $ = cheerio.load(html);
    const downloads = [];

    $(".card-body").each((i, el) => {
      const $card = $(el);
      const qualityText = $card.find(".card-text").text().trim() || "HD";
      $card.find("a.btn-download, a.btn").each((j, btn) => {
        const href = $(btn).attr("href");
        if (href && href.startsWith("http")) {
          downloads.push({ type: href.includes('pbs.twimg') ? 'image' : 'video', quality: qualityText, url: href });
        }
      });
    });

    if (downloads.length === 0) throw new Error("Link video tidak ditemukan di TVD.");

    return {
      status: true,
      result: { title: "Twitter Video", type: "video", downloads },
    };
  } catch (error) {
    const fallback = await direct(url);
    if (fallback.status) return fallback;
    return { status: false, message: error.message };
  }
}

const providers = { direct, tweeload, tvd };

async function auto(url, order = ['direct', 'tweeload', 'tvd']) {
  const errors = [];
  for (const name of order) {
    const fn = providers[name];
    if (!fn) continue;
    const res = await fn(url);
    if (res?.status) return { ...res, provider: name };
    errors.push(`${name}: ${res?.message || "gagal"}`);
  }
  return { status: false, message: errors[errors.length - 1] || "Gagal mengambil media.", errors };
}

export default {
    command: ['twitter', 'tw', 'xdl', 'twt'],
    description: 'Mengunduh video dan foto dari Twitter/X secara otomatis.',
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
                    `<b>TWITTER / X DOWNLOADER</b>\n\n` +
                    `Silakan masukkan link/URL tweet (video atau foto)!\n\n` +
                    `<b>Contoh:</b>\n<code>/twitter https://x.com/username/status/123456789</code>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        const statusMsg = await ctx.reply('⏳ <i>Sedang mengambil media dari Twitter/X...</i>', { parse_mode: 'HTML' });

        try {
            const scrape = await auto(targetUrl);

            if (!scrape.status) {
                await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
                return ctx.reply(bq(`❌ <b>Gagal mengunduh media:</b>\n${esc(scrape.message)}`), { parse_mode: 'HTML' });
            }

            const { title, author, downloads } = scrape.result;
            const authorName = author?.name || 'Twitter User';
            const authorHandle = author?.username ? `(${author.username})` : '';

            let caption = [
                '<b>TWITTER DOWNLOADER</b>',
                '',
                `📌 <b>Judul:</b> ${esc(title || 'Twitter Media')}`,
                `👤 <b>Author:</b> ${esc(authorName)} ${esc(authorHandle)}`,
                `🔗 <b>URL:</b> ${esc(targetUrl)}`
            ].join('\n');

            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

            const videos = downloads.filter(d => d.type === 'video' || (!d.type && !d.url.includes('pbs.twimg.com/media')));
            const images = downloads.filter(d => d.type === 'image' || d.url.includes('pbs.twimg.com/media'));

            if (videos.length > 0) {
                return ctx.replyWithVideo(
                    { url: videos[0].url },
                    { caption: bq(caption), parse_mode: 'HTML' }
                );
            } else if (images.length > 0) {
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
            } else if (downloads.length > 0) {
                return ctx.replyWithDocument(
                    { url: downloads[0].url },
                    { caption: bq(caption), parse_mode: 'HTML' }
                );
            } else {
                return ctx.reply(bq('❌ <b>Tidak ada media yang dapat diunduh dari link tersebut.</b>'), { parse_mode: 'HTML' });
            }

        } catch (e) {
            console.error('[Twitter Downloader Error]:', e);
            await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});
            return ctx.reply(
                bq(`❌ <b>Terjadi kesalahan sistem:</b>\n${esc(e.message || String(e))}`),
                { parse_mode: 'HTML' }
            );
        }
    }
};
