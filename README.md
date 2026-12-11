# Ledgerline

Terminal riset pasar multi-aset, manajemen risiko makro, Fibo scanner, berita bersentimen, portofolio VaR, simulator trading + jurnal nyata, 7 kalkulator, dan lab backtest — tanpa login, tanpa API key, dan tanpa framework berat.

## Fitur Utama

- **Pasar Multi-Aset (`#pasar`)**: 30+ saham likuid IDX/BEI (plus muat *on-demand* kode BEI apa pun), 10 kripto utama live Binance, dan emas (PAXG/gram). Dilengkapi papan harga flip, peta pasar treemap, grafik garis/candlestick SVG murni dengan **MA 20, RSI 14, overlay level Fibonacci, dan penanda berita langsung di grafik**.
- **Semua Pasar (`#semua`)**: direktori lengkap. Semua pasangan USDT aktif di Binance (harga, perubahan, tertinggi/terendah, volume 24 jam), semua emiten IDX dari daftar resmi idx.co.id (bila bisa dijangkau server; bila tidak, lewat pencarian), 41 saham AS dan 20 ETF, 44 indeks dunia, valas, komoditas, dan imbal hasil obligasi, plus pencarian Yahoo Finance untuk aset lain. Aset apa pun dimuat lengkap (grafik, teknikal, analisis, alert, simulator) saat dibuka. Indeks, valas, dan komoditas futures hanya dipantau, tidak diperdagangkan di simulator.
- **Catatan Pasar Harian (`#laporan`)**: laporan otomatis tiap hari berisi ringkasan IHSG, rupiah, Bitcoin, dan regime makro; penguat dan pelemah IDX; kinerja sektor; kripto; setup teknikal terkuat; aksi korporasi di berita; sentimen per kode; dan aset yang menempel level Fibonacci. Bisa disalin untuk WhatsApp/Telegram atau dicetak ke PDF.
- **Arsip artikel yang bisa dibaca Google (`/catatan`, `/analisis/kode`)**: tiap hari bursa pukul 16:20 WIB fungsi terjadwal (`netlify/functions/publish.mjs`) menulis Catatan Pasar dan analisis untuk setiap emiten, lalu menyimpannya di Netlify Blobs. Halaman dirender di server (`netlify/functions/pages.mjs`) lengkap dengan judul, deskripsi, data terstruktur NewsArticle, breadcrumb, `sitemap.xml`, dan `robots.txt`. Tiap artikel membandingkan diri dengan artikel sebelumnya dan menampilkan riwayat skor emiten dari arsip. Bila jadwal terlewat, artikel dibuat otomatis saat halaman pertama kali dibuka.
- **Analisis Emiten (`#emiten?id=KODE`)**: halaman analisis per saham atau kripto yang ditulis otomatis dari data: tren, posisi Fibonacci, momentum, volatilitas, pola candle, berita dan sentimen, konteks makro, skenario naik/turun, level kunci, batas rugi, rasio untung:rugi, contoh ukuran posisi dalam lot, rincian skor setup, dan pembanding sektor. Tautannya bisa dibagikan dan kode BEI apa pun bisa dimuat.
- **Manajemen Risiko Makro (`#risiko`)**: 10 indikator global & lokal (`IHSG`, `S&P 500`, `VIX`, `USD/IDR`, `DXY`, `US 10Y`, `Minyak WTI`, `Emas`, `Nasdaq`, `BTC`) dengan regime Harian/Mingguan/Bulanan, skor risiko, rekomendasi eksposur modal %, dan **Mesin Alokasi Modal (RDN) yang dapat disinkronkan langsung dengan Portofolio kamu**.
- **Fibo Scanner & Peringkat (`#scanner`)**: Pemindaian zona retracement Fibonacci (`Golden Pocket`, `Breakout`, `Koreksi Sehat`, dll.), deteksi pola candlestick (`Hammer`, `Engulfing`, `Doji`, `Marubozu`, `Inside Bar`), skor setup `/100`, peringkat konsistensi 7/30/90 hari, dan tombol **One-Click Backtest**.
- **Berita & Analisa Sentimen (`#berita`)**: Agregasi RSS media finansial Indonesia (`CNBC Indonesia`, `Antara Bursa`, `Detik Finance`, `Sindonews Ekbis`) & kripto (`Cointelegraph`, `Decrypt`, `CoinDesk`) dengan peta sentimen berita, skor sentimen otomatis, dan deteksi aksi korporasi (`Dividen`, `Akuisisi`, `Right Issue`, `Buyback`, `Akumulasi`).
- **Portofolio Lintas Aset (`#portofolio`)**: Gabungkan Saham IDX, Kripto, dan Emas dengan cek eksposur makro otomatis, alokasi donut, kurva ekuitas 60 hari, volatilitas, drawdown, VaR 95%, matriks korelasi, rebalancing, ekspor CSV, dan cadangan JSON.
- **Simulator & Jurnal Trade Nyata (`#simulator`)**: Paper trading virtual (mendukung aturan 1 lot = 100 lembar & fee sekuritas IDX maupun kripto) + **Jurnal Trade Nyata** untuk melacak Win Rate, Profit Factor, dan evaluasi psikologi trading.
- **Lab Strategi (`#lab`)**: Backtest 3 strategi (`Fibo Golden Pocket`, `MA Crossover`, `RSI Reversal`) pada saham IDX maupun kripto, simulasi Monte Carlo 800 jalur, dan perbandingan kinerja relatif hingga 5 aset.
- **7 Kalkulator + Tautan Bagikan (`#kalkulator`)**: Analisa Posisi & Average Down (Bottom-Up & Top-Down), Cutloss Recovery, Target Harga & Fee IDX / ARA-ARB, Ukuran Posisi (Risk Sizing), Bunga Majemuk, Target Dana, dan DCA vs Sekaligus.

## Sumber Data Publik (Tanpa API Key)

- **Saham IDX & Makro Global**: Yahoo Finance chart API via `netlify/functions/market.js` (cache CDN 5 menit).
- **Kripto & Emas**: Binance REST + WebSocket publik (PAXG / 31,1035 untuk estimasi emas per gram).
- **Berita & Sentimen**: RSS publik media Indonesia & kripto via `netlify/functions/news.js`, plus Fear & Greed dari `alternative.me`.
- **Kurs USD/IDR**: [Rates By Exchange Rate API](https://www.exchangerate-api.com).

Semua data, skor setup, sentimen berita, dan simulator bersifat edukatif serta bukan saran keuangan.

Dibuat oleh Sandy Teuku Pranata.

## Deploy ke Netlify (langkah demi langkah)

1. Buka [app.netlify.com](https://app.netlify.com), pilih **Add new site → Import an existing project → GitHub**, lalu pilih repo `ledgerline`.
2. Build command: **kosongkan**. Publish directory: `.`. Netlify otomatis memasang dependensi dari `package.json` dan menyiapkan fungsi di `netlify/functions`.
3. Klik **Deploy**. Netlify Blobs (penyimpanan arsip) aktif otomatis, tidak perlu pengaturan.
4. Setelah online, buka:
   - `/` untuk terminal utama,
   - `/catatan` dan `/analisis/bbca` (kunjungan pertama bisa beberapa detik karena artikel sedang dibuat),
   - `/topik` untuk arsip berita per topik,
   - `/sitemap.xml`, lalu daftarkan alamat ini di [Google Search Console](https://search.google.com/search-console) agar artikel diindeks.
5. Fungsi terjadwal (`publish` pukul 16:20 WIB dan `enrich` tiap 10 menit pukul 16:00–19:50 WIB, hari bursa) hanya berjalan di deploy produksi. Riwayat jalannya bisa dilihat di **Logs → Functions**.

### Penulis AI (opsional, gratis)

Tanpa API key, artikel tetap terbit memakai penulis template. Untuk narasi yang lebih hidup:

1. Buat API key gratis di [console.groq.com](https://console.groq.com) (utama) dan/atau [aistudio.google.com](https://aistudio.google.com) (cadangan).
2. Di Netlify: **Site configuration → Environment variables → Add a variable**:
   - `GROQ_API_KEY` = key Groq
   - `GEMINI_API_KEY` = key Gemini (opsional)
   - `GROQ_MODEL` (opsional, bawaan `llama-3.3-70b-versatile`) dan `GEMINI_MODEL` (opsional, bawaan `gemini-flash-latest`)
3. Deploy ulang (**Deploys → Trigger deploy**).

Cara kerjanya: AI hanya menulis ulang blok fakta yang sudah dihitung (harga, level, skor, fundamental, judul berita). Setiap angka di hasilnya dicocokkan dengan blok fakta; bila ada angka yang tidak cocok, kata terlarang ("pasti", "dijamin", "rekomendasi beli"), atau format rusak, hasil itu dibuang dan sistem mencoba penyedia berikutnya, lalu kembali ke template. Kebutuhan sekitar 31 panggilan per hari bursa, masih di dalam batas gratis kedua layanan (batas bisa berubah; cek dashboard masing-masing). Di paket gratis Gemini, data yang dikirim dapat dipakai Google untuk meningkatkan produk; yang dikirim hanya data pasar publik.

### Fundamental

PER, PBV, ROE, margin, dividend yield, DER, pertumbuhan, EPS, kapitalisasi, dan profil usaha diambil dari Yahoo Finance (`type=fund`), disimpan di arsip dan disegarkan tiap 7 hari. Tampil di halaman Analisis Emiten aplikasi dan di artikel `/analisis/kode`.

### Topik

Judul berita setiap hari disimpan (`berita/TANGGAL`) dan dikelompokkan ke 17 topik (dividen, buyback, right issue, stock split, akuisisi, backdoor listing, akumulasi, laba & kinerja, IPO, suspensi & ARB, delisting, RUPS, ekspansi, obligasi & sukuk, regulasi, makro & BI, ETF & institusi) di `/topik/nama-topik`, lengkap dengan emiten yang paling sering disebut.

## Deploy ke Vercel

Ledgerline jalan di Vercel maupun Netlify. Aplikasi memanggil fungsi server lewat `/api/...`. Di Vercel alamat itu dilayani file di folder `api/`, dan di Netlify dialihkan ke `netlify/functions` lewat `netlify.toml`.

1. Di [vercel.com](https://vercel.com) pilih **Add New → Project → Import** repo `ledgerline`. Framework Preset: **Other**, Build Command dan Output Directory dikosongkan.
2. **Arsip artikel** (`/catatan`, `/analisis`, `/topik`) butuh penyimpanan. Di proyek Vercel buka **Storage → Marketplace → Upstash (Redis)**, buat database gratis, lalu hubungkan ke proyek. Env `KV_REST_API_URL` dan `KV_REST_API_TOKEN` (atau `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN`) terisi otomatis. Tanpa ini, terminal tetap jalan, tapi halaman arsip menampilkan pesan "Arsip belum aktif".
3. (Opsional) Tambahkan `GROQ_API_KEY` / `GEMINI_API_KEY` di **Settings → Environment Variables**, dan `CRON_SECRET` (teks acak) untuk mengamankan cron.
4. Deploy ulang setelah mengubah env.

Cron Vercel paket Hobby hanya boleh sekali sehari, jadi `vercel.json` menjalankan `/api/cron` pukul 16:30 WIB hari bursa untuk menerbitkan artikel sekaligus melengkapi fundamental dan tulisan AI sebanyak waktu yang tersedia (60 detik). Artikel yang belum lengkap otomatis dilengkapi saat halamannya dibuka.

