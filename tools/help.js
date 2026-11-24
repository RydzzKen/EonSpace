import { helpPage } from './start.js';

export default {
  command: ['help', 'bantuan'],
  description: 'Tampilkan bantuan perintah',
  category: 'main',

  async run(ctx) {
    return ctx.reply(helpPage(), { parse_mode: 'HTML' });
  },
};
