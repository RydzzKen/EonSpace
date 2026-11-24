import { greetPlugin } from '../../../lib/tele/greet.js';

export default greetPlugin('bye', {
	command: ['goodbye', 'setbye'],
	description: 'Atur pesan perpisahan saat member keluar',
});
