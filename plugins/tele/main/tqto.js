import { sendAbout } from '../../../tools/info.js';

export default {
	command: ['owner', 'creator', 'dev', 'tqto'],
	description: 'Info pembuat bot ini',
	category: 'utama',
	noPrefix: false, // "owner" sering muncul di obrolan biasa

	async run(ctx) {
		return sendAbout(ctx);
	},
};
