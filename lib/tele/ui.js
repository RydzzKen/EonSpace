const VALID_STYLES = new Set(['primary', 'success', 'danger']);

function styled(button, style) {
	if (style && VALID_STYLES.has(style)) button.style = style;
	return button;
}

export const btn = {
	cb: (text, data, style) => styled({ text, callback_data: data }, style),
	url: (text, url, style) => styled({ text, url }, style),
	primary: (text, data) => btn.cb(text, data, 'primary'),
	success: (text, data) => btn.cb(text, data, 'success'),
	danger: (text, data) => btn.cb(text, data, 'danger'),
};

export const keyboard = (rows) => ({ inline_keyboard: rows });

export function chunk(arr, size) {
	const rows = [];
	for (let i = 0; i < arr.length; i += size) rows.push(arr.slice(i, i + size));
	return rows;
}

export function esc(value) {
	return String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;');
}

export function bq(html, { expandable = false } = {}) {
	return `<blockquote${expandable ? ' expandable' : ''}>${html}</blockquote>`;
}

export const stack = (...parts) => parts.flat().filter(Boolean).join('\n');
export function truncate(text, max = 60) {
	const chars = Array.from(String(text ?? ''));
	return chars.length > max ? chars.slice(0, max - 1).join('') + '…' : chars.join('');
}

export const TXT = { parse_mode: 'HTML', link_preview_options: { is_disabled: true } };

export function mention(user, fallback = 'user') {
	const id = user?.id ?? user;
	const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || user?.title || user?.username || fallback;
	return `<a href="tg://user?id=${esc(id)}">${esc(truncate(name, 40))}</a>`;
}

const ICON = { ok: '✅', warn: '⚠️', err: '❌', info: 'ℹ️', wait: '⏳' };

export function notice(kind, title, text = '') {
	return bq(`<b>${ICON[kind] || '•'} ${esc(title)}</b>${text ? `\n${text}` : ''}`);
}

export function panel(icon, title, rows = [], { sub, note, expandable = false } = {}) {
	const body = rows.filter(Boolean).map(([k, v]) => `• <b>${esc(k)}</b>: ${v}`).join('\n');
	return stack(
		bq(`<b>${icon} ${esc(title)}</b>${sub ? `\n<i>${esc(sub)}</i>` : ''}`),
		body && bq(body, { expandable }),
		note && bq(note, { expandable: true })
	);
}

export function usage(ctx, { title, cmd, args = '', desc = '', examples = [], notes = [] }) {
	const p = ctx?.p ?? '/';
	const lines = [`<code>${esc(p + cmd)}${args ? ' ' + esc(args) : ''}</code>`];
	return stack(
		bq(`<b>📌 ${esc(title)}</b>${desc ? `\n<i>${esc(desc)}</i>` : ''}`),
		bq(`<b>Cara pakai</b>\n${lines.join('\n')}`),
		examples.length && bq(`<b>Contoh</b>\n${examples.map((e) => `<code>${esc(p + e)}</code>`).join('\n')}`),
		notes.length && bq(notes.map((n) => `• ${n}`).join('\n'), { expandable: true })
	);
}

export const closeRow = () => [btn.danger('✖️ Tutup', 'ui:close')];
export const withPrefix = (text, p) => String(text).replace(/(^|[\s(])\/(?=[a-z])/gi, `$1${p}`);
