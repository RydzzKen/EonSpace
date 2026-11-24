import { execFile as _execFile } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs';
import { bq, esc } from '../../../lib/tele/ui.js';

const execFile = promisify(_execFile);

function parseSpeedtest(text) {
  const match = text.match(/https?:\/\/www\.speedtest\.net\/result\/\d+\.png/);
  const link = match?.[0] ?? null;
  const cleaned = text
    .replace(/Share results:\s*https?:\/\/www\.speedtest\.net\/result\/\d+\.png\s*/i, '')
    .trim();
  return {
    link,
    text: cleaned
  };
}

export default {
  command: ['speedtest', 'ookla', 'ping2'],
  description: 'Menguji kecepatan server internet (Download, Upload, & Ping) via Ookla Speedtest.',
  category: 'tools',

  async run(ctx) {
    // Pastikan folder data ada untuk penyimpanan jika dibutuhkan
    const dataDir = path.resolve(process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    // Gunakan path script speed.py yang aman di dalam root/lib/utils/ atau root proyek
    const speedScript = path.resolve(process.cwd(), 'speed.py');
    const fallbackScript = path.resolve(process.cwd(), 'lib/utils/speed.py');
    const targetScript = fs.existsSync(speedScript) ? speedScript : fallbackScript;

    const statusMsg = await ctx.reply(bq('⏳ <i>Sedang menguji kecepatan koneksi server, tunggu sebentar ya...</i>'), { parse_mode: 'HTML' });

    try {
      // Jalankan Python script dengan parameter --share dan --secure
      const { stdout, stderr } = await execFile('python3', [targetScript, '--share', '--secure'], {
        timeout: 90000 // Timeout 90 detik karena speedtest butuh waktu
      });

      await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

      if (stdout?.trim()) {
        const { link, text } = parseSpeedtest(stdout.trim());

        // Format teks hasil speedtest dengan blockquote rapi
        const formattedText = `
🌐 <b>SPEEDTEST SERVER RESULT</b>

${esc(text)}
        `.trim();

        if (link) {
          // Jika ada link gambar hasil speedtest, kirim sebagai foto dengan caption
          return ctx.replyWithPhoto(link, {
            caption: bq(formattedText),
            parse_mode: 'HTML'
          });
        } else {
          // Fallback jika link gambar tidak tertangkap
          return ctx.reply(bq(formattedText), { parse_mode: 'HTML' });
        }
      }

      if (stderr?.toLowerCase().includes('error')) {
        throw new Error(stderr);
      }

    } catch (err) {
      console.error('[Speedtest Error]:', err);
      const errMsg = err.stderr || err.message || String(err);
      
      await ctx.telegram.editMessageText(
        ctx.chat.id,
        statusMsg.message_id,
        null,
        bq(`❌ <b>Gagal menjalankan speedtest:</b>\n${esc(errMsg.slice(0, 300))}`),
        { parse_mode: 'HTML' }
      ).catch(() => ctx.reply(bq(`❌ Gagal menjalankan speedtest: ${esc(errMsg.slice(0, 300))}`), { parse_mode: 'HTML' }));
    }
  }
};
