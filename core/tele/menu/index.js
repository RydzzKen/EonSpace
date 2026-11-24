import { createLogger } from '../../../lib/logger.js';
import { sendPage, editPage } from './rich.js';
import { sendMenuAudio } from './audio.js';
import { mainPage, categoryPage, infoPage, CATEGORY_ACTION, MENU_ACTIONS } from './pages.js';
import { categoriesOf } from './catalog.js';

const log = createLogger('menu');

const replyTarget = (ctx) => ({ replyTo: ctx.message?.message_id });

export async function openMenu(ctx, plugins) {
	const sent = await sendPage(ctx, mainPage(ctx, plugins), replyTarget(ctx));
	await sendMenuAudio(ctx, { replyTo: sent?.message_id ?? ctx.message?.message_id });
}

export async function openCategory(ctx, plugins, cat) {
	if (!categoriesOf(ctx, plugins).some((c) => c.cat === cat)) return sendPage(ctx, mainPage(ctx, plugins), replyTarget(ctx));
	return sendPage(ctx, categoryPage(ctx, plugins, cat), replyTarget(ctx));
}

export const openInfo = (ctx, plugins) => sendPage(ctx, infoPage(ctx, plugins), replyTarget(ctx));

export const isMenuAction = (data) => typeof data === 'string' && (data.startsWith(CATEGORY_ACTION) || MENU_ACTIONS.has(data));

export function pageForAction(ctx, plugins, data) {
	if (data === 'menuinfo') return { page: infoPage(ctx, plugins) };

	if (data.startsWith(CATEGORY_ACTION)) {
		const cat = data.slice(CATEGORY_ACTION.length);
		if (categoriesOf(ctx, plugins).some((c) => c.cat === cat)) return { page: categoryPage(ctx, plugins, cat) };
		return { page: mainPage(ctx, plugins), toast: 'Kategori tidak tersedia' };
	}
	return { page: mainPage(ctx, plugins), toast: data === 'menurefresh' ? 'Diperbarui' : undefined };
}

export async function handleMenuAction(ctx, plugins) {
	try {
		const { page, toast } = pageForAction(ctx, plugins, ctx.callbackQuery.data);
		await ctx.answerCbQuery(toast).catch(() => {});
		await editPage(ctx, page);
	} catch (e) {
		log.error('Gagal memperbarui menu:', e);
		await ctx.answerCbQuery('Gagal memperbarui menu', { show_alert: true }).catch(() => {});
	}
}
