import { createCanvas, loadImage } from '@napi-rs/canvas';
import { bq, esc } from '../../../lib/tele/ui.js';

const BACKGROUND_URL = 'https://raw.githubusercontent.com/himanackerman/Image/refs/heads/main/anu/10a1fe0d21270e01da6efa113c26203b.jpg';

// Fungsi bantuan untuk menghapus background via Pixelcut API
async function removeBgNet(buffer) {
  const blob = new Blob([buffer], { type: 'image/png' });
  const form = new FormData();
  form.append('image', blob, 'image.png');
  form.append('format', 'png');
  form.append('model', 'v1');

  const res = await fetch('https://api2.pixelcut.app/image/matte/v1', {
    method: 'POST',
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
      'x-client-version': 'web:pixa.com:4a5b0af2'
    },
    body: form
  });

  if (!res.ok) throw new Error(`Pixelcut API Error: Status ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

// Fungsi utama pembuat Canvas Meledak
async function createMeledakCanvas(mediaBuffer) {
  let transparentBuffer;
  try {
    transparentBuffer = await removeBgNet(mediaBuffer);
  } catch (err) {
    transparentBuffer = mediaBuffer;
  }

  let targetImg = await loadImage(transparentBuffer);
  let bgImg;
  try {
    bgImg = await loadImage(BACKGROUND_URL);
  } catch (e) {
    throw new Error('Gagal memuat mentahan background.');
  }

  const canvasWidth = bgImg.width;
  const canvasHeight = bgImg.height;

  const canvas = createCanvas(canvasWidth, canvasHeight);
  const ctx = canvas.getContext('2d');

  ctx.drawImage(bgImg, 0, 0, canvasWidth, canvasHeight);

  let scale;
  const isPortrait = targetImg.height > targetImg.width;

  if (isPortrait) {
    scale = canvasHeight / targetImg.height;
  } else {
    scale = (canvasWidth * 0.75) / targetImg.width;
  }

  let fgWidth = targetImg.width * scale;
  let fgHeight = targetImg.height * scale;

  if (fgWidth > canvasWidth * 0.85) {
    scale = (canvasWidth * 0.85) / targetImg.width;
    fgWidth = targetImg.width * scale;
    fgHeight = targetImg.height * scale;
  }

  let fgX = canvasWidth - fgWidth;
  let fgY = canvasHeight - fgHeight;

  ctx.drawImage(targetImg, fgX, fgY, fgWidth, fgHeight);

  return canvas.toBuffer('image/png');
}

export default {
	command: ['meledak', 'explode'],
	description: 'Membuat efek gambar/stiker meledak menggunakan canvas.',
	category: 'maker',

	async run(ctx) {
		const message = ctx.message;
		const replyMsg = message?.reply_to_message;

		// Ambil objek foto atau dokumen stiker dari pesan langsung atau pesan yang di-reply
		const photoObj = message?.photo || replyMsg?.photo;
		const stickerObj = message?.sticker || replyMsg?.sticker;

		if (!photoObj && !stickerObj) {
			return ctx.reply(
				bq(
					`<b>💥 CANVAS MELEDAK MAKER</b>\n\n` +
					`Silakan kirim foto/stiker dengan caption <code>/meledak</code> atau <b>reply foto/stiker</b> yang ingin diedit!`
				),
				{ parse_mode: 'HTML' }
			);
		}

		const statusMsg = await ctx.reply('🕒 <i>Sedang memproses efek meledak...</i>', { parse_mode: 'HTML' });

		try {
			// Tentukan file ID target (prioritas foto resolusi tertinggi, atau stiker)
			let fileId;
			if (photoObj && photoObj.length > 0) {
				fileId = photoObj[photoObj.length - 1].file_id;
			} else if (stickerObj) {
				fileId = stickerObj.file_id;
			}

			// Unduh file dari server Telegram
			const fileLink = await ctx.telegram.getFileLink(fileId);
			const res = await fetch(fileLink.href);
			if (!res.ok) throw new Error('Gagal mengunduh media dari server Telegram.');
			const mediaBuffer = Buffer.from(await res.arrayBuffer());

			// Proses canvas meledak
			const resultBuffer = await createMeledakCanvas(mediaBuffer);

			// Hapus pesan loading
			await ctx.telegram.deleteMessage(ctx.chat.id, statusMsg.message_id).catch(() => {});

			// Kirim hasil gambar
			await ctx.replyWithPhoto(
				{ source: resultBuffer },
				{
					caption: bq('💥 <b>DUARRR! Berhasil dibuat.</b>'),
					parse_mode: 'HTML'
				}
			);

		} catch (err) {
			console.error('[Meledak Plugin Error]:', err);
			await ctx.telegram.editMessageText(
				ctx.chat.id,
				statusMsg.message_id,
				null,
				bq(`❌ <b>Gagal membuat efek meledak:</b>\n${esc(err.message || String(err))}`),
				{ parse_mode: 'HTML' }
			).catch(() => {});
		}
	}
};
