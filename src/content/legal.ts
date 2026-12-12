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

const providerPlaceholder =
  "Penyedia layanan: [NAMA BADAN HUKUM], beralamat di [ALAMAT USAHA], dengan kontak [EMAIL RESMI] dan [WHATSAPP DUKUNGAN]. Nomor registrasi: [ISI JIKA BERLAKU]. Placeholder ini wajib diganti sebelum layanan diproduksi.";

export const legalDocuments: Record<string, LegalDocument> = {
  terms: {
    slug: "/terms",
    title: "Ketentuan Layanan",
    version: "draf-0.1",
    summary:
      "Kerangka syarat penggunaan platform OMZETARA oleh pemilik usaha, staf, dan pelanggan toko. Wajib ditinjau penasihat hukum Indonesia.",
    sections: [
      {
        title: "1. Identitas penyedia",
        paragraphs: [
          providerPlaceholder,
          "OMZETARA menyediakan perangkat lunak kasir, pemesanan mandiri, pengelolaan produk, laporan, dan fitur pendukung lain yang dijelaskan pada situs produk. Peran hukum final sebagai penyedia, pengendali, atau pemroses data harus ditetapkan bersama penasihat hukum berdasarkan implementasi sebenarnya.",
        ],
      },
      {
        title: "2. Kelayakan dan akun",
        paragraphs: [
          "Pengguna harus memiliki kewenangan untuk mewakili usaha yang didaftarkan. Informasi akun harus benar dan diperbarui. Pemilik akun bertanggung jawab menjaga kredensial serta segera melaporkan akses tidak sah.",
          "Akun kasir hanya boleh digunakan sesuai penugasan toko. Satu akun tidak boleh dipakai bersama untuk menghindari hilangnya jejak audit.",
        ],
      },
      {
        title: "3. Peran tenant dan staf",
        paragraphs: [
          "Admin toko bertanggung jawab atas isi menu, harga, pajak, data staf, pengaturan pesanan, dan kepatuhan usahanya. OMZETARA tidak menjadi penjual produk toko dan tidak menetapkan kebenaran harga atau kewajiban perpajakan toko.",
          "Kasir hanya dapat melakukan tindakan yang diizinkan. Semua tindakan operasional dapat dicatat dalam log audit.",
        ],
      },
      {
        title: "4. Lisensi, uji coba, dan batas paket",
        paragraphs: [
          "Lisensi diberikan sebagai hak terbatas, tidak eksklusif, tidak dapat dipindahkan, dan hanya untuk masa aktif yang tercatat. Kuota paket, harga, dan fitur ditampilkan di aplikasi dan dapat diubah pengelola platform dengan pemberitahuan yang wajar.",
          "Pendaftaran baru yang memenuhi syarat dapat memperoleh uji coba. Pembelian paket yang memenuhi syarat dapat memperoleh bonus sesuai promosi yang berlaku. Perhitungan akhir ditampilkan saat aktivasi.",
          "Setelah masa berlaku berakhir, data tidak otomatis dihapus. Akses dapat berubah menjadi masa tenggang, hanya-baca, atau tidak tersedia sesuai kebijakan lisensi dan pengaturan platform.",
        ],
      },
      {
        title: "5. Pembayaran pelanggan toko",
        paragraphs: [
          "Transaksi pelanggan toko adalah transaksi antara pelanggan dan toko. Integrasi pembayaran digital hanya diaktifkan jika penyedia pembayaran menyetujui merchant dan model penyelesaian dana. Kondisi pembayaran dapat berbeda untuk setiap toko.",
          "Pemindaian kode QR tidak dengan sendirinya berarti pembayaran berhasil. Status lunas hanya ditetapkan berdasarkan respons atau webhook penyedia yang terverifikasi, atau berdasarkan pencatatan pembayaran tunai yang sah menurut alur toko.",
        ],
      },
      {
        title: "6. Ketersediaan dan pihak ketiga",
        paragraphs: [
          "Layanan bergantung pada penyedia infrastruktur, basis data, penyimpanan, jaringan, dan komponen pihak ketiga. Pemeliharaan, gangguan, atau perubahan pihak ketiga dapat memengaruhi ketersediaan. Tidak ada jaminan bahwa layanan bebas gangguan sepenuhnya.",
          "Fitur pembayaran, perpesanan, surel, dan pemindaian dapat bergantung pada persetujuan, perangkat, browser, atau layanan eksternal.",
        ],
      },
      {
        title: "7. Penggunaan yang dapat diterima",
        paragraphs: [
          "Pengguna wajib mematuhi Kebijakan Penggunaan yang Dapat Diterima. Pelanggaran dapat menyebabkan pembatasan, penangguhan, atau pengakhiran dengan alasan yang dicatat. Tindakan darurat untuk alasan keamanan dapat dilakukan lebih dahulu dengan pemberitahuan setelahnya sejauh diizinkan hukum.",
        ],
      },
      {
        title: "8. Kekayaan intelektual",
        paragraphs: [
          "Perangkat lunak, merek OMZETARA, dan materi platform tetap menjadi milik penyedia atau pemberi lisensinya. Pengguna tetap memiliki hak atas materi yang diunggah. Pengguna menjamin memiliki izin untuk logo, gambar, font, dan konten yang diunggah.",
        ],
      },
      {
        title: "9. Data dan privasi",
        paragraphs: [
          "Pemrosesan data dijelaskan dalam Kebijakan Privasi dan Pemberitahuan Pemrosesan Data. Peran pengendali dan pemroses, dasar pemrosesan, retensi, serta subprosesor wajib ditinjau penasihat hukum sebelum produksi.",
        ],
      },
      {
        title: "10. Batasan tanggung jawab",
        paragraphs: [
          "Ketentuan batasan tanggung jawab, pengecualian kerugian, dan ganti rugi harus disusun sesuai hukum yang berlaku dan hasil tinjauan hukum. Draf ini tidak menetapkan angka atau jangka waktu yang belum diverifikasi.",
        ],
      },
      {
        title: "11. Penangguhan, pengakhiran, dan banding",
        paragraphs: [
          "Penyedia dapat menangguhkan atau mengakhiri akses karena pelanggaran, tunggakan, risiko keamanan, penyalahgunaan, atau kewajiban hukum. Alasan akan dicatat. Pengguna dapat mengajukan pertanyaan atau banding melalui [EMAIL DUKUNGAN].",
          "Proses ekspor data, masa retensi, dan penghapusan mengikuti kebijakan yang berlaku. Data keuangan tidak dihapus secara diam-diam.",
        ],
      },
      {
        title: "12. Perubahan dan hukum yang berlaku",
        paragraphs: [
          "Perubahan material akan diberitahukan melalui aplikasi atau kontak terdaftar. Tanggal efektif dan versi dokumen wajib diisi. Hukum yang berlaku dan forum penyelesaian sengketa: [ISI SETELAH TINJAUAN HUKUM].",
        ],
      },
    ],
  },
  privacy: {
    slug: "/privacy",
    title: "Kebijakan Privasi",
    version: "draf-0.1",
    summary:
      "Kerangka pemberitahuan pemrosesan data pribadi pengguna platform, staf toko, dan pelanggan. Peran hukum serta dasar pemrosesan wajib dikonfirmasi.",
    sections: [
      {
        title: "1. Pengendali dan operator",
        paragraphs: [
          "Operator platform: [NAMA BADAN HUKUM], [ALAMAT USAHA], [EMAIL PRIVASI]. Peran masing-masing pihak sebagai pengendali atau pemroses bergantung pada data dan hubungan dengan toko. Penentuan final wajib ditinjau penasihat hukum.",
          "Toko umumnya mengendalikan data pelanggan dan data operasional tokonya. OMZETARA memproses data tersebut untuk menyediakan layanan, dengan instruksi dan batasan yang disepakati.",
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
        title: "3. Tujuan dan dasar pemrosesan",
        paragraphs: [
          "Data diproses untuk menyediakan layanan, mengautentikasi pengguna, menjalankan pesanan, menampilkan laporan, mencegah penyalahgunaan, memenuhi kewajiban hukum, dan memberikan dukungan. Dasar pemrosesan yang tepat (misalnya pelaksanaan kontrak, kewajiban hukum, kepentingan sah, atau persetujuan) wajib dikonfirmasi penasihat hukum.",
        ],
      },
      {
        title: "4. Peran tenant dan pelanggan",
        paragraphs: [
          "Toko bertanggung jawab memastikan data pelanggan dikumpulkan secara sah, relevan, dan minimal. Toko harus menyediakan pemberitahuan yang sesuai kepada pelanggannya. OMZETARA menyediakan alat untuk membatasi kolom data pelanggan yang wajib diisi.",
        ],
      },
      {
        title: "5. Subprosesor dan pembagian data",
        paragraphs: [
          "Layanan dapat menggunakan penyedia hosting, basis data, autentikasi, penyimpanan, surel, pemantauan, dan pembayaran. Daftar subprosesor aktual harus dipelihara dan diperbarui. Nama, lokasi, dan peran subprosesor wajib diisi sebelum produksi.",
          "Data dapat dibagikan kepada otoritas jika diwajibkan hukum, atau kepada penyedia pembayaran setelah onboarding merchant yang disetujui.",
        ],
      },
      {
        title: "6. Retensi",
        paragraphs: [
          "Data disimpan selama akun aktif dan selama diperlukan untuk operasional, pembukuan, pencegahan sengketa, serta kewajiban hukum. Masa retensi spesifik: [ISI KEBIJAKAN RETENSI]. Data keuangan dan audit tidak dihapus secara diam-diam; permintaan penghapusan akan dinilai terhadap kewajiban hukum.",
        ],
      },
      {
        title: "7. Keamanan",
        paragraphs: [
          "Kontrol yang dirancang meliputi isolasi data per tenant, kontrol akses berbasis peran, validasi server, pembatasan laju, pencatatan audit, dan pemisahan kunci layanan. Tidak ada sistem yang sepenuhnya bebas risiko. Insiden keamanan akan ditangani sesuai prosedur respons insiden.",
        ],
      },
      {
        title: "8. Hak pengguna",
        paragraphs: [
          "Subjek data dapat meminta akses, koreksi, penjelasan, atau tindakan lain sesuai hukum. Saluran permintaan: [EMAIL PRIVASI]. Toko sebagai pengendali data pelanggan umumnya menjadi titik kontak pertama untuk permintaan pelanggan.",
        ],
      },
      {
        title: "9. Cookie dan analitik",
        paragraphs: [
          "Aplikasi menggunakan cookie sesi yang diperlukan untuk autentikasi. Jika analitik atau cookie non-esensial ditambahkan, persetujuan dan pemberitahuannya harus disesuaikan. Saat ini tidak boleh diklaim ada analitik tertentu tanpa implementasi yang terverifikasi.",
        ],
      },
      {
        title: "10. Transfer lintas negara dan perubahan",
        paragraphs: [
          "Penyedia infrastruktur dapat memproses data di luar Indonesia. Mekanisme transfer yang sah wajib ditinjau. Perubahan material pada kebijakan ini akan diberitahukan, dengan tanggal efektif dan versi yang diperbarui.",
        ],
      },
    ],
  },
  "subscription-policy": {
    slug: "/subscription-policy",
    title: "Kebijakan Lisensi dan Langganan",
    version: "draf-0.1",
    summary:
      "Ketentuan paket, uji coba, bonus, aktivasi manual, masa tenggang, dan pembaruan lisensi OMZETARA.",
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
        title: "4. Pembelian melalui WhatsApp",
        paragraphs: [
          "Pembelian lisensi dilakukan secara manual melalui WhatsApp. Tautan hanya memuat paket dan referensi lead non-sensitif. Jangan mengirim kredensial pembayaran atau data pribadi yang tidak diperlukan.",
          "Pengelola platform memverifikasi pembayaran di luar aplikasi, lalu mengaktifkan atau memperpanjang lisensi. Bukti pembayaran dan catatan aktivasi dapat disimpan sesuai kebijakan internal.",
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
          "Aturan naik/turun paket, prorata, dan kuota harus ditetapkan oleh pengelola platform dan dijelaskan sebelum transaksi. Draf ini tidak menetapkan prorata otomatis yang belum diimplementasikan.",
        ],
      },
      {
        title: "8. Pembatalan dan pengalihan",
        paragraphs: [
          "Lisensi tidak dapat dialihkan tanpa persetujuan tertulis. Pembatalan tidak menghapus kewajiban pembayaran yang telah timbul sebelum pembatalan. Ketentuan pengembalian dana mengikuti Kebijakan Refund dan Pembatalan.",
        ],
      },
    ],
  },
  "refund-policy": {
    slug: "/refund-policy",
    title: "Kebijakan Refund dan Pembatalan",
    version: "draf-0.1",
    summary:
      "Kerangka permintaan pengembalian dana, pembayaran ganda, kegagalan aktivasi, dan sengketa.",
    sections: [
      {
        title: "1. Kontak",
        paragraphs: [
          "Permintaan refund diajukan ke [EMAIL DUKUNGAN] atau [WHATSAPP DUKUNGAN] dengan identitas toko, bukti pembayaran, tanggal, nominal, dan alasan. Jangan mengirim PIN, OTP, atau kredensial pembayaran.",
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
          "Periode layanan yang telah digunakan, biaya pihak ketiga yang tidak dapat ditarik kembali, atau pelanggaran kebijakan dapat menjadi dasar penolakan sejauh diizinkan hukum dan dijelaskan secara jelas. Setiap pengecualian wajib ditinjau penasihat hukum.",
        ],
      },
      {
        title: "4. Waktu dan proses",
        paragraphs: [
          "Keputusan diupayakan dalam [ISI JANGKA WAKTU] setelah data lengkap diterima. Waktu pengembalian dana bergantung pada metode dan penyedia pembayaran. Biaya transfer atau biaya pihak ketiga dapat diperhitungkan jika sah dan diinformasikan.",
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
    ],
  },
  "acceptable-use": {
    slug: "/acceptable-use",
    title: "Kebijakan Penggunaan yang Dapat Diterima",
    version: "draf-0.1",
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
          "Pengguna dapat mengajukan banding melalui [EMAIL DUKUNGAN] dengan menjelaskan konteks dan langkah perbaikan. Keputusan banding dicatat. Proses ini tidak menghapus hak hukum yang tersedia.",
        ],
      },
      {
        title: "4. Pelaporan penyalahgunaan",
        paragraphs: [
          "Laporkan dugaan penyalahgunaan atau kerentanan ke [EMAIL KEAMANAN/DUKUNGAN]. Jangan menguji layanan produksi tanpa izin tertulis.",
        ],
      },
    ],
  },
  "scanner-policy": {
    slug: "/scanner-policy",
    title: "Kebijakan Perangkat Pemindai",
    version: "draf-0.1",
    summary:
      "Cara kerja pairing ponsel atau pemindai fisik, data perangkat, batasan wake lock, dan hubungan pemindaian dengan pembayaran.",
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
    ],
  },
  "data-processing": {
    slug: "/data-processing",
    title: "Pemberitahuan Pemrosesan Data",
    version: "draf-0.1",
    summary:
      "Kerangka pembagian peran data antara OMZETARA dan toko merchant. Wajib ditinjau sesuai hubungan pemrosesan sebenarnya.",
    sections: [
      {
        title: "1. Peran para pihak",
        paragraphs: [
          "Toko umumnya menentukan tujuan dan cara penggunaan data pelanggan serta data operasionalnya. OMZETARA memproses data untuk menyediakan layanan yang diminta. Apakah OMZETARA berperan sebagai pengendali, pemroses, atau pengendali bersama harus ditentukan berdasarkan implementasi dan tinjauan hukum.",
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
          "Kontrol mencakup isolasi tenant melalui RLS, akses berbasis peran, kunci layanan server-only, validasi input, pembatasan laju, dan audit tindakan sensitif. Rincian kontrol tidak boleh dipublikasikan jika dapat menurunkan keamanan.",
        ],
      },
      {
        title: "4. Subprosesor",
        paragraphs: [
          "Subprosesor dapat mencakup penyedia basis data/autentikasi/penyimpanan, hosting, surel transaksional, pemantauan, dan pembayaran. Daftar aktual, lokasi, dan mekanisme pemberitahuan perubahan wajib diisi: [DAFTAR SUBPROSESOR].",
        ],
      },
      {
        title: "5. Insiden",
        paragraphs: [
          "Jika terjadi insiden yang berdampak pada data pribadi, para pihak akan saling memberi tahu tanpa penundaan yang tidak semestinya dan bekerja sama sesuai kewajiban hukum. Kontak keamanan: [EMAIL KEAMANAN].",
        ],
      },
      {
        title: "6. Retensi, penghapusan, dan hak",
        paragraphs: [
          "Retensi mengikuti Kebijakan Privasi dan kebutuhan pembukuan. Permintaan akses, koreksi, ekspor, atau penghapusan dapat diajukan ke [EMAIL PRIVASI] dan akan dinilai terhadap kewajiban hukum serta hak pihak lain.",
        ],
      },
      {
        title: "7. Transfer lintas negara",
        paragraphs: [
          "Infrastruktur pihak ketiga dapat memproses data di luar Indonesia. Mekanisme transfer yang sah dan dokumentasinya wajib ditinjau sebelum produksi.",
        ],
      },
    ],
  },
};
