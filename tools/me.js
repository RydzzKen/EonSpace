import { meText } from './start.js';

export default {
  command: ['me', 'profil', 'profile'],
  description: 'Tampilkan data diri & waktu',
  category: 'main',

  async run(ctx) {
    return ctx.reply(meText(ctx), { parse_mode: 'HTML' });
  },
};
