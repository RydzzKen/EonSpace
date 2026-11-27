/**
 * EonSpace Bot — Telegraf (ESM)
 *
 * Menjalankan tool bawaan EonSpace + plugin Telegram.
 *
 * Cara jalanin:
 * 1. npm install
 * 2. export BOT_TOKEN=your_token
 * 3. export OWNER_ID=your_telegram_id
 * 4. node bot.js
 */

import { Telegraf } from 'telegraf';

import config from './config.js';
import { loadPlugins, buildRegistry, getLoadReport } from './core/tele/plugins.js';
import { attachRouter } from './core/tele/dispatcher.js';
import { isOwnerId } from './core/tele/guards.js';
import { setProps } from './core/tele/context.js';
import { primaryPrefix } from './core/tele/prefix.js';
import { log } from './lib/logger.js';
import { startReminders } from './lib/tele/reminders.js';
import { cleanTmp } from './lib/files.js';
import { canUse, consume } from './lib/limit.js';

// Tool bawaan EonSpace
import pinsearch from './tools/pinsearch.js';
import start, { openCategory, openMain } from './tools/start.js';
import setlimit from './tools/setlimit.js';
import setbanner from './tools/setbanner.js';
import chatgpt from './tools/chatgpt.js';
import claude from './tools/claude.js';
import help from './tools/help.js';
import info from './tools/info.js';
import ping from './tools/ping.js';
import me from './tools/me.js';

if (!config.token) {
  console.error('❌ BOT_TOKEN belum diset. Gunakan: export BOT_TOKEN=xxx');
  process.exit(1);
}

if (!config.owner.length) {
  console.warn('⚠️ OWNER_ID belum diset. Fitur owner tidak akan aktif.');
}

global.config = config;
global.teleOwner = config.owner.map((v) => String(v).trim()).filter(Boolean);

const PREFIX = primaryPrefix();
const bot = new Telegraf(config.token, config.apiRoot ? { telegram: { apiRoot: config.apiRoot } } : {});

// ---------- Batasi tool bawaan (limit per user) ----------
function applyLimit(tool) {
  if (typeof tool.run !== 'function') return tool;
  if (tool.category === 'main' || tool.category === 'owner') return tool;

  const original = tool.run;
  const commands = Array.isArray(tool.command) ? tool.command : [tool.command];
  const toolName = String(commands[0] || 'tool').toLowerCase();

  tool.run = async (ctx, helpers) => {
    if (!canUse(ctx.from.id, toolName)) {
      return ctx.reply(
        `🚫 <b>Limit tercapai</b>\nKamu sudah mencapai batas penggunaan untuk tool <code>${toolName}</code>.`,
        { parse_mode: 'HTML' }
      );
    }
    consume(ctx.from.id, toolName);
    return original(ctx, helpers);
  };
  return tool;
}

const builtinTools = [
  start,
  help,
  info,
  ping,
  me,
  pinsearch,
  chatgpt,
  claude,
  setlimit,
  setbanner,
].map(applyLimit);

// ---------- Muat plugin Telegram ----------
async function loadAllPlugins() {
  const telegramPlugins = await loadPlugins();

  // Tool bawaan didahulukan supaya command yang sama tidak ditimpa plugin Telegram.
  const combined = new Map();
  for (const tool of builtinTools) {
    const name = Array.isArray(tool.command) ? tool.command[0] : tool.command;
    combined.set(`builtin/${name}.js`, tool);
  }
  // Shortcut kategori diarahkan ke menu EonSpace.
  const shortcuts = {
    'main/tools.js': 'tools',
    'main/downloader.js': 'downloader',
    'main/group.js': 'group',
    'main/search.js': 'search',
    'main/ownermenu.js': 'owner',
  };
  for (const [file, plugin] of telegramPlugins) {
    if (shortcuts[file]) plugin.run = (ctx) => openCategory(ctx, shortcuts[file]);
    if (file === 'main/menu.js') plugin.run = (ctx) => openMain(ctx);
    combined.set(file, plugin);
  }

  bot.context.plugins = combined;
  bot.context.registry = buildRegistry(combined);
  global.pluginRegistry = bot.context.registry;

  bot.context.reloadPlugins = async () => {
    await loadAllPlugins();
    return bot.context.plugins;
  };

  const report = getLoadReport();
  log.step(
    report.failed.length ? 'warn' : 'ok',
    'Plugin',
    `${report.loaded} plugin dimuat • ${bot.context.registry.size} command • ${report.ms} ms` +
      (report.failed.length ? ` • ${report.failed.length} gagal` : '')
  );
  return combined;
}

// ---------- Middleware dasar ----------
bot.use((ctx, next) => {
  setProps(ctx, { isOwner: isOwnerId(ctx.from?.id), p: PREFIX });
  return next();
});

await loadAllPlugins();
attachRouter(bot);

bot.catch((err, ctx) => {
  log.error(`Error update ${ctx?.updateType || ''}:`, err);
});

// ---------- Start ----------
cleanTmp();
setInterval(() => cleanTmp(), 60 * 60 * 1000).unref?.();

console.log('🚀 EonSpace sedang mulai...');

bot
  .launch(() => {
    console.log('✅ EonSpace online ✦');
    console.log(`👑 Owner ID: ${config.owner.join(', ') || 'BELUM DISET'}`);
    console.log(`🧩 Command terdaftar: ${bot.context.registry.size}`);
    startReminders(bot);
  })
  .catch((err) => {
    console.error('❌ Gagal menjalankan bot:', err.message);
    process.exit(1);
  });

// ---------- Graceful stop ----------
process.once('SIGINT', () => bot.stop('SIGINT'));
process.once('SIGTERM', () => bot.stop('SIGTERM'));
