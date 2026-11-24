import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { bq, esc, stack } from '../lib/tele/ui.js';
import { isOwner } from '../lib/limit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ASSETS_DIR = path.join(__dirname, '../assets');

// Simpan banner default di global agar survive reload
global.bannerConfig = global.bannerConfig || {
    default: 'banner.mp4'   // nama file default
};

function listBanners() {
    try {
        if (!fs.existsSync(ASSETS_DIR)) return [];
        return fs.readdirSync(ASSETS_DIR)
            .filter(f => /\.(mp4|mkv|webm|mov|avi)$/i.test(f));
    } catch {
        return [];
    }
}

export function getCurrentBannerPath() {
    const name = global.bannerConfig.default || 'banner.mp4';
    return path.join(ASSETS_DIR, name);
}

export function getCurrentBannerName() {
    return global.bannerConfig.default || 'banner.mp4';
}

export default {
    command: ['setbanner'],
    description: 'Set banner default untuk /start (Owner only)',
    category: 'owner',

    async run(ctx) {
        if (!isOwner(ctx.from.id)) {
            return ctx.reply(bq('🚫 <b>Akses ditolak</b>\nPerintah ini khusus Owner.'), {
                parse_mode: 'HTML'
            });
        }

        const args = (ctx.text || '').trim().split(/\s+/).filter(Boolean);

        // /setbanner  → tampilkan status + daftar
        if (args.length === 0) {
            const banners = listBanners();
            const current = getCurrentBannerName();

            let listText = banners.length
                ? banners.map(b => `• ${b === current ? `<b>${esc(b)} (aktif)</b>` : esc(b)}`).join('\n')
                : '<i>Tidak ada file video di folder assets/</i>';

            return ctx.reply(
                stack(
                    bq(`🎬 <b>SET BANNER</b>`),
                    bq(
                        `<b>Banner aktif saat ini:</b>\n<code>${esc(current)}</code>\n\n` +
                        `<b>Daftar banner di assets/:</b>\n${listText}\n\n` +
                        `<b>Cara pakai:</b>\n` +
                        `<code>/setbanner default namafile.mp4</code>\n\n` +
                        `<i>Contoh:</i>\n<code>/setbanner default banner2.mp4</code>`
                    )
                ),
                { parse_mode: 'HTML' }
            );
        }

        // /setbanner default <nama>
        if (args[0] === 'default' && args[1]) {
            const name = args[1];
            const fullPath = path.join(ASSETS_DIR, name);

            if (!fs.existsSync(fullPath)) {
                const available = listBanners();
                return ctx.reply(
                    bq(
                        `❌ <b>File tidak ditemukan</b>\n` +
                        `File <code>${esc(name)}</code> tidak ada di folder assets/.\n\n` +
                        `<b>Yang tersedia:</b>\n` +
                        (available.length ? available.map(b => `• ${esc(b)}`).join('\n') : '<i>kosong</i>')
                    ),
                    { parse_mode: 'HTML' }
                );
            }

            global.bannerConfig.default = name;

            return ctx.reply(
                bq(
                    `✅ <b>Banner berhasil diubah</b>\n` +
                    `Banner default sekarang: <code>${esc(name)}</code>\n\n` +
                    `Coba ketik /start untuk melihat hasilnya.`
                ),
                { parse_mode: 'HTML' }
            );
        }

        // Help
        return ctx.reply(
            bq(
                `🎬 <b>SET BANNER</b>\n\n` +
                `Gunakan:\n<code>/setbanner default &lt;namafile&gt;</code>\n\n` +
                `Contoh:\n<code>/setbanner default banner2.mp4</code>\n\n` +
                `Ketik <code>/setbanner</code> saja untuk melihat daftar banner yang ada.`
            ),
            { parse_mode: 'HTML' }
        );
    }
};
