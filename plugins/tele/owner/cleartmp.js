import { tmpdir } from 'os';
import { join } from 'path';
import { existsSync, readdirSync, rmSync, statSync } from 'fs';
import { bq, esc } from '../../../lib/tele/ui.js';

const MIN_AGE = 30 * 1000; // Minimal usia file 30 detik agar tidak menghapus file yang sedang aktif diproses

function formatSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export default {
    command: ['cleartmp', 'cleantmp', 'cleartemp'],
    description: 'Membersihkan file/folder sementara di direktori tmp server.',
    category: 'owner',
    owner: true,

    async run(ctx) {
        const folders = [...new Set([tmpdir(), join(process.cwd(), 'tmp')])];
        let count = 0;
        let size = 0;
        let skipped = 0;

        for (const folder of folders) {
            if (!existsSync(folder)) continue;

            let items = [];
            try {
                items = readdirSync(folder);
            } catch {
                continue;
            }

            for (const item of items) {
                const itemPath = join(folder, item);
                try {
                    const stats = statSync(itemPath);

                    // Lewati file yang masih baru (kurang dari MIN_AGE)
                    if (stats.mtimeMs && Date.now() - stats.mtimeMs < MIN_AGE) {
                        skipped++;
                        continue;
                    }

                    size += stats.size || 0;
                    rmSync(itemPath, { recursive: true, force: true });
                    count++;
                } catch {
                    skipped++;
                }
            }
        }

        let text = count
            ? `🧹 <b>CLEANUP SUCCESSFUL</b>\n\nBerhasil membersihkan <b>${count}</b> item (file/folder) di direktori tmp (<b>${esc(formatSize(size))}</b>).`
            : 'ℹ️ <b>CLEANUP INFO</b>\n\nTidak ada file atau folder sementara yang perlu dihapus.';

        if (skipped) {
            text += `\n\n<i>ℹ️ ${skipped} item dilewati (baru dibuat atau sedang dipakai).</i>`;
        }

        return ctx.reply(bq(text), { parse_mode: 'HTML' });
    }
};
