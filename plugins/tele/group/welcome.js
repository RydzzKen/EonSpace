import { greetPlugin } from '../../../lib/tele/greet.js';

export default greetPlugin('welcome', {
	command: ['welcome', 'setwelcome'],
	description: 'Atur pesan sambutan untuk member baru',
});
