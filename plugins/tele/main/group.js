import { categoryShortcut } from '../../../core/tele/shortcut.js';

export default categoryShortcut({
	category: 'group',
	command: ['group', 'grup', 'groupmenu'],
	description: 'Kumpulan fitur manajemen grup',
	noPrefix: false, // "group" terlalu umum untuk dipicu tanpa prefix
});
