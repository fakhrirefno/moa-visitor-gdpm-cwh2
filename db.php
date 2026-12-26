<?php
// Koneksi database dan pembuatan tabel. Dipakai oleh api.php dan reset-sandi.php.
function buka_db(array $cfg): PDO {
  $opt = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false];
  $my = $cfg['database'] === 'mysql';
  if ($my) {
    $m = $cfg['mysql'];
    $opt[PDO::MYSQL_ATTR_FOUND_ROWS] = true;
    $db = new PDO("mysql:host={$m['host']};dbname={$m['nama']};charset=utf8mb4", $m['user'], $m['sandi'], $opt);
  } else {
    // Nama file acak supaya tidak bisa ditebak dan diunduh dari luar
    $loc = __DIR__ . '/data/lokasi.php';
    if (!is_file($loc)) {
      $fh = fopen($loc, 'x');
      if ($fh) { fwrite($fh, "<?php return 'gdpm-" . bin2hex(random_bytes(16)) . ".sqlite';\n"); fclose($fh); }
    }
    $db = new PDO('sqlite:' . __DIR__ . '/data/' . (require $loc), null, null, $opt);
    $db->exec('PRAGMA busy_timeout=5000');
    $db->exec('PRAGMA journal_mode=WAL');
  }
  $id = $my ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  $end = $my ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
  foreach ([
    "akun (id $id, username VARCHAR(40) NOT NULL UNIQUE, nama VARCHAR(60) NOT NULL, peran VARCHAR(20) NOT NULL, sandi VARCHAR(255) NOT NULL, aktif INT NOT NULL DEFAULT 1)",
    "sesi (token CHAR(64) PRIMARY KEY, akun_id INT NOT NULL, habis BIGINT NOT NULL)",
    "gagal (kunci CHAR(64) PRIMARY KEY, jumlah INT NOT NULL, waktu BIGINT NOT NULL)",
    "panggilan (id $id, code CHAR(10) NOT NULL, menuju VARCHAR(60) NOT NULL, waktu BIGINT NOT NULL, oleh VARCHAR(60) NOT NULL)",
    "info (nama VARCHAR(20) PRIMARY KEY, nilai BIGINT NOT NULL)",
    "kunjungan (code CHAR(10) PRIMARY KEY, hari CHAR(10) NOT NULL, nopol VARCHAR(14) NOT NULL, tujuan VARCHAR(10) NOT NULL, aktivitas VARCHAR(20) NOT NULL, sopir VARCHAR(60) NOT NULL, usaha VARCHAR(60) NOT NULL, t_in BIGINT, t_ain BIGINT, t_start BIGINT, t_finish BIGINT, t_aout BIGINT, t_out BIGINT, catatan TEXT NOT NULL)",
  ] as $t) $db->exec("CREATE TABLE IF NOT EXISTS $t$end");
  foreach (['rev' => 1, 'tv' => 0, 'tvsuara' => 0] as $k => $v)
    if (!$db->query("SELECT 1 FROM info WHERE nama='$k'")->fetch()) try { $db->exec("INSERT INTO info (nama,nilai) VALUES ('$k',$v)"); } catch (PDOException $e) {}
  return $db;
}
