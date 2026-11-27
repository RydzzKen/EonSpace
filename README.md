<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="EonSpace Bot: bot Telegram modular dengan 232 command dalam 10 kategori, dikendalikan dari satu panel.">
</p>

<p align="center">
  <img alt="Platform: Telegram" src="https://img.shields.io/badge/Platform-Telegram-0E7490?style=for-the-badge&labelColor=16222E&logo=telegram&logoColor=white">
  <img alt="Runtime: Node.js 20+" src="https://img.shields.io/badge/Runtime-Node%2020%2B-0E7490?style=for-the-badge&labelColor=16222E&logo=nodedotjs&logoColor=white">
  <img alt="Framework: Telegraf 4.16" src="https://img.shields.io/badge/Framework-Telegraf%204.16-0E7490?style=for-the-badge&labelColor=16222E">
  <img alt="Deploy: systemd" src="https://img.shields.io/badge/Deploy-systemd-0E7490?style=for-the-badge&labelColor=16222E&logo=linux&logoColor=white">
</p>

**EonSpace** adalah bot Telegram modular berbasis [Telegraf](https://telegraf.js.org/). Tool bawaan EonSpace dan 90 plugin Telegram di `plugins/tele/` dimuat ke satu registry, lalu dijalankan oleh satu dispatcher dengan prefix, cooldown, limit, dan guard yang sama.

Panel `/menu` mengirim satu pesan berisi banner, profil, dan tombol kategori. Pindah kategori atau halaman akan mengedit pesan itu, bukan menumpuk chat baru.

## Yang bisa dilakukan

| Kategori | Contoh command | Kegunaan |
| --- | --- | --- |
| **Main** | `/menu` `/help` `/info` `/ping` `/me` `/id` | Panel utama dan info bot |
| **AI** | `/ai` `/claude` | Tanya jawab AI |
| **Downloader** | `/tiktok` `/ig` `/fb` `/twitter` `/play` `/spotify` `/mediafire` | Unduh video, foto, dan audio |
| **Search** | `/pin` | Cari gambar Pinterest dan album |
| **Tools** | `/calc` `/qr` `/translate` `/weather` `/remind` `/removebg` `/upscale` `/tts` `/ssweb` | Alat harian |
| **Internet** | `/iplookup` `/fetch` | WHOIS domain dan ambil URL |
| **Maker** | `/iqc` `/fakedana` `/meledak` | Gambar canvas |
| **Group** | `/warn` `/ban` `/mute` `/antilink` `/welcome` `/jkt48` | Moderasi dan notifikasi grup |
| **Encrypt** | `/enc` `/enchtml` | Obfuscate JavaScript dan encode HTML |
| **Owner** | `/broadcast` `/stats` `/backup` `/setbanner` `/setlimit` | Operasional bot |

Command lain tetap bisa diketik langsung. Daftar lengkap ada di `/menu` atau `/help`.

## Mulai cepat

Butuh **Node.js 20+** dan token bot dari [@BotFather](https://t.me/BotFather). Jalankan dari root repo:

```bash
npm install

export BOT_TOKEN="token_dari_botfather"
export OWNER_ID="id_telegram_kamu"

npm start
```

Buka chat bot, lalu kirim `/start` atau `/menu`.

> Bot membaca environment langsung, **bukan** dari file `.env`. Di Windows PowerShell, gunakan `$env:BOT_TOKEN="..."`.
>
> Tanpa `OWNER_ID`, bot tetap jalan tetapi semua fitur owner nonaktif.

## Satu panel, bukan seribu pesan

`/start` mengirim **satu** pesan: banner video/foto, ringkasan profil, dan tombol kategori. Saat kamu pindah kategori atau halaman, caption pesan itu yang diedit — bukan pesan baru. Setiap halaman memuat 8 command, dengan tombol `◀` `▶` untuk paginasi.

Kategori `Owner` menampilkan command operasional; eksekusinya tetap ditolak untuk non-owner. Shortcut `/tools`, `/downloader`, `/group`, `/search`, dan `/ownermenu` membuka panel yang sama. Kalau Telegram menolak rich message, panel otomatis dikirim sebagai HTML biasa.

Banner dibaca dari `assets/`. Ganti banner `/start` dengan:

```text
/setbanner default banner2.mp4
```

## Arsitektur

<p align="center">
  <img src="./assets/readme/architecture.svg" width="100%" alt="Alur command EonSpace: update Telegram masuk ke dispatcher, dicek guard dan limit, dijalankan dari registry tool bawaan dan plugin, lalu menghasilkan panel atau file.">
</p>

- **Satu registry.** `tools/` dan `plugins/tele/` digabung menjadi 232 command unik. Jika nama command bentrok, tool bawaan yang dipakai.
- **Satu dispatcher.** `core/tele/dispatcher.js` menangani prefix/alias, guard (owner, ban, mode `self`), cooldown default 3 detik, dan limit per user.
- **Plugin = kategori.** Folder di `plugins/tele/` otomatis menjadi kategori menu. Tambah file `.js`, lalu jalankan `/reload`.
- **State lokal.** Statistik, pengaturan grup, catatan, dan reminder disimpan di `data/db.json`; `tmp/` dibersihkan tiap jam.

## Deploy sebagai service

`deploy/install.sh` memasang unit systemd, membuat `/etc/eonspace/eonspace.env` (mode `600`), dan mengaktifkan service saat boot.

```bash
sudo ./deploy/install.sh
sudo nano /etc/eonspace/eonspace.env   # isi BOT_TOKEN dan OWNER_ID
sudo systemctl restart eonspace
```

```bash
sudo systemctl status eonspace
sudo journalctl -u eonspace -f
```

Service memakai `Restart=always` dan hardening systemd (`NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=full`, dan lainnya). Jalankan `install.sh` dengan `sudo` dari user non-root, dan pastikan `npm install` sudah selesai.

## Konfigurasi

| Variabel | Wajib | Default | Keterangan |
| --- | --- | --- | --- |
| `BOT_TOKEN` | ya | — | Token bot dari @BotFather |
| `OWNER_ID` | untuk fitur owner | — | ID Telegram owner |
| `BOT_TIMEZONE` | tidak | `Asia/Jakarta` | Zona waktu tampilan panel dan `/me` |
| `OWNER_URL` | tidak | `https://t.me/` | Tujuan tombol Owner untuk non-owner |
| `LOG_LEVEL` | tidak | `error` | `debug`, `info`, `warn`, atau `error` |
| `BOT_API_ROOT` | tidak | — | Base URL Bot API server lokal |

Variabel lain di `config.js` belum memengaruhi alur runtime saat ini.

## Struktur proyek

```text
.
├── bot.js                 # boot Telegraf, gabung tool + plugin, pasang router
├── config.js              # konfigurasi runtime dan environment
├── core/tele/             # dispatcher, guard, prefix, registry, menu
├── tools/                 # 9 tool bawaan (start, help, ping, me, pin, AI, owner)
├── plugins/tele/          # 90 plugin dalam 10 kategori
├── lib/                   # helper, scraper, database, UI Telegram
├── deploy/                # install.sh dan unit systemd
├── assets/                # banner panel
├── data/                  # db.json dan data runtime (dibuat otomatis)
└── tmp/                   # file sementara (dibersihkan tiap jam)
```

## Catatan

- Command berbahaya (`/eval`, `/shell`, `/doctor`) sengaja dinonaktifkan dengan akhiran `.js.disabled`.
- Fitur yang butuh jaringan atau API eksternal hanya menggagalkan command itu sendiri.
- Beberapa command grup membutuhkan bot sebagai admin grup.
- Pilihan `/setbanner` disimpan di memori dan kembali ke `banner.mp4` setelah restart.
- Mode `public`/`self` diatur lewat `/mode`; limit dan cooldown lewat `/setlimit`.
- Owner bisa mengirim backup project sebagai `.zip` ke chat pribadi lewat `/backup`.

## Kredit

Dibangun dengan [Telegraf](https://telegraf.js.org/) dan dibuat oleh **RydzzKen**.
