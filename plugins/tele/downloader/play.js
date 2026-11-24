import { ytmp3 } from '../../../lib/scraper/play.js';
import { btn, keyboard } from '../../../lib/tele/ui.js';

export default {
 command: ['play', 'ytmp3'],
 description: 'Cari & download audio YouTube. Contoh: /play judul lagu',
 category: 'downloader',

 async run(ctx) {
  const query = ctx.text;
  if (!query) {
   return ctx.reply(`Contoh: ${ctx.p}play Semenjana Soegi Bornean`);
  }

  const wait = await ctx.reply(`mencari "${query}"...`);

  try {
   const result = await ytmp3(query);
   const { video, download, backend } = result;

   const caption =
    `<blockquote>` +
    `🎵 <b>${video.title}</b>\n\n` +
    `👤 <b>Channel:</b> ${video.author}\n` +
    `⏱️ <b>Durasi:</b> ${video.duration || '-'}\n` +
    `👁️ <b>Views:</b> ${video.views || '-'}\n` +
    `🔗 <b>URL:</b> ${video.url}\n` +
    `⚡ <b>Via:</b> ${backend}\n\n` +
    `<b>𝐑𝐞𝐧𝐧𝐙𝐒𝐲𝐧𝐜</b>` +
    `</blockquote>`;

   if (!download.downloadUrl) {
    throw new Error('Link download kosong dari server.');
   }

   await ctx.replyWithAudio(
    { url: download.downloadUrl },
    {
     title: download.title || video.title,
     caption,
     parse_mode: 'HTML',
     ...(/^https?:\/\//.test(video.url || '') && {
      reply_markup: keyboard([[btn.url('▶️ Buka di YouTube', video.url, 'danger')]]),
     }),
    }
   );

   await ctx.deleteMessage(wait.message_id).catch(() => {});
  } catch (e) {
   console.error(e);
   await ctx.telegram
    .editMessageText(ctx.chat.id, wait.message_id, null, `⚠️ Gagal: ${e.message}`)
    .catch(() => ctx.reply(`⚠️ Gagal: ${e.message}`));
  }
 },
};
