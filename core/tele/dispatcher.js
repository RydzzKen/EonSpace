import config from '../../config.js';
import { parseCommand, primaryPrefix } from './prefix.js';
import { setProps } from './context.js';
import { checkAccess, getMode, isOwner } from './guards.js';
import { countCommand, isBanned } from '../../lib/tele/db.js';
import { senderIsAdmin } from '../../lib/tele/group.js';
import { TXT, esc, notice } from '../../lib/tele/ui.js';
import { createCooldown } from '../../lib/cooldown.js';
import { log } from '../../lib/logger.js';

const cooldown = createCooldown();
const warnLimiter = createCooldown();

export function attachRouter(bot) {
	const helpers = () => ({ bot, plugins: bot.context.plugins });

	async function runHooks(ctx) {
		for (const [file, plugin] of bot.context.plugins) {
			if (typeof plugin.onMessage !== 'function') continue;
			try {
				if (await plugin.onMessage(ctx, helpers())) return true;
			} catch (e) {
				log.error(`onMessage ${file}:`, e);
			}
		}
		return false;
	}

	function cooldownLeft(ctx, entry) {
		const seconds = entry.plugin.cooldown ?? config.cooldown ?? 0;
		if (!seconds || ctx.isOwner || !ctx.from) return 0;
		return cooldown.hit(`${ctx.from.id}:${entry.primary}`, seconds);
	}

	async function execute(ctx, parsed, entry) {
		const { plugin, primary, file } = entry;

		setProps(ctx, {
			command: parsed.command,
			primary,
			prefix: parsed.prefix,
			p: parsed.prefix || primaryPrefix(),
			text: parsed.text,
			args: parsed.args,
			argsOffset: parsed.argsOffset,
		});

		if (!ctx.isOwner && (isBanned(ctx.from?.id) || getMode() === 'self')) return; 
		const denied = await checkAccess(ctx, plugin);
		if (denied) return parsed.prefix === '' ? undefined : ctx.reply(denied, TXT).catch(() => {});

		const left = cooldownLeft(ctx, entry);
		if (left && parsed.prefix === '') return;
		if (left) {
			if (warnLimiter.hit(`${ctx.from.id}:${primary}`, 10) === 0) {
				await ctx.reply(notice('wait', 'SABAR DULU', `Tunggu <b>${left}</b> detik lagi sebelum memakai <code>${esc(ctx.p + primary)}</code> lagi.`), TXT).catch(() => {});
			}
			return;
		}

		countCommand(primary);
		try {
			await plugin.run(ctx, helpers());
		} catch (e) {
			log.error(`${file}:`, e);
			ctx.reply(notice('err', 'ERROR', esc(e.message)), TXT).catch(() => {});
		}
	}

	bot.on('message', async (ctx, next) => {
		const m = ctx.message;
		const text = m?.text ?? m?.caption;
		const registry = bot.context.registry;

		const parsed = text
			? parseCommand(text, {
					isPrivate: ctx.chat?.type === 'private',
					botUsername: ctx.botInfo?.username,
					has: (cmd, viaNoPrefix) => {
						const entry = registry.get(cmd);
						return Boolean(entry) && !(viaNoPrefix && (entry.plugin.noPrefix === false || cmd !== entry.primary));
					},
			  })
			: null;

		if (!parsed) {
			if (await runHooks(ctx)) return;
			return next();
		}

		if (parsed.prefix === '' && (await runHooks(ctx))) return;

		return execute(ctx, parsed, registry.get(parsed.command));
	});

	bot.on('callback_query', async (ctx) => {
		const data = ctx.callbackQuery.data;
		if (!data) return ctx.answerCbQuery();

		if (!ctx.isOwner && (isBanned(ctx.from?.id) || getMode() === 'self')) {
			return ctx.answerCbQuery(getMode() === 'self' ? '🔒 Bot sedang mode pribadi' : undefined).catch(() => {});
		}
		if (data === 'ui:close') {
			const requester = ctx.callbackQuery.message?.reply_to_message?.from?.id;
			if (ctx.isOwner || requester === ctx.from.id || (await senderIsAdmin(ctx))) {
				await ctx.deleteMessage().catch(() => {});
				return ctx.answerCbQuery().catch(() => {});
			}
			return ctx.answerCbQuery('Hanya yang memakai perintah atau admin yang bisa menutup ini', { show_alert: true });
		}

		for (const [, plugin] of bot.context.plugins) {
			if (!plugin.action) continue;
			const match =
				typeof plugin.action === 'function'
					? plugin.action(data)
					: plugin.action instanceof RegExp
					? plugin.action.test(data)
					: data === plugin.action;
			if (!match) continue;

			if (plugin.owner && !isOwner(ctx)) {
				return ctx.answerCbQuery('❌ Khusus owner', { show_alert: true });
			}
			try {
				await plugin.onAction(ctx, helpers());
			} catch (e) {
				log.error(`onAction:`, e);
				ctx.answerCbQuery('⚠️ Error: ' + e.message, { show_alert: true }).catch(() => {});
			}
			return;
		}
		ctx.answerCbQuery().catch(() => {});
	});
}
