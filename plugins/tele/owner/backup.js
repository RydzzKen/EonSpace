import archiver from 'archiver';
import moment from 'moment-timezone';
import { createWriteStream, existsSync, statSync } from 'fs';
import { mkdir, unlink } from 'fs/promises';
import path from 'path';
import config from '../../../config.js'; // Mengimpor config.js dari root folder
import { ROOT } from '../../../lib/files.js';

const projectRoot = ROOT;
const tmpDir = path.join(projectRoot, 'tmp');

// Daftar folder/file yang mau di-backup
const INCLUDE = ['plugins', 'core', 'lib', 'scripts', 'media', 'data', 'index.js', 'config.js', 'package.json', 'README.md'];

// Sesi WhatsApp berisi kunci akun. Siapa pun yang memegang file ini bisa memakai akun WA bot,
// jadi TIDAK ikut dikirim lewat Telegram. Salin manual dari data/wa/session kalau memang perlu.
const SKIP = (name) => /(^|\/)data\/wa\/session(\/|$)/.test(name);

const COOLDOWN_MS = 60_000;
const lastUsed = new Map();

function escapeHtml(text = '') {
	return String(text)
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

export default {
	command: ['backup', 'backupsc', 'backupscript'],
	description: 'Backup seluruh project bot jadi file .zip dan kirim ke PM Owner',
	category: 'owner',
	owner: true,

	async run(ctx) {
		const uid = ctx.from.id;
		const now = Date.now();
		const last = lastUsed.get(uid) || 0;
		if (now - last < COOLDOWN_MS) {
			const sisa = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
			return ctx.reply(
				`<blockquote>⏳ Tunggu <b>${sisa}</b> detik lagi sebelum backup berikutnya.</blockquote>`, 
				{ parse_mode: 'HTML' }
			);
		}
		lastUsed.set(uid, now);

		await ctx.telegram.setMessageReaction(ctx.chat.id, ctx.message.message_id, [{ type: 'emoji', emoji: '🕕' }]).catch(() => {});
		
		const wait = await ctx.reply(
			'<blockquote>📦 <b>BACKUP SCRIPT</b>\n\n> Memproses backup...\n> Hasil akan dikirim ke PM Owner...</blockquote>',
			{ parse_mode: 'HTML' }
		);

		try {
			await mkdir(tmpDir, { recursive: true });
			const timestamp = moment().tz('Asia/Jakarta').format('YYYY-MM-DD_HH-mm-ss');
			const zipName = `bot-backup_${timestamp}.zip`;
			const zipPath = path.join(tmpDir, zipName);

			await new Promise((resolve, reject) => {
				const output = createWriteStream(zipPath);
				const archive = archiver('zip', { zlib: { level: 9 } });

				output.on('close', resolve);
				archive.on('error', reject);
				archive.pipe(output);

				let addedCount = 0;
				for (const item of INCLUDE) {
					const fullPath = path.join(projectRoot, item);
					if (existsSync(fullPath)) {
						if (statSync(fullPath).isDirectory()) {
							archive.directory(fullPath, false, (entry) => {
								const name = `${item}/${entry.name}`.replace(/\\/g, '/');
								if (SKIP(name)) return false;
								entry.name = name;
								return entry;
							});
						} else {
							archive.file(fullPath, { name: item });
						}
						addedCount++;
					} else {
						console.warn(`[Backup Warning] Path tidak ditemukan: ${fullPath}`);
					}
				}

				if (addedCount === 0) {
					return reject(new Error('Tidak ada satupun file/folder target yang ditemukan untuk dibackup!'));
				}

				archive.finalize();
			});

			if (!existsSync(zipPath)) throw new Error('File backup gagal dibuat.');
			const stats = statSync(zipPath);
			if (stats.size <= 0) throw new Error('File backup kosong (0 bytes).');
			const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);

			const caption = [
				'<blockquote>',
				'╭─────〔 📦 <b>BACKUP SELESAI</b> 〕',
				'│',
				`│ 📝 Nama: <code>${escapeHtml(zipName)}</code>`,
				`│ 📊 Size: <code>${fileSizeMB} MB</code>`,
				`│ 📅 Tanggal: <code>${moment().tz('Asia/Jakarta').format('DD/MM/YYYY HH:mm')} WIB</code>`,
				'│',
				'╰────────────────',
				'</blockquote>'
			].join('\n');

			// Ambil daftar owner dari config.owner (mendukung array/single string)
			const owners = Array.isArray(config.owner) ? config.owner : [config.owner];

			// Kirim file .zip ke PM masing-masing owner
			for (const ownerId of owners) {
				await ctx.telegram.sendDocument(
					ownerId,
					{ source: zipPath, filename: zipName },
					{
						caption: caption,
						parse_mode: 'HTML',
					}
				).catch(err => console.error(`Gagal mengirim backup ke owner ${ownerId}:`, err));
			}

			await ctx.telegram.setMessageReaction(ctx.chat.id, ctx.message.message_id, [{ type: 'emoji', emoji: '✅' }]).catch(() => {});
			await unlink(zipPath).catch(() => {});
			
			// Notifikasi sukses di chat asal
			await ctx.telegram.editMessageText(
				ctx.chat.id, 
				wait.message_id, 
				null, 
				'<blockquote>✅ <b>Backup berhasil dibuat!</b>\nFile <code>.zip</code> telah dikirim langsung ke PM Owner.</blockquote>', 
				{ parse_mode: 'HTML' }
			).catch(() => {});

		} catch (e) {
			console.error('Backup Error:', e);
			await ctx.telegram.setMessageReaction(ctx.chat.id, ctx.message.message_id, [{ type: 'emoji', emoji: '☢' }]).catch(() => {});
			await ctx.telegram
				.editMessageText(
					ctx.chat.id, 
					wait.message_id, 
					null, 
					`<blockquote>❌ <b>Terjadi error:</b>\n<code>${escapeHtml(e.message)}</code></blockquote>`, 
					{ parse_mode: 'HTML' }
				)
				.catch(() => ctx.reply(`<blockquote>❌ Terjadi error: ${escapeHtml(e.message)}</blockquote>`, { parse_mode: 'HTML' }));
		}
	},
};
