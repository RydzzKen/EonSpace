import { readdir } from 'fs/promises';
import { pathToFileURL } from 'url';
import path from 'path';
import { log } from '../../lib/logger.js';
import { ROOT } from '../../lib/files.js';

const pluginsDir = path.join(ROOT, 'plugins', 'tele');

async function walk(dir) {
	const entries = await readdir(dir, { withFileTypes: true });
	let files = [];
	for (const entry of entries) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) {
			if (!entry.name.startsWith('_')) files = files.concat(await walk(full));
		} else if (entry.name.endsWith('.js') && !entry.name.startsWith('_')) {
			files.push(full);
		}
	}
	return files;
}

export function checkPlugin(plugin) {
	const issues = [];
	const cmds = plugin.command === undefined ? [] : Array.isArray(plugin.command) ? plugin.command : [plugin.command];
	if (plugin.command !== undefined && (!cmds.length || cmds.some((c) => typeof c !== 'string' || !c.trim() || /\s/.test(c)))) {
		issues.push('"command" harus teks tanpa spasi (atau daftar teks)');
	}
	if (plugin.run !== undefined && typeof plugin.run !== 'function') issues.push('"run" harus berupa fungsi');
	if (plugin.run && !cmds.length) issues.push('punya run() tapi tidak punya "command"');
	if (plugin.action && typeof plugin.onAction !== 'function') issues.push('punya "action" tapi tidak punya onAction()');
	if (cmds.length && !plugin.hidden && !String(plugin.description || '').trim()) issues.push('belum ada "description" (dipakai menu & daftar command)');
	return issues;
}

let lastReport = { at: 0, ms: 0, total: 0, loaded: 0, failed: [], warnings: [] };
export const getLoadReport = () => lastReport;

export async function loadPlugins() {
	const started = Date.now();
	const map = new Map();
	const failed = [];
	const warnings = [];
	const files = (await walk(pluginsDir)).sort();

	for (const full of files) {
		const relKey = path.relative(pluginsDir, full).split(path.sep).join('/');
		try {
			const url = pathToFileURL(full).href + `?update=${Date.now()}`;
			const mod = await import(url);
			const plugin = mod.default;
			if (!plugin || !(plugin.run || plugin.onMessage || plugin.onAction)) continue;
			for (const text of checkPlugin(plugin)) warnings.push({ file: relKey, text });
			plugin.category ||= relKey.includes('/') ? relKey.split('/')[0] : 'lainnya';
			map.set(relKey, plugin);
		} catch (e) {
			failed.push({ file: relKey, error: e.message });
			log.error(`Gagal memuat plugin ${relKey}: ${e.message}`);
		}
	}

	for (const w of warnings) log.warn(`${w.file}: ${w.text}`);
	lastReport = { at: Date.now(), ms: Date.now() - started, total: files.length, loaded: map.size, failed, warnings };
	return map;
}

export async function countPluginFiles() {
	return (await walk(pluginsDir)).length;
}

export function pluginsDirPath() {
	return pluginsDir;
}

export const commandsOf = (plugin) =>
	(plugin.command ? (Array.isArray(plugin.command) ? plugin.command : [plugin.command]) : []).map((c) => String(c).toLowerCase());


export function describe(plugin) {
	const [main, ...rest] = String(plugin.description || '').split(/\s*Contoh:\s*/i);
	return {
		text: main.trim().replace(/[.\s]+$/, '') || 'Tanpa deskripsi',
		example: String(plugin.example || rest.join(' ')).trim(),
	};
}

export const isGroupOnly = (plugin) => Boolean(plugin.group || plugin.admin || plugin.botAdmin);

export function buildRegistry(plugins) {
	const registry = new Map();
	for (const [file, plugin] of plugins) {
		const cmds = commandsOf(plugin);
		for (const cmd of cmds) {
			if (registry.has(cmd)) {
				log.warn(`command "${cmd}" ganda: ${registry.get(cmd).file} dan ${file}. Dipakai: ${registry.get(cmd).file}`);
				continue;
			}
			registry.set(cmd, { file, plugin, primary: cmds[0] });
		}
	}
	return registry;
}
