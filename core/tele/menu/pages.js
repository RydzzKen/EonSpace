import config from '../../../config.js';
import { btn, chunk, esc } from '../../../lib/tele/ui.js';
import { fmtDate, fmtTime, zoneName, greeting, fmtUptime } from '../../../lib/format.js';
import { primaryPrefix, getNoPrefixMode } from '../prefix.js';
import { richTable, richDetails } from './rich.js';
import { menuSettings } from './settings.js';
import { tag, tagH, visibleLength } from './style.js';
import { categoriesOf, itemsOf, groupByAccess, popularItems, visiblePlugins, labelOf, styleOf, primaryOf, fungsiOf } from './catalog.js';
import { code, prefixList, osName, userRows, messageRows, botRows, systemRows, timeRows, aboutRows } from './info.js';

const MAIN_ACTION = 'menuback';
export const CATEGORY_ACTION = 'menucat:';
export const MENU_ACTIONS = new Set([MAIN_ACTION, 'menuinfo', 'menurefresh']);

const table = (rows) => richTable(['Field', 'Value'], rows);
const pickQuote = () => {
	const { quotes } = menuSettings();
	return quotes[Math.floor(Math.random() * quotes.length)];
};
const linkRow = () => {
	const links = [
		config.telegram && btn.url(tag('Telegram'), config.telegram, 'primary'),
		config.instagram && btn.url(tag('Instagram'), config.instagram, 'danger'),
	].filter(Boolean);
	return links;
};

function mainRows(cats) {
	const { columns } = menuSettings();
	const buttons = cats.map(({ cat, label }) => btn.cb(tag(label), CATEGORY_ACTION + cat, styleOf(cat)));
	return [
		...chunk(buttons, columns),
		[btn.cb(tag('Info'), 'menuinfo', 'primary'), btn.cb(tag('Segarkan'), 'menurefresh', 'success')],
		linkRow(),
	].filter((row) => row.length);
}

export function mainPage(ctx, plugins) {
	const settings = menuSettings();
	const cats = categoriesOf(ctx, plugins);
	const total = visiblePlugins(ctx, plugins).length;
	const hello = esc(greeting().text);
	const name = esc(ctx.from?.first_name || 'kamu');
	const quote = esc(pickQuote());
	const bot = esc(config.botName);
	const p = primaryPrefix();
	const popular = popularItems(ctx, plugins);
	const noPrefix = getNoPrefixMode() !== 'off' ? ' · tanpa prefix' : '';
	const popularChips = popular.map((pl) => code(p + primaryOf(pl))).join(' ');

	const rich =
		`<blockquote>${hello}, <b>${name}</b><br><i>${quote}</i><cite>${tagH(bot)}</cite></blockquote>` +
		`<p><b>${total}</b> command · <b>${cats.length}</b> kategori · <b>${esc(fmtUptime(process.uptime()))}</b></p>` +
		`<p>Prefix ${prefixList()}${noPrefix}</p>` +
		(popular.length ? `<p>Populer ${popularChips}</p>` : '') +
		`<hr/>` +
		richDetails(tagH('User'), table(userRows(ctx))) +
		richDetails(tagH('Pesan'), table(messageRows(ctx))) +
		richDetails(tagH('Bot'), table(botRows(ctx, plugins))) +
		richDetails(tagH('Sistem'), table(systemRows())) +
		richDetails(tagH('Waktu'), table(timeRows())) +
		`<hr/>` +
		`<h2>${tagH('MENU')}</h2>`;

	const classic = (limit) => {
		const now = new Date();
		const user = esc([ctx.from?.first_name, ctx.from?.last_name].filter(Boolean).join(' ') || '-');
		const details = [
			`User : ${user} (<code>${esc(ctx.from?.id ?? '-')}</code>)`,
			`Bot : ${ctx.botInfo?.username ? '@' + esc(ctx.botInfo.username) : bot} · ${total} command · ${cats.length} kategori`,
			`Uptime : ${esc(fmtUptime(process.uptime()))}`,
			`Server : ${osName()} · Node ${esc(process.version)}`,
			`Prefix : ${prefixList()}`,
			`Waktu : ${esc(fmtDate(now))}, ${fmtTime(now)} ${zoneName()}`,
		].join('\n');
		const head = `<b>${tagH(bot)}</b>\n\n${hello}, <b>${name}</b>\n`;
		const foot = `<b>${tagH('MENU')}</b>`;
		const full = `${head}<i>${quote}</i>\n\n<blockquote expandable>${details}</blockquote>\n\n${popular.length ? `Populer ${popularChips}\n\n` : ''}${foot}`;
		return visibleLength(full) <= limit ? full : `${head}\n${foot}`;
	};

	return { rich, classic, rows: mainRows(cats), photo: settings.image, caption: tag(config.botName) };
}

function categoryRows(cats, cat) {
	const i = cats.findIndex((c) => c.cat === cat);
	const rows = [];
	if (cats.length > 1 && i !== -1) {
		const prev = cats[(i - 1 + cats.length) % cats.length];
		const next = cats[(i + 1) % cats.length];
		const go = (c) => btn.cb(tag(c.label), CATEGORY_ACTION + c.cat, 'primary');
		rows.push(prev.cat === next.cat ? [go(next)] : [go(prev), go(next)]);
	}
	rows.push([btn.cb(tag('Menu Utama'), MAIN_ACTION, 'success')]);
	return rows;
}

export function categoryPage(ctx, plugins, cat) {
	const settings = menuSettings();
	const cats = categoriesOf(ctx, plugins);
	const items = itemsOf(ctx, plugins, cat);
	const title = esc(labelOf(cat).toUpperCase());
	const p = primaryPrefix();
	const groups = groupByAccess(items);

	const command = (plugin) => code(p + primaryOf(plugin));
	const fungsi = (plugin) => esc(fungsiOf(plugin));
	const count = (shown = items.length) =>
		tagH(`${items.length} command`) + (shown < items.length ? ` (+${items.length - shown} lagi)` : '');

	// Rich: tabel Command | Fungsi per kelompok akses
	const rich =
		`<h2>${tagH(title)}</h2>` +
		groups
			.map(
				(g) =>
					(g.label ? `<h3>${tagH(esc(g.label))}</h3>` : '') +
					richTable(['Command', 'Fungsi'], g.items.map((plugin) => [command(plugin), fungsi(plugin)]))
			)
			.join('') +
		`<footer>${count()}</footer>`;

	// Klasik tidak punya tabel: satu baris per command, dipotong kalau melebihi batas karakter
	const classic = (limit) => {
		const head = `<b>${tagH(title)}</b>\n\n`;
		const sections = groups.map((g) => ({ lead: g.label ? `<b>${tagH(esc(g.label))}</b>\n` : '', rows: [] }));
		const render = () =>
			sections
				.filter((s) => s.rows.length)
				.map((s) => s.lead + s.rows.join('\n'))
				.join('\n\n');
		const build = (shown) => `${head}${render()}\n\n${count(shown)}`;

		let shown = 0;
		scan: for (let i = 0; i < groups.length; i++) {
			for (const plugin of groups[i].items) {
				sections[i].rows.push(`${command(plugin)} · ${fungsi(plugin)}`);
				if (visibleLength(build(shown + 1)) > limit) {
					sections[i].rows.pop();
					break scan;
				}
				shown++;
			}
		}
		return build(shown);
	};

	return {
		rich,
		classic,
		rows: categoryRows(cats, cat),
		photo: settings.imageOnPages ? settings.image : null,
		caption: tag(config.botName),
	};
}

export function infoPage(ctx, plugins) {
	const settings = menuSettings();
	const bot = esc(config.botName);
	const about = esc(config.description || '');
	const author = esc(config.author);

	const rich =
		`<h2>${tagH('TENTANG')}</h2>` +
		(about ? `<blockquote>${about}<cite>${author}</cite></blockquote>` : '') +
		table(aboutRows(ctx, plugins));

	const classic = () =>
		`<b>${tagH('TENTANG')}</b>\n\n${about ? about + '\n\n' : ''}${bot}\nDeveloper : ${author}`;

	return {
		rich,
		classic,
		rows: [linkRow(), [btn.cb(tag('Menu Utama'), MAIN_ACTION, 'success')]].filter((row) => row.length),
		photo: settings.imageOnPages ? settings.image : null,
		caption: tag(config.botName),
	};
}
