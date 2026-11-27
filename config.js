// Konfigurasi bot Telegram EonSpace.
// Token & owner dibaca dari environment:
//   export BOT_TOKEN="..."
//   export OWNER_ID="123456789"

const config = {
	platforms: { telegram: true, whatsapp: false },

	// Wajib diisi lewat environment (mis. /etc/eonspace/eonspace.env).
	// Token sengaja tidak punya fallback di source.
	token: (process.env.BOT_TOKEN || '').trim(),
	// Boleh lebih dari satu ID, pisahkan dengan koma: OWNER_ID=123,456
	owner: (process.env.OWNER_ID || '')
		.split(',')
		.map((v) => v.trim())
		.filter(Boolean),

	botName: process.env.BOT_NAME || 'EonSpace',
	author: process.env.BOT_AUTHOR || 'RydzzKen',
	telegram: process.env.BOT_TELEGRAM || 'https://t.me/RydzzK',
	instagram: process.env.BOT_INSTAGRAM || '',
	watermark: process.env.BOT_WATERMARK || 'EonSpace',
	timezone: process.env.BOT_TIMEZONE || 'Asia/Jakarta',
	apiRoot: process.env.BOT_API_ROOT || '',

	logLevel: process.env.LOG_LEVEL || 'error',

	dataDir: 'data',
	prefix: '/',
	noPrefix: 'off',
	mode: 'public',
	cooldown: 3,

	description:
		'Bot Telegram multifungsi: AI, downloader, tools harian, manajemen grup, dan lainnya. Ketik /menu untuk melihat semua fitur.',

	menu: {
		image: process.env.MENU_IMAGE || 'assets/banner.mp4',
		imageOnPages: true,
		audio: '',
		audioMode: 'audio',
		rich: true,
		brackets: ['⌜', '⌟'],
		columns: 2,
		popular: 6,
		describeMax: 50,
		quotes: [
			'Sedikit demi sedikit, lama-lama jadi bukit.',
			'Kode yang rapi, hati pun tenang.',
			'Gagal itu biasa, menyerah itu pilihan.',
			'Hari ini harus lebih baik dari kemarin.',
			'Santai dulu, bug-nya nanti juga ketemu.',
		],
		styles: {
			utama: 'primary',
			ai: 'primary',
			downloader: 'success',
			search: 'primary',
			tools: 'success',
			group: 'primary',
			owner: 'danger',
		},
		labels: {},
	},

	commandMenu: {
		enabled: false,
		auto: false,
		max: 30,
		refreshMinutes: 60,
	},

	group: {
		welcomeText: 'Selamat datang @user di @subject 👋',
		byeText: 'Sampai jumpa @user 👋',
		warnLimit: 3,
		warnAction: 'kick',
		muteMinutesOnWarn: 60,
		promoteRights: {
			can_manage_chat: true,
			can_delete_messages: true,
			can_restrict_members: true,
			can_invite_users: true,
			can_pin_messages: true,
			can_manage_video_chats: true,
			can_change_info: false,
			can_promote_members: false,
		},
	},

	tools: {
		translateTarget: 'id',
		weatherDefaultCity: 'Jakarta',
		ttsLang: 'id',
		sswebWidth: 1280,
		sswebHeight: 800,
	},

	webToApk: {
		sessionMinutes: 5,
		maxIconMB: 5,
		maxNameLength: 30,
	},
};

export default config;
