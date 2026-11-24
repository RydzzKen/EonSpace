function escapeHtml(text = '') {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export default {
  command: ['tiktok', 'tt'],
  description: 'Download video/foto TikTok tanpa watermark + MP3. Contoh: /tiktok <url>',
  category: 'downloader',

  async run(ctx) {
    const text = ctx.text;
    if (!text) {
      return ctx.reply(`Contoh: ${ctx.p}tiktok https://vt.tiktok.com/xxxxx/`);
    }
    if (!/tiktok\.com/.test(text)) {
      return ctx.reply('❌ Link gak valid, harus link TikTok.');
    }

    const wait = await ctx.reply('⏳ Lagi proses...');

    try {
      const api = `https://www.tikwm.com/api/?url=${encodeURIComponent(text)}&hd=1`;
      
      const res = await fetch(api, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json, text/javascript, */*; q=0.01',
          'Accept-Language': 'en-US,en;q=0.9',
          'Referer': 'https://www.tikwm.com/',
        },
      });

      if (!res.ok) {
        throw new Error(`Server TikWM error HTTP Status: ${res.status}`);
      }

      const json = await res.json();

      if (json.code !== 0 || !json.data) {
        throw new Error(json.msg || 'Gagal ambil data dari TikTok.');
      }

      const d = json.data;
      const title = d.title || 'TikTok Content';
      const author = d.author?.nickname || d.author?.unique_id || '-';

      // Format caption HTML Quote
      const caption = [
        '<blockquote>',
        '╭─────〔 🎵 TIKTOK DOWNLOADER 〕',
        '│',
        `│ 📝 Judul: ${escapeHtml(title)}`,
        `│ 👤 Author: ${escapeHtml(author)}`,
        `│ ⚙️ Scraper: ${escapeHtml(d.scraper || 'TikWM')}`,
        '│',
        '╰────────────────',
        '</blockquote>'
      ].join('\n');

      const isSlideshow = Array.isArray(d.images) && d.images.length > 0;
      const musicUrl = d.music || d.music_info?.play;

      if (isSlideshow) {
        // ── 1. Mengirim Foto Slideshow (Album) ──
        const chunks = [];
        for (let i = 0; i < d.images.length; i += 10) {
          chunks.push(d.images.slice(i, i + 10));
        }

        for (let c = 0; c < chunks.length; c++) {
          const media = chunks[c].map((img, i) => ({
            type: 'photo',
            media: img,
            caption: c === 0 && i === 0 ? caption : undefined,
            parse_mode: c === 0 && i === 0 ? 'HTML' : undefined,
          }));
          await ctx.replyWithMediaGroup(media);
        }
      } else {
        // ── 2. Mengirim Video ──
        const videoUrl = d.hdplay || d.play || d.wmplay;
        if (!videoUrl) throw new Error('Gak nemu media di link ini.');

        const finalCaption = d.hdplay ? `${caption}\n\n<i>Kualitas: HD</i>` : caption;

        await ctx.replyWithVideo(videoUrl, {
          caption: finalCaption,
          parse_mode: 'HTML',
          supports_streaming: true,
          duration: d.duration || undefined,
          thumb: d.cover || undefined,
        });
      }

      // ── 3. Kirim Audio / MP3 setelah Video atau Foto Terkirim ──
      if (musicUrl) {
        await ctx.replyWithAudio(musicUrl, {
          title: d.music_info?.title || title,
          performer: d.music_info?.author || author,
          caption: '🎶 <b>Audio TikTok MP3</b>',
          parse_mode: 'HTML',
        }).catch(() => {});
      }

      await ctx.deleteMessage(wait.message_id).catch(() => {});
    } catch (e) {
      await ctx.telegram
        .editMessageText(ctx.chat.id, wait.message_id, null, `⚠️ Gagal: ${escapeHtml(e.message)}`, { parse_mode: 'HTML' })
        .catch(() => ctx.reply(`⚠️ Gagal: ${escapeHtml(e.message)}`));
    }
  },
};
