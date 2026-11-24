export function resolveFromText(ctx) {
	const replied = ctx.message?.reply_to_message?.from;
	if (replied) return { id: replied.id, user: replied, rest: ctx.text };
	const [first = '', ...rest] = ctx.text.split(/\s+/);
	if (/^\d{5,}$/.test(first)) return { id: Number(first), user: null, rest: rest.join(' ').trim() };
	return null;
}
