import util from 'util';
import config from '../config.js';
import { paint } from '../core/ansi.js';
import { palette as c } from '../core/theme.js';

const LEVELS = { debug: 10, info: 20, ok: 20, warn: 30, error: 40 };
const STYLE = {
	debug: { icon: '·', color: c.dim },
	info: { icon: '●', color: c.lilac },
	ok: { icon: '✔', color: c.green },
	warn: { icon: '▲', color: c.gold },
	error: { icon: '✖', color: c.red },
};

const threshold = () => LEVELS[String(process.env.LOG_LEVEL || config.logLevel || 'info').toLowerCase()] ?? LEVELS.info;

const clocks = new Map();
function clock(date = new Date()) {
	const zone = config.timezone || 'Asia/Jakarta';
	if (!clocks.has(zone)) {
		clocks.set(zone, new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: zone }));
	}
	return clocks.get(zone).format(date);
}

function render(args) {
	const parts = [];
	const extra = [];
	for (const arg of args) {
		if (arg instanceof Error) {
			parts.push(arg.message || String(arg));
			const stack = String(arg.stack || '').split('\n').slice(1, 5);
			if (stack.length) extra.push(...stack.map((line) => paint(c.dim, '           ' + line.trim())));
		} else if (typeof arg === 'string') parts.push(arg);
		else parts.push(util.inspect(arg, { depth: 3, breakLength: 100, colors: false }));
	}
	return { text: parts.join(' '), extra };
}

function write(level, scope, args) {
	if (LEVELS[level] < threshold()) return;
	const { icon, color } = STYLE[level];
	const { text, extra } = render(args);
	const label = scope ? paint(c.dim, `[${scope}] `) : '';
	const stream = level === 'error' || level === 'warn' ? console.error : console.log;
	stream(`${paint(c.dim, clock())} ${paint(color, `${icon} ${level.padEnd(5)}`)} ${label}${text}`);
	for (const line of extra) stream(line);
}

export function createLogger(scope = '') {
	return {
		debug: (...args) => write('debug', scope, args),
		info: (...args) => write('info', scope, args),
		ok: (...args) => write('ok', scope, args),
		warn: (...args) => write('warn', scope, args),
		error: (...args) => write('error', scope, args),
		child: (name) => createLogger(scope ? `${scope}:${name}` : name),

		step(kind, label, detail = '') {
			const { icon, color } = STYLE[kind] || STYLE.info;
			console.log(`  ${paint(color, icon)} ${paint(c.text, label.padEnd(10))} ${paint(c.dim, detail)}`);
		},
	};
}

export const log = createLogger();
