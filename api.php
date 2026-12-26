<?php
// API GDPM Visitor. Semua hak akses diperiksa di sini, bukan di browser.
declare(strict_types=1);
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

const LANGKAH = ['in' => 'security', 'ain' => 'admin', 'start' => 'operator', 'finish' => 'operator', 'aout' => 'admin', 'out' => 'security'];
const NAMA_LANGKAH = ['in' => 'Masuk security', 'ain' => 'Serah surat jalan', 'start' => 'Start', 'finish' => 'Finish', 'aout' => 'Ambil surat jalan', 'out' => 'Keluar security'];
const PERAN = ['security', 'admin', 'operator'];
// Pos yang boleh dicatat oleh tiap peran
const POS = ['admin' => ['security', 'admin', 'operator'], 'security' => ['security'], 'operator' => ['operator']];
// Nama peran dari versi sebelumnya: administrator = admin, gudang = operator (hak paling kecil)
function peran(array $u): string { return ['administrator' => 'admin', 'gudang' => 'operator'][$u['peran']] ?? $u['peran']; }
const KUNJUNGAN = 'SELECT k.*, p.jml, p.akhir FROM kunjungan k LEFT JOIN (SELECT code AS pcode, COUNT(*) AS jml, MAX(waktu) AS akhir FROM panggilan GROUP BY code) p ON p.pcode=k.code';
const KUKI = 'gdpm_sesi';

function kirim(array $d, int $kode = 200): never {
  http_response_code($kode);
  echo json_encode($d + ['t' => (int) round(microtime(true) * 1000)], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
  exit;
}
function tolak(string $pesan, int $kode = 400): never { kirim(['pesan' => $pesan], $kode); }
set_exception_handler(function (Throwable $e) { error_log('GDPM: ' . $e); tolak('Server bermasalah. Periksa config.php, izin tulis folder data, dan log PHP.', 500); });

$cfg = require __DIR__ . '/config.php';
date_default_timezone_set($cfg['timezone']);
require __DIR__ . '/db.php';
$db = buka_db($cfg);
$a = $_GET['a'] ?? '';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$in = [];
if ($post) {
  // Header khusus mencegah situs lain mengirim permintaan atas nama petugas (CSRF)
  if (($_SERVER['HTTP_X_GDPM'] ?? '') !== '1') tolak('Permintaan ditolak.', 403);
  $in = json_decode(file_get_contents('php://input'), true);
  if (!is_array($in)) tolak('Data tidak terbaca.');
}

function q(string $sql, array $p = []): PDOStatement { global $db; $s = $db->prepare($sql); $s->execute($p); return $s; }
function teks(string $k, int $maks): string { global $in; $v = $in[$k] ?? ''; return is_string($v) ? mb_substr(trim($v), 0, $maks) : ''; }
function berubah(): void { q("UPDATE info SET nilai=nilai+1 WHERE nama='rev'"); }
function kuki(string $v, int $habis): void {
  $https = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
  setcookie(KUKI, $v, ['expires' => $habis, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict', 'secure' => $https]);
}
function masuk_sesi(array $u): void {
  $token = bin2hex(random_bytes(32));
  $habis = time() + ($u['peran'] === 'monitor' ? 30 * 86400 : 12 * 3600);
  q('DELETE FROM sesi WHERE habis<?', [time()]);
  q('INSERT INTO sesi (token,akun_id,habis) VALUES (?,?,?)', [hash('sha256', $token), $u['id'], $habis]);
  kuki($token, $habis);
}
function publik(array $u): array { return ['id' => (int) $u['id'], 'username' => $u['username'], 'nama' => $u['nama'], 'peran' => peran($u), 'aktif' => (int) $u['aktif']]; }
function cek_sandi(string $s): string {
  if (mb_strlen($s) < 8) tolak('Kata sandi minimal 8 karakter.');
  if (strlen($s) > 72) tolak('Kata sandi terlalu panjang.');
  return password_hash($s, PASSWORD_DEFAULT);
}
function cek_username(): string {
  $u = strtolower(teks('username', 40));
  if (!preg_match('/^[a-z0-9._-]{3,40}$/', $u)) tolak('NIK harus 3 sampai 40 karakter: huruf, angka, titik, strip, atau garis bawah, tanpa spasi.');
  return $u;
}
function sandi_masuk(string $k = 'sandi'): string { global $in; return is_string($in[$k] ?? null) ? $in[$k] : ''; }
function baris(array $r): array {
  $o = ['code' => $r['code'], 'hari' => $r['hari'], 'nopol' => $r['nopol'], 'tujuan' => $r['tujuan'], 'sopir' => $r['sopir'], 'usaha' => $r['usaha']];
  foreach (LANGKAH as $k => $_) $o[$k] = $r["t_$k"] === null ? null : (int) $r["t_$k"];
  $c = json_decode($r['catatan'], true) ?: [];
  return $o + ['dipanggil' => (int) $r['jml'], 'panggilan' => (int) $r['akhir'], 'by' => (object) ($c['by'] ?? []), 'manual' => (object) ($c['manual'] ?? []), 'koreksi' => array_values($c['koreksi'] ?? [])];
}
function ambil(string $code): ?array { $r = q(KUNJUNGAN . ' WHERE k.code=?', [$code])->fetch(); return $r ?: null; }

// ---- Tanpa login ----
$token = $_COOKIE[KUKI] ?? '';
$aku = is_string($token) && $token !== '' ? (q('SELECT a.*, s.habis AS sesi_habis FROM sesi s JOIN akun a ON a.id=s.akun_id WHERE s.token=? AND s.habis>? AND a.aktif=1', [hash('sha256', $token), time()])->fetch() ?: null) : null;

if ($a === 'saya') kirim(['akun' => $aku ? publik($aku) : null, 'baru' => (int) q('SELECT COUNT(*) FROM akun')->fetchColumn() === 0]);

if ($a === 'mulai' && $post) {
  $nama = teks('nama', 60); if ($nama === '') tolak('Nama belum diisi.');
  $u = cek_username(); $h = cek_sandi(sandi_masuk());
  // Hanya berhasil selama belum ada akun sama sekali; id tetap 1 mencegah dua pemasangan bersamaan
  if ((int) q('SELECT COUNT(*) FROM akun')->fetchColumn() > 0) tolak('Admin sudah dibuat. Silakan masuk.', 403);
  try { q("INSERT INTO akun (id,username,nama,peran,sandi) VALUES (1,?,?,'admin',?)", [$u, $nama, $h]); }
  catch (PDOException $e) { tolak('Admin sudah dibuat. Silakan masuk.', 403); }
  $b = q('SELECT * FROM akun WHERE id=1')->fetch(); masuk_sesi($b); kirim(['akun' => publik($b)]);
}

if ($a === 'masuk' && $post) {
  $u = strtolower(teks('username', 40)); $kunci = hash('sha256', $u . '|' . ($_SERVER['REMOTE_ADDR'] ?? ''));
  $g = q('SELECT * FROM gagal WHERE kunci=?', [$kunci])->fetch();
  if ($g && $g['waktu'] < time() - 300) { q('DELETE FROM gagal WHERE kunci=?', [$kunci]); $g = false; }
  if ($g && $g['jumlah'] >= 5) tolak('Terlalu banyak percobaan. Coba lagi 5 menit lagi.', 429);
  $b = q('SELECT * FROM akun WHERE username=? AND aktif=1', [$u])->fetch();
  $ok = password_verify(sandi_masuk(), $b ? $b['sandi'] : password_hash('kosong', PASSWORD_DEFAULT));
  if (!$b || !$ok) {
    if ($g) q('UPDATE gagal SET jumlah=jumlah+1, waktu=? WHERE kunci=?', [time(), $kunci]);
    else try { q('INSERT INTO gagal (kunci,jumlah,waktu) VALUES (?,1,?)', [$kunci, time()]); } catch (PDOException $e) {}
    tolak('NIK atau kata sandi salah.', 403);
  }
  q('DELETE FROM gagal WHERE kunci=?', [$kunci]); masuk_sesi($b); kirim(['akun' => publik($b)]);
}

if (!$aku) tolak('Silakan masuk lagi.', 401);
$peran = peran($aku); $bos = $peran === 'admin';
function wajib(bool $ok): void { if (!$ok) tolak('Akun Anda tidak punya akses untuk ini.', 403); }

// ---- Kunjungan ----
if (!$post) {
  if ($a === 'kunjungan') {
    $dari = (string) ($_GET['dari'] ?? ''); $sampai = (string) ($_GET['sampai'] ?? '');
    if (!preg_match('/^\d{4}-\d\d-\d\d$/', $dari) || !preg_match('/^\d{4}-\d\d-\d\d$/', $sampai)) tolak('Tanggal tidak valid.');
    // Layar TV yang terus terbuka tidak ikut keluar setelah 12 jam
    if ($bos && !empty($_GET['tv']) && $aku['sesi_habis'] - time() < 6 * 3600) {
      $habis = time() + 12 * 3600;
      q('UPDATE sesi SET habis=? WHERE token=?', [$habis, hash('sha256', $token)]); kuki($token, $habis);
    }
    $rev = (int) q("SELECT nilai FROM info WHERE nama='rev'")->fetchColumn();
    if (!empty($_GET['tv'])) {
      // Tanda bahwa Layar TV sedang terbuka, dan apakah suaranya aktif
      q("UPDATE info SET nilai=? WHERE nama='tv' AND nilai<?", [time(), time() - 5]);
      if ($_GET['tv'] === '2') q("UPDATE info SET nilai=? WHERE nama='tvsuara' AND nilai<?", [time(), time() - 5]);
    }
    $pg = array_map(fn($p) => ['id' => (int) $p['id'], 'code' => $p['code'], 'nopol' => $p['nopol'], 'sopir' => $p['sopir'], 'usaha' => $p['usaha'], 'menuju' => $p['menuju'], 'waktu' => (int) $p['waktu']],
      q('SELECT p.*, k.nopol, k.sopir, k.usaha FROM panggilan p JOIN kunjungan k ON k.code=p.code WHERE p.id>? AND p.waktu>? ORDER BY p.id', [(int) ($_GET['pid'] ?? 0), (time() - 60) * 1000])->fetchAll());
    if ((int) ($_GET['rev'] ?? 0) === $rev) kirim(['sama' => true, 'rev' => $rev, 'panggil' => $pg]);
    kirim(['rev' => $rev, 'panggil' => $pg, 'data' => array_map('baris', q(KUNJUNGAN . ' WHERE k.hari BETWEEN ? AND ? ORDER BY k.t_in', [$dari, $sampai])->fetchAll())]);
  }
  if ($a === 'satu') { $r = ambil((string) ($_GET['code'] ?? '')); kirim(['data' => $r ? baris($r) : null]); }
  if ($a === 'akun') { wajib($bos); kirim(['data' => array_map('publik', q('SELECT * FROM akun ORDER BY aktif DESC, nama')->fetchAll())]); }
  tolak('Tidak ditemukan.', 404);
}

$kini = (int) round(microtime(true) * 1000);
$nopol = function (): string {
  $c = preg_replace('/[^A-Z0-9]/', '', strtoupper(teks('nopol', 20)));
  if (strlen($c) < 3 || strlen($c) > 11) tolak('Nomor polisi tidak valid.');
  return preg_match('/^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/', $c, $m) ? trim("$m[1] $m[2] $m[3]") : $c;
};
$tujuan = function (): string { $t = teks('tujuan', 10); if (!in_array($t, ['Bongkar', 'Muat'], true)) tolak('Pilih tujuan Bongkar atau Muat.'); return $t; };
$wajib = function (string $k, string $nama): string { $t = teks($k, 60); if ($t === '') tolak("$nama wajib diisi."); return $t; };

switch ($a) {
  case 'daftar':
    wajib($bos || $peran === 'security');
    $v = [$nopol(), $tujuan(), $wajib('sopir', 'Nama sopir'), $wajib('usaha', 'Ekspedisi')];
    $ab = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    for ($i = 0; ; $i++) {
      $code = date('ymd'); for ($j = 0; $j < 4; $j++) $code .= $ab[random_int(0, 31)];
      if (!ambil($code)) break;
      if ($i > 50) tolak('Kode barcode habis untuk hari ini.', 500);
    }
    q('INSERT INTO kunjungan (code,hari,nopol,tujuan,aktivitas,sopir,usaha,t_in,catatan) VALUES (?,?,?,?,\'\',?,?,?,?)',
      [$code, date('Y-m-d'), ...$v, $kini, json_encode(['by' => ['in' => $aku['nama']]])]);
    berubah(); kirim(['data' => baris(ambil($code))]);

  case 'langkah':
  case 'batal':
    $k = teks('langkah', 10); $r = ambil(teks('code', 10));
    if (!$r) tolak('Kode tidak ditemukan.', 404);
    if (!isset(LANGKAH[$k]) || $k === 'in') tolak('Langkah tidak valid.');
    wajib(in_array(LANGKAH[$k], POS[$peran] ?? [], true));
    $u = array_keys(LANGKAH); $i = array_search($k, $u, true); $c = json_decode($r['catatan'], true) ?: [];
    if ($a === 'langkah') {
      $c['by'][$k] = $aku['nama']; $c['manual'][$k] = !empty($in['manual']);
      // Syarat di WHERE menjaga urutan walau dua perangkat scan bersamaan
      $n = q("UPDATE kunjungan SET t_$k=?, catatan=? WHERE code=? AND t_$k IS NULL AND t_{$u[$i - 1]} IS NOT NULL", [$kini, json_encode($c), $r['code']])->rowCount();
      if (!$n) tolak('Langkah ini sudah dicatat atau belum waktunya. Scan ulang.', 409);
    } else {
      unset($c['by'][$k], $c['manual'][$k]);
      $lanjut = isset($u[$i + 1]) ? "AND t_{$u[$i + 1]} IS NULL" : '';
      $n = q("UPDATE kunjungan SET t_$k=NULL, catatan=? WHERE code=? AND t_$k IS NOT NULL $lanjut", [json_encode($c), $r['code']])->rowCount();
      if (!$n) tolak('Tidak bisa dibatalkan karena langkah berikutnya sudah tercatat.', 409);
    }
    berubah(); kirim(['data' => baris(ambil($r['code']))]);

  case 'ubah':
    wajib($bos || $peran === 'security');
    $r = ambil(teks('code', 10)); if (!$r) tolak('Kode tidak ditemukan.', 404);
    q('UPDATE kunjungan SET nopol=?,tujuan=?,sopir=?,usaha=? WHERE code=?', [$nopol(), $tujuan(), $wajib('sopir', 'Nama sopir'), $wajib('usaha', 'Ekspedisi'), $r['code']]);
    berubah(); kirim(['data' => baris(ambil($r['code']))]);

  // Koreksi waktu oleh admin. Nilai lama, nilai baru, alasan, dan nama admin disimpan di catatan.
  case 'waktu':
    wajib($bos);
    $r = ambil(teks('code', 10)); if (!$r) tolak('Kode tidak ditemukan.', 404);
    $alasan = teks('alasan', 200); if (mb_strlen($alasan) < 5) tolak('Alasan wajib diisi, minimal 5 karakter.');
    $baru = is_array($in['waktu'] ?? null) ? $in['waktu'] : [];
    $c = json_decode($r['catatan'], true) ?: []; $t = $ubah = [];
    foreach (NAMA_LANGKAH as $k => $nama) {
      $t[$k] = $r["t_$k"] === null ? null : (int) $r["t_$k"];
      if (!array_key_exists($k, $baru)) continue;
      if ($t[$k] === null) tolak("$nama belum dicatat, jadi waktunya belum bisa diubah.", 409);
      if (!is_int($baru[$k])) tolak("Waktu $nama tidak valid.");
      if ($baru[$k] === $t[$k]) continue;
      if ($baru[$k] > $kini) tolak("$nama tidak boleh melewati waktu sekarang.");
      if (abs($baru[$k] - $t[$k]) > 30 * 86400000) tolak("$nama berubah lebih dari 30 hari. Periksa tanggalnya.");
      $ubah[$k] = $t[$k]; $t[$k] = $baru[$k];
    }
    if (!$ubah) tolak('Belum ada waktu yang diubah.');
    // Urutan dibandingkan per detik karena isian waktu tidak memuat milidetik
    $lalu = null;
    foreach ($t as $k => $v) {
      if ($v === null) continue;
      if ($lalu !== null && intdiv($v, 1000) < intdiv($t[$lalu], 1000)) tolak(NAMA_LANGKAH[$k] . ' tidak boleh lebih awal dari ' . NAMA_LANGKAH[$lalu] . '.');
      $lalu = $k;
    }
    if (count($c['koreksi'] ?? []) + count($ubah) > 60) tolak('Riwayat koreksi truk ini sudah penuh.', 409);
    foreach ($ubah as $k => $lama) $c['koreksi'][] = ['k' => $k, 'lama' => $lama, 'baru' => $t[$k], 'alasan' => $alasan, 'oleh' => $aku['nama'], 'waktu' => $kini];
    $set = implode(',', array_map(fn($k) => "t_$k=?", array_keys($ubah)));
    // Syarat catatan mencegah menimpa langkah atau koreksi lain yang baru saja masuk
    $n = q("UPDATE kunjungan SET $set, hari=?, catatan=? WHERE code=? AND catatan=?",
      [...array_map(fn($k) => $t[$k], array_keys($ubah)), isset($ubah['in']) ? date('Y-m-d', intdiv($t['in'], 1000)) : $r['hari'], json_encode($c), $r['code'], $r['catatan']])->rowCount();
    if (!$n) tolak('Data truk ini baru saja berubah. Tutup lalu buka lagi sebelum mengedit.', 409);
    berubah(); kirim(['data' => baris(ambil($r['code']))]);

  case 'panggil':
    wajib($bos);
    $r = ambil(teks('code', 10)); if (!$r) tolak('Kode tidak ditemukan.', 404);
    if ($r['t_out'] !== null) tolak('Truk ini sudah keluar gudang.', 409);
    q('INSERT INTO panggilan (code,menuju,waktu,oleh) VALUES (?,?,?,?)', [$r['code'], $wajib('menuju', 'Tujuan panggilan'), $kini, $aku['nama']]);
    berubah();
    $hidup = fn(string $n): bool => (int) q('SELECT nilai FROM info WHERE nama=?', [$n])->fetchColumn() > time() - 20;
    kirim(['data' => baris(ambil($r['code'])), 'tv' => $hidup('tv'), 'suara' => $hidup('tvsuara')]);

  case 'hapus':
    wajib($bos); q('DELETE FROM panggilan WHERE code=?', [teks('code', 10)]); q('DELETE FROM kunjungan WHERE code=?', [teks('code', 10)]); berubah(); kirim(['ok' => true]);

  // ---- Akun ----
  case 'keluar':
    q('DELETE FROM sesi WHERE token=?', [hash('sha256', $token)]); kuki('', 1); kirim(['ok' => true]);

  case 'sandi':
    if (!password_verify(sandi_masuk('lama'), $aku['sandi'])) tolak('Kata sandi lama salah.', 403);
    q('UPDATE akun SET sandi=? WHERE id=?', [cek_sandi(sandi_masuk()), $aku['id']]);
    q('DELETE FROM sesi WHERE akun_id=? AND token<>?', [$aku['id'], hash('sha256', $token)]); kirim(['ok' => true]);

  case 'akun_simpan':
    wajib($bos);
    $id = (int) ($in['id'] ?? 0); $nama = teks('nama', 60); $p = teks('peran', 20); $s = sandi_masuk(); $aktif = empty($in['aktif']) ? 0 : 1; $u = cek_username();
    if ($nama === '') tolak('Nama belum diisi.');
    if (!in_array($p, PERAN, true)) tolak('Peran tidak valid.');
    if ($id === (int) $aku['id'] && ($p !== 'admin' || !$aktif)) tolak('Anda tidak bisa mencabut akses admin akun sendiri.');
    if (q('SELECT id FROM akun WHERE username=? AND id<>?', [$u, $id])->fetch()) tolak('NIK sudah dipakai.', 409);
    if ($id) {
      q('UPDATE akun SET username=?,nama=?,peran=?,aktif=? WHERE id=?', [$u, $nama, $p, $aktif, $id]);
      if ($s !== '') q('UPDATE akun SET sandi=? WHERE id=?', [cek_sandi($s), $id]);
      if ($id !== (int) $aku['id'] && ($s !== '' || !$aktif)) q('DELETE FROM sesi WHERE akun_id=?', [$id]);
    } else q('INSERT INTO akun (username,nama,peran,sandi,aktif) VALUES (?,?,?,?,?)', [$u, $nama, $p, cek_sandi($s), $aktif]);
    kirim(['ok' => true]);
}
tolak('Tidak ditemukan.', 404);
