export function categoryShortcut({ category, command, description, owner = false, noPrefix = true }) {
	return {
		command,
		description,
		category: 'utama',
		hidden: true,
		owner,
		noPrefix,
		async run(ctx, { plugins }) {
			const menu = plugins.get('main/menu.js');
			if (!menu?.showCategory) return ctx.reply('Menu belum siap, coba lagi sebentar.');
			return menu.showCategory(ctx, { plugins }, category);
		},
	};
}
