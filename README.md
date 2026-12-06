# Ledgerline

Ruang latihan investasi: papan harga, simulator order, portofolio, laboratorium risiko (backtest, Monte Carlo, VaR), kalkulator, dan halaman belajar.

## Sumber data

- Kripto: Binance, data pasar publik tanpa API key (REST untuk riwayat dan buku order, WebSocket untuk harga berjalan).
- Emas: token PAXG dibagi 31,1035 sebagai perkiraan harga per gram.
- Kurs USD/IDR: [Rates By Exchange Rate API](https://www.exchangerate-api.com).
- Berita: judul dan tautan dari RSS Cointelegraph, Decrypt, dan CoinDesk lewat Netlify Function (`netlify/functions/news.js`), tanpa API key. Isi artikel tetap di situs sumber.
- Indeks Fear & Greed: [alternative.me](https://alternative.me/crypto/fear-and-greed-index/).
- Jika Binance tidak bisa dijangkau, aplikasi otomatis memakai harga simulasi dan memberi tahu di layar.

Harga sungguhan, tapi order, saldo, dan portofolio hanya latihan tanpa uang sungguhan, dan bukan saran keuangan. Satu file `index.html`, tanpa dependensi, data pengguna tersimpan di localStorage.

Dibuat oleh Sandy Teuku Pranata.
