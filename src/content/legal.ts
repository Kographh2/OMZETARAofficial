export interface LegalSection {
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocument {
  slug: string;
  title: string;
  summary: string;
  version: string;
  sections: LegalSection[];
}

export const legalDocuments: Record<string, LegalDocument> = {
  terms: {
    slug: "/terms",
    title: "Ketentuan Layanan",
    version: "1.1",
    summary:
      "Syarat penggunaan OMZETARA untuk toko, staf, dan pelanggan, termasuk akun, lisensi, pembayaran, data, batas tanggung jawab, dan penghentian.",
    sections: [
      {
        title: "1. Layanan dan identitas",
        paragraphs: [
          "OMZETARA menyediakan perangkat lunak kasir, pemesanan mandiri, pengelolaan produk, laporan, dan fitur pendukung. Layanan digunakan oleh toko, staf toko, dan pelanggan.",
          "Untuk pertanyaan, permintaan perubahan, atau pengaduan, gunakan halaman Kontak pada situs OMZETARA.",
        ],
      },
      {
        title: "2. Akun dan akses",
        paragraphs: [
          "Pengguna harus memiliki kewenangan untuk mewakili usaha yang didaftarkan. Informasi akun harus benar dan diperbarui.",
          "Pemilik akun bertanggung jawab menjaga kata sandi dan akses. Laporkan segera akses yang tidak sah.",
          "Akun kasir hanya boleh digunakan sesuai penugasan toko. Jangan berbagi akun agar jejak audit tetap jelas.",
        ],
      },
      {
        title: "3. Peran toko dan staf",
        paragraphs: [
          "Toko bertanggung jawab atas isi menu, harga, pajak, data staf, pengaturan pesanan, dan kepatuhan usahanya. OMZETARA bukan penjual produk toko dan tidak menetapkan kebenaran harga atau kewajiban perpajakan toko.",
          "Kasir hanya boleh melakukan tindakan yang diizinkan. Tindakan operasional dapat dicatat dalam log audit.",
        ],
      },
      {
        title: "4. Lisensi dan paket",
        paragraphs: [
          "Lisensi diberikan sebagai hak terbatas, tidak eksklusif, tidak dapat dipindahkan, dan hanya berlaku selama masa aktif yang tercatat. Kuota paket, harga, dan fitur ditampilkan di aplikasi dan dapat diubah pengelola platform dengan pemberitahuan yang wajar.",
          "Pendaftaran baru yang memenuhi syarat dapat memperoleh uji coba. Pembelian paket yang memenuhi syarat dapat memperoleh bonus sesuai promosi yang berlaku. Perhitungan akhir ditampilkan saat aktivasi.",
          "Setelah masa berlaku berakhir, data tidak otomatis dihapus. Akses dapat berubah menjadi masa tenggang, hanya-baca, atau tidak tersedia sesuai kebijakan lisensi dan pengaturan platform.",
        ],
      },
      {
        title: "5. Pembayaran",
        paragraphs: [
          "Transaksi pelanggan toko adalah transaksi antara pelanggan dan toko. Integrasi pembayaran digital hanya diaktifkan jika penyedia pembayaran menyetujui merchant dan model penyelesaian dana. Kondisi pembayaran dapat berbeda untuk setiap toko.",
          "Pemindaian kode QR tidak dengan sendirinya berarti pembayaran berhasil. Status lunas hanya ditetapkan berdasarkan respons atau webhook penyedia yang terverifikasi, atau berdasarkan pencatatan pembayaran tunai yang sah menurut alur toko.",
        ],
      },
      {
        title: "6. Ketersediaan dan pihak ketiga",
        paragraphs: [
          "Layanan bergantung pada penyedia infrastruktur, basis data, penyimpanan, jaringan, dan komponen pihak ketiga. Pemeliharaan, gangguan, atau perubahan pihak ketiga dapat memengaruhi ketersediaan. Layanan tidak dijamin bebas gangguan sepenuhnya.",
          "Fitur pembayaran, pemesanan, surel, dan pemindaian dapat bergantung pada persetujuan, perangkat, browser, atau layanan eksternal.",
        ],
      },
      {
        title: "7. Penggunaan yang dapat diterima",
        paragraphs: [
          "Pengguna wajib mematuhi Kebijakan Penggunaan yang Dapat Diterima. Pelanggaran dapat menyebabkan pembatasan, penangguhan, atau pengakhiran dengan alasan yang dicatat.",
          "Tindakan darurat untuk alasan keamanan dapat dilakukan lebih dahulu dengan pemberitahuan setelahnya sejauh diizinkan hukum.",
        ],
      },
      {
        title: "8. Kekayaan intelektual",
        paragraphs: [
          "Perangkat lunak, merek OMZETARA, dan materi platform tetap menjadi milik penyedia atau pemberi lisensinya. Pengguna tetap memiliki hak atas materi yang diunggah.",
          "Pengguna menjamin memiliki izin untuk logo, gambar, font, dan konten yang diunggah.",
        ],
      },
      {
        title: "9. Data dan privasi",
        paragraphs: [
          "Pemrosesan data dijelaskan dalam Kebijakan Privasi dan Pemberitahuan Pemrosesan Data. Peran pengendali dan pemroses, dasar pemrosesan, retensi, serta subprosesor mengikuti ketentuan pada dokumen tersebut.",
        ],
      },
      {
        title: "10. Batas tanggung jawab",
        paragraphs: [
          "OMZETARA bertanggung jawab atas kesalahan pada layanan sebagaimana diatur hukum. Pengguna bertanggung jawab atas penggunaan layanan sesuai ketentuan ini.",
          "Kecuali diwajibkan hukum, penyedia tidak bertanggung jawab atas kerugian tidak langsung, hilangnya keuntungan, atau kerugian kehilangan data yang disebabkan oleh kegagalan perangkat, jaringan, atau pihak ketiga.",
        ],
      },
      {
        title: "11. Penghentian dan banding",
        paragraphs: [
          "Penyedia dapat menangguhkan atau mengakhiri akses karena pelanggaran, tunggakan, risiko keamanan, penyalahgunaan, atau kewajiban hukum. Alasan akan dicatat.",
          "Pengguna dapat mengajukan pertanyaan atau banding melalui halaman Kontak. Proses ekspor data, retensi, dan penghapusan mengikuti kebijakan yang berlaku. Data keuangan tidak dihapus secara diam-diam.",
        ],
      },
      {
        title: "12. Perubahan dan hukum yang berlaku",
        paragraphs: [
          "Perubahan material akan diberitahukan melalui aplikasi atau halaman Kontak. Versi dan tanggal efektif dokumen ditampilkan pada halaman masing-masing ketentuan.",
          "Hukum yang berlaku adalah hukum Indonesia. Sengketa diselesaikan melalui negosiasi atau mediasi jika kedua pihak setuju, lalu pengadilan berwenang di Indonesia.",
        ],
      },
      {
        title: "Antrean beta dan layar publik",
        paragraphs: [
          "Admin toko dapat mengaktifkan atau menghentikan demo antrean. Transaksi tetap nyata dan tunduk pada ketentuan pembayaran biasa. Layar menampilkan nomor, materi promosi toko, QR menu jika tersedia, dan identitas promosi OMZETARA. Toko perlu menyediakan cara pemanggilan manual ketika suara atau jaringan terganggu.",
        ],
      },
    ],
  },
  privacy: {
    slug: "/privacy",
    title: "Kebijakan Privasi",
    version: "1.1",
    summary:
      "Jenis data yang dikumpulkan, tujuan pemrosesan, retensi, keamanan, hak, dan pihak yang terlibat dalam layanan OMZETARA.",
    sections: [
      {
        title: "1. Siapa yang memproses data",
        paragraphs: [
          "OMZETARA adalah penyedia layanan. Toko umumnya menentukan tujuan dan cara pemakaian data pelanggannya. OMZETARA memproses data untuk menyediakan layanan yang diminta.",
          "Pemrosesan data dilakukan sesuai ketentuan layanan dan kebijakan ini. Jika ada perbedaan peran antara toko dan OMZETARA, hubungan tersebut mengikuti ketentuan yang disepakati antara pihak.",
        ],
      },
      {
        title: "2. Data yang dikumpulkan",
        bullets: [
          "Data akun: nama, surel, nomor telepon, peran, dan informasi autentikasi yang dikelola penyedia autentikasi.",
          "Data toko: nama toko, slug, logo, banner, deskripsi, warna, font, dan pengaturan operasional.",
          "Data staf: nama, peran, cabang, status aktif, dan catatan audit tindakan.",
          "Data pesanan: item, jumlah, harga, diskon, pajak, jenis pesanan, catatan, nomor pesanan, status, dan waktu.",
          "Data perangkat dan pemindaian: nama perangkat, jenis, status pairing, waktu terakhir aktif, dan payload pemindaian yang diperlukan untuk operasional.",
          "Data teknis: log akses, alamat IP, agen pengguna, identitas permintaan, dan sinyal keamanan.",
        ],
        paragraphs: [
          "Data pembayaran sensitif seperti PIN, OTP, kredensial dompet, nomor kartu lengkap, dan data autentikasi pembayaran tidak boleh dimasukkan ke platform.",
        ],
      },
      {
        title: "3. Tujuan pemrosesan",
        paragraphs: [
          "Data diproses untuk menyediakan layanan, mengautentikasi pengguna, menjalankan pesanan, menampilkan laporan, mencegah penyalahgunaan, memenuhi kewajiban hukum, dan memberikan dukungan.",
        ],
      },
      {
        title: "4. Data toko dan pelanggan",
        paragraphs: [
          "Toko bertanggung jawab memastikan data pelanggan dikumpulkan secara sah, relevan, dan minimal. Toko harus menyediakan pemberitahuan yang sesuai kepada pelanggannya.",
          "OMZETARA menyediakan alat untuk membatasi kolom data pelanggan yang wajib diisi.",
        ],
      },
      {
        title: "5. Pihak ketiga",
        paragraphs: [
          "Layanan dapat menggunakan penyedia hosting, basis data, autentikasi, penyimpanan, surel, pemantauan, dan pembayaran. Penyedia tersebut dapat memproses data untuk tujuan yang berkaitan dengan layanan.",
          "Data dapat dibagikan kepada otoritas jika diwajibkan hukum, atau kepada penyedia pembayaran setelah onboarding merchant yang disetujui.",
        ],
      },
      {
        title: "6. Retensi",
        paragraphs: [
          "Data disimpan selama akun aktif dan selama diperlukan untuk operasional, pembukuan, pencegahan sengketa, serta kewajiban hukum. Setelah itu data dihapus atau dianonimkan sesuai kebijakan, kecuali disimpan lebih lama karena kewajiban hukum.",
          "Data keuangan dan audit tidak dihapus secara diam-diam. Permintaan penghapusan akan dinilai terhadap kewajiban hukum dan hak pihak lain.",
        ],
      },
      {
        title: "7. Keamanan",
        paragraphs: [
          "Kontrol yang digunakan meliputi isolasi data per tenant, kontrol akses berbasis peran, validasi server, pembatasan laju, pencatatan audit, dan pemisahan kunci layanan.",
          "Tidak ada sistem yang sepenuhnya bebas risiko. Insiden keamanan akan ditangani sesuai prosedur respons insiden.",
        ],
      },
      {
        title: "8. Hak data",
        paragraphs: [
          "Subjek data dapat meminta akses, koreksi, penjelasan, atau tindakan lain sesuai hukum. Gunakan halaman Kontak untuk mengajukan permintaan.",
          "Toko sebagai penanggung jawab data pelanggan umumnya menjadi titik kontak pertama untuk permintaan pelanggan.",
        ],
      },
      {
        title: "9. Cookie dan analitik",
        paragraphs: [
          "Aplikasi menggunakan cookie sesi yang diperlukan untuk autentikasi. Jika fitur analitik atau cookie non-esensial ditambahkan, pemberitahuan dan persetujuan akan disesuaikan.",
          "Situs ini tidak membuat klaim tentang analitik pihak ketiga yang belum terpasang.",
        ],
      },
      {
        title: "10. Transfer lintas negara dan perubahan",
        paragraphs: [
          "Penyedia infrastruktur dapat memproses data di luar Indonesia. Perubahan material pada kebijakan ini akan diberitahukan, dengan versi dan tanggal efektif yang diperbarui.",
        ],
      },
      {
        title: "Nomor antrean dan pemberitahuan",
        paragraphs: [
          "Sistem menghubungkan nomor dengan pesanan, toko, kasir dan waktu panggilan untuk mengatur pelayanan. Layar publik hanya memerlukan nomor dan informasi toko. Sintesis suara perangkat dapat memakai layanan penyedia sistem operasi untuk membacakan nomor. Izin pemberitahuan dapat dicabut melalui pengaturan situs. Jangan membagikan tautan status atau menyimpan pintasan pada perangkat umum.",
        ],
      },
    ],
  },
  "subscription-policy": {
    slug: "/subscription-policy",
    title: "Kebijakan Lisensi dan Langganan",
    version: "1.1",
    summary:
      "Ketentuan paket, uji coba, bonus, aktivasi lisensi, masa tenggang, dan pembaruan lisensi OMZETARA.",
    sections: [
      {
        title: "1. Paket dan harga",
        paragraphs: [
          "Paket, harga, durasi, kuota cabang, akun kasir, produk, dan fitur ditampilkan di situs harga dan aplikasi. Nilai tersebut adalah data konfigurasi yang dapat diubah pengelola platform. Harga yang berlaku adalah harga yang dikonfirmasi pada saat pembelian.",
        ],
      },
      {
        title: "2. Uji coba",
        paragraphs: [
          "Pendaftaran baru yang memenuhi syarat dapat memperoleh uji coba dengan durasi yang tercantum di aplikasi. Penyalahgunaan uji coba, termasuk pembuatan akun ganda untuk menghindari batas, dapat menyebabkan pembatasan.",
          "Uji coba tidak otomatis berubah menjadi langganan berbayar. Jika tidak ada aktivasi, akses mengikuti masa tenggang dan mode hanya-baca yang berlaku.",
        ],
      },
      {
        title: "3. Bonus pembelian",
        paragraphs: [
          "Pembelian paket yang memenuhi syarat dapat memperoleh bonus setelah periode berbayar. Bonus, syarat, masa berlaku promosi, dan batas penggunaan ditampilkan pada aplikasi dan dicatat pada riwayat lisensi.",
          "Bonus tidak diberikan dua kali untuk pembelian yang sama pada tenant yang sama. Perhitungan akhir tanggal berakhir ditampilkan sebelum aktivasi.",
        ],
      },
      {
        title: "4. Pembelian lisensi daring",
        paragraphs: [
          "Pemilik toko memesan melalui halaman Paket lisensi. Tagihan berbayar aktif setelah konfirmasi penyedia pembayaran. Biaya bank atau gerai dapat berlaku. Untuk promo Growth Rp0, aktivasi dilakukan tanpa pembayaran setelah pemeriksaan kelayakan.",
          "Masa perpanjangan dihitung setelah masa aktif yang masih tersisa. Bukti pembayaran dan catatan aktivasi dapat disimpan sesuai kebijakan internal.",
        ],
      },
      {
        title: "5. Aktivasi dan perpanjangan",
        paragraphs: [
          "Lisensi aktif setelah verifikasi. Perpanjangan dapat dimulai dari tanggal yang disepakati. Tanggal berakhir, status, dan sumber aktivasi tercatat pada tenant.",
        ],
      },
      {
        title: "6. Kedaluwarsa, tenggang, dan hanya-baca",
        paragraphs: [
          "Setelah lisensi berakhir, tenant dapat memasuki masa tenggang dengan akses terbatas. Setelah tenggang, akses dapat menjadi hanya-baca atau tidak tersedia. Data tidak dihapus otomatis pada saat kedaluwarsa. Toko tetap dapat meminta ekspor data dan bantuan.",
        ],
      },
      {
        title: "7. Perubahan paket",
        paragraphs: [
          "Aturan naik/turun paket, prorata, dan kuota ditetapkan oleh pengelola platform dan dijelaskan sebelum transaksi.",
        ],
      },
      {
        title: "8. Pembatalan dan pengalihan",
        paragraphs: [
          "Lisensi tidak dapat dialihkan tanpa persetujuan tertulis. Pembatalan tidak menghapus kewajiban pembayaran yang telah timbul sebelum pembatalan. Ketentuan pengembalian dana mengikuti Kebijakan Refund dan Pembatalan.",
        ],
      },
      {
        title: "Akses fitur percobaan",
        paragraphs: [
          "Mode demo antrean merupakan fitur beta yang dapat berubah. Mengaktifkannya tidak memperpanjang lisensi atau mengubah paket. Menonaktifkannya menghentikan tampilan antrean tanpa membatalkan transaksi yang sudah dibuat.",
        ],
      },
    ],
  },
  "refund-policy": {
    slug: "/refund-policy",
    title: "Kebijakan Refund dan Pembatalan",
    version: "1.1",
    summary:
      "Ketentuan permintaan pengembalian dana, pembayaran ganda, kegagalan aktivasi, dan proses penanganan sengketa.",
    sections: [
      {
        title: "1. Kontak",
        paragraphs: [
          "Permintaan refund diajukan melalui halaman Kontak dengan identitas toko, bukti pembayaran, tanggal, nominal, dan alasan. Jangan mengirim PIN, OTP, atau kredensial pembayaran.",
        ],
      },
      {
        title: "2. Kasus yang dapat dipertimbangkan",
        bullets: [
          "Pembayaran ganda untuk periode yang sama.",
          "Pembayaran diterima tetapi lisensi tidak aktif dalam waktu yang wajar karena kesalahan platform.",
          "Kesalahan nominal yang dapat diverifikasi.",
          "Kasus lain yang diwajibkan hukum atau disetujui secara tertulis.",
        ],
        paragraphs: [
          "Persetujuan refund bergantung pada verifikasi dan ketentuan hukum yang berlaku. Kebijakan ini tidak menjanjikan refund otomatis.",
        ],
      },
      {
        title: "3. Kondisi yang umumnya tidak dapat dikembalikan",
        paragraphs: [
          "Periode layanan yang telah digunakan, biaya pihak ketiga yang tidak dapat ditarik kembali, atau pelanggaran kebijakan dapat menjadi dasar penolakan sejauh diizinkan hukum dan dijelaskan secara jelas.",
        ],
      },
      {
        title: "4. Waktu dan proses",
        paragraphs: [
          "Keputusan diupayakan dalam waktu wajar setelah data lengkap diterima. Waktu pengembalian dana bergantung pada metode dan penyedia pembayaran. Biaya transfer atau biaya pihak ketiga dapat diperhitungkan jika sah dan diinformasikan.",
        ],
      },
      {
        title: "5. Refund sebagian",
        paragraphs: [
          "Refund sebagian dapat dipertimbangkan untuk kasus tertentu, misalnya gangguan berkepanjangan yang terverifikasi. Perhitungan dan dasar keputusan akan dijelaskan.",
        ],
      },
      {
        title: "6. Sengketa dan banding",
        paragraphs: [
          "Jika permintaan ditolak, pengguna dapat mengajukan banding dengan informasi tambahan. Jalur penyelesaian sengketa lebih lanjut mengikuti hukum yang berlaku dan ketentuan layanan.",
        ],
      },
      {
        title: "Panggilan terlewat dan status pembayaran",
        paragraphs: [
          "Panggilan suara yang terlewat atau penutupan nomor antrean tidak memproses pengembalian dana. Jika status tidak jelas, tunjukkan nomor pesanan kepada toko dan tunggu pemeriksaan transaksi sebelum membayar kembali. Hubungi toko untuk pengaduan terkait pesanan.",
        ],
      },
    ],
  },
  "acceptable-use": {
    slug: "/acceptable-use",
    title: "Kebijakan Penggunaan yang Dapat Diterima",
    version: "1.1",
    summary:
      "Batasan penggunaan platform, penanganan penyalahgunaan, dan proses banding.",
    sections: [
      {
        title: "1. Aktivitas yang dilarang",
        bullets: [
          "Kegiatan ilegal, penipuan, pencucian uang, atau penyembunyian asal dana.",
          "Mengakses atau mencoba mengakses data tenant lain.",
          "Mengunggah malware, kode berbahaya, atau mencoba mengeksploitasi layanan.",
          "Memanipulasi transaksi, pembayaran, laporan, atau catatan audit.",
          "Mengumpulkan dana merchant independen ke satu rekening platform tanpa persetujuan penyedia dan tinjauan hukum.",
          "Menggunakan logo, gambar, font, atau konten tanpa hak.",
          "Menyalahgunakan endpoint publik, pairing, atau pemindaian untuk spam atau serangan.",
          "Menyimpan PIN, OTP, kredensial dompet, atau data autentikasi pembayaran sensitif.",
        ],
        paragraphs: [],
      },
      {
        title: "2. Penegakan",
        paragraphs: [
          "Pelanggaran dapat ditangani melalui investigasi, permintaan perbaikan, pembatasan sementara, penangguhan, atau pengakhiran. Alasan akan dicatat. Untuk risiko keamanan mendesak, pembatasan dapat dilakukan segera dengan pemberitahuan setelahnya sejauh diizinkan hukum.",
        ],
      },
      {
        title: "3. Banding",
        paragraphs: [
          "Pengguna dapat mengajukan banding melalui halaman Kontak dengan menjelaskan konteks dan langkah perbaikan. Keputusan banding dicatat. Proses ini tidak menghapus hak hukum yang tersedia.",
        ],
      },
      {
        title: "4. Pelaporan penyalahgunaan",
        paragraphs: [
          "Laporkan dugaan penyalahgunaan atau kerentanan melalui halaman Kontak. Jangan menguji layanan produksi tanpa izin tertulis.",
        ],
      },
      {
        title: "Promosi dan panggilan",
        paragraphs: [
          "Tampilkan hanya promosi yang akurat, masih berlaku dan berhak Anda gunakan. Jangan mencantumkan nama pelanggan, nomor telepon, kredensial atau instruksi transfer pada promosi. Dilarang mengganggu pengunjung dengan panggilan berulang atau mengarahkan QR menu ke pembayaran palsu.",
        ],
      },
    ],
  },
  "scanner-policy": {
    slug: "/scanner-policy",
    title: "Kebijakan Perangkat Pemindai",
    version: "1.1",
    summary:
      "Cara kerja pairing perangkat, data perangkat, batasan wake lock, dan hubungan pemindaian dengan pembayaran.",
    sections: [
      {
        title: "1. Izin kamera",
        paragraphs: [
          "Kamera hanya diminta setelah tindakan pengguna. Browser memerlukan HTTPS untuk akses kamera. Izin dapat ditolak dan harus dapat dicabut melalui pengaturan browser atau sistem.",
        ],
      },
      {
        title: "2. Pairing dan pencabutan",
        paragraphs: [
          "Tautan pairing bersifat sementara, acak, dan sekali pakai. Tautan tidak memuat kredensial permanen. Admin dapat mencabut perangkat kapan saja. Perangkat yang dicabut harus melakukan pairing ulang.",
        ],
      },
      {
        title: "3. Data perangkat",
        paragraphs: [
          "Platform dapat mencatat nama perangkat, jenis, tenant, cabang, waktu pairing, waktu terakhir aktif, dan status pencabutan. Data ini digunakan untuk operasional dan keamanan.",
        ],
      },
      {
        title: "4. Wake Lock dan batasan perangkat",
        paragraphs: [
          "Screen Wake Lock hanya digunakan jika didukung dan diizinkan browser. Penghemat daya, baterai rendah, kebijakan sistem, atau perilaku browser dapat tetap mematikan layar. Tidak ada jaminan layar ponsel menyala tanpa batas.",
        ],
      },
      {
        title: "5. Kompatibilitas",
        paragraphs: [
          "Pemindai USB/Bluetooth dalam mode HID keyboard umumnya paling kompatibel. WebHID/WebUSB adalah peningkatan opsional dan bergantung pada browser. Tidak semua pemindai Bluetooth dapat dikenali langsung oleh situs web.",
        ],
      },
      {
        title: "6. Payload dan pembayaran",
        paragraphs: [
          "Payload hasil pemindaian diteruskan ke server melalui sesi perangkat yang terautentikasi. Pemindaian hanya berarti kode terbaca. Pemindaian tidak pernah menetapkan status lunas. Status pembayaran hanya berasal dari respons penyedia atau webhook yang terverifikasi, atau pencatatan tunai yang sah.",
        ],
      },
      {
        title: "QR menu, perangkat dan audio",
        paragraphs: [
          "Bedakan QR menu untuk membuat pesanan, QR pemasangan layar dan QRIS untuk pembayaran. Periksa alamat toko sebelum melanjutkan. Jangan menampilkan kode pemasangan atau tautan status pribadi pada layar publik. Gunakan volume yang wajar dan pertahankan petunjuk visual.",
        ],
      },
    ],
  },
  "data-processing": {
    slug: "/data-processing",
    title: "Pemberitahuan Pemrosesan Data",
    version: "1.1",
    summary:
      "Pembagian peran antara OMZETARA dan toko, instruksi pemrosesan, keamanan, subprosesor, insiden, dan hak data.",
    sections: [
      {
        title: "1. Peran para pihak",
        paragraphs: [
          "Toko umumnya menentukan tujuan dan cara penggunaan data pelanggan serta data operasionalnya. OMZETARA memproses data untuk menyediakan layanan yang diminta. Peran pengendali, pemroses, atau pengendali bersama ditentukan berdasarkan implementasi dan ketentuan yang berlaku.",
        ],
      },
      {
        title: "2. Instruksi dan batasan",
        paragraphs: [
          "OMZETARA memproses data sesuai ketentuan layanan, konfigurasi tenant, dan instruksi yang sah. OMZETARA tidak menggunakan data pelanggan toko untuk tujuan pemasaran pihak ketiga tanpa dasar yang sah.",
        ],
      },
      {
        title: "3. Keamanan",
        paragraphs: [
          "Kontrol mencakup isolasi tenant melalui RLS, akses berbasis peran, kunci layanan server-side, validasi input, pembatasan laju, dan audit tindakan sensitif. Rincian kontrol tidak dipublikasikan jika dapat menurunkan keamanan.",
        ],
      },
      {
        title: "4. Subprosesor",
        paragraphs: [
          "Subprosesor dapat mencakup penyedia basis data, autentikasi, penyimpanan, hosting, surel transaksional, pemantauan, dan pembayaran. Perubahan penyedia atau pengaturan yang memengaruhi pemrosesan diberitahukan melalui kanal resmi.",
        ],
      },
      {
        title: "5. Insiden",
        paragraphs: [
          "Jika terjadi insiden yang berdampak pada data pribadi, para pihak akan saling memberi tahu tanpa penundaan yang tidak semestinya dan bekerja sama sesuai kewajiban hukum. Gunakan halaman Kontak untuk melaporkan insiden.",
        ],
      },
      {
        title: "6. Retensi, penghapusan, dan hak",
        paragraphs: [
          "Retensi mengikuti Kebijakan Privasi dan kebutuhan pembukuan. Permintaan akses, koreksi, ekspor, atau penghapusan dapat diajukan melalui halaman Kontak dan akan dinilai terhadap kewajiban hukum serta hak pihak lain.",
        ],
      },
      {
        title: "7. Transfer lintas negara",
        paragraphs: [
          "Infrastruktur pihak ketiga dapat memproses data di luar Indonesia. Mekanisme transfer mengikuti ketentuan yang berlaku dan informasi yang tersedia kepada para pihak.",
        ],
      },
      {
        title: "Pemrosesan antrean",
        paragraphs: [
          "Tujuan pemrosesan adalah penerbitan nomor, pemanggilan dan pembaruan status pesanan. Catatan antrean terkait dengan pesanan sumber. Mematikan demo menyembunyikan antrean tanpa menghapus catatan. Penghapusan pesanan sumber turut menghapus tiket terkait. Admin toko bertanggung jawab meninjau materi promosi dan akses kasir.",
        ],
      },
    ],
  },
};
