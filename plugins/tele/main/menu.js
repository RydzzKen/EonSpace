// Command menu. Isi tampilannya ada di core/menu/ (lihat core/menu/index.js untuk peta modulnya).

import { openMenu, openCategory, openInfo, isMenuAction, handleMenuAction } from '../../../core/tele/menu/index.js';

export default {
	command: ['menu', 'start', 'allmenu'],
	description: 'Menampilkan menu utama bot',
	category: 'utama',

	async run(ctx, { plugins }) {
		await openMenu(ctx, plugins);
	},

	/** Halaman satu kategori (dipakai /tools, /downloader, dst lewat core/shortcut.js). */
	showCategory: (ctx, { plugins }, cat) => openCategory(ctx, plugins, cat),

	/** Halaman "Tentang" (dipakai /owner). */
	showInfo: (ctx, { plugins }) => openInfo(ctx, plugins),

	action: isMenuAction,
	onAction: (ctx, { plugins }) => handleMenuAction(ctx, plugins),
};
