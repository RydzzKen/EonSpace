import { bq, esc, stack } from '../lib/tele/ui.js';
import {
    isOwner,
    setUserLimit,
    setGlobalLimit,
    setGlobalAll,
    clearAllLimits,
    getStatusText
} from '../lib/limit.js';

export default {
    command: ['setlimit', 'setlim'],
    description: 'Kelola limit tool (Owner only)',
    category: 'owner',

    async run(ctx) {
        if (!isOwner(ctx.from.id)) {
            return ctx.reply(bq('🚫 <b>Akses ditolak</b>\nPerintah ini khusus Owner.'), {
                parse_mode: 'HTML'
            });
        }

        const args = (ctx.text || '').trim().split(/\s+/).filter(Boolean);

        // /setlimit 0  → reset all (butuh konfirmasi 2x)
        if (args[0] === '0') {
            const pending = global.limitData.pendingReset.get(ctx.from.id);
            const now = Date.now();

            if (pending && now - pending < 30000) {
                // konfirmasi kedua dalam 30 detik
                clearAllLimits();
                global.limitData.pendingReset.delete(ctx.from.id);
                return ctx.reply(
                    bq(`✅ <b>SEMUA LIMIT DIHAPUS</b>\nSemua limit user & global telah direset.`),
                    { parse_mode: 'HTML' }
                );
            }

            global.limitData.pendingReset.set(ctx.from.id, now);
            return ctx.reply(
                bq(
                    `⚠️ <b>KONFIRMASI HAPUS SEMUA LIMIT</b>\n` +
                    `Kirim ulang <code>/setlimit 0</code> dalam 30 detik untuk mengkonfirmasi.\n` +
                    `Setelah dikonfirmasi, SEMUA limit akan hilang.`
                ),
                { parse_mode: 'HTML' }
            );
        }

        // /setlimit global all <range>
        if (args[0] === 'global' && args[1] === 'all' && args[2] !== undefined) {
            const range = args[2];
            setGlobalAll(range);
            return ctx.reply(
                bq(`✅ <b>Global All Limit</b>\nSemua tool sekarang dibatasi: <b>${esc(range)}</b>`),
                { parse_mode: 'HTML' }
            );
        }

        // /setlimit global <nama tool> <range>
        if (args[0] === 'global' && args[1] && args[2] !== undefined) {
            const tool = args[1];
            const range = args[2];
            setGlobalLimit(tool, range);
            return ctx.reply(
                bq(
                    `✅ <b>Global Limit Tool</b>\n` +
                    `Tool: <code>${esc(tool)}</code>\n` +
                    `Limit: <b>${esc(range)}</b>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        // /setlimit <id user> <nama tool> <range>
        if (args.length >= 3 && !isNaN(args[0])) {
            const userId = args[0];
            const tool = args[1];
            const range = args[2];
            setUserLimit(userId, tool, range);
            return ctx.reply(
                bq(
                    `✅ <b>User Limit Diset</b>\n` +
                    `User ID: <code>${esc(userId)}</code>\n` +
                    `Tool: <code>${esc(tool)}</code>\n` +
                    `Limit: <b>${esc(range)}</b>`
                ),
                { parse_mode: 'HTML' }
            );
        }

        // Help
        return ctx.reply(
            stack(
                bq(`⚙️ <b>SET LIMIT (Owner)</b>`),
                bq(
                    `<b>Cara pakai:</b>\n` +
                    `• <code>/setlimit &lt;user_id&gt; &lt;tool&gt; &lt;jumlah&gt;</code>\n` +
                    `• <code>/setlimit global &lt;tool&gt; &lt;jumlah&gt;</code>\n` +
                    `• <code>/setlimit global all &lt;jumlah&gt;</code>\n` +
                    `• <code>/setlimit 0</code> → hapus semua limit (konfirmasi 2x)\n\n` +
                    `<i>Contoh:</i>\n` +
                    `<code>/setlimit 123456789 pin 5</code>\n` +
                    `<code>/setlimit global pin 10</code>\n` +
                    `<code>/setlimit global all 20</code>\n\n` +
                    `<b>Status saat ini:</b>\n${esc(getStatusText())}`
                )
            ),
            { parse_mode: 'HTML' }
        );
    }
};
