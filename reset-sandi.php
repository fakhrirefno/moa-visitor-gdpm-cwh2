<?php
// Darurat bila administrator lupa kata sandi. Jalankan di server: php reset-sandi.php username
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/db.php';
$db = buka_db(require __DIR__ . '/config.php');
$s = $db->prepare('SELECT id FROM akun WHERE username=?'); $s->execute([strtolower($argv[1] ?? '')]); $id = $s->fetchColumn();
if (!$id) exit("Username tidak ditemukan. Contoh: php reset-sandi.php budi\n");
$baru = bin2hex(random_bytes(6));
$db->prepare('UPDATE akun SET sandi=?, aktif=1 WHERE id=?')->execute([password_hash($baru, PASSWORD_DEFAULT), $id]);
$db->prepare('DELETE FROM sesi WHERE akun_id=?')->execute([$id]);
echo "Kata sandi sementara: $baru\nMasuk lalu segera ganti kata sandinya.\n";
