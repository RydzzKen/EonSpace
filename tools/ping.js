export default {
  command: ['ping', 'p'],
  description: 'Cek latency bot',
  category: 'main',

  async run(ctx) {
    const start = Date.now();
    const msg = await ctx.reply('🏓 Pong...');
    const latency = Date.now() - start;

    await ctx.telegram.editMessageText(
      ctx.chat.id,
      msg.message_id,
      undefined,
      `🏓 <b>Pong!</b>\n\n⚡ Latency: <code>${latency} ms</code>`,
      { parse_mode: 'HTML' }
    ).catch(() => {});
  }
};
