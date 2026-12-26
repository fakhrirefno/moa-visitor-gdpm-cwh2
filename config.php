<?php
// Pengaturan GDPM Visitor
return [
  // WIB: Asia/Jakarta, WITA: Asia/Makassar, WIT: Asia/Jayapura
  'timezone' => 'Asia/Jakarta',

  // 'sqlite' = tanpa pengaturan database, file dibuat otomatis di folder data.
  // 'mysql'  = isi bagian mysql di bawah. Tabel dibuat otomatis.
  'database' => 'sqlite',
  'mysql' => [
    'host' => 'localhost',
    'nama' => 'gdpm_visitor',
    'user' => '',
    'sandi' => '',
  ],
];
