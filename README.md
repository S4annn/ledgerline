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
