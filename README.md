# KPAD · Kabupaten Bogor

Peta 3D Kabupaten Bogor dengan pilihan 40 kecamatan dan 435 desa atau kelurahan. Klik wilayah atau perbesar peta untuk melihat detail.

## Menjalankan peta

Siapkan Git, Node.js 22 atau lebih baru, npm, Python 3, serta koneksi internet untuk pemasangan awal.

```sh
npm run setup
npm start
```

Buka [peta lokal](http://127.0.0.1:8099/). Jika port sudah digunakan, jalankan `python3 -m http.server 8100 --bind 127.0.0.1` dan buka port 8100.

Repositori ini hanya menyimpan aplikasi dan data olahan Bogor. Langkah setup mengunduh sumber [IndoMap](https://github.com/indomap/indomap.github.io) versi tetap ke folder lokal yang diabaikan Git, menerapkan penyesuaian Bogor, lalu membangun renderer. Proses ini memerlukan beberapa GB ruang lokal karena build IndoMap menggunakan data nasional. Server statis memerlukan hasil setup tersebut.

Berkas bogor.js sudah tersedia. Untuk membangun ulang setelah mengubah sumber JavaScript, jalankan `npm ci` lalu `npm run build`.

## Data

Batas disederhanakan dari [HDX–BPS 2020](https://github.com/JfrAziz/indonesia-district/blob/master/id32_jawa_barat/id3201_bogor/id3201_bogor.geojson). Geometri untuk visualisasi, bukan penetapan batas hukum. Data dasar mencakup [OpenStreetMap](https://www.openstreetmap.org/copyright), OpenFreeMap, Microsoft Global ML Building Footprints, geoBoundaries, dan Mapzen Terrain Tiles. Lihat kredit di halaman peta, bogor-data, dan berkas pemberitahuan lisensi IndoMap setelah setup. Tinggi dan bentuk bangunan dapat berupa perkiraan.
