import config from '../../config.js';
import { db } from '../../lib/tele/db.js';
import { isGroupChat, senderIsAdmin, botMember, isAdminStatus } from '../../lib/tele/group.js';
import { notice } from '../../lib/tele/ui.js';

export const isOwnerId = (id) => (global.teleOwner || []).includes(String(id));
export const isOwner = (ctx) => isOwnerId(ctx.from?.id);

export const getMode = () => (db.settings.mode ?? config.mode) === 'self' ? 'self' : 'public';

export function setMode(mode) {
	db.settings.mode = mode === 'self' ? 'self' : 'public';
	return db.settings.mode;
}

export async function checkAccess(ctx, plugin) {
	const owner = isOwner(ctx);

	if (plugin.owner && !owner) {
		return notice('err', 'KHUSUS OWNER', 'Perintah ini hanya bisa dipakai oleh owner bot.');
	}
	if (plugin.private && ctx.chat?.type !== 'private') {
		return notice('warn', 'KHUSUS CHAT PRIBADI', 'Buka chat pribadi dengan bot untuk memakai perintah ini.');
	}
	if ((plugin.group || plugin.admin || plugin.botAdmin) && !isGroupChat(ctx)) {
		return notice('warn', 'KHUSUS GRUP', 'Perintah ini hanya bisa dipakai di dalam grup.');
	}
	if (plugin.admin && !owner && !(await senderIsAdmin(ctx))) {
		return notice('err', 'KHUSUS ADMIN', 'Hanya admin grup yang boleh memakai perintah ini.');
	}
	if (plugin.botAdmin && !isAdminStatus(await botMember(ctx))) {
		return notice('warn', 'BOT BELUM ADMIN', 'Jadikan bot sebagai <b>admin</b> grup dulu supaya perintah ini bisa berjalan.');
	}
	return null;
}
