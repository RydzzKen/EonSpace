/**
 * Rich Message helper (Telegram Bot API 10.1+)
 * - sendRich : kirim pesan rich (tabel, details, dll)
 * - editRich : edit pesan rich di tempat
 * Kalau Telegram menolak, otomatis fallback ke HTML biasa (tabel jadi <pre>).
 */

export const LINE = '━'.repeat(16);

export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// buang tag + decode entity (buat isi sel tabel versi <pre>)
const plain = (s = '') =>
  String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&');

/** Ubah HTML rich -> HTML biasa yang didukung sendMessage */
export function toLegacy(html = '') {
  return String(html)
    .replace(/<table>([\s\S]*?)<\/table>/g, (_, inner) => {
      const rows = [...inner.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) =>
        [...r[1].matchAll(/<t[hd]>([\s\S]*?)<\/t[hd]>/g)].map((c) => plain(c[1]))
      );
      if (!rows.length) return '';
      const cols = Math.max(...rows.map((r) => r.length));
      const w = Array.from({ length: cols }, (_, i) =>
        Math.max(...rows.map((r) => (r[i] ?? '').length))
      );
      const lines = rows.map((r) =>
        w.map((n, i) => (r[i] ?? '').padEnd(n)).join(' │ ').trimEnd()
      );
      lines.splice(1, 0, w.map((n) => '─'.repeat(n)).join('─┼─'));
      return `<pre>${esc(lines.join('\n'))}</pre>\n`;
    })
    .replace(/<h[1-6]>([\s\S]*?)<\/h[1-6]>/g, '<b>$1</b>\n')
    .replace(/<hr\s*\/?>/g, LINE + '\n')
    .replace(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>/g, '<b>$1</b>\n')
    .replace(/<\/details>/g, '')
    .replace(/<li>/g, '• ')
    .replace(/<\/li>/g, '\n')
    .replace(/<\/?[uo]l>/g, '')
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<p>([\s\S]*?)<\/p>/g, '$1\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const isNotModified = (e) =>
  /not modified/i.test(e?.description || e?.message || '');

/** Kirim rich message. extra = { reply_markup } (boleh langsung hasil Markup.inlineKeyboard) */
export async function sendRich(ctx, html, extra = {}) {
  const thread = ctx.message?.message_thread_id;
  try {
    return await ctx.telegram.callApi('sendRichMessage', {
      chat_id: ctx.chat.id,
      ...(thread && { message_thread_id: thread }),
      rich_message: { html },
      ...(extra.reply_markup && { reply_markup: extra.reply_markup }),
    });
  } catch (e) {
    console.error('[rich send -> fallback]', e.description || e.message);
    return ctx.reply(toLegacy(html), { parse_mode: 'HTML', ...extra });
  }
}

/** Edit pesan (dari callback button) pakai rich message. */
export async function editRich(ctx, html, extra = {}) {
  const base = {
    chat_id: ctx.chat.id,
    message_id: ctx.callbackQuery.message.message_id,
    ...(extra.reply_markup && { reply_markup: extra.reply_markup }),
  };
  try {
    return await ctx.telegram.callApi('editMessageText', {
      ...base,
      rich_message: { html },
    });
  } catch (e) {
    if (isNotModified(e)) return;
    console.error('[rich edit -> fallback]', e.description || e.message);
  }
  try {
    return await ctx.telegram.callApi('editMessageText', {
      ...base,
      text: toLegacy(html),
      parse_mode: 'HTML',
    });
  } catch (e) {
    if (isNotModified(e)) return;
    await ctx.deleteMessage().catch(() => {});
    return ctx.reply(toLegacy(html), { parse_mode: 'HTML', ...extra });
  }
}
