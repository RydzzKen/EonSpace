export function parseFlags(args, { alias = {}, boolean = [] } = {}) {
	const bool = new Set(boolean);
	const flags = {};
	const positional = [];
	const list = [...args];

	while (list.length) {
		const arg = list.shift();
		const m = /^(--?)([a-zA-Z][\w-]*)(?:=(.*))?$/.exec(arg);
		if (!m) {
			positional.push(arg);
			continue;
		}
		const name = alias[m[2]] || m[2];
		if (m[3] !== undefined) flags[name] = m[3];
		else if (bool.has(name) || !list.length || /^--?[a-zA-Z]/.test(list[0])) flags[name] = true;
		else flags[name] = list.shift();
	}
	return { flags, positional };
}

export function splitFirst(text) {
	const m = String(text ?? '').trim().match(/^(\S+)\s*([\s\S]*)$/);
	return m ? [m[1], m[2].trim()] : ['', ''];
}

export function splitOptions(text) {
	return String(text ?? '')
		.split(/\s*(?:\||;|,|\n|\s+atau\s+|\s+or\s+)\s*/i)
		.map((s) => s.trim())
		.filter(Boolean);
}
