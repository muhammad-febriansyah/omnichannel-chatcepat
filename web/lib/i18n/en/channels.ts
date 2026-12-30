// Channels: list, connect, Facebook/Instagram page picker, WA pairing, rename.
export const channels: Record<string, string> = {
  Channel: "Channel",
  "{n} channel · {c} terhubung": "{n} channels · {c} connected",
  "WhatsApp, Telegram, Facebook, atau Instagram": "WhatsApp, Telegram, Facebook, or Instagram",
  "Hubungkan Channel": "Connect Channel",
  "Belum ada channel": "No channels yet",
  "Hubungkan WhatsApp, Telegram, Facebook, atau Instagram untuk mulai menerima pesan.":
    "Connect WhatsApp, Telegram, Facebook, or Instagram to start receiving messages.",
  "Hubungkan channel pertama": "Connect your first channel",
  "ditambahkan baru saja": "added just now",
  "ditambahkan {ago} lalu": "added {ago} ago",
  "Siap menerima & mengirim pesan": "Ready to receive & send messages",
  "Menunggu dihubungkan": "Waiting to be connected",
  "Terputus — hubungkan ulang": "Disconnected — reconnect",
  "Scan QR": "Scan QR",
  "Hubungkan ulang": "Reconnect",
  "Ubah nama": "Rename",
  "Nama di WhatsApp": "Name on WhatsApp",
  "Nama di WhatsApp gagal dimuat dari Meta": "Couldn't load the WhatsApp name from Meta",
  "Nama baru diajukan": "New name submitted",
  "Ditinjau Meta": "In review by Meta",
  "Ditolak Meta": "Rejected by Meta",
  "Pakai nama ini di dashboard": "Use this name in the dashboard",
  "Putuskan channel?": "Disconnect channel?",
  "Semua riwayat chat, broadcast, dan postingan channel ini di dashboard ikut terhapus permanen dan tidak kembali walau dihubungkan ulang.":
    "All of this channel's chat history, broadcasts, and posts in the dashboard are permanently deleted too, and reconnecting won't bring them back.",
  "akan diputus. Pesan masuk berhenti dan kredensial dihapus. Hubungkan ulang untuk mengaktifkan lagi.":
    "will be disconnected. Incoming messages stop and credentials are deleted. Reconnect to activate it again.",
  "Channel diputus": "Channel disconnected",
  Putuskan: "Disconnect",
  "Channel berhasil terhubung": "Channel connected successfully",
};

// connect form
Object.assign(channels, {
  "WhatsApp Cloud API resmi dari Meta": "Official WhatsApp Cloud API from Meta",
  Resmi: "Official",
  "Paste bot token dari @BotFather": "Paste the bot token from @BotFather",
  Gratis: "Free",
  "Scan QR untuk menghubungkan": "Scan a QR code to connect",
  "DM & komentar Instagram Professional (resmi Meta)": "Instagram Professional DMs & comments (official Meta)",
  "Messenger & komentar Facebook Page (resmi Meta)": "Facebook Page Messenger & comments (official Meta)",
  "Dari @BotFather → /newbot.": "From @BotFather → /newbot.",
  "Token permanen System User dengan izin whatsapp_business_messaging & whatsapp_business_management.":
    "Permanent System User token with whatsapp_business_messaging & whatsapp_business_management permissions.",
  "PIN 2 Langkah": "Two-step PIN",
  "6 digit": "6 digits",
  "Hanya bila nomor belum terdaftar di Cloud API.": "Only if the number is not yet registered on the Cloud API.",
  "ID Page Facebook yang tertaut ke akun Instagram Professional.":
    "ID of the Facebook Page linked to the Instagram Professional account.",
  "Token Page dengan izin instagram_basic, instagram_manage_messages, instagram_manage_comments.":
    "Page token with instagram_basic, instagram_manage_messages, instagram_manage_comments permissions.",
  "Token Page dengan izin pages_messaging, pages_manage_metadata, pages_manage_engagement.":
    "Page token with pages_messaging, pages_manage_metadata, pages_manage_engagement permissions.",
  "Anda tidak punya akses menghubungkan channel": "You don't have access to connect channels",
  "Nama channel wajib diisi": "Channel name is required",
  "{field} wajib diisi": "{field} is required",
  "Gagal menghubungkan channel": "Failed to connect channel",
  Kembali: "Back",
  "Pilih tipe channel lalu isi kredensial.": "Choose a channel type, then fill in the credentials.",
  "Tipe Channel": "Channel Type",
  "Login Facebook": "Facebook Login",
  "Login Meta": "Meta Login",
  "Input Manual": "Manual Input",
  "Klik tombol di bawah lalu login dengan akun Facebook pengelola Page.":
    "Click the button below and log in with the Facebook account that manages the Page.",
  "Izinkan akses yang diminta (pesan, Instagram, dan komentar).":
    "Allow the requested access (messages, Instagram, and comments).",
  "Izinkan akses yang diminta (pesan dan komentar).": "Allow the requested access (messages and comments).",
  "Pilih Page yang tertaut ke akun Instagram Anda — channel langsung aktif.":
    "Choose the Page linked to your Instagram account — the channel is active right away.",
  "Pilih Page — channel langsung aktif.": "Choose a Page — the channel is active right away.",
  "Akun Instagram harus Professional (Bisnis/Kreator) dan sudah ditautkan ke Facebook Page.":
    "The Instagram account must be Professional (Business/Creator) and linked to a Facebook Page.",
  "Login dengan Facebook": "Log in with Facebook",
  "Nama Channel": "Channel Name",
  "mis. WA Toko Utama": "e.g. Main Store WA",
  "Pairing via Scan QR": "Pairing via QR scan",
  "Setelah dibuat, kamu diarahkan ke halaman scan QR untuk pairing.":
    "After it's created, you'll be taken to the QR scan page for pairing.",
  "Menghubungkan…": "Connecting…",
  "Kredensial dienkripsi at-rest (AES-256-GCM).": "Credentials are encrypted at rest (AES-256-GCM).",
});

// Facebook / Instagram account picker
Object.assign(channels, {
  "Pilih akun Instagram": "Choose an Instagram account",
  "DM dan komentar dari akun yang dipilih akan masuk ke inbox.":
    "DMs and comments from the selected account will arrive in the inbox.",
  "Pilih Facebook Page": "Choose a Facebook Page",
  "Pesan Messenger dan komentar postingan Page yang dipilih akan masuk ke inbox.":
    "Messenger messages and post comments of the selected Page will arrive in the inbox.",
  "Pilih akun": "Choose account",
  "{used} dari {max} channel terpakai · Paket {plan}": "{used} of {max} channels used · {plan} plan",
  "Upgrade untuk tambah channel": "Upgrade to add channels",
  "Terkunci": "Locked",
  "Batas channel paket tercapai": "Channel limit reached",
  "Tidak termasuk paket Anda": "Not included in your plan",
  "Paket {plan} tidak mencakup {channel}. Upgrade paket untuk menghubungkannya.": "The {plan} plan does not include {channel}. Upgrade your plan to connect it.",
  "Batas akun jenis ini tercapai": "Limit reached for this account type",
  "Paket {plan} sudah penuh untuk pilihan ini. Upgrade paket, atau putuskan channel yang tidak dipakai.": "Your {plan} plan has no room left for this option. Upgrade, or disconnect a channel you don't use.",
  "Sesi login Facebook sudah habis. Ulangi Login dengan Facebook.":
    "Your Facebook login session has expired. Log in with Facebook again.",
  "Tidak ada Facebook Page yang diberi akses. Ulangi login dan centang Page Anda.":
    "No Facebook Page was given access. Log in again and tick your Page.",
  "Gagal memuat daftar akun dari Facebook.": "Failed to load the account list from Facebook.",
  "Ulangi Login dengan Facebook": "Log in with Facebook again",
  "Akun {label} tidak muncul? Pastikan akun Instagram sudah Professional dan ditautkan ke Facebook Page, lalu":
    "{label} account not showing? Make sure the Instagram account is Professional and linked to a Facebook Page, then",
  "ulangi login": "log in again",
  "dan centang Page tersebut.": "and tick that Page.",
  "Sudah terhubung": "Already connected",
  "Pilih untuk menghubungkan ulang (memperbarui izin & token).": "Select to reconnect (refreshes permissions & token).",
  "Dipakai workspace lain": "Used by another workspace",
  "Satu akun hanya bisa terhubung ke satu workspace. Putuskan dulu di workspace tersebut.":
    "An account can only be connected to one workspace. Disconnect it in that workspace first.",
  "Belum tertaut Instagram": "No Instagram linked",
  "Tautkan akun Instagram Professional ke Page ini di Meta Business Suite.":
    "Link an Instagram Professional account to this Page in Meta Business Suite.",
  "Pilih satu akun dulu.": "Choose an account first.",
  "Gagal menghubungkan akun. Coba lagi.": "Failed to connect the account. Try again.",
  "{n} akun ditemukan": "{n} accounts found",
  "{n} Page ditemukan": "{n} Pages found",
  "Akun Instagram": "Instagram account",
  "Belum ada akun yang bisa dihubungkan. Lihat keterangan di setiap akun di atas.":
    "No accounts can be connected yet. See the note on each account above.",
  "Hubungkan Instagram": "Connect Instagram",
  "Hubungkan Page": "Connect Page",
});

// WhatsApp embedded signup, rename
Object.assign(channels, {
  "SDK Facebook belum siap, tunggu sebentar": "Facebook SDK isn't ready yet, please wait a moment",
  "Konfigurasi WhatsApp belum di-set (NEXT_PUBLIC_WA_CONFIG_ID)": "WhatsApp configuration is not set (NEXT_PUBLIC_WA_CONFIG_ID)",
  "PIN harus 6 digit angka": "PIN must be 6 digits",
  "Login WhatsApp dibatalkan": "WhatsApp login cancelled",
  "Nomor/WABA belum terpilih. Ulangi dan selesaikan langkahnya.": "No number/WABA selected. Try again and finish the steps.",
  "WhatsApp terhubung": "WhatsApp connected",
  "Gagal menghubungkan WhatsApp": "Failed to connect WhatsApp",
  "Nomor yang akan dihubungkan": "Number to connect",
  "Nomor yang sudah aktif": "Number already in use",
  "Tetap dipakai di HP": "Keeps working on your phone",
  "Nomor baru": "New number",
  "Tidak sedang aktif di WhatsApp": "Not active on WhatsApp",
  "Klik tombol di bawah, lalu login Facebook & pilih akun bisnis": "Click the button below, then log in to Facebook & choose a business account",
  "Pilih \"Connect your existing WhatsApp Business App\", lalu masukkan nomornya": "Choose \"Connect your existing WhatsApp Business App\", then enter the number",
  "Buka pesan dari Facebook Business di HP, lalu scan QR yang tampil di layar": "Open the message from Facebook Business on your phone, then scan the QR code on the screen",
  "Selesai — nomor dipakai di HP dan ChatCepat sekaligus": "Done — the number works on your phone and in ChatCepat",
  "Pilih \"Start with a new phone number\", lalu masukkan nomor & kode OTP": "Choose \"Start with a new phone number\", then enter the number & OTP code",
  "Baca dulu sebelum menghubungkan": "Read this before connecting",
  "Nomor harus aktif di aplikasi WhatsApp Business versi terbaru. Masih WhatsApp biasa? Pindahkan dulu ke WhatsApp Business.": "The number must be active in the latest WhatsApp Business app. Still on regular WhatsApp? Move it to WhatsApp Business first.",
  "Chat dari HP tetap jalan dan gratis. Balasan dari HP ikut tampil di Inbox, dan bot diam 3 jam di chat itu.": "Chatting from your phone still works and stays free. Replies from your phone also appear in the Inbox, and the bot stays quiet in that chat for 3 hours.",
  "Matikan pesan salam dan pesan di luar jam kerja di HP. Pesan itu bisa dianggap balasan Anda sehingga bot diam.": "Turn off the greeting and away messages on your phone. They can count as your reply, which keeps the bot quiet.",
  "Di HP, daftar siaran, pesan sementara, dan pesan sekali lihat dimatikan oleh Meta. Grup tidak masuk ke ChatCepat.": "On your phone, Meta turns off broadcast lists, disappearing messages, and view-once messages. Groups do not appear in ChatCepat.",
  "Buka aplikasinya minimal sekali dalam 14 hari supaya sambungan tidak putus.": "Open the app at least once every 14 days so the connection stays active.",
  "Balas otomatis mati dulu supaya kontak lama tidak langsung dibalas bot. Nyalakan di menu Channel kalau sudah siap.": "Auto-reply starts off so the bot doesn't answer your existing contacts right away. Turn it on in the Channel menu when you're ready.",
  "Nomor ditolak Meta?": "Number rejected by Meta?",
  "Perbarui aplikasi WhatsApp Business di HP, lalu coba lagi.": "Update the WhatsApp Business app on your phone, then try again.",
  "Nomor masih tersambung ke penyedia lain? Di HP buka Setelan > Akun > Platform Bisnis, lalu putuskan akunnya.": "Number still connected to another provider? On your phone open Settings > Account > Business Platform, then disconnect the account.",
  "Nomor tertaut ke Facebook Page? Buka Setelan Page > WhatsApp, lalu hapus nomornya.": "Number linked to a Facebook Page? Open Page Settings > WhatsApp, then remove the number.",
  "Muncul pesan gagal saat memasangkan? Cadangkan chat, pasang ulang WhatsApp Business, lalu ulangi.": "Pairing error? Back up your chats, reinstall WhatsApp Business, then try again.",
  "Masih ditolak? Meta belum mengizinkan nomor itu. Pakai nomor lain.": "Still rejected? Meta does not allow that number yet. Use another number.",
  "Selesai — pesan masuk langsung ke inbox": "Done — messages arrive straight in the inbox",
  "PIN verifikasi dua langkah": "Two-step verification PIN",
  "(untuk nomor baru)": "(for new numbers)",
  "Nomor yang belum aktif di Cloud API akan didaftarkan dengan PIN ini. Kalau nomor sudah punya PIN, isi PIN yang sama.":
    "Numbers not yet active on the Cloud API are registered with this PIN. If the number already has a PIN, enter the same PIN.",
  "Hubungkan WhatsApp": "Connect WhatsApp",
  "Resmi via Meta WhatsApp Cloud API. Butuh akun WhatsApp Business & metode pembayaran aktif di Meta.":
    "Official via the Meta WhatsApp Cloud API. Requires a WhatsApp Business account & an active payment method on Meta.",
  "Gratis menerima & membalas pesan dalam 24 jam. Kirim template berbayar.":
    "Receiving & replying within 24 hours is free. Template messages are paid.",
  "Nama channel disimpan": "Channel name saved",
  "Gagal menyimpan nama": "Failed to save name",
  "Ubah nama channel": "Rename channel",
  "nama hanya tampil di dashboard dan Inbox": "the name only shows in the dashboard and Inbox",
});

Object.assign(channels, {
  "Buka WhatsApp di HP": "Open WhatsApp on your phone",
  "Gunakan nomor yang ingin disambungkan ke ChatCepat.": "Use the number you want to connect to ChatCepat.",
  "Menu → Perangkat Tertaut": "Menu → Linked Devices",
  "Ketuk titik tiga (Android) atau Setelan (iPhone), lalu pilih Perangkat Tertaut.": "Tap the three dots (Android) or Settings (iPhone), then choose Linked Devices.",
  "Tautkan Perangkat": "Link a Device",
  "Ketuk tombol “Tautkan Perangkat”. Kamera HP akan terbuka.": "Tap “Link a Device”. Your phone camera will open.",
  "Scan QR di samping": "Scan the QR code",
  "Arahkan kamera ke QR. Sesi tersambung otomatis setelah scan berhasil.": "Point the camera at the QR. The session connects automatically after a successful scan.",
  "Sesi WhatsApp tidak siap dalam 30 detik. Coba lagi beberapa saat lagi.": "The WhatsApp session wasn't ready within 30 seconds. Try again in a moment.",
  "Gagal menyimpan device. Coba ulangi pairing.": "Failed to save the device. Try pairing again.",
  "Koneksi pairing terputus. Coba lagi.": "The pairing connection dropped. Try again.",
  "Kembali ke Channel": "Back to Channels",
  "Pairing WhatsApp": "WhatsApp Pairing",
  "Sambungkan nomor WhatsApp ke ChatCepat dengan memindai QR. Ikuti langkah di bawah.": "Connect a WhatsApp number to ChatCepat by scanning a QR code. Follow the steps below.",
  "Aman: ChatCepat hanya menautkan perangkat seperti WhatsApp Web. Kami tidak menyimpan password atau PIN kamu.": "Safe: ChatCepat only links a device, like WhatsApp Web. We never store your password or PIN.",
  "Menyiapkan sesi…": "Preparing session…",
  "Tunggu beberapa detik": "Wait a few seconds",
  "Siap dipindai — QR berganti otomatis sebelum kedaluwarsa": "Ready to scan — the QR refreshes automatically before it expires",
  "Tersambung!": "Connected!",
  "Mengalihkan ke daftar channel…": "Redirecting to the channel list…",
});

Object.assign(channels, {
  "Cara menyambungkan": "How to connect",
});

Object.assign(channels, {
  "mis. WhatsApp Toko Utama": "e.g. Main Store WhatsApp",
});
