'use strict';
// Semua data lewat api.php. Waktu memakai jam server (srv), bukan jam perangkat.
let skew=0,me=null;
const srv=()=>Date.now()+skew;
async function api(a,body,params){
  let r,j;
  try{
    r=await fetch('api.php?'+new URLSearchParams({a,...params}),body?{method:'POST',headers:{'Content-Type':'application/json','X-GDPM':'1'},body:JSON.stringify(body)}:{cache:'no-store'});
    j=await r.json();
  }catch{throw{pesan:'Server tidak bisa dihubungi. Periksa jaringan lalu coba lagi.'}}
  if(j.t)skew=j.t-Date.now();
  if(r.status===401&&me)keluarLayar('Sesi berakhir. Silakan masuk lagi.');
  if(!r.ok)throw j;
  return j;
}
const localDl={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data]));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}};

const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// Urutan langkah: k = nama field waktu, p = pos yang mencatat
const STEPS=[{k:'in',p:'security',s:'Masuk',l:()=>'Masuk security'},{k:'ain',p:'admin',s:'Admin in',l:()=>'Serah surat jalan'},{k:'start',p:'operator',s:'Start',l:t=>'Start '+t.toLowerCase()},{k:'finish',p:'operator',s:'Finish',l:t=>'Finish '+t.toLowerCase()},{k:'aout',p:'admin',s:'Admin out',l:()=>'Ambil surat jalan'},{k:'out',p:'security',s:'Keluar',l:()=>'Keluar security'}];
const SEGS=[['Tunggu serah surat jalan','in','ain'],['Tunggu mulai','ain','start'],['Proses bongkar/muat','start','finish'],['Tunggu ambil surat jalan','finish','aout'],['Menuju pintu keluar','aout','out']];
const POS={security:['Scan truk keluar','Scan label saat truk meninggalkan gudang.','Siap keluar'],admin:['Scan surat jalan','Scan saat sopir menyerahkan surat jalan, lalu scan lagi saat sopir mengambilnya.','Menunggu di admin'],operator:['Scan bongkar atau muat','Scan pertama mencatat start, scan kedua mencatat finish.','Menunggu operator']};
const POSN={security:'Security',admin:'Admin gudang',operator:'Operator'};
const LIVE=7,CODE=/^\d{6}[2-9A-HJ-NP-Z]{4}$/,AB='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const p2=n=>String(n).padStart(2,'0');
const day=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),ago=n=>{const d=new Date(srv());d.setHours(12);d.setDate(d.getDate()-n);return day(d)};
const hm=t=>{const d=new Date(t);return p2(d.getHours())+':'+p2(d.getMinutes())};
const hms=t=>hm(t)+':'+p2(new Date(t).getSeconds());
const tgl=t=>{const d=new Date(t);return p2(d.getDate())+'/'+p2(d.getMonth()+1)+'/'+d.getFullYear()};
const dur=ms=>{const m=Math.max(0,Math.round(ms/6e4));return m<60?m+' mnt':Math.floor(m/60)+' jam '+m%60+' mnt'};
const next=r=>STEPS.find(s=>!r[s.k]),dayOf=c=>'20'+c.slice(0,2)+'-'+c.slice(2,4)+'-'+c.slice(4,6);
const fmtPlate=s=>{const c=s.toUpperCase().replace(/[^A-Z0-9]/g,''),m=c.match(/^([A-Z]{1,2})(\d{1,4})([A-Z]{0,3})$/);return m?m.slice(1).filter(Boolean).join(' '):c};
let dl=localDl,rev=0,pid=0,kunciHari='',menarik=false,view='security',last=null,busy=false,open=null,delArm=false,ctx=null,camera=null;
const days=new Map(),subs=new Map(),old=new Map();
const TAB={admin:['security','admin','operator','monitor','tv','laporan','akun'],security:['security'],operator:['operator'],monitor:['tv','monitor']};
const PERAN={admin:'Admin',security:'Security',operator:'Operator',monitor:'Layar TV'};
const boss=()=>me?.peran==='admin',satu=async c=>(await api('satu',null,{code:c})).data;
const all=()=>[...days.values()].flat(),inside=()=>all().filter(r=>!r.out).sort((a,b)=>a.in-b.in);
const find=c=>all().find(r=>r.code===c)||[...old.values()].flat().find(r=>r.code===c);
const errText=e=>esc(e?.pesan||'Terjadi kesalahan. Muat ulang halaman.');
const say=(id,html,bad)=>{$(id).innerHTML=html?`<div class="msg${bad?' bad':''}">${html}</div>`:''};
const beep=ok=>{try{ctx=ctx||new AudioContext();const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=ok?1040:220;g.gain.value=.12;o.connect(g).connect(ctx.destination);o.start();o.stop(ctx.currentTime+(ok?.12:.4))}catch{}};
const local=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||'';localStorage.setItem(k,v)}catch{return''}};
const lib=(()=>{const c={};return u=>c[u]=c[u]||new Promise((r,j)=>{const s=document.createElement('script');s.src=u;s.onload=r;s.onerror=()=>{delete c[u];j()};document.head.append(s)})})();

// Data 7 hari terakhir, dicek ke server tiap 5 detik
async function tarik(){
  if(!me)return;if(menarik)return true;menarik=true;
  try{
    const want=Array.from({length:LIVE},(_,i)=>ago(i)),k=want[0];if(k!==kunciHari)rev=0;
    const j=await api('kunjungan',null,{dari:want.at(-1),sampai:k,rev,pid,...(view==='tv'?{tv:ctx?.state==='running'?2:1}:{})});
    $('sync').textContent='Data tersambung';$('sync').classList.remove('putus');
    for(const p of j.panggil){pid=Math.max(pid,p.id);if(view==='tv')antre.push(p)}
    if(antre.length)putar();
    if(!j.sama){rev=j.rev;kunciHari=k;days.clear();old.clear();want.forEach(d=>days.set(d,[]));j.data.forEach(r=>days.get(r.hari)?.push(r));draw()}
    return true;
  }catch(e){$('sync').textContent='Data terputus, mencoba lagi…';$('sync').classList.add('putus')}finally{menarik=false}
}

// Label
const tiket=(r,isi)=>`<div class="kpl"><span>Central Warehouse 2</span><em>${esc(r.tujuan)}</em></div><b class="${r.nopol?'':'contoh'}">${esc(r.nopol||'B 1234 XYZ')}</b><dl><div><dt>Nama sopir</dt><dd>${esc(r.sopir||'Belum diisi')}</dd></div><div><dt>Ekspedisi</dt><dd>${esc(r.usaha||'Belum diisi')}</dd></div></dl><div class="sobek"></div>${isi}`;
// Pratinjau mengikuti isian. Label yang sudah jadi tetap tampil sampai petugas menekan Daftarkan truk berikutnya
function pratinjau(){
  if(last)return;
  $('tick').innerHTML=tiket({nopol:fmtPlate($('nopol').value),tujuan:document.querySelector('[name=tujuan]:checked')?.value,sopir:$('sopir').value.trim(),usaha:$('usaha').value.trim()},'<div class="nanti"><strong>Label barcode</strong><span>Muncul di sini setelah truk didaftarkan.</span></div>');
}
function kosongkan(){last=null;$('blabel').hidden=$('bcetak').hidden=$('blanjut').hidden=true;pratinjau()}
function showTicket(r){
  last=r;const t=$('tick');
  t.innerHTML=tiket(r,`<svg id="bc"></svg><small>Masuk ${tgl(r.in)} pukul ${hm(r.in)}</small>`);
  try{JsBarcode('#bc',r.code,{format:'CODE128',width:2,height:80,fontSize:18,margin:12})}catch{$('bc').outerHTML='<span>'+esc(r.code)+'</span>'}
  $('blabel').hidden=$('bcetak').hidden=$('blanjut').hidden=false;
}
function cetak(r){
  $('cetak').innerHTML=`<i>GDPM VISITOR CENTRAL WAREHOUSE 2</i><b>${esc(r.nopol)}</b><strong>${esc(r.tujuan.toUpperCase())}</strong><svg id="cbc"></svg><small>Masuk ${tgl(r.in)} ${hm(r.in)}<br>Simpan label ini sampai keluar gudang.</small>`;
  JsBarcode('#cbc',r.code,{format:'CODE128',width:2,height:80,fontSize:18,margin:0,marginLeft:20,marginRight:20});window.print();
}
async function label(r,msg){
  try{
    await lib('lib/jspdf.umd.min.js');
    const w=80,d=new jspdf.jsPDF({unit:'mm',format:[80,80]}),c=(t,y,s,b)=>{d.setFont('helvetica',b?'bold':'normal');d.setFontSize(s);d.text(String(t),w/2,y,{align:'center',maxWidth:72})};
    c('GDPM VISITOR CENTRAL WAREHOUSE 2',8,9,1);c(r.nopol,20,28,1);c(r.tujuan.toUpperCase(),28,15,1);
    const o={};JsBarcode(o,r.code,{format:'CODE128'});const bits=o.encodings.map(e=>e.data).join(''),u=64/bits.length;
    d.setFillColor(0);for(const m of bits.matchAll(/1+/g))d.rect(8+m.index*u,33,m[0].length*u,22,'F');
    c(r.code,61,12,1);c('Masuk '+tgl(r.in)+' '+hm(r.in),67,9);c('Simpan label ini sampai keluar gudang.',73,8);
    await dl.save({filename:'Label_'+r.nopol.replace(/ /g,'')+'_'+r.code+'.pdf',data:d.output('blob')});
  }catch(e){if(e?.code!=='declined')say(msg,'Label belum bisa diunduh. Coba lagi, atau buka halaman ini di browser komputer.',1)}
}

// Pendaftaran
async function register(force){
  if(busy)return;const nopol=fmtPlate($('nopol').value),tujuan=document.querySelector('[name=tujuan]:checked')?.value;
  if(nopol.length<3)return say('regmsg','Nomor polisi belum lengkap.',1);
  if(!tujuan)return say('regmsg','Pilih tujuan Bongkar atau Muat.',1);
  for(const [i,l] of [['sopir','Nama sopir'],['usaha','Ekspedisi']])if(!$(i).value.trim()){$(i).focus();return say('regmsg',l+' wajib diisi.',1)}
  const dup=inside().find(r=>r.nopol===nopol);
  if(dup&&!force){beep(0);say('regmsg',`${esc(nopol)} masih tercatat di dalam gudang sejak ${tgl(dup.in)} ${hm(dup.in)}.<div class="row"><button id="bdup">Tetap daftarkan</button><button data-open="${esc(dup.code)}">Lihat data lama</button></div>`,1);$('bdup').onclick=()=>register(true);return}
  busy=true;$('breg').disabled=true;
  try{
    const r=(await api('daftar',{nopol,tujuan,sopir:$('sopir').value,usaha:$('usaha').value})).data,now=r.in;tarik();
    beep(1);showTicket(r);say('regmsg',`${esc(nopol)} tercatat masuk pukul ${hms(now)}. Cetak label lalu berikan ke sopir.`);$('freg').reset();$('bcetak').focus({preventScroll:true});lihat('tick');
  }catch(e){beep(0);say('regmsg',errText(e),1)}
  busy=false;$('breg').disabled=false;
}
$('freg').onsubmit=e=>{e.preventDefault();const v=$('nopol').value.trim().toUpperCase();if(CODE.test(v)){$('nopol').value='';pratinjau();return scan(v)}register()};
$('freg').oninput=pratinjau;$('blanjut').onclick=()=>{kosongkan();say('regmsg','');$('nopol').focus()};kosongkan();
$('blabel').onclick=()=>last&&label(last,'regmsg');$('bcetak').onclick=()=>last&&cetak(last);

// HP: pilih Truk masuk atau Truk keluar di pos security
const hp=matchMedia('(max-width:700px)'),sentuh=matchMedia('(pointer:coarse)');
const pilihSub=s=>{document.body.dataset.sub=s;for(const b of document.querySelectorAll('[data-sub]'))if(b!==document.body)b.setAttribute('aria-pressed',b.dataset.sub===s)};
$('sub').onclick=e=>{const b=e.target.closest('button');if(b)pilihSub(b.dataset.sub)};pilihSub('masuk');
const lihat=id=>{if(hp.matches)$(id).scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})};
// Kamera langsung hanya diizinkan browser lewat https atau localhost
if(!navigator.mediaDevices?.getUserMedia)$('bcam').hidden=true;

// Pencatatan waktu lewat scan
async function scan(raw,o={}){
  const code=raw.trim().toUpperCase(),post=o.post||view,box=o.box||'scanmsg',bad=h=>{beep(0);say(box,h,1)};
  if(busy)return;
  if(!CODE.test(code))return bad(`Kode “${esc(code)}” bukan barcode GDPM Visitor. Scan ulang label.`);
  busy=true;
  try{
    const r=await satu(code);
    if(!r)return bad(`Kode ${esc(code)} tidak ditemukan. Periksa label atau daftarkan truk di security.`);
    const n=next(r);
    if(!n)return bad(`${esc(r.nopol)} sudah keluar pada ${tgl(r.out)} ${hm(r.out)}.`);
    if(n.p!==post)return bad(`${esc(r.nopol)} belum bisa dicatat di sini. Langkah berikutnya: <b>${esc(n.l(r.tujuan))}</b> di ${POSN[n.p]}.`);
    const prev=STEPS[STEPS.indexOf(n)-1],wkt=srv();
    // Cegah scan ganda: start dan finish dicatat pos yang sama
    if(prev.p===post&&wkt-r[prev.k]<6e4&&!o.force){bad(`${esc(prev.l(r.tujuan))} ${esc(r.nopol)} baru saja dicatat pukul ${hms(r[prev.k])}. Scan ini belum disimpan.<div class="row"><button id="bforce">Catat ${esc(n.l(r.tujuan))} sekarang</button></div>`);$('bforce').onclick=()=>scan(code,{...o,force:1});return}
    const now=(await api('langkah',{code,langkah:n.k,manual:!!o.manual})).data[n.k];tarik();
    beep(1);
    $(box).innerHTML=`<div class="ok"><span class="plate">${esc(r.nopol)}</span><span class="t">${hms(now)}</span><b>${esc(n.l(r.tujuan))}</b> tercatat${n.k==='out'?`. Total di gudang ${dur(now-r.in)}`:''}.<div class="row" style="margin-top:14px"><button id="bundo">Batalkan catatan ini</button></div></div>`;
    $('bundo').onclick=async()=>{try{await api('batal',{code,langkah:n.k});tarik();say(box,`${esc(n.l(r.tujuan))} ${esc(r.nopol)} dibatalkan.`)}catch(e){say(box,errText(e),1)}};
    return true;
  }catch(e){bad(errText(e))}finally{busy=false;if(box==='scanmsg')lihat('scanmsg')}
}
$('fscan').onsubmit=e=>{e.preventDefault();const v=$('kode').value;$('kode').value='';scan(v);if(sentuh.matches)$('kode').blur();else $('kode').focus()};
// Scanner USB mengetik seperti keyboard: arahkan ke kolom kode bila tidak ada kolom aktif
addEventListener('keydown',e=>{if(!$('pos').hidden&&!document.querySelector('dialog[open]')&&e.key.length===1&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key!==' '&&!/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName))$('kode').focus()});

// Kamera
const camLib=()=>lib('lib/html5-qrcode.min.js'),mkCam=()=>new Html5Qrcode('cam',{formatsToSupport:[Html5QrcodeSupportedFormats.CODE_128],experimentalFeatures:{useBarCodeDetectorIfSupported:true},verbose:false});
async function stopCam(){const c=camera;camera=null;$('bcam').textContent='Scan dengan kamera';if(c)try{await c.stop();c.clear()}catch{}}
$('bcam').onclick=async()=>{
  if(camera)return stopCam();
  try{await camLib();const c=mkCam();await c.start({facingMode:'environment'},{fps:12,qrbox:(w,h)=>({width:Math.round(w*.9),height:Math.round(Math.max(60,h*.45))})},t=>{if(camera){stopCam();scan(t)}},()=>{});camera=c;$('bcam').textContent='Tutup kamera'}
  catch{camera=null;$('cam').innerHTML='';say('scanmsg','Kamera tidak tersedia atau belum diizinkan di sini. Pakai Foto barcode, scanner USB, atau ketik kodenya.',1)}
};
$('foto').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;await stopCam();
  try{await camLib();const c=mkCam(),t=await c.scanFile(f,false);c.clear();scan(t)}catch{$('cam').innerHTML='';beep(0);say('scanmsg','Barcode tidak terbaca. Foto lebih dekat, lurus, dan terang, atau ketik kodenya.',1)}};

// Tampilan
const plateBtn=r=>`<button class="lk" data-open="${esc(r.code)}">${esc(r.nopol)}</button>`;
function drawQueue(){
  const q=inside().filter(r=>next(r)?.p===view);
  $('qt').textContent=POS[view][2]+' ('+q.length+')';
  $('queue').innerHTML=q.map(r=>{const n=next(r),pv=STEPS[STEPS.indexOf(n)-1];return`<li><span class="plate">${esc(r.nopol)}</span><span><b>${esc(n.l(r.tujuan))}</b><small>Menunggu ${dur(srv()-r[pv.k])}</small>${r.dipanggil?`<small class="pgi">Dipanggil ${r.dipanggil} kali, terakhir ${hm(r.panggilan)}</small>`:''}</span><span class="act">${boss()?`<button class="go" data-panggil="${esc(r.code)}">Panggil</button>${view==='admin'?`<button data-waktu="${esc(r.code)}">Edit waktu</button>`:''}`:''}<button data-open="${esc(r.code)}">Detail</button></span></li>`}).join('')||'<li class="soft">Tidak ada truk yang menunggu di pos ini.</li>';
}
function drawMon(){
  const L=inside(),t=ago(0),o=all().filter(r=>r.out&&day(new Date(r.out))===t),pr=L.filter(r=>r.start&&!r.finish).length;
  $('kpi').innerHTML=[['Di dalam gudang',L.length],['Sedang bongkar/muat',pr,1],['Menunggu mulai',L.filter(r=>!r.start).length],['Keluar hari ini',o.length]].map(k=>`<div class="${k[2]?'h':''}"><b>${k[1]}</b>${k[0]}</div>`).join('');
  $('trks').innerHTML=L.map(r=>{const n=next(r);return`<div class="trk"><div><span class="plate">${esc(r.nopol)}</span><small>${esc([r.tujuan,r.usaha,r.sopir].filter(Boolean).join(', '))}</small>${r.dipanggil?`<small class="pgi">Dipanggil ${r.dipanggil} kali, terakhir ${hm(r.panggilan)}</small>`:''}</div><div class="st">${STEPS.map(s=>`<div class="${r[s.k]?'d':s===n?'n':''}"><i></i>${s.s}<b>${r[s.k]?hm(r[s.k]):s===n?'Berikutnya':''}</b></div>`).join('').replace(/Berikutnya/,'…')}</div><div><span class="big">${dur(srv()-r.in)}</span>${boss()?`<button class="go" data-panggil="${esc(r.code)}">Panggil</button>`:''}<button class="lk" data-open="${esc(r.code)}">Lihat detail</button></div></div>`}).join('')||'<p class="soft">Belum ada truk di dalam gudang. Truk muncul di sini setelah didaftarkan di <a href="#security" style="color:inherit">Security</a>.</p>';
}
let rows=[],job=0;
async function drawLap(){
  const a=$('d1').value,b=$('d2').value,my=++job;if(!a||!b)return;
  if(a>b){$('lmsg').textContent='Tanggal awal harus sebelum tanggal akhir.';return}
  const list=[];for(let d=new Date(a+'T12:00'),i=0;day(d)<=b&&i<93;i++,d.setDate(d.getDate()+1))list.push(day(d));
  const cut=list.at(-1)<b;
  const need=list.filter(d=>!days.has(d)&&!old.has(d));let fail=0;
  if(need.length)$('lmsg').textContent='Mengambil data…';
  if(need.length)try{const j=await api('kunjungan',null,{dari:need[0],sampai:need.at(-1)});if(my!==job)return;need.forEach(d=>old.set(d,[]));j.data.forEach(r=>old.get(r.hari)?.push(r))}catch{fail=1}
  const q=$('fcari').value.trim().toUpperCase(),q2=q.replace(/[^A-Z0-9]/g,''),T=$('ftuj').value;
  rows=list.flatMap(d=>days.get(d)||old.get(d)||[]).filter(r=>(!T||r.tujuan===T)&&(!q||(q2&&r.nopol.replace(/ /g,'').includes(q2))||(r.sopir+' '+r.usaha).toUpperCase().includes(q))).sort((x,y)=>y.in-x.in);
  $('lmsg').textContent=[fail&&'Sebagian data gagal diambil; ubah tanggal untuk mencoba lagi.',cut&&'Laporan dibatasi 93 hari sekaligus.',rows.length>300&&'Tabel menampilkan 300 terbaru; CSV berisi semuanya.',rows.some(r=>r.koreksi?.length)&&'Tanda * berarti waktunya diedit admin; alasannya ada di Detail.',!rows.length&&'Tidak ada kunjungan pada rentang ini.'].filter(Boolean).join(' ');
  $('ltitle').textContent=rows.length+' kunjungan';$('bcsv').hidden=!dl||!rows.length;
  const av=SEGS.map(([l,x,y])=>{const v=rows.filter(r=>r[x]&&r[y]).map(r=>r[y]-r[x]);return[l,v.length?v.reduce((p,c)=>p+c,0)/v.length:null]}),mx=Math.max(1,...av.map(x=>x[1]||0));
  $('seg').innerHTML=av.map(([l,v])=>`<span>${l}</span><div class="${v&&v===mx?'m':''}"><i style="width:${v?v/mx*70:0}%"></i><b>${v===null?'Belum ada data':dur(v)}</b></div>`).join('');
  $('lh').innerHTML='<tr>'+['Nomor polisi','Tujuan','Tanggal','Masuk','Admin in','Start','Finish','Admin out','Keluar','Total'].map(h=>`<th>${h}</th>`).join('')+'</tr>';
  $('lb').innerHTML=rows.slice(0,300).map(r=>'<tr>'+[['Nomor polisi',plateBtn(r)],['Tujuan',esc(r.tujuan)],['Tanggal',tgl(r.in)],...STEPS.map(s=>[s.s,r[s.k]?hm(r[s.k])+(dikoreksi(r,s.k)?'<span class="kor" title="Waktu diedit admin">*</span>':''):'–']),['Total',r.out?dur(r.out-r.in):'Di dalam']].map(([l,v])=>`<td data-l="${l}">${v}</td>`).join('')+'</tr>').join('');
}
$('ff').onsubmit=e=>e.preventDefault();$('ff').oninput=drawLap;
$('bcsv').onclick=async()=>{
  const c=v=>{v=String(v??'');if(/^[=+\-@]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'},dt=t=>t?day(new Date(t))+' '+hms(t):'',mn=(r,x,y)=>r[x]&&r[y]?Math.round((r[y]-r[x])/6e4):'';
  const out=[['Kode','Nomor polisi','Tujuan','Sopir','Ekspedisi',...STEPS.map(s=>s.l('bongkar/muat')),...SEGS.map(s=>s[0]+' (menit)'),'Total (menit)','Edit waktu'],...rows.map(r=>[r.code,r.nopol,r.tujuan,r.sopir,r.usaha,...STEPS.map(s=>dt(r[s.k])),...SEGS.map(s=>mn(r,s[1],s[2])),mn(r,'in','out'),(r.koreksi||[]).map(x=>`${namaL(x.k,r.tujuan)}: ${dt(x.lama)} menjadi ${dt(x.baru)}, alasan: ${x.alasan} (${x.oleh}, ${dt(x.waktu)})`).join(' | ')])].map(l=>l.map(c).join(';')).join('\r\n');
  try{await dl.save({filename:`GDPM_Visitor_${$('d1').value}_${$('d2').value}.csv`,data:'\ufeff'+out})}catch(e){if(e?.code!=='declined')$('lmsg').textContent='File belum bisa diunduh. Coba lagi.'}
};

// Riwayat koreksi waktu
const dikoreksi=(r,k)=>r.koreksi?.some(x=>x.k===k),namaL=(k,t)=>STEPS.find(s=>s.k===k)?.l(t)||k;
function riwayat(id,r){
  const L=[...(r.koreksi||[])].reverse();$(id).hidden=!L.length;
  $(id).innerHTML=L.length?`<h4>Riwayat edit waktu</h4><ul class="riw">${L.map(x=>`<li><b>${esc(namaL(x.k,r.tujuan))}</b><span>${tgl(x.lama)} ${hms(x.lama)} menjadi ${tgl(x.baru)} ${hms(x.baru)}</span><span>Alasan: ${esc(x.alasan)}</span><small>${esc(x.oleh)}, ${tgl(x.waktu)} ${hm(x.waktu)}</small></li>`).join('')}</ul>`:'';
}

// Detail
function fillDlg(r){
  const n=next(r);$('dt').textContent=r.nopol+', '+r.tujuan.toLowerCase();$('dk').textContent=['Kode '+r.code,r.sopir,r.usaha].filter(Boolean).join(', ');
  $('dd').innerHTML=STEPS.map(s=>`<dt>${esc(s.l(r.tujuan))}</dt><dd>${r[s.k]?tgl(r[s.k])+' '+hms(r[s.k])+esc(r.by?.[s.k]?', '+r.by[s.k]:'')+(r.manual?.[s.k]?' (manual)':'')+(dikoreksi(r,s.k)?' (diedit)':''):'Belum'}</dd>`).join('');
  riwayat('driw',r);$('dwkt').hidden=!boss();$('dnext').hidden=!n;if(n)$('dnext').textContent='Catat manual: '+n.l(r.tujuan);$('dnext').hidden=!n||!(boss()||TAB[me.peran].includes(n.p));$('ddel').hidden=!boss();$('dpanggil').hidden=!boss()||!n;const ub=boss()||me.peran==='security';for(const x of $('fed').querySelectorAll('input,select,button.go'))x.disabled=!ub;
}
function openDlg(c){const r=find(c);if(!r)return;open=c;delArm=false;$('ddel').textContent='Hapus data';say('dmsg','');$('enopol').value=r.nopol;$('etuj').value=r.tujuan;$('esopir').value=r.sopir||'';$('eusaha').value=r.usaha||'';fillDlg(r);if(!$('dlg').open)$('dlg').showModal();satu(c).then(x=>{if(x&&open===c)fillDlg(x)}).catch(()=>{})}
document.addEventListener('click',e=>{const b=e.target.closest('[data-open]');if(b)openDlg(b.dataset.open)});
// Panggil sopir (admin)
let pgCode=null;
function bukaPanggil(c){
  const r=find(c);if(!r)return;pgCode=c;const k=next(r)?.k,m=k==='start'||k==='finish'?'mj2':k==='out'?'mj3':'mj1';
  $('fpg').reset();$(m).checked=true;$('psuara').checked=local('gdpm-suara')==='1';$('wdock').hidden=m!=='mj2';
  $('pplat').textContent=r.nopol;$('porang').textContent=[r.sopir,r.usaha].filter(Boolean).join(', ');$('bpg').textContent=r.dipanggil?'Panggil lagi':'Panggil sekarang';say('pmsg','');
  if(!$('dpg').open)$('dpg').showModal();$('bpg').focus();
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-panggil]');if(b)bukaPanggil(b.dataset.panggil)});
$('dpanggil').onclick=()=>bukaPanggil(open);$('ptutup').onclick=()=>$('dpg').close();
$('fpg').onchange=()=>{$('wdock').hidden=!$('mj2').checked;local('gdpm-suara',$('psuara').checked?'1':'0')};
$('fpg').onsubmit=async e=>{e.preventDefault();
  const v=document.querySelector('[name=menuju]:checked').value,d=$('pdock').value.trim(),menuju=v==='Dock'&&d?'Dock '+d:v;
  if($('psuara').checked)siapSuara();
  $('bpg').disabled=true;
  try{const j=await api('panggil',{code:pgCode,menuju}),r=j.data;
    say('pmsg',`${esc(r.nopol)} dipanggil ke ${esc(menuju)} pukul ${hms(r.panggilan)}. `+(!j.tv?'Layar TV belum terbuka, jadi panggilan belum tampil di sana.':j.suara?'Panggilan tampil dan berbunyi di Layar TV.':'Panggilan tampil di Layar TV, tetapi suaranya belum aktif. Tekan “Aktifkan suara panggilan” di TV.'),!j.tv&&!$('psuara').checked);
    $('bpg').textContent='Panggil lagi';if($('psuara').checked)umumkan({...r,menuju});tarik()}
  catch(x){say('pmsg',errText(x),1)}
  $('bpg').disabled=false};

// Edit waktu (admin)
let wkR=null;const isiW=t=>day(new Date(t))+'T'+hms(t);
function isiWaktu(r){
  wkR=r;const ada=STEPS.filter(s=>r[s.k]),belum=STEPS.filter(s=>!r[s.k]);
  $('wplat').textContent=r.nopol;$('worang').textContent=[r.tujuan,r.sopir,r.usaha].filter(Boolean).join(', ');
  $('wisi').innerHTML=ada.map(s=>`<div><label for="w-${s.k}">${esc(s.l(r.tujuan))}</label><input type="datetime-local" step="1" id="w-${s.k}" value="${isiW(r[s.k])}" max="${isiW(srv())}" required></div>`).join('');
  $('wket').hidden=!belum.length;$('wket').textContent='Belum dicatat: '+belum.map(s=>s.l(r.tujuan)).join(', ')+'.';
  riwayat('wriw',r);
}
async function bukaWaktu(c){
  const r=find(c);if(!r)return;$('fwaktu').reset();say('wmsg','');isiWaktu(r);if(!$('dwaktu').open)$('dwaktu').showModal();
  // Ambil data terbaru, kecuali admin sudah mulai mengubah isian
  try{const x=await satu(c);if(x&&wkR===r&&!$('walasan').value&&STEPS.every(s=>!r[s.k]||$('w-'+s.k).value===$('w-'+s.k).defaultValue))isiWaktu(x)}catch{}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-waktu]');if(b)bukaWaktu(b.dataset.waktu)});
$('dwkt').onclick=()=>bukaWaktu(open);$('wtutup').onclick=()=>$('dwaktu').close();
$('fwaktu').onsubmit=async e=>{e.preventDefault();
  const r=wkR,waktu={},alasan=$('walasan').value.trim();
  for(const s of STEPS){const i=r[s.k]&&$('w-'+s.k);if(i&&new Date(i.value).getTime()!==new Date(i.defaultValue).getTime())waktu[s.k]=new Date(i.value).getTime()}
  if(!Object.keys(waktu).length)return say('wmsg','Belum ada waktu yang diubah.',1);
  if(alasan.length<5)return say('wmsg','Alasan wajib diisi, minimal 5 karakter.',1);
  $('bwaktu').disabled=true;
  try{
    const x=(await api('waktu',{code:r.code,waktu,alasan})).data;
    $('walasan').value='';isiWaktu(x);say('wmsg','Perubahan waktu dan alasannya tersimpan.');
    if(last?.code===x.code)showTicket(x);if(open===x.code&&$('dlg').open)fillDlg(x);
    // Tanggal kunjungan bisa ikut berubah, jadi data laporan diambil ulang
    rev=0;old.clear();await tarik();draw();
  }catch(x){say('wmsg',errText(x),1)}finally{$('bwaktu').disabled=false}
};

// Bel dan suara panggilan
const antre=[];let memutar=false;
const suaraId=()=>{try{return speechSynthesis.getVoices().find(v=>/^(id|in)([-_]|$)/i.test(v.lang))}catch{}};
const tidur=ms=>new Promise(r=>setTimeout(r,ms));
function siapSuara(){try{ctx=ctx||new AudioContext();if(ctx.state!=='running')ctx.resume().catch(()=>{});suaraId()}catch{}}
function bel(){try{if(ctx?.state!=='running')return;[[880,0],[660,.45],[523,.9]].forEach(([f,t])=>{const o=ctx.createOscillator(),g=ctx.createGain(),a=ctx.currentTime+t;o.frequency.value=f;g.gain.setValueAtTime(.0001,a);g.gain.exponentialRampToValueAtTime(.5,a+.02);g.gain.exponentialRampToValueAtTime(.0001,a+.9);o.connect(g).connect(ctx.destination);o.start(a);o.stop(a+1)})}catch{}}
const eja=s=>[...s.replace(/[^A-Z0-9]/gi,'').toUpperCase()].join(' ');
const kalimat=p=>`Panggilan untuk sopir${p.sopir?' '+p.sopir:''}, nomor polisi ${eja(p.nopol)}${p.usaha?', dari '+p.usaha:''}. Silakan menuju ${p.menuju.replace(/^Dock (.+)$/,'dok nomor $1').replace(/^Dock$/,'area dok')}.`;
const ucap=t=>new Promise(r=>{const v=suaraId();if(!v)return r();const u=new SpeechSynthesisUtterance(t);u.voice=v;u.lang=v.lang;u.rate=.9;u.onend=u.onerror=r;setTimeout(r,20000);speechSynthesis.speak(u)});
async function umumkan(p){for(let i=0;i<2;i++){bel();await tidur(1900);await ucap(kalimat(p));await tidur(500)}}
async function putar(){
  if(memutar)return;memutar=true;
  while(antre.length&&view==='tv'){
    const p=antre.shift();$('cplat').textContent=p.nopol;$('csopir').textContent=p.sopir;$('cusaha').textContent=p.usaha;$('cmenuju').textContent='Silakan menuju '+p.menuju;$('call').hidden=false;
    await Promise.all([umumkan(p),tidur(12000)]);$('call').hidden=true;await tidur(400);
  }
  memutar=false;
}
$('tvsuara').onclick=()=>{siapSuara();setTimeout(()=>{bel();if(!suaraId())$('tvu').textContent='Suara Bahasa Indonesia tidak ada di perangkat ini. Hanya bel yang berbunyi.'},200)};
setInterval(()=>{if(view==='tv'){$('tvsuara').hidden=ctx?.state==='running';tarik()}},2000);

const patchOld=(c,f)=>{for(const [d,l] of old)old.set(d,f(l))};
const reload=async c=>{const r=await satu(c);if(!r)return;rev=0;await tarik();patchOld(c,l=>l.map(x=>x.code===c?r:x));fillDlg(r);draw()};
$('dx').onclick=()=>$('dlg').close();
$('dlabel').onclick=()=>label(find(open),'dmsg');$('dcetak').onclick=()=>cetak(find(open));
$('dnext').onclick=async()=>{const r=find(open),n=r&&next(r);if(n&&await scan(open,{post:n.p,box:'dmsg',manual:1}))reload(open).catch(()=>{})};
$('fed').onsubmit=async e=>{e.preventDefault();const p=fmtPlate($('enopol').value);if(p.length<3)return say('dmsg','Nomor polisi belum lengkap.',1);try{await api('ubah',{code:open,nopol:p,tujuan:$('etuj').value,sopir:$('esopir').value.trim(),usaha:$('eusaha').value.trim()});say('dmsg','Perubahan tersimpan.');await reload(open);if(last?.code===open)showTicket({...last,nopol:p,tujuan:$('etuj').value,sopir:$('esopir').value.trim(),usaha:$('eusaha').value.trim()})}catch(x){say('dmsg',errText(x),1)}};
$('ddel').onclick=async()=>{if(!delArm){delArm=true;$('ddel').textContent='Ya, hapus permanen';return}const c=open;try{await api('hapus',{code:c});rev=0;tarik();patchOld(c,l=>l.filter(x=>x.code!==c));$('dlg').close();draw()}catch(x){say('dmsg',errText(x),1)}};

// Layar TV: #tv (semua), #tv-bongkar, #tv-muat
const ICON={w:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',p:'<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',f1:'<path d="M4 12l5 6L20 6"/>'};
const svg=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const REFRESH=30000;let tvT='',tvNext=0,tvBusy=false,idle=0;const tvPos={};
$('tvb').innerHTML=['w','p','f1'].map(k=>`<div class="tvc ${k}"><h3>${svg(k)}<span id="tvh-${k}"></span><small id="tvs-${k}"></small></h3><div class="tvl" id="tvl-${k}"></div></div>`).join('');
const put=(e,h)=>{if(e._h!==h){e._h=h;e.innerHTML=h}};
function drawTv(){
  const L=inside().filter(r=>!tvT||r.tujuan===tvT),J=tvT||'Bongkar/Muat';
  const G={w:L.filter(r=>!r.start),p:L.filter(r=>r.start&&!r.finish).sort((a,b)=>a.start-b.start),f1:L.filter(r=>r.finish&&!r.aout).sort((a,b)=>a.finish-b.finish)};
  const N={w:['Menunggu '+J,'Urutan kedatangan','Menunggu '],p:['Sedang '+J,'Di area dock','Sedang '],f1:[J+' Selesai','Menunggu surat jalan','']};
  $('tvt').textContent=tvT==='Bongkar'?'GDPM INBOUND':tvT==='Muat'?'GDPM OUTBOUND':'GDPM VISITOR';
  put($('tvn'),[...Object.keys(G).map(k=>[k,G[k].length,N[k][0]]),['t',G.w.length+G.p.length+G.f1.length,'Total']].map(([k,n,l])=>`<div class="${k}"><b>${n}</b>${l}</div>`).join(''));
  for(const k in G){
    $('tvh-'+k).textContent=N[k][0];$('tvs-'+k).textContent=N[k][1];
    put($('tvl-'+k),G[k].map((r,i)=>`<div class="tk"><div class="no">${k==='w'?p2(i+1):svg(k)}</div><div><strong>${esc(r.nopol)}</strong>${r.usaha||r.sopir?`<span class="co">${esc(r.usaha||r.sopir)}</span>`:''}<span class="v">Datang: ${day(new Date(r.in))===ago(0)?'':tgl(r.in)+' '}${hm(r.in)}</span></div><div class="bd">${esc(k==='f1'?r.tujuan+' selesai':N[k][2]+r.tujuan.toLowerCase())}</div></div>`).join('')||'<p>Tidak ada truk.</p>');
  }
}
async function tvRefresh(){
  if(tvBusy)return;tvBusy=true;
  $('tvu').textContent=await tarik()?'Diperbarui '+hms(srv()):'Gagal memperbarui, data mungkin terlambat';
  tvBusy=false;tvNext=srv()+REFRESH;
}
// Jam, batang pembaruan, dan daftar yang bergulir sendiri bila tidak muat
let tvLast=0;
function tvTick(t){
  if(view!=='tv'){tvLast=0;return}
  const dt=tvLast?Math.min(100,t-tvLast):0,now=srv();tvLast=t;
  const j=hms(now);if($('tvj').textContent!==j){$('tvj').textContent=j;$('tvd').textContent=new Date(now).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
    $('tvi').style.width=Math.min(100,Math.max(0,100-(tvNext-now)/REFRESH*100))+'%';if(now>=tvNext)tvRefresh();
    $('tv').classList.toggle('idle',now-idle>5000)}
  for(const k of ['w','p','f1']){
    const e=$('tvl-'+k),max=e.scrollHeight-e.clientHeight,s=tvPos[k]=tvPos[k]||{y:0,wait:4000};
    if(max<=2){s.y=0;s.wait=4000;if(e.scrollTop)e.scrollTop=0;continue}
    if(s.wait>0){s.wait-=dt;if(s.wait<=0&&s.y>=max){s.y=0;s.wait=4000;e.scrollTop=0}continue}
    s.y=Math.min(max,s.y+dt*e.clientHeight/26000);e.scrollTop=s.y;if(s.y>=max)s.wait=4000;
  }
  requestAnimationFrame(tvTick);
}
for(const x of ['pointermove','pointerdown','keydown'])addEventListener(x,()=>{idle=srv();$('tv').classList.remove('idle')});
$('tvfs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else{await document.documentElement.requestFullscreen();navigator.wakeLock?.request('screen').catch(()=>{})}}catch{$('tvu').textContent='Layar penuh tidak tersedia di sini. Tekan F11.'}};
document.addEventListener('fullscreenchange',()=>{$('tvfs').textContent=document.fullscreenElement?'Keluar layar penuh':'Layar penuh'});

function draw(){if(POS[view])drawQueue();else if(view==='monitor')drawMon();else if(view==='tv')drawTv();else if(view==='laporan')drawLap()}
function route(){
  if(!me)return;const boleh=TAB[me.peran];let h=location.hash.slice(1);if(!boleh.includes(h.replace(/^tv-.*/,'tv')))h=boleh[0];
  for(const a of document.querySelectorAll('nav a'))a.hidden=!boleh.includes(a.hash.slice(1));
  document.body.classList.toggle('satu',boleh.length<2);$('akun').hidden=h!=='akun';if(h==='akun')drawAkun();const tv=/^tv(-bongkar|-muat)?$/.test(h),was=view,v=tv?'tv':POS[h]||h==='monitor'||h==='laporan'||h==='akun'?h:'security';
  if(v!==view){stopCam();say('scanmsg','')}view=v;
  $('reg').hidden=v!=='security';$('pos').hidden=!POS[v];$('mon').hidden=v!=='monitor';$('tv').hidden=!tv;document.body.style.overflow=tv?'hidden':'';
  if(tv){tvT=h==='tv-bongkar'?'Bongkar':h==='tv-muat'?'Muat':'';for(const a of document.querySelectorAll('#tvctl a'))a.hash==='#'+h?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');if(was!=='tv'){idle=srv();tvNext=0;requestAnimationFrame(tvTick)}}
  else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});$('lap').hidden=v!=='laporan';
  for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  const na=document.querySelector('nav a[aria-current]');if(na)na.parentNode.scrollLeft=na.offsetLeft-na.parentNode.offsetLeft-na.parentNode.clientWidth/2+na.offsetWidth/2;
  $('sub').hidden=v!=='security';if(tv&&navigator.userActivation?.hasBeenActive)siapSuara();if(!tv)$('call').hidden=true;
  if(POS[v]){$('post').textContent=POS[v][0];$('posd').textContent=POS[v][1]}
  draw();if(!sentuh.matches&&(v==='admin'||v==='operator'))$('kode').focus({preventScroll:true});
}
$('d1').value=ago(6);$('d2').value=ago(0);
addEventListener('hashchange',route);
setInterval(tarik,5000);setInterval(()=>{if(me&&view!=='laporan')draw()},30000);

// Login
let baru=false;
function masukLayar(u){me=u;rev=0;pid=0;days.clear();old.clear();$('siapa').textContent=u.nama+', '+PERAN[u.peran];$('msandi').value=$('mulang').value='';say('lmasuk','');document.body.classList.remove('luar');route();tarik()}
function keluarLayar(p){
  me=null;view='';antre.length=0;try{speechSynthesis.cancel()}catch{}last=null;days.clear();old.clear();stopCam();for(const d of document.querySelectorAll('dialog'))d.close();
  $('freg').reset();kosongkan();
  for(const x of ['regmsg','scanmsg'])say(x,'');$('trks').innerHTML=$('queue').innerHTML=$('lb').innerHTML=$('alist').innerHTML='';
  document.body.style.overflow='';document.body.classList.add('luar');muatDepan();say('lmasuk',p?esc(p):'');$('muser').focus();
}
function modeBaru(b){
  baru=b;$('lnama').hidden=$('lulang').hidden=!b;$('mnama').required=$('mulang').required=b;$('msandi').autocomplete=b?'new-password':'current-password';
  $('lket').textContent=b?'Buat akun admin pertama. Akun petugas dibuat setelah ini di menu Akun.':'Masuk dengan akun petugas.';$('bmasuk').textContent=b?'Buat akun admin':'Masuk';
}
$('flogin').onsubmit=async e=>{e.preventDefault();const sandi=$('msandi').value;
  if(baru&&sandi!==$('mulang').value)return say('lmasuk','Kedua kata sandi belum sama.',1);
  $('bmasuk').disabled=true;
  try{const j=await api(baru?'mulai':'masuk',{nama:$('mnama').value,username:$('muser').value,sandi});modeBaru(false);masukLayar(j.akun)}catch(x){$('msandi').value='';say('lmasuk',errText(x),1);$('msandi').focus()}
  $('bmasuk').disabled=false};
$('bkeluar').onclick=async()=>{try{await api('keluar',{});keluarLayar()}catch(x){$('sync').textContent=x.pesan||'Gagal keluar'}};
$('bsandi').onclick=()=>{$('fsandi').reset();say('smsg','');$('dsandi').showModal()};$('stutup').onclick=()=>$('dsandi').close();
$('fsandi').onsubmit=async e=>{e.preventDefault();try{await api('sandi',{lama:$('slama').value,sandi:$('sbaru').value});$('fsandi').reset();say('smsg','Kata sandi sudah diganti.')}catch(x){say('smsg',errText(x),1)}};

// Kelola akun (admin)
let akuns=[],ubahId=0;
async function drawAkun(){
  try{akuns=(await api('akun')).data}catch(x){return say('amsg',errText(x),1)}
  $('alist').innerHTML=akuns.map(u=>`<li class="${u.aktif?'':'off'}"><span><b>${esc(u.nama)}</b><small>${esc(u.username)}</small></span><span>${esc(PERAN[u.peran])}${u.aktif?'':', nonaktif'}</span><button data-akun="${u.id}">Ubah</button></li>`).join('');
}
function isiAkun(u){
  ubahId=u?.id||0;$('fakun').reset();$('ajudul').textContent=u?'Ubah akun':'Buat akun petugas';$('bakun').textContent=u?'Simpan akun':'Buat akun';$('bbatal').hidden=$('wstatus').hidden=!u;
  $('lasandi').textContent=u?'Kata sandi baru (kosongkan bila tetap)':'Kata sandi (minimal 8 karakter)';$('asandi').required=!u;
  if(u){$('anama').value=u.nama;$('auser').value=u.username;$('aperan').value=u.peran;$('aaktif').value=u.aktif;$('anama').focus()}
}
$('alist').onclick=e=>{const b=e.target.closest('[data-akun]');if(b){say('amsg','');isiAkun(akuns.find(u=>u.id===+b.dataset.akun))}};$('bbatal').onclick=()=>isiAkun();
$('fakun').onsubmit=async e=>{e.preventDefault();const n=$('anama').value,b=ubahId;try{await api('akun_simpan',{id:b,nama:n,username:$('auser').value,peran:$('aperan').value,sandi:$('asandi').value,aktif:b?+$('aaktif').value:1});isiAkun();say('amsg',`Akun ${esc(n)} ${b?'diperbarui':'dibuat'}.`);drawAkun()}catch(x){say('amsg',errText(x),1)}};
isiAkun();
$('blihat').onclick=()=>{const l=$('msandi').type==='password';$('msandi').type=$('mulang').type=l?'text':'password';$('blihat').textContent=l?'Tutup':'Lihat';$('blihat').setAttribute('aria-pressed',l);$('msandi').focus()};
$('flogin').addEventListener('submit',()=>{$('msandi').type=$('mulang').type='password';$('blihat').textContent='Lihat';$('blihat').setAttribute('aria-pressed',false)});
// Gambar truk 3D hanya dimuat saat halaman login tampil
const muatDepan=()=>lib('lib/three.min.js').then(()=>lib('depan.js?v=12')).catch(()=>{});
(async()=>{try{const j=await api('saya');modeBaru(j.baru);if(j.akun)masukLayar(j.akun);else muatDepan(),$(j.baru?'mnama':'muser').focus()}catch(x){say('lmasuk',errText(x),1)}})();
