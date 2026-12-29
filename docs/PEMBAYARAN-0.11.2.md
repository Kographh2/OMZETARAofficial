# OMZETARA Kasir 0.11.2

## Urutan rilis

1. Terapkan migrasi 0037_payment_care.sql setelah 0036 pada database uji, lalu produksi setelah validasi. Migrasi menggunakan fungsi poin dari 0023. Web dan API baru menutup kanal digital bila pengaturan pemeliharaan tidak terbaca.
2. Rilis API dan web bersama. Pertahankan URL publik menu yang dapat diakses dari ponsel pelanggan. Tidak ada variabel baru.
3. Publikasikan installer Windows beserta latest.json dari build yang sama. Untuk tablet gunakan hasil build mode tablet.
4. Periksa status QRIS, VA, dan gerai ritel di Admin OMZETARA → Pemeliharaan. Masing-masing sakelar menjeda penerbitan baru. Muat ulang halaman yang sudah terbuka agar status terlihat. Tagihan yang telanjur diterbitkan tetap mengikuti masa berlaku dan callback terverifikasi.
5. Uji satu pesanan per kanal di sandbox. Saat memilih VA, periksa bank, nomor VA, nominal, biaya dan batas waktu. Periksa status dari penyedia sebelum mencoba pembayaran ulang. Jangan menggunakan uang asli pada sandbox.

## Struk dan survei

QR pada struk lunas menuju survei toko. Satu jawaban per transaksi selama tujuh hari. Pelanggan yang memegang salinan struk bisa mengirim tanggapan dan mengklaim poin yang belum diambil, jadi jaga kerahasiaan struk. Tautan menyimpan kode klaim dalam fragmen URL. Pelanggan dapat memilih klaim langsung atau memindai dari kamera halaman poin. Poin mengikuti program yang aktif saat pesanan dibuat dan hanya bisa diklaim satu kali. Pesanan online dengan identitas pelanggan mengikuti pencatatan otomatis.

Admin Toko membuka /survei untuk melihat tanggapan per nomor pesanan. Survei tetap tersedia saat program poin mati. Uji hasil cetak dengan kertas dan pemindai yang digunakan toko.

## Aset pembayaran

- BRI, BNI, Mandiri, dan Permata memakai ikon domain bank melalui cache favicon Google. Ikon Indomaret berasal dari www.indomaret.co.id melalui cache yang sama.
- [Alfamart](https://alfamart.co.id/frontend/img/brand/logo_alfamart_transparent.png) berasal dari situs gerai.
- [Bank Neo Commerce](https://commons.wikimedia.org/wiki/File:Bank_Neo_Commerce.png) dan [QRIS](https://commons.wikimedia.org/wiki/File:Logo_QRIS.svg) memakai salinan dari Wikimedia Commons. Periksa kesesuaian merek dengan panduan penyedia sebelum rilis.
- QR pembayaran memakai koreksi H dan logo OMZETARA. Jika data melebihi kapasitasnya, generator mencoba QR standar tanpa logo. Periksa pemindaian dengan aplikasi pembayaran yang dipakai pelanggan sebelum rilis.
