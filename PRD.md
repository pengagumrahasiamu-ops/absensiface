# PRD — Project Requirements Document

## 1. Overview

### Masalah yang Diselesaikan
Kehadiran siswa di sekolah saat ini sulit dibuktikan secara objektif. Guru sering mendapati siswa terlambat atau bahkan tidak masuk sekolah, tetapi ketika guru mendatangi rumah orang tua/wali, pihak wali menyangkal karena anaknya sudah berpamitan pergi. Guru tidak memiliki bukti valid kapan (atau apakah) siswa benar-benar melewati gerbang sekolah, sehingga proses bimbingan dan pembinaan siswa menjadi lemah.

Di sisi lain, proses absensi manual di gerbang memakan waktu, menimbulkan antrean, dan rawan kesalahan pencatatan.

Sistem ini dirancang khusus untuk **SMAN 3 Bontang** sebagai sekolah studi kasus, dengan kondisi gerbang utama yang harus dilewati seluruh siswa pada jam masuk.

### Tujuan Utama Aplikasi
1. **Mencatat kehadiran siswa secara otomatis dan cepat** di gerbang sekolah melalui pemindaian wajah pada tablet kiosk.
2. **Menyediakan jalur cadangan berlapis** agar tidak ada siswa yang gagal tercatat: pemindaian wajah → input NISN mandiri → verifikasi manual oleh guru piket.
3. **Menyimpan bukti kehadiran yang sah** berupa foto dan cap waktu setiap kali siswa masuk gerbang.
4. **Menghadirkan transparansi real-time kepada wali murid** melalui notifikasi WhatsApp otomatis ketika anak mereka terlambat masuk atau tidak tercatat hadir sampai batas waktu.
5. **Menyediakan rekap akses gerbang yang rapi** sebagai bahan evaluasi guru, rapat wali kelas, dan bimbingan siswa.

### Nilai Pembeda
Kemenangan pertama yang dirasakan pengguna adalah momen sederhana: **siswa berdiri di depan kiosk, wajahnya dikenali dalam hitungan detik, layar berubah hijau, dan siswa boleh masuk** — tanpa kartu, tanpa buku absen.

Karena seluruh siswa SMAN 3 Bontang melewati satu gerbang utama pada jam yang hampir bersamaan, gerbang dilayani oleh **2 unit tablet kiosk** yang berjalan paralel. Antrean pendek tetap mungkin terjadi pada menit-menit puncak; sistem tidak mengklaim menghilangkan antrean, melainkan mempercepat durasi layanan per siswa dan menyediakan `grace_period_menit` sebagai toleransi sebelum siswa dicap terlambat.

### Batasan Ruang Lingkup (Out of Scope)
- Sistem ini **hanya mencatat bukti fisik masuk gerbang** sekolah (siapa melewati gerbang, jam berapa, dengan foto bukti).
- **Absensi di dalam kelas tetap menggunakan kertas manual oleh guru.** Status kehadiran mata pelajaran, izin meninggalkan kelas, atau kehadiran per jam pelajaran **tidak** dikelola sistem ini.
- Kasus siswa yang sudah memindai di gerbang lalu **bolos atau keluar kelas** berada **di luar cakupan sistem** dan tetap menjadi tanggung jawab guru/wali kelas.
- Pencatatan status `sakit` dan `izin` di sistem hanya berupa **input cepat oleh Guru Piket** di dashboard (tanpa unggah foto surat dokter, tanpa portal/bot pengajuan mandiri oleh wali murid, tanpa status `dispensasi`, dan tanpa alur persetujuan berjenjang); verifikasi berkas izin/sakit secara administratif tetap menjadi kewenangan sekolah.
- Laporan yang dihasilkan sistem adalah **Rekap Akses Gerbang**, bukan rekap absensi kelas final.

---

## 2. Requirements

### Persyaratan Fungsional
| No | Persyaratan | Keterangan |
|----|-------------|------------|
| F1 | Kiosk dapat mengenali wajah siswa dari kamera tablet di gerbang | Batas deteksi maksimal ±3 detik sebelum sistem menawarkan jalur cadangan |
| F2 | Kiosk menyediakan tombol "Input NISN" bila **wajah asli gagal dikenali** (**bukan** karena terdeteksi indikasi spoofing) | Input menggunakan papan angka layar sentuh, bukan keyboard fisik; saat spoofing terdeteksi, tombol ini diblokir dan siswa diarahkan ke Guru Piket |
| F3 | Setiap kehadiran tersimpan bersama foto bukti dan cap waktu | Foto diambil otomatis saat wajah atau NISN tervalidasi |
| F4 | Sistem membedakan status **Hadir Tepat Waktu** dan **Terlambat** berdasarkan jam batas yang diatur sekolah | Tampilan layar hijau untuk tepat waktu, merah untuk terlambat; berlaku `grace_period_menit` sebagai jeda toleransi antrean sebelum siswa dicap terlambat |
| F5 | Guru piket dapat mencari siswa dan menandai kehadiran secara manual | Disertai catatan alasan dan riwayat pencatatan manual; juga diizinkan mengoreksi/menimpa status `sakit`, `izin`, atau `tidak_hadir` hari itu menjadi hadir manual bila siswa ternyata datang ke gerbang |
| F6 | Sistem mengirim notifikasi WhatsApp ke wali saat siswa terlambat | Pesan memuat nama siswa, jam kedatangan, dan status keterlambatan |
| F7 | Sistem mengirim notifikasi WhatsApp "Kabar Tidak Hadir" ke wali bila siswa tidak tercatat masuk gerbang sampai batas waktu tertentu | Dipicu otomatis oleh penjadwal sistem; otomatis melewati siswa yang sudah ditandai `sakit` atau `izin` oleh Guru Piket sebelum batas waktu; redaksi tetap bersifat lunak (mengakomodasi siswa yang izin/sakitnya belum sempat dicatat) dan tidak dikirim pada hari libur atau di luar hari sekolah aktif |
| F8 | Guru dapat memantau status pengiriman pesan (terkirim / gagal / menunggu) dan mengirim ulang | Termasuk alasan kegagalan |
| F9 | Sekolah dapat melihat dan mengunduh **Rekap Akses Gerbang** harian per kelas dan per status | Format berkas siap cetak untuk rapat; diberi nama tegas sebagai rekap akses gerbang agar tidak rancu dengan rekap absensi kelas final; mencakup status `sakit`/`izin` pada filter & ekspor, namun mengecualikannya dari daftar sorotan siswa bermasalah |
| F10 | Admin dapat mengelola data siswa, kelas, wali, guru piket, serta mendaftarkan wajah siswa | Termasuk pembaruan wajah yang sulit dikenali, pendaftaran satuan, dan **unggah foto massal (bulk upload)** dari sesi potret siswa sekolah |
| F11 | Admin dapat mengatur jam masuk, jam buka/tutup gerbang, toleransi antrean, hari sekolah aktif, mode libur, sensitivitas anti-spoofing, sambungan WhatsApp, dan hak akses | Meliputi `jam_batas_terlambat`, `grace_period_menit`, `hari_aktif_sekolah`, `mode_libur`, `spoofing_threshold`; guru dan admin memiliki akun masing-masing |
| F12 | Kiosk mengakses API tanpa login guru, memakai **kunci API unik per perangkat** | Header `X-Kiosk-API-Key`; kunci tidak tunggal melainkan dipetakan per perangkat di `.env` (mis. `KIOSK_API_KEYS={"kiosk-1":"...","kiosk-2":"..."}`), sehingga backend otomatis mengetahui `kiosk_id` asal permintaan untuk pencatatan `spoofing_logs`; kiosk tidak menampilkan data siswa selain umpan balik absensi |
| F13 | Guru piket memiliki fitur **Patroli NISN** untuk mengaudit kehadiran yang dicatat melalui jalur NISN | Menampilkan foto jepretan kiosk bersanding dengan foto referensi siswa; tersedia aksi **Tolak / Batalkan** yang mengembalikan status ke `tidak_hadir`, mencatat jejak audit guru pembatal, dan memicu notifikasi WhatsApp tidak hadir ke wali |
| F14 | Sistem menjalankan **passive anti-spoofing** sebelum pencocokan wajah | Jika terdeteksi indikasi spoofing (layar HP / foto cetak), jalur **Input NISN diblokir**, layar menampilkan peringatan merah, foto tangkapan disimpan sebagai barang bukti, dan siswa diarahkan ke Guru Piket |
| F15 | Guru Piket dapat meninjau **log insiden spoofing** (`spoofing_logs`) di dashboard | Daftar insiden menampilkan foto tangkapan kiosk beserta `spoofing_score`, asal perangkat (`kiosk_id`), dan waktu kejadian; guru mengisi `ditindak_oleh` serta `catatan` berisi hasil verifikasi lapangan (benar kecurangan atau *false reject*) |
| F16 | Guru Piket dapat menandai status **Sakit** atau **Izin** secara cepat (senyap tanpa WA) | Menggunakan logika *upsert* harian: dapat membuat baris baru atau menimpa status `tidak_hadir` (bila kabar datang lewat batas waktu), tetapi menolak menimpa siswa yang sudah masuk gerbang (`tepat_waktu`/`terlambat`); wajib disertai catatan alasan singkat, tidak mengirim notifikasi WhatsApp, dan otomatis dilewati penyapuan `tidak_hadir`; bila siswa berstatus `sakit`/`izin` ternyata memindai wajah atau mengetik NISN di kiosk, kiosk menolak dan mengarahkan siswa ke Guru Piket untuk koreksi |

### Persyaratan Non-Fungsional
- **Kecepatan:** Proses anti-spoofing + pengenalan wajah hingga umpan balik layar maksimal ±3 detik pada perangkat tablet standar.
- **Ketahanan:** Saat koneksi internet sekolah terputus, **pemindaian wajah, input NISN, dan dashboard guru piket tetap berjalan 100% normal** di jaringan lokal (LAN) karena seluruh proses inti berjalan di server lokal Mini-PC. Internet hanya dibutuhkan oleh Celery Worker untuk mengirim antrean pesan WhatsApp; antrean menumpuk dan terkirim otomatis saat koneksi pulih. Bila kamera bermasalah, jalur NISN dan jalur manual guru piket tetap tersedia (tidak ada siswa yang gagal tercatat).
- **Keamanan data:** Data biometrik wajah dan foto bukti disimpan terbatas, hanya dapat diakses oleh admin dan guru berwenang, serta tidak ditampilkan ke publik. Data biometrik anak termasuk **Data Pribadi Spesifik** menurut **UU PDP No. 27 Tahun 2022**, sehingga wajib: (1) persetujuan tertulis (*consent*) wali murid sebelum perekaman/pengunggahan wajah siswa; (2) kebijakan retensi dengan *auto-purge* tiap akhir semester atas **foto bukti gerbang (`storage/attendance_photos/`) dan foto barang bukti spoofing (`storage/spoofing_evidence/`)** serta penghapusan permanen data biometrik (`face_data` + foto referensi) segera setelah siswa lulus/keluar; (3) **Full Disk Encryption (LUKS/BitLocker)** pada penyimpanan Mini-PC lokal.
- **Kemudahan pakai kiosk:** Antarmuka kiosk berukuran besar, kontras tinggi, dapat dioperasikan anak sekolah tanpa pendampingan, dan terkunci pada satu layar penuh (tidak bisa keluar aplikasi).
- **Keandalan notifikasi:** Pengiriman WhatsApp dilakukan melalui antrean agar kegagalan sementara tidak menghilangkan pesan; ada mekanisme coba ulang.
- **Ketersediaan:** Sistem berjalan di **server lokal (Mini-PC)** yang terpasang pada jaringan LAN/Wi-Fi internal sekolah, dilindungi **UPS** untuk server dan database. Akses HTTPS dari tablet kiosk memakai **sertifikat SSL lokal (self-signed / CA internal)** yang dipasang di tiap tablet, dan sistem dioperasikan setiap hari sekolah pada jam gerbang dibuka.
- **Auditabilitas:** Setiap perubahan data kehadiran manual, penandaan/koreksi status `sakit` dan `izin`, maupun pembatalan kehadiran oleh Patroli NISN tercatat siapa pelakunya dan kapan.

---

## 3. Core Features

### Fase 1 — Fondasi Kehadiran Otomatis
**Kiosk Scan Wajah** (prioritas: tinggi)
- **Layar Siap Scan** — Layar gerbang menampilkan panduan posisi berdiri siswa dan indikator bahwa kamera sedang aktif.
- **Pengenalan Wajah** — Kamera memindai wajah siswa dan mengenali identitasnya hanya dalam beberapa detik.
- **Deteksi Kecurangan (Anti-Spoofing)** — Sebelum pencocokan wajah, sistem memeriksa apakah objek di depan kamera adalah wajah asli atau rekayasa (layar HP/foto cetak). Bila terindikasi spoofing, layar merah muncul dan jalur Input NISN diblokir.
- **Umpan Balik Masuk** — Layar berubah hijau disertai bunyi berhasil saat siswa dinyatakan boleh masuk gerbang.
- **Foto Bukti Otomatis** — Setiap kehadiran tersimpan bersama foto siswa sebagai bukti yang sah.
- **Tanda Terlambat** — Layar berubah merah dan menampilkan peringatan bila siswa masuk melewati jam batas setelah memperhitungkan `grace_period_menit`.

### Fase 2 — Jalur Cadangan Berlapis
**Input NISN Darurat** (prioritas: tinggi)
- **Tombol NISN** — Tersedia tombol besar "Input NISN" di layar kiosk saat pemindaian wajah gagal dikenali (bukan karena spoofing).
- **Ketikan NISN** — Siswa mengetik nomor induknya lewat papan angka di layar sentuh.
- **Jepret Foto Bukti** — Kamera memotret siswa sesaat setelah NISN diketik sebagai bukti kehadiran.
- **Konfirmasi Berhasil** — Sistem menampilkan nama siswa dan status masuk setelah NISN dikenali.

**Verifikasi Guru Piket** (prioritas: sedang)
- **Pencarian Nama** — Guru mencari nama atau kelas siswa yang tidak terdeteksi sistem (menampilkan status hari ini, termasuk badge `Sakit`/`Izin`).
- **Centang Kehadiran** — Guru menandai siswa hadir langsung dari layar piket tanpa perlu alat lain (juga dapat menimpa status `sakit`, `izin`, atau `tidak_hadir` hari itu bila perlu koreksi).
- **Catatan Alasan** — Guru dapat menuliskan alasan singkat mengapa kehadiran dicatat manual.
- **Riwayat Manual** — Daftar semua absensi yang dicatat manual tersimpan dan mudah ditelusuri.
- **Tandai Sakit / Izin Cepat (Senyap Tanpa WA)** — Guru piket dapat menandai siswa yang belum hadir atau yang sudah terlanjur berstatus `tidak_hadir` menjadi `sakit` atau `izin` disertai catatan alasan singkat (tanpa unggah surat dokter dan tanpa notifikasi WhatsApp). Siswa yang sudah masuk gerbang (`tepat_waktu`/`terlambat`) ditolak untuk ditimpa menjadi `sakit`/`izin`.
- **Patroli NISN** — Halaman audit anti titip absen: menampilkan daftar khusus siswa yang absen melalui jalur NISN hari itu, dengan **foto jepretan kiosk disandingkan langsung dengan foto referensi siswa**. Guru piket menekan tombol **"Tolak / Batalkan"** bila wajah pada foto jepretan tidak cocok; status kehadiran berubah kembali menjadi `tidak_hadir`, jejak audit guru pembatal tercatat, dan notifikasi WhatsApp tidak hadir dikirim ke wali.
- **Log Insiden Spoofing** — Halaman tinjauan `spoofing_logs`: menampilkan foto bukti tangkapan kiosk (dari `storage/spoofing_evidence/`), `spoofing_score` MiniFASNet, `kiosk_id` asal tangkapan, dan waktu kejadian. Guru piket mengisi `catatan` hasil verifikasi lapangan — apakah benar percobaan kecurangan atau *false reject* akibat cahaya/posisi — dan sistem mencatat `ditindak_oleh` beserta waktu peninjauan.

### Fase 3 — Transparansi ke Wali Murid
**Notifikasi WhatsApp** (prioritas: tinggi)
- **Peringatan Terlambat** — Pesan otomatis terkirim ke wali berisi jam kedatangan anak yang melewati batas.
- **Kabar Tidak Hadir** — Wali diberi tahu dengan redaksi lunak, mis. *"Ananda belum tercatat masuk gerbang; abaikan pesan ini jika sudah mengajukan izin/sakit ke pihak sekolah."* Siswa yang sudah ditandai `sakit` atau `izin` oleh Guru Piket sebelum batas waktu otomatis dilewati (senyap tanpa WA). Pesan hanya dikirim pada hari sekolah aktif dan tidak aktif saat `mode_libur` menyala.
- **Status Pengiriman** — Guru bisa melihat pesan mana yang sudah terkirim, gagal, atau masih menunggu.
- **Kirim Ulang** — Guru dapat mengirim ulang pemberitahuan yang gagal terkirim ke wali.

**Rekap Akses Gerbang** (prioritas: sedang)
- **Daftar Harian** — Melihat siapa saja yang sudah masuk gerbang maupun berstatus tidak hadir, sakit, atau izin hari ini beserta jamnya.
- **Filter Kelas** — Menyaring data akses gerbang berdasarkan kelas, tanggal, atau status (`tepat_waktu`, `terlambat`, `tidak_hadir`, `sakit`, `izin`).
- **Sorotan Terlambat** — Daftar khusus siswa yang sering `terlambat` atau `tidak_hadir` untuk ditindaklanjuti (mengecualikan status `sakit` dan `izin`).
- **Unduh Laporan** — Rekap akses gerbang bisa diunduh sebagai berkas untuk rapat guru dan wali.

### Fase 4 — Pengelolaan Data & Konfigurasi
**Data & Wajah Siswa** (prioritas: sedang)
- **Data Siswa** — Menambah dan memperbarui data siswa, kelas, serta nomor NISN.
- **Data Wali** — Menyimpan nomor WhatsApp wali murid agar pemberitahuan sampai ke orang yang tepat.
- **Pendaftaran Wajah** — Merekam wajah siswa baru atau memperbarui wajah yang sulit dikenali, baik satuan maupun melalui **unggah foto massal (bulk upload)** dari sesi potret siswa sekolah.
- **Data Guru Piket** — Mengatur daftar guru yang bertugas di gerbang dan berhak mencatat manual.

**Pengaturan & Akses** (prioritas: rendah)
- **Jam Masuk Sekolah** — Menetapkan jam mulai belajar dan batas waktu sebelum siswa dianggap terlambat.
- **Toleransi Antrean** — Mengatur `grace_period_menit`, yaitu jeda beberapa menit setelah jam batas sebelum status terlambat benar-benar diberikan, sebagai kompensasi bila kedua tablet kiosk sedang sibuk.
- **Jam Buka Gerbang** — Mengatur kapan kiosk aktif menerima absensi setiap harinya.
- **Hari Sekolah & Mode Libur** — Menetapkan `hari_aktif_sekolah` (mis. Senin–Jumat) dan saklar `mode_libur` agar penjadwal tidak mengirim notifikasi massal pada akhir pekan atau tanggal merah.
- **Sensitivitas Anti-Spoofing** — Mengatur `spoofing_threshold` agar admin dapat menyesuaikan deteksi dengan kondisi cahaya di gerbang.
- **Sambungan WhatsApp** — Menghubungkan sistem dengan **WhatsApp Cloud API resmi (Meta)** sekolah.
- **Masuk Guru & Admin** — Guru dan admin masuk dengan akun sendiri agar data kehadiran tetap aman.

---

## 4. User Flow

### A. Alur Utama Siswa di Kiosk (Fase 1 & 2)
1. Siswa tiba di salah satu dari **2 tablet kiosk** di gerbang; kiosk menampilkan layar siap scan dengan panduan posisi berdiri.
2. Siswa berdiri di depan kamera, sistem menjalankan **pemeriksaan anti-spoofing (MiniFASNet)** lalu memindai wajah (maksimal ±3 detik).
3. **Terdeteksi indikasi spoofing** (layar HP / foto cetak) → layar berubah **merah** dengan peringatan indikasi kecurangan, foto tangkapan **disimpan sebagai barang bukti**, jalur **"Input NISN" diblokir**, dan siswa langsung diarahkan menghadap **Guru Piket**.
4. **Wajah asli dan dikenali** → sistem mengambil data identitas dan mengecek rekam hari ini.
   - Jika siswa hari itu sudah tercatat berstatus `sakit` atau `izin` → sistem **menolak tanpa mengubah database** (`already_excused`), dan layar menampilkan peringatan agar siswa menuju **Guru Piket** untuk koreksi.
   - Jika belum tercatat hadir → sistem memotret bukti lalu mengecek jam masuk:
     - Sebelum jam batas (+ `grace_period_menit`) → layar **hijau** + bunyi berhasil + siswa dipersilakan masuk.
     - Melewati jam batas setelah toleransi → layar **merah** + peringatan terlambat + siswa tetap boleh masuk, kehadiran tercatat sebagai terlambat.
5. **Wajah asli tetapi gagal dikenali** (bukan spoofing) → layar menampilkan tombol besar **"Input NISN"**.
   - Siswa mengetik NISN lewat papan angka → kamera menjepret foto → sistem memeriksa NISN.
   - NISN ditemukan & sudah berstatus `sakit`/`izin` hari ini → sistem **menolak tanpa mengubah database** (`already_excused`) dan layar mengarahkan siswa ke **Guru Piket** untuk koreksi.
   - NISN ditemukan & belum tercatat → tampil nama siswa dan status masuk (alur berlanjut seperti langkah 4).
   - NISN tidak ditemukan → layar menampilkan instruksi **"Silakan menuju Guru Piket"**.
6. **Semua cara otomatis gagal** → siswa diarahkan ke Guru Piket.

### B. Alur Guru Piket (Fase 2)
1. Guru piket membuka dashboard di perangkat piket dan mencari nama atau kelas siswa.
2. Guru mencentang kehadiran siswa (termasuk bila perlu mengoreksi siswa berstatus `sakit`/`izin`/`tidak_hadir` yang ternyata hadir di gerbang).
3. Guru menuliskan alasan singkat pencatatan manual (mis. kamera bermasalah, siswa lupa NISN, atau koreksi status sakit/izin).
4. Sistem menyimpan data sebagai kehadiran manual beserta identitas guru pencatat dan waktunya.
5. Data masuk ke **Riwayat Manual** sehingga dapat ditelusuri kembali.
6. **Patroli NISN:** guru membuka halaman Patroli NISN yang menampilkan daftar khusus siswa yang absen lewat jalur NISN hari itu.
   - Setiap baris menampilkan **foto jepretan kiosk bersanding langsung dengan foto referensi siswa**.
   - Wajah cocok → guru membiarkan data apa adanya.
   - Wajah tidak cocok (indikasi titip absen) → guru menekan **"Tolak / Batalkan"**; status kehadiran kembali menjadi `tidak_hadir`, jejak audit guru pembatal tersimpan, dan notifikasi WhatsApp tidak hadir diantrekan ke wali.
7. **Log Insiden Spoofing:** guru piket membuka halaman Log Insiden Spoofing di dashboard untuk meninjau foto bukti tangkapan kiosk, mencocokkannya dengan kondisi lapangan (mis. siswa yang bersangkutan benar-benar berdiri di gerbang), membaca `spoofing_score`, lalu mengisi catatan tindak lanjut — menandai apakah insiden benar merupakan percobaan kecurangan atau *false reject* akibat cahaya/posisi. Catatan tersimpan bersama identitas guru peninjau (`ditindak_oleh`) dan waktunya.
8. **Tandai Sakit / Izin Cepat:** saat menerima kabar dari wali kelas/orang tua bahwa siswa sakit atau izin (baik sebelum pukul 08.00 WITA maupun setelah siswa terlanjur tercatat `tidak_hadir`), guru piket memilih aksi **"Tandai Sakit / Izin"** pada baris siswa dan mengisi catatan alasan singkat. Sistem menyimpan status `sakit`/`izin` secara **senyap tanpa mengirim WhatsApp**, dan siswa otomatis dilewati oleh penyapuan pukul 08.00 WITA. Jika siswa tersebut sudah berstatus `tepat_waktu` atau `terlambat`, sistem menolak perubahan.
9. Siswa yang diarahkan kiosk karena indikasi spoofing atau karena status `sakit`/`izin` ditangani guru piket secara manual di gerbang.

### C. Alur Notifikasi Wali (Fase 3)
1. Penjadwal memeriksa apakah hari ini termasuk `hari_aktif_sekolah` dan `mode_libur` dalam keadaan mati. Bila tidak, evaluasi dan pengiriman massal dilewati.
2. Sistem mengevaluasi setiap kehadiran yang tercatat.
3. Bila siswa terlambat → pesan keterlambatan (nama siswa + jam masuk) diantrekan menuju wali.
4. Bila sampai batas waktu tertentu siswa belum memiliki rekam kehadiran sama sekali (bukan `sakit` atau `izin`) → sistem menandainya `tidak_hadir` dan pesan "Kabar Tidak Hadir" diantrekan dengan redaksi lunak: *"Ananda belum tercatat masuk gerbang; abaikan pesan ini jika sudah mengajukan izin/sakit ke pihak sekolah."* Siswa berstatus `sakit`/`izin` bersifat senyap (tidak memicu pesan WhatsApp).
5. Pesan dikirim melalui **WhatsApp Cloud API resmi (Meta)**; statusnya diperbarui menjadi terkirim atau gagal.
6. Guru memantau daftar status pengiriman; bila ada yang gagal, guru menekan **Kirim Ulang**.

### D. Alur Rekap Akses Gerbang (Fase 3)
1. Guru membuka halaman **Rekap Akses Gerbang**.
2. Guru memilih tanggal, kelas, atau status (`tepat_waktu` / `terlambat` / `tidak_hadir` / `sakit` / `izin`) serta jalur pencatatan (`wajah` / `nisn` / `manual`).
3. Guru melihat daftar harian dan sorotan siswa yang sering `terlambat` atau `tidak_hadir` (mengecualikan siswa berstatus `sakit` dan `izin`).
4. Guru mengunduh laporan sebagai berkas untuk rapat guru dan wali, dengan judul tegas **"Rekap Akses Gerbang"** (bukan rekap absensi kelas final).

### E. Alur Admin (Fase 4)
1. Admin masuk dengan akunnya.
2. Admin menambah/memperbarui data siswa, kelas, dan nomor WhatsApp wali.
3. Admin mendaftarkan wajah siswa baru di kiosk (merekam beberapa sampel wajah) atau memperbarui wajah yang sulit dikenali.
4. Admin dapat melakukan **unggah foto massal (bulk upload)** dari sesi potret siswa sekolah, lalu memetakan setiap berkas foto ke NISN siswa yang sesuai.
5. Admin mengatur daftar guru piket dan hak aksesnya.
6. Admin menetapkan jam masuk sekolah, jam buka/tutup gerbang, `grace_period_menit`, `hari_aktif_sekolah`/`mode_libur`, `spoofing_threshold`, dan menghubungkan **WhatsApp Cloud API** sekolah.
7. Pengaturan berlaku otomatis pada kiosk dan sistem notifikasi pada hari berikutnya.
8. Admin memastikan **persetujuan tertulis wali murid** sudah diterima sebelum perekaman/pengunggahan foto wajah siswa, serta menjalankan kewajiban retensi (auto-purge foto bukti tiap akhir semester dan penghapusan permanen data biometrik siswa lulus/keluar).

---

## 5. Architecture

### Gambaran Sistem
Sistem terdiri dari tujuh lapisan utama:

1. **Aplikasi Kiosk (React)** — berjalan di **2 unit tablet kiosk** di gerbang sekolah dalam mode layar penuh. Menangani tampilan kamera, umpan balik visual/audio, input NISN, dan pengambilan foto bukti.
2. **Backend API (Python)** — pusat logika: validasi identitas, penentuan status terlambat, pencatatan kehadiran, pencatatan cepat `sakit`/`izin`, serta penyajian data ke dashboard guru dan admin. API menjadi gerbang tunggal sebelum proses biometrik dijalankan.
3. **Modul Passive Anti-Spoofing (MiniFASNet ONNX)** — berjalan **sebelum** pencocokan wajah. Memeriksa apakah objek di depan kamera adalah wajah asli atau rekayasa (layar HP / foto cetak), lalu mengembalikan hasil *Asli* atau *Indikasi Spoofing* ke API. Bila indikasi spoofing muncul, API menyimpan foto tangkapan sebagai barang bukti dan memerintahkan kiosk memblokir jalur Input NISN.
4. **Layanan Pengenalan Wajah (InsightFace ONNX)** — modul di dalam backend yang mengubah wajah menjadi representasi numerik dan mencocokkannya dengan data wajah siswa di database **pgvector**. Hanya dijalankan bila MiniFASNet menyatakan frame asli. Seluruh proses berjalan lokal di **Server Lokal (Mini-PC) pada jaringan LAN sekolah** agar tidak bergantung layanan pihak ketiga dan tetap cepat.
5. **Database PostgreSQL + Penyimpanan Foto** — menyimpan data master, rekam kehadiran, foto bukti, vektor wajah, serta log notifikasi. Berkas fisik berada di Server Lokal dan dilindungi Full Disk Encryption.
6. **Antrean Notifikasi + WhatsApp Cloud API resmi (Meta)** — worker memproses antrean pesan secara berurutan, mengirim lewat **WhatsApp Cloud API resmi (Meta)**, lalu memperbarui status pengiriman. Pengiriman hanya diproses pada `hari_aktif_sekolah` saat `mode_libur` tidak aktif, dan hanya untuk status `terlambat` serta `tidak_hadir` (senyap untuk `sakit`/`izin`).
7. **Dashboard Guru Piket & Admin (React)** — antarmuka web untuk verifikasi manual, penandaan cepat `sakit`/`izin`, Patroli NISN, rekap akses gerbang, pemantauan notifikasi, dan pengelolaan data.

### Struktur Repositori (Monorepo)

Seluruh sistem berada dalam **satu repositori (monorepo)**: dua aplikasi frontend terpisah + satu codebase backend, diorkestrasi dengan Docker Compose.

```text
absensi-kiosk-sekolah/
├── apps/
│   ├── kiosk/                  # React + Vite + Tailwind (tablet gerbang, layar penuh)
│   └── dashboard/              # React + Vite + Tailwind + shadcn/ui (guru piket & admin)
├── backend/                    # FastAPI + SQLAlchemy + Celery + MiniFASNet (ONNX) + InsightFace (ONNX)
│   └── app/{core,db,models,schemas,api/v1,services,workers}/
├── nginx/                      # reverse proxy: /kiosk, /dashboard, /api + SSL lokal
├── storage/                    # bind mount volume foto, hanya diakses backend
│   ├── attendance_photos/      # foto bukti kehadiran
│   ├── face_references/        # foto sampel pendaftaran wajah
│   └── spoofing_evidence/      # foto bukti indikasi spoofing
├── .env.example                # template variabel lingkungan terpusat
├── docker-compose.yml
└── README.md
```

**Pembagian tanggung jawab**

| Area | `apps/kiosk` | `apps/dashboard` |
|------|--------------|------------------|
| Pengguna | Siswa (tanpa login) | Guru piket & admin |
| UI | Fullscreen, kontras tinggi, huruf besar, tanpa komponen UI berat | Layout navigasi + tabel/filter/dialog (`shadcn/ui`) |
| Autentikasi | Header `X-Kiosk-API-Key` berisi **kunci unik per perangkat** (dipetakan dari `.env` ke `kiosk-1`/`kiosk-2`); backend memakai pemetaan itu sebagai `kiosk_id` saat menulis `spoofing_logs` | Bearer JWT (role `admin` / `guru_piket`) |
| Deteksi wajah | Deteksi ringan di browser sebagai *trigger*; gambar hanya dikirim via HTTP POST saat wajah stabil | — |
| Build | Vite build statis → disajikan Nginx di `/kiosk` | Vite build statis → disajikan Nginx di `/dashboard` |

**Keputusan teknis terkait struktur**

- **Dua app terpisah, bukan satu app dengan dua mode:** kiosk tidak memuat `shadcn/ui` maupun kode dashboard, sehingga bundel tetap kecil dan waktu boot pagi hari cepat.
- **Satu codebase backend untuk API & worker:** FastAPI, Celery Worker, dan Celery Beat berbagi model serta `app/services/`, tetapi dijalankan sebagai kontainer terpisah dengan entrypoint berbeda.
- **Tanpa WebSocket:** kiosk → backend hanya HTTP POST (verifikasi wajah / NISN + unggah foto bukti).
- **Tanpa paket `shared/` terpisah pada fase awal:** kontrak data dipegang oleh skema Pydantic di backend; konstanta tipe kecil boleh diduplikasi per app. Paket bersama bisa ditambahkan bila duplikasi mulai menyakitkan.
- **Foto disimpan di volume lokal** (`storage/`) dan hanya boleh diakses melalui backend — tidak diekspos langsung oleh Nginx.

### Diagram Arsitektur

```mermaid
flowchart LR
    subgraph Gerbang["Gerbang Sekolah"]
        K["2 Tablet Kiosk<br/>(React - layar penuh)"]
        CAM["Kamera + Indikator<br/>Umpan Balik Suara"]
    end

    subgraph Pengguna["Pengguna Internal"]
        G["Dashboard Guru Piket<br/>(React)"]
        A["Panel Admin<br/>(React)"]
    end

    subgraph Server["Server Lokal Sekolah (Mini-PC + LAN + UPS)"]
        API["Backend API<br/>(Python)"]
        AS["Modul Anti-Spoofing<br/>(MiniFASNet ONNX)"]
        FR["Modul Pengenalan Wajah<br/>(InsightFace ONNX)"]
        WK["Worker Antrean<br/>Notifikasi"]
        DB[("PostgreSQL")]
        FS[("Penyimpanan<br/>Foto Bukti")]
    end

    WA["WhatsApp Cloud API<br/>(Meta)"]
    WALI["Wali Murid<br/>(WhatsApp)"]

    CAM --> K
    K -->|"Scan wajah / input NISN"| API
    G -->|"Verifikasi manual, sakit/izin & rekap"| API
    A -->|"Kelola data & pengaturan"| API
    API --> AS
    AS -->|"Frame dinyatakan asli"| FR
    FR -->|"Pencarian vektor (pgvector)"| DB
    FR --> API
    API --> DB
    API --> FS
    API -->|"Sisipkan pesan ke antrean"| WK
    WK -->|"Kirim pesan"| WA
    WA --> WALI
    WK -->|"Update status kirim"| DB
```

### Diagram Alur: Dari Scan Wajah hingga Notifikasi Wali

```mermaid
sequenceDiagram
    autonumber
    participant S as Siswa
    participant K as Kiosk (React)
    participant API as Backend API (Python)
    participant AS as Anti-Spoofing (MiniFASNet ONNX)
    participant FR as Pengenalan Wajah (InsightFace ONNX)
    participant DB as PostgreSQL (pgvector)
    participant Q as Antrean Notifikasi (Celery)
    participant WA as WhatsApp Cloud API (Meta)
    participant W as Wali Murid

    S->>K: Berdiri di depan kamera
    K->>API: Kirim frame wajah (HTTP POST)
    API->>AS: Periksa keaslian wajah
    AS-->>API: Asli / Indikasi Spoofing

    alt Terdeteksi Indikasi Spoofing
        API->>DB: Simpan foto tangkapan sebagai barang bukti
        API-->>K: Perintah blokir jalur Input NISN
        K->>S: Layar merah + arahan ke Guru Piket
    else Wajah Asli
        API->>FR: Cari kecocokan wajah via pgvector
        FR-->>API: Identitas siswa (atau gagal)
        alt Wajah dikenali
            API->>DB: Cek status hari ini & jam batas
            alt Sudah berstatus sakit/izin
                API-->>K: Tolak (already_excused)
                K->>S: Layar peringatan + arahkan ke Guru Piket untuk koreksi
            else Belum tercatat hadir
                API->>DB: Simpan kehadiran + foto bukti
                API-->>K: Status kehadiran (tepat waktu / terlambat)
                K->>S: Layar hijau (bunyi berhasil) atau merah (peringatan terlambat)
            end
        else Wajah gagal dikenali
            API-->>K: Wajah tidak dikenali
            K->>S: Tampilkan tombol "Input NISN"
            S->>K: Ketik NISN
            K->>API: Kirim NISN + foto bukti
            alt NISN ditemukan & berstatus sakit/izin
                API-->>K: Tolak (already_excused)
                K->>S: Layar peringatan + arahkan ke Guru Piket untuk koreksi
            else NISN ditemukan & belum tercatat
                API->>DB: Validasi NISN & simpan kehadiran
                API-->>K: Status kehadiran (tepat waktu / terlambat)
                K->>S: Layar hijau (bunyi berhasil) atau merah (peringatan terlambat)
            else NISN tidak ditemukan
                API-->>K: NISN tidak ditemukan
                K->>S: Arahkan ke Guru Piket
            end
        end
    end

    Note over API,DB: Pesan hanya diantrekan bila `hari_aktif_sekolah` aktif, `mode_libur` mati, dan siswa bukan `sakit`/`izin`

    opt Siswa terlambat atau tidak hadir sampai batas waktu
        API->>Q: Antrekan pesan untuk wali
        Q->>WA: Kirim pesan
        WA->>W: Notifikasi WhatsApp diterima
        WA-->>Q: Laporan status pengiriman
        Q->>DB: Simpan status (terkirim / gagal)
    end
```

---

## 6. Database Schema

### Tabel Utama

**teachers** — akun guru piket dan admin
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik akun |
| nama | VARCHAR(120) | Nama guru/admin |
| email | VARCHAR(150) UNIQUE | Untuk login |
| password_hash | TEXT | Kata sandi terenkripsi |
| no_hp | VARCHAR(20) | Kontak guru |
| role | ENUM('admin','guru_piket') | Menentukan hak akses |
| is_active | BOOLEAN | Menonaktifkan akun tanpa menghapus |
| created_at | TIMESTAMP | Waktu akun dibuat |

**classes** — data kelas
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik kelas |
| nama_kelas | VARCHAR(50) | Contoh: "XII IPA 1" |
| tingkat | VARCHAR(10) | Tingkat kelas (X/XI/XII) |
| wali_kelas_id | UUID (FK → teachers.id) | Guru wali kelas (opsional) |

**students** — data siswa
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik siswa |
| nisn | VARCHAR(20) UNIQUE | Nomor induk siswa, dipakai jalur cadangan |
| nama | VARCHAR(150) | Nama lengkap siswa |
| class_id | UUID (FK → classes.id) | Kelas siswa |
| jenis_kelamin | ENUM('L','P') | Data pelengkap |
| status_aktif | BOOLEAN | Siswa aktif atau sudah lulus/keluar |
| created_at | TIMESTAMP | Waktu data dibuat |

**guardians** — wali murid dan nomor WhatsApp
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik wali |
| student_id | UUID (FK → students.id) | Siswa yang diwalikan |
| nama | VARCHAR(150) | Nama wali |
| hubungan | ENUM('ayah','ibu','wali') | Hubungan dengan siswa |
| no_whatsapp | VARCHAR(20) | Nomor tujuan notifikasi (format internasional) |
| is_primary | BOOLEAN | Penanda wali utama penerima pesan |
| created_at | TIMESTAMP | Waktu data dibuat |

**face_data** — sampel wajah untuk pengenalan
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik sampel |
| student_id | UUID (FK → students.id) | Siswa pemilik wajah |
| face_embedding | VECTOR (pgvector) | Representasi numerik wajah hasil ekstraksi InsightFace, disimpan dan dicari memakai ekstensi `pgvector` |
| foto_referensi_url | TEXT | Lokasi foto sampel wajah |
| kualitas | NUMERIC(5,2) | Skor kualitas sampel (memudahkan pengecekan) |
| is_active | BOOLEAN | Sampel yang dipakai untuk pencocokan |
| created_at | TIMESTAMP | Waktu pendaftaran wajah |

**attendance** — rekam kehadiran harian
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik rekam kehadiran |
| student_id | UUID (FK → students.id) | Siswa yang hadir |
| tanggal | DATE | Tanggal kehadiran (satu siswa satu rekam per hari) |
| jam_masuk | TIME, nullable | Jam tercatat masuk gerbang; kosong bila `status` bernilai `tidak_hadir`, `sakit`, atau `izin` |
| metode | ENUM('wajah','nisn','manual'), nullable | Jalur pencatatan yang dipakai; kosong bila rekam `tidak_hadir` dibuat otomatis oleh Celery Beat; bernilai `'manual'` saat Guru Piket mencatat `sakit`/`izin` |
| status | ENUM('tepat_waktu','terlambat','tidak_hadir','sakit','izin') | Status kehadiran (`sakit`/`izin` hanya lewat input cepat Guru Piket, senyap tanpa WA) |
| menit_terlambat | INTEGER, nullable | Selisih menit terhadap jam batas; kosong bila `tidak_hadir`, `sakit`, atau `izin`; bernilai `0` bila tepat waktu |
| foto_bukti_url | TEXT, nullable | Foto bukti saat masuk gerbang; kosong bila `tidak_hadir`, `sakit`, `izin`, atau dicatat manual oleh guru piket |
| dicatat_oleh | UUID (FK → teachers.id), nullable | Terisi bila dicatat manual (termasuk penandaan/koreksi `sakit` atau `izin`); juga menyimpan guru yang membatalkan kehadiran lewat Patroli NISN |
| catatan | TEXT, nullable | Alasan pencatatan manual, alasan wajib penandaan `sakit`/`izin`, jejak audit koreksi status, atau jejak audit pembatalan Patroli NISN (alasan + waktu + nama guru) |
| created_at | TIMESTAMP | Waktu rekam dibuat |

**notifications** — antrean & riwayat pesan WhatsApp
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik pesan |
| attendance_id | UUID (FK → attendance.id, nullable) | Kehadiran pemicu pesan |
| student_id | UUID (FK → students.id) | Siswa terkait |
| guardian_id | UUID (FK → guardians.id) | Wali penerima pesan |
| tipe | ENUM('terlambat','tidak_hadir') | Jenis pemberitahuan (tidak ada notifikasi untuk status `sakit`/`izin`) |
| no_tujuan | VARCHAR(20) | Nomor WhatsApp yang dituju |
| isi_pesan | TEXT | Isi pesan yang dikirim |
| status | ENUM('menunggu','terkirim','gagal') | Status pengiriman |
| percobaan_ke | INTEGER | Jumlah percobaan pengiriman |
| error_message | TEXT, nullable | Alasan kegagalan (bila ada) |
| dikirim_pada | TIMESTAMP, nullable | Waktu pesan berhasil terkirim |
| created_at | TIMESTAMP | Waktu pesan dibuat |

**spoofing_logs** — bukti & tindak lanjut indikasi spoofing
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik catatan spoofing |
| kiosk_id | VARCHAR(50) | Penanda tablet sumber tangkapan, mis. `kiosk-1`/`kiosk-2` |
| foto_bukti_url | TEXT | Lokasi foto barang bukti di `storage/spoofing_evidence/` |
| spoofing_score | NUMERIC(5,4) | Skor mentah keluaran MiniFASNet sebelum dibandingkan `spoofing_threshold` |
| ditindak_oleh | UUID (FK → teachers.id, nullable) | Guru piket yang memverifikasi/menindaklanjuti |
| catatan | TEXT, nullable | Hasil verifikasi guru piket atas kejadian tersebut |
| created_at | TIMESTAMP | Waktu indikasi spoofing terdeteksi |

**settings** — pengaturan sekolah & integrasi
| Field | Tipe | Kegunaan |
|-------|------|----------|
| id | UUID (PK) | Identitas unik pengaturan |
| key | VARCHAR(60) UNIQUE | Nama pengaturan (mis. `jam_batas_terlambat`) |
| value | TEXT | Nilai pengaturan |
| deskripsi | TEXT | Penjelasan singkat untuk admin |
| updated_by | UUID (FK → teachers.id) | Admin terakhir yang mengubah |
| updated_at | TIMESTAMP | Waktu perubahan terakhir |

**Kunci `settings` yang wajib tersedia**

| Key | Contoh nilai | Dipakai oleh |
|-----|--------------|--------------|
| `jam_batas_terlambat` | `07:00` | Penentuan status `terlambat` di kiosk |
| `grace_period_menit` | `5` | Toleransi antrean pada 2 tablet kiosk |
| `jam_buka_gerbang` / `jam_tutup_gerbang` | `06:30` / `12:00` | Kapan kiosk menerima absensi |
| `hari_aktif_sekolah` | `["senin","selasa","rabu","kamis","jumat"]` | Penjadwal notifikasi |
| `mode_libur` | `false` | Saklar global penghenti notifikasi massal |
| `spoofing_threshold` | `0.35` | Ambang keputusan MiniFASNet |
| `batas_kirim_tidak_hadir` | `08:00` | Pemicu "Kabar Tidak Hadir" |
| `whatsapp_phone_number_id` | `1234567890` | WhatsApp Cloud API (Meta) |
| `whatsapp_template_ids` | `{"terlambat":"...","tidak_hadir":"..."}` | Nama template pesan yang disetujui Meta |

### Kebijakan Retensi & Perlindungan Data (UU PDP No. 27/2022)

Data wajah siswa termasuk **Data Pribadi Spesifik**, sehingga skema di atas tunduk pada aturan berikut:

1. **Dasar pemrosesan — persetujuan wali.** Perekaman dan pengunggahan foto wajah hanya dilakukan setelah sekolah menerima persetujuan tertulis wali murid. Berkas persetujuan dikelola administratif oleh sekolah (di luar sistem); sistem hanya menyimpan data siswa yang pendaftaran wajahnya sudah disetujui. Siswa tanpa persetujuan tetap dapat hadir melalui jalur **NISN** dan **verifikasi manual guru piket**.
2. **Retensi foto bukti.** `attendance.foto_bukti_url` **dan** `spoofing_logs.foto_bukti_url` menjadi subjek *auto-purge* setiap akhir semester melalui tugas terjadwal — berkas di `storage/attendance_photos/` maupun `storage/spoofing_evidence/` ikut dihapus; yang dipertahankan hanya rekam kehadiran (tanggal, jam, metode, status) untuk keperluan rekap akses gerbang serta metadata baris `spoofing_logs` (tanpa berkas gambarnya).
3. **Retensi biometrik.** Saat siswa berstatus lulus/keluar (`students.status_aktif = false`), seluruh baris `face_data` miliknya beserta foto referensi di `storage/face_references/` dihapus permanen dan tidak dapat dipulihkan.
4. **Penyimpanan fisik.** Mini-PC dan media backup memakai **Full Disk Encryption (LUKS/BitLocker)**; folder `storage/` hanya dapat diakses proses backend dan tidak diekspos oleh Nginx.
5. **Jejak audit.** Pencatatan manual, penandaan/koreksi status `sakit` dan `izin`, pembatalan kehadiran lewat Patroli NISN, serta perubahan pengaturan wajib menyimpan identitas pelaku (`attendance.dicatat_oleh`/`catatan`, `settings.updated_by`) dan waktunya.
6. **Minimisasi data.** Kiosk hanya menampilkan umpan balik absensi (nama, status) dan tidak pernah menampilkan NISN, foto referensi, atau data siswa lain.

### Diagram Relasi (ER)

```mermaid
erDiagram
    CLASSES ||--o{ STUDENTS : "memiliki"
    TEACHERS ||--o{ CLASSES : "menjadi wali kelas"
    STUDENTS ||--o{ GUARDIANS : "diwalikan"
    STUDENTS ||--o{ FACE_DATA : "memiliki sampel wajah"
    STUDENTS ||--o{ ATTENDANCE : "mencatat kehadiran"
    TEACHERS ||--o{ ATTENDANCE : "mencatat manual"
    ATTENDANCE ||--o{ NOTIFICATIONS : "memicu pesan"
    GUARDIANS ||--o{ NOTIFICATIONS : "menerima pesan"
    TEACHERS ||--o{ SPOOFING_LOGS : "meninjau"
    TEACHERS ||--o{ SETTINGS : "mengubah"

    CLASSES {
        uuid id PK
        varchar nama_kelas
        varchar tingkat
        uuid wali_kelas_id FK
    }

    STUDENTS {
        uuid id PK
        varchar nisn UK
        varchar nama
        uuid class_id FK
        boolean status_aktif
    }

    GUARDIANS {
        uuid id PK
        uuid student_id FK
        varchar nama
        varchar no_whatsapp
        boolean is_primary
    }

    FACE_DATA {
        uuid id PK
        uuid student_id FK
        vector face_embedding
        text foto_referensi_url
        boolean is_active
    }

    ATTENDANCE {
        uuid id PK
        uuid student_id FK
        date tanggal
        time jam_masuk
        varchar metode
        varchar status
        uuid dicatat_oleh FK
        text foto_bukti_url
    }

    NOTIFICATIONS {
        uuid id PK
        uuid attendance_id FK
        uuid guardian_id FK
        varchar tipe
        varchar status
        int percobaan_ke
    }

    TEACHERS {
        uuid id PK
        varchar nama
        varchar email UK
        varchar role
    }

    SPOOFING_LOGS {
        uuid id PK
        varchar kiosk_id
        text foto_bukti_url
        numeric spoofing_score
        uuid ditindak_oleh FK
        text catatan
        timestamp created_at
    }

    SETTINGS {
        uuid id PK
        varchar key UK
        text value
        uuid updated_by FK
    }
```

---

## 7. Tech Stack

### Frontend
Dua aplikasi React terpisah dalam satu monorepo (`apps/kiosk` dan `apps/dashboard`), dibangun dan dideploy sebagai dua bundel statis independen.

- **React + TypeScript + Vite** — dipakai kedua app.
  - **`apps/kiosk`** — tablet gerbang, mode layar penuh. Hanya memuat tampilan kamera (`CameraViewport`), papan angka layar sentuh (`NisnKeypad`), dan overlay status hijau/merah/peringatan (`StatusOverlay`). Tanpa `shadcn/ui` dan tanpa layout admin.
  - **`apps/dashboard`** — guru piket & admin. Folder berbasis fitur: `auth/`, `piket/`, `patroli-nisn/`, `spoofing-logs/`, `notifications/`, `reports/`, `master-data/`, `face-enrollment/`, `settings/`.
- **Tailwind CSS** — tampilan kiosk berukuran besar, kontras tinggi, umpan balik warna hijau/merah yang jelas.
- **shadcn/ui** — komponen siap pakai untuk dashboard guru piket dan panel admin (tabel, filter, dialog).
- **Deteksi wajah sisi browser (kiosk)** — model deteksi ringan lokal di `apps/kiosk/public/models/` sebagai pemicu, bukan pengenal identitas. Pencocokan identitas tetap terjadi di backend.
- **Otorisasi per aplikasi:** kiosk mengirim header `X-Kiosk-API-Key` berisi **kunci API unik per perangkat** (bukan satu kunci bersama, tidak pernah menampilkan data siswa selain umpan balik absensi); kunci dipetakan di `.env` sehingga backend mengenali `kiosk_id` asal permintaan untuk keperluan `spoofing_logs`. Dashboard memakai Bearer JWT dengan role `admin` atau `guru_piket`.

### Backend
- **Python + FastAPI** — menyediakan API untuk kiosk dan dashboard, sekaligus menangani logika status terlambat, penandaan cepat `sakit`/`izin`, serta validasi NISN.
- **Foto & wajah:** **InsightFace (ONNX)** dengan model `buffalo_sc` (atau `buffalo_s` bila akurasi perlu dinaikkan) **berjalan lokal di server Mini-PC** pada jaringan LAN sekolah — tanpa memanggil layanan cloud pihak ketiga.
- **Anti-spoofing:** **MiniFASNet ONNX** ensemble V2 + V1SE, dijalankan **sebelum** pencocokan wajah; hasilnya menentukan apakah frame boleh diproses lebih lanjut atau ditandai sebagai indikasi spoofing.
- **Antrean notifikasi:** **Celery + Redis**, agar pengiriman WhatsApp tidak memperlambat respons kiosk dan tetap bisa dicoba ulang saat gagal.
- **Penjadwal tugas:** **Celery Beat** untuk memicu "Kabar Tidak Hadir" setelah batas waktu terlambat lewat.
- **SQLAlchemy + Alembic** — pemetaan tabel dan pengelolaan perubahan skema database.

### Database & Penyimpanan
- **PostgreSQL + ekstensi `pgvector` (wajib)** — menyimpan seluruh data master, kehadiran, dan riwayat notifikasi; `face_embedding` disimpan sebagai `VECTOR` dan pencarian kemiripan wajah dilakukan langsung di database.
- **Penyimpanan berkas di server Mini-PC** — folder `storage/attendance_photos/`, `storage/face_references/`, dan `storage/spoofing_evidence/` dengan akses terbatas hanya melalui backend, dilindungi **Full Disk Encryption (LUKS/BitLocker)** dan menjalankan **auto-purge** foto bukti (kehadiran maupun barang bukti spoofing) tiap akhir semester serta penghapusan permanen data biometrik siswa lulus/keluar.

### Integrasi Eksternal
- **WhatsApp Cloud API resmi (Meta)** — satu-satunya kanal pengiriman. Halaman **Sambungan WhatsApp** di panel admin hanya mengelola `whatsapp_phone_number_id` dan `whatsapp_template_ids`, yang keduanya disimpan di tabel `settings`; **token akses rahasia WhatsApp Cloud API tidak pernah diinput lewat UI** karena nilainya tetap dikunci di file `.env` dan dibaca backend saat runtime. Template pesan tetap wajib disetujui Meta.
  - Prasyarat operasional: akun **Meta Business** terverifikasi dan nomor pengirim terdaftar.
  - Konsekuensi biaya: pesan kategori **Utility** (notifikasi keterlambatan / kabar tidak hadir) dikenakan **tarif per pesan terkirim (*per-message*) sesuai kebijakan Meta**, sehingga perlu disosialisasikan ke sekolah.

### Deployment
- **Server Lokal Sekolah (Mini-PC)** dengan **Docker Compose** berisi enam layanan:
  1. `db` — PostgreSQL + ekstensi `pgvector`, dengan persistent volume.
  2. `redis` — message broker antrean notifikasi.
  3. `backend` — server FastAPI.
  4. `worker` — Celery Worker (pengiriman WhatsApp), image sama dengan `backend`.
  5. `scheduler` — Celery Beat (penyapuan siswa tidak hadir), image sama dengan `backend`.
  6. `nginx` — reverse proxy untuk rute `/kiosk`, `/dashboard`, dan `/api`, sekaligus mengakhiri TLS dengan sertifikat lokal.
- **Nginx** sebagai reverse proxy + **sertifikat SSL lokal (self-signed / CA internal sekolah)** yang dipasang di setiap tablet kiosk, karena kiosk mengakses kamera (butuh secure context) dan sistem menyimpan data pribadi. **Server Lokal (Mini-PC) dilindungi UPS**.
- **Konfigurasi terpusat:** semua kredensial (PostgreSQL, URL Redis, `SECRET_KEY` JWT, jam sekolah awal, token WhatsApp Cloud API) dibaca dari `.env`; `.env.example` disediakan dan tidak ada secret di dalam kode. Kunci kiosk disimpan sebagai `KIOSK_API_KEYS` — pemetaan kunci unik ke `kiosk-1` dan `kiosk-2` — bukan satu nilai `KIOSK_API_KEY` bersama. `whatsapp_phone_number_id` dan `whatsapp_template_ids` **tidak** disimpan di `.env` karena dikelola admin lewat tabel `settings`.
- **Backup harian terenkripsi** database dan folder foto bukti ke media penyimpanan terpisah di lokasi sekolah, untuk menjaga bukti kehadiran tetap aman sekaligus memenuhi kewajiban perlindungan data biometrik.