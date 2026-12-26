// Halaman depan: truk 3D di dalam gudang (three.js). Berhenti sendiri setelah petugas masuk.
(async()=>{
'use strict';
const wadah=document.getElementById('depan'),kanvas=document.getElementById('lorong');
const diam=matchMedia('(prefers-reduced-motion:reduce)').matches;
let R;
try{R=new THREE.WebGLRenderer({canvas:kanvas,antialias:true,powerPreference:'high-performance'})}catch{return}
try{await Promise.all([document.fonts.load('800 80px Merek','GDPM'),document.fonts.load('300 80px Merek','Central')])}catch{}
const T=THREE,PI=Math.PI;
T.ColorManagement.legacyMode=false;T.ColorManagement.enabled=true;
R.outputEncoding=T.sRGBEncoding;R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.05;
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
const S=new T.Scene(),kabut=0x4a0714;S.background=new T.Color(0x16040a);S.fog=new T.FogExp2(kabut,.021);
const kam=new T.PerspectiveCamera(36,1,.1,120);

// Pantulan lingkungan: lampu panjang di atas, dinding merah di samping
{const e=new T.Scene();e.background=new T.Color(0x120307);
 const p=(w,h,d,x,y,z,c,k)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}));m.position.set(x,y,z);e.add(m)};
 for(const x of [-5,0,5])p(.8,.1,26,x,8,0,0xffeeea,9);p(.1,5,24,-12,3,0,0xff2038,1.3);p(.1,5,24,12,3,0,0xff2038,2.2);p(9,4,.1,-3,4,13,0xffe2dc,3.2);p(12,7,.1,0,4,-14,0xff5a5a,3);
 const g=new T.PMREMGenerator(R);S.environment=g.fromScene(e,.03).texture;g.dispose()}

// Garis pindai merah yang benar-benar menempel di badan truk
const pindai={value:99};
const std=(o)=>{const m=new T.MeshPhysicalMaterial(o);m.onBeforeCompile=s=>{s.uniforms.uPindai=pindai;
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying float vPz;').replace('#include <begin_vertex>','#include <begin_vertex>\nvPz=(modelMatrix*vec4(position,1.)).z;');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vPz;uniform float uPindai;').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nfloat dP=vPz-uPindai;totalEmissiveRadiance+=vec3(1.,.06,.12)*(.1+.9*smoothstep(.0008,.004,fwidth(vPz)))*(exp(-dP*dP*420.)*9.+exp(-abs(dP)*(dP>0.?8.:1.5))*.55);')};return m};
const M={
 merah:std({color:0xb30a1e,metalness:.35,roughness:.28,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:1.25}),
 putih:std({color:0xeee6e4,metalness:.05,roughness:.34,clearcoat:.5,clearcoatRoughness:.2,envMapIntensity:.8}),
 hitam:std({color:0x0d0709,metalness:.3,roughness:.5,envMapIntensity:.8}),
 kaca:std({color:0x080305,metalness:.1,roughness:.04,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.9}),
 krom:std({color:0xcfc6c6,metalness:1,roughness:.2,envMapIntensity:1.3}),
 ban:std({color:0x0b0809,roughness:.86,envMapIntensity:.45}),
 rangka:std({color:0x1b0f12,metalness:.6,roughness:.5})};
const nyala=(c,k=1)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),toneMapped:k<=1});
const LED=nyala(0xfff3ea,5),LAMPU=nyala(0xff2a3c,3),AMBER=nyala(0xff8a3a,2.4);

const bulat=(w,h,r)=>{const s=new T.Shape(),x=w/2,y=h/2;s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);return s};
const rbox=(w,h,d,r)=>{const g=new T.ExtrudeGeometry(bulat(w-2*r,h-2*r,r*.6),{depth:d-2*r,bevelEnabled:true,bevelSize:r,bevelThickness:r,bevelSegments:4,curveSegments:5});g.translate(0,0,-(d-2*r)/2);return g};
const truk=new T.Group();
const add=(g,m,x=0,y=0,z=0,o=truk)=>{const a=new T.Mesh(g,m);a.position.set(x,y,z);a.castShadow=true;a.receiveShadow=true;o.add(a);return a};
const kotak=(w,h,d,m,x,y,z,o)=>add(new T.BoxGeometry(w,h,d),m,x,y,z,o);
// profil samping (z,y) ditarik selebar kabin
const profil=(s,lebar,b,m,z=0,y=0)=>{const g=new T.ExtrudeGeometry(s,{depth:lebar-2*b,bevelEnabled:true,bevelSize:b,bevelThickness:b,bevelSegments:6,curveSegments:24});g.translate(0,0,-(lebar-2*b)/2);g.rotateY(-PI/2);return add(g,m,0,y,z)};
const lukis=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.anisotropy=8;return t};
const batang=(x,X,y,w,h)=>{const u=[2,1,1,3,1,2,2,1,3,1,1,2,1,3,2,1,1,1,2,3,1,2,1,1,3,1,2,1,2,2,1,3,1,1,2],n=u.reduce((a,b)=>a+b,0);u.forEach((v,i)=>{if(i%2===0)X.fillRect(x,y,v*w/n,h);x+=v*w/n})};

// ---- Kabin (pusat z=3)
const KZ=3;
{const s=new T.Shape();s.moveTo(-1.02,.62);s.lineTo(-.76,.62);s.absarc(-.12,.5,.65,PI-.19,.19,true);s.lineTo(.98,.62);s.quadraticCurveTo(1.07,.66,1.08,.86);s.lineTo(1.09,1.5);s.quadraticCurveTo(1.09,1.62,1.05,1.74);s.lineTo(.8,2.72);s.quadraticCurveTo(.74,2.94,.5,2.97);s.lineTo(-1.02,3.0);s.closePath();
 profil(s,2.4,.07,M.merah,KZ);
 const miring=-.25,kc=add(new T.ExtrudeGeometry(bulat(2.08,1.0,.14),{depth:.02,bevelEnabled:true,bevelSize:.02,bevelThickness:.012,bevelSegments:2}),M.kaca,0,2.235,KZ+.996);kc.rotation.x=miring;
 for(const x of [-.5,.42]){const w=kotak(.75,.022,.02,M.hitam,x,1.83,KZ+1.16);w.rotation.set(miring,0,.16)}
 const v=add(rbox(2.16,.16,.34,.05),M.hitam,0,2.79,KZ+1.0);v.rotation.x=.32;
 for(const x of [-.8,-.4,0,.4,.8])add(rbox(.13,.045,.06,.015),AMBER,x,3.06,KZ+.62);
 // gril
 add(rbox(1.92,.66,.08,.035),M.hitam,0,1.24,KZ+1.14);
 for(let i=0;i<5;i++)add(rbox(1.78,.045,.06,.018),i===4?M.krom:M.rangka,0,.99+i*.125,KZ+1.185);
 const lg=new T.Mesh(new T.PlaneGeometry(.86,.2),new T.MeshBasicMaterial({transparent:true,map:lukis(860,200,g=>{g.font='800 170px Merek,Arial';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#fff';g.fillText('GDPM',430,108)})}));lg.position.set(0,1.655,KZ+1.168);lg.rotation.x=-.08;truk.add(lg);
 // bumper, lampu, pelat
 add(rbox(2.5,.44,.44,.09),M.merah,0,.64,KZ+1.05);add(rbox(1.5,.2,.1,.04),M.hitam,0,.62,KZ+1.25);add(rbox(2.42,.1,.4,.04),M.hitam,0,.4,KZ+1.05);
 for(const q of [-1,1]){
  add(rbox(.5,.25,.12,.05),M.kaca,q*.95,.75,KZ+1.25);
  for(const dx of [-.11,.1])add(new T.SphereGeometry(.066,20,14),LED,q*.95+dx,.735,KZ+1.29).scale.z=.5;
  add(rbox(.46,.024,.03,.01),LED,q*.95,.848,KZ+1.312);add(rbox(.024,.2,.03,.01),LED,q*1.175,.76,KZ+1.295);
  add(new T.CylinderGeometry(.05,.05,.03,20),nyala(0xffd9c8,1.6),q*.62,.55,KZ+1.29).rotation.x=PI/2;
  // spion
  kotak(.3,.03,.03,M.hitam,q*1.3,2.62,KZ+.86);kotak(.26,.03,.03,M.hitam,q*1.28,1.86,KZ+.98);
  add(rbox(.2,.62,.13,.045),M.hitam,q*1.46,2.27,KZ+.95);add(rbox(.2,.2,.12,.04),M.hitam,q*1.46,1.82,KZ+.96);
  // jendela dan pintu
  const j=new T.Shape();j.moveTo(-.55,1.72);j.lineTo(.82,1.72);j.lineTo(.62,2.62);j.quadraticCurveTo(.58,2.7,.48,2.7);j.lineTo(-.47,2.7);j.quadraticCurveTo(-.55,2.7,-.55,2.62);j.closePath();
  const jg=new T.ExtrudeGeometry(j,{depth:.012,bevelEnabled:true,bevelSize:.012,bevelThickness:.008,bevelSegments:2});jg.rotateY(-PI/2);add(jg,M.kaca,q*1.2+(q>0?.014:0),0,KZ);
  kotak(.012,1.55,.014,M.hitam,q*1.2,1.95,KZ-.63);kotak(.012,.72,.014,M.hitam,q*1.2,1.32,KZ+.86);kotak(.03,.045,.2,M.hitam,q*1.212,1.52,KZ-.42);
  for(const y of [.42,.7])add(rbox(.3,.05,.42,.02),M.rangka,q*1.08,y,KZ+.78);
  const a=new T.TorusGeometry(.655,.035,10,40,PI*.9);a.rotateY(PI/2);const ar=add(a,M.hitam,q*1.2,.5,KZ-.12);ar.rotation.x=PI*.05*-1;
 }
 const pl=new T.Mesh(new T.PlaneGeometry(.62,.19),new T.MeshBasicMaterial({map:lukis(620,190,g=>{g.fillStyle='#fff';g.fillRect(0,0,620,190);g.strokeStyle='#111';g.lineWidth=8;g.strokeRect(10,10,600,170);g.fillStyle='#111';batang(60,g,34,500,122)})}));pl.position.set(0,.62,KZ+1.305);truk.add(pl);
 // penyalur angin di atap
 const d=new T.Shape();d.moveTo(-1.02,3.0);d.lineTo(.42,3.0);d.quadraticCurveTo(-.1,3.2,-.5,3.72);d.lineTo(-.62,3.82);d.lineTo(-1.02,3.82);d.closePath();profil(d,2.14,.05,M.merah,KZ);
}
// ---- Rangka dan roda
kotak(.95,.24,7.8,M.rangka,0,.8,-1.4);
const roda=[];
{const l=[[.3,-.17],[.44,-.17],[.485,-.14],[.5,-.09],[.5,.09],[.485,.14],[.44,.17],[.3,.17]].map(p=>new T.Vector2(...p)),bg=new T.LatheGeometry(l,48);bg.rotateZ(PI/2);
 const v=[[0,.05],[.1,.055],[.12,.1],[.15,.1],[.17,.03],[.25,.0],[.29,.12],[.315,.17]].map(p=>new T.Vector2(...p)),vg=new T.LatheGeometry(v,40);vg.rotateZ(-PI/2);
 for(const z of [KZ-.12,-3.15,-4.3])for(const q of [-1,1]){const w=new T.Group();w.position.set(q*1.03,.5,z);add(bg,M.ban,0,0,0,w);if(z<0)add(bg,M.ban,-q*.36,0,0,w);
  const p=add(vg,M.krom,0,0,0,w);if(q<0)p.rotation.y=PI;p.material=M.krom;for(let i=0;i<8;i++){const a=i/8*PI*2;add(new T.CylinderGeometry(.03,.03,.02,12),M.hitam,q*.035,Math.cos(a)*.21,Math.sin(a)*.21,w).rotation.z=PI/2;add(new T.CylinderGeometry(.013,.013,.05,8),M.krom,q*.11,Math.cos(a+.39)*.135,Math.sin(a+.39)*.135,w).rotation.z=PI/2}
  truk.add(w);roda.push(w)}}
for(const q of [-1,1]){
 const t=add(new T.CylinderGeometry(.27,.27,1.1,32),M.krom,q*.86,.72,1.05);t.rotation.x=PI/2;for(const z of [.7,1.4]){const b=add(new T.TorusGeometry(.275,.02,8,32),M.hitam,q*.86,.72,z)}
 for(const y of [.55,.82])add(rbox(.05,.11,2.7,.02),M.krom,q*1.17,y,-.98);
 add(rbox(.5,.06,2.3,.02),M.hitam,q*1.0,1.07,-3.72);
}
// ---- Bak
const BP=7.25,BZ=-1.82,BY=2.55;
add(rbox(2.5,2.82,BP,.05),M.putih,0,BY,BZ);
for(const q of [-1,1]){for(const y of [BY-1.39,BY+1.39])add(rbox(.07,.1,BP+.02,.02),M.krom,q*1.235,y,BZ);for(const z of [BZ-BP/2+.02,BZ+BP/2-.02])add(rbox(.07,2.8,.09,.02),M.krom,q*1.235,BY,z);
 add(rbox(.03,.13,BP-.2,.01),M.merah,q*1.255,BY-1.24,BZ);
 for(let i=0;i<6;i++)add(rbox(.03,.05,.12,.01),LAMPU,q*1.262,BY-1.39,BZ-3.1+i*1.24)}
const stiker=lukis(2048,760,g=>{
 g.clearRect(0,0,2048,760);const G=g.createLinearGradient(0,0,2048,0);G.addColorStop(0,'#c20d25');G.addColorStop(1,'#7d0616');g.fillStyle=G;g.beginPath();g.moveTo(1500,0);g.lineTo(2048,0);g.lineTo(2048,760);g.lineTo(1180,760);g.closePath();g.fill();
 g.fillStyle='#ff3b50';g.beginPath();g.moveTo(1450,0);g.lineTo(1476,0);g.lineTo(1156,760);g.lineTo(1130,760);g.closePath();g.fill();
 g.fillStyle='#b80c22';g.font='800 270px Merek,Arial';g.textBaseline='alphabetic';g.fillText('GDPM',70,390,1080);
 g.fillStyle='#2a070e';g.font='300 74px Merek,Arial';g.fillText('Central Warehouse 2',80,520,980);
 g.fillStyle='#fff';g.fillRect(1560,210,400,330);g.fillStyle='#16040a';batang(1600,g,250,320,200);g.font='600 44px Arial';g.textAlign='center';g.fillText('CENTRAL WAREHOUSE 2',1760,510,320)});
for(const q of [-1,1]){const p=new T.Mesh(new T.PlaneGeometry(BP-.16,2.63),std({map:stiker,transparent:true,roughness:.35,clearcoat:.5,envMapIntensity:.7}));p.position.set(q*1.2535,BY+.02,BZ);p.rotation.y=q*PI/2;p.receiveShadow=true;truk.add(p)}

// ---- Gudang
const dunia=new T.Group();dunia.add(truk);
const acak=(a,b,c)=>{const x=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return x-Math.floor(x)};
{const u=new T.BoxGeometry(1,1,1),mt=new T.Matrix4(),q0=new T.Quaternion(),v=(x,y,z)=>new T.Vector3(x,y,z),kum=(l,m,w)=>{const I=new T.InstancedMesh(u,m,l.length);l.forEach((p,i)=>{I.setMatrixAt(i,mt.compose(v(p[0],p[1],p[2]),q0,v(p[3],p[4],p[5])));if(w)I.setColorAt(i,w[i])});I.receiveShadow=true;I.frustumCulled=false;dunia.add(I)};
 const tiang=[],balok=[],dus=[],wd=[],lb=[],gr=[],RX=5.7,RD=1.5,BAY=3,LV=[0,2.05,4.1,6.15];
 for(const s of [-1,1])for(let i=0;i<17;i++){const z=(s<0?1.2:5)-i*BAY;
  for(const x of [RX,RX+RD])tiang.push([s*x,4.1,z,.12,8.2,.12]);
  for(const y of LV.slice(1))for(const x of [RX,RX+RD])balok.push([s*x,y,z-BAY/2,.07,.16,BAY]);
  for(let l=0;l<4;l++)for(let k=0;k<2;k++){const r=acak(i,l*2+k,s+3);if(r<.1)continue;const h=.95+acak(i,l+9,k+s)*.75,dz=z-.8-k*1.4;dus.push([s*(RX+RD/2),LV[l]+.2+h/2,dz,1.3,h,1.22]);wd.push(new T.Color().setHSL(.985+r*.02,.7,.045+r*.075));
   const e=dz-.2;lb.push([s*(RX+RD/2-.655),LV[l]+.55,e,.01,.34,.5]);for(let n=0;n<6;n++)gr.push([s*(RX+RD/2-.662),LV[l]+.55,e-.19+n*.075,.01,.24,.02+(n%3)*.012])}}
 kum(tiang,new T.MeshStandardMaterial({color:0x4a0713,roughness:.5,metalness:.35,envMapIntensity:.6}));kum(balok,new T.MeshStandardMaterial({color:0x7d0d20,roughness:.5,metalness:.3,envMapIntensity:.6}));
 kum(dus,new T.MeshStandardMaterial({color:0xffffff,roughness:.8,envMapIntensity:.45}),wd);kum(lb,new T.MeshStandardMaterial({color:0x7d6968,roughness:.7,envMapIntensity:.5}));kum(gr,new T.MeshBasicMaterial({color:0x2a0810}));
 const lampu=[],rk=[];for(let i=0;i<10;i++){const z=6-i*5.5;for(const x of [-2.6,2.6])lampu.push([x,9.2,z,.22,.06,3]);rk.push([0,9.9,z+2.7,16,.22,.16])}
 kum(lampu,nyala(0xffe6e0,2.6));kum(rk,new T.MeshStandardMaterial({color:0x3a0a14,roughness:.7}));
 // gerbang cahaya di belakang truk dan pintu di ujung
 for(const [z,w,h,k] of [[-7.6,8.8,6.2,3.2],[-19,8.8,6.2,2]]){const m=nyala(0xff2a40,k);for(const p of [[-w/2,h/2,z,.09,h,.09],[w/2,h/2,z,.09,h,.09],[0,h,z,w,.09,.09]])kotak(p[3],p[4],p[5],m,p[0],p[1],p[2],dunia).castShadow=false}
 const pt=new T.Mesh(new T.PlaneGeometry(7,6.6),new T.MeshBasicMaterial({fog:false,map:lukis(64,256,g=>{const q=g.createLinearGradient(0,0,0,256);q.addColorStop(0,'#e8485a');q.addColorStop(.55,'#ffb2a4');q.addColorStop(1,'#fff3ec');g.fillStyle=q;g.fillRect(0,0,64,256)})}));pt.position.set(0,3.3,-47);dunia.add(pt)}
S.add(dunia);
// pantulan lantai: salinan terbalik di bawah lantai yang sedikit tembus
const cermin=dunia.clone(true);cermin.scale.y=-1;cermin.traverse(o=>{o.castShadow=false;o.receiveShadow=false});S.add(cermin);
const trukC=cermin.children[0],rodaC=trukC.children.filter(o=>o.type==='Group');
const lantai=new T.Mesh(new T.PlaneGeometry(60,90),new T.MeshStandardMaterial({color:0x120308,roughness:.66,metalness:0,transparent:true,opacity:.8,envMapIntensity:.12}));lantai.rotation.x=-PI/2;lantai.position.z=-25;lantai.receiveShadow=true;S.add(lantai);
for(const x of [-4.6,4.6]){const g=new T.Mesh(new T.PlaneGeometry(.12,80),new T.MeshBasicMaterial({color:0xff6a70,transparent:true,opacity:.75}));g.rotation.x=-PI/2;g.position.set(x,.006,-28);S.add(g)}

// ---- Cahaya
S.add(new T.HemisphereLight(0xff6a70,0x20040a,.35));
const kunci=new T.DirectionalLight(0xffe4dc,1.7);kunci.position.set(-7,10,10);kunci.target.position.set(0,1,-.5);kunci.castShadow=true;kunci.shadow.mapSize.set(1024,1024);Object.assign(kunci.shadow.camera,{left:-8,right:8,top:7,bottom:-6,near:1,far:32});kunci.shadow.bias=-.0006;kunci.shadow.normalBias=.03;S.add(kunci,kunci.target);
const tepi=new T.DirectionalLight(0xff2a40,3);tepi.position.set(6,5,-9);S.add(tepi);
const bl=new T.PointLight(0xff4050,3,34,1.6);bl.position.set(0,5,-12);S.add(bl);
const sorot=new T.SpotLight(0xffe6da,1.3,16,.6,.9,1.4);S.add(sorot,sorot.target);

// pendar lampu, sorot berkabut, debu
const bola=lukis(128,128,g=>{const q=g.createRadialGradient(64,64,0,64,64,64);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(.18,'rgba(255,225,212,.55)');q.addColorStop(.5,'rgba(255,90,90,.12)');q.addColorStop(1,'rgba(255,40,60,0)');g.fillStyle=q;g.fillRect(0,0,128,128)});
const spr=(c,s,x,y,z,o,p)=>{const a=new T.Sprite(new T.SpriteMaterial({map:bola,color:c,blending:T.AdditiveBlending,depthWrite:false,transparent:true,opacity:o,fog:false}));a.scale.set(s,s,1);a.position.set(x,y,z);p.add(a);return a};
const L=[spr(0xffffff,2.1,-.95,.76,KZ+1.37,1,truk),spr(0xffffff,2.1,.95,.76,KZ+1.37,1,truk)];
spr(0xff5a5a,26,0,5,-44,.9,S);
const kerucut=[];{const t=lukis(4,256,g=>{const q=g.createLinearGradient(0,0,0,256);q.addColorStop(0,'rgba(255,238,228,.42)');q.addColorStop(.35,'rgba(255,170,160,.12)');q.addColorStop(1,'rgba(255,90,90,0)');g.fillStyle=q;g.fillRect(0,0,4,256)});
 for(const q of [-1,1]){const g=new T.CylinderGeometry(.09,1.25,6,40,1,true);g.translate(0,-3,0);g.rotateX(-PI/2+.07);const m=new T.Mesh(g,new T.MeshBasicMaterial({map:t,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,fog:false,opacity:.3}));m.position.set(q*.95,.75,KZ+1.3);truk.add(m);kerucut.push(m)}}
const tirai=new T.Mesh(new T.PlaneGeometry(4.2,4.6),new T.MeshBasicMaterial({map:lukis(256,256,g=>{const q=g.createRadialGradient(128,128,60,128,128,128);q.addColorStop(0,'rgba(255,40,60,.5)');q.addColorStop(1,'rgba(255,40,60,0)');g.fillStyle=q;g.fillRect(0,0,256,256)}),transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,opacity:.6}));tirai.position.y=2.1;S.add(tirai);
const nD=260,dp=new Float32Array(nD*3);for(let i=0;i<nD;i++){dp[i*3]=-6+acak(i,1,1)*12;dp[i*3+1]=acak(i,2,2)*7;dp[i*3+2]=-14+acak(i,3,3)*22}
const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(dp,3));const debu=new T.Points(dg,new T.PointsMaterial({map:bola,color:0xffb0a8,size:.07,transparent:true,opacity:.75,blending:T.AdditiveBlending,depthWrite:false}));S.add(debu);

// ---- Kamera dan gerak
let W=0,H=0,mx=0,my=0,tx=0,ty=0,mulai=0,akhir=0,rasio=Math.min(1.5,devicePixelRatio||1),lambat=0,hitung=0,beku=false;
const ukur=()=>{const r=wadah.getBoundingClientRect();if(!r.width)return;W=r.width;H=r.height;R.setPixelRatio(rasio);R.setSize(W,H,false);const a=W/H;kam.aspect=a;
 // truk selalu utuh: mundur bila bidang sempit, dan duduk di atas judul
 const t=wadah.querySelector('.bawah')?.offsetHeight||0;const v=37*(1+Math.max(0,t/H-.27)*1.05);kam.fov=a>1.15?v:Math.min(64,2*Math.atan(Math.tan(v*PI/360)*1.15/a)*180/PI);kam.setViewOffset(W,H,a>1.15?-W*.035:W*.05,t*.46,W,H);kam.updateProjectionMatrix();if(beku)gambar(9)};
const halus=x=>1-Math.pow(1-Math.min(1,Math.max(0,x)),4);
function gambar(t){
 const m=halus(t/2.8),z=-26*(1-m);
 for(const g of [truk,trukC])g.position.z=z;const put=z/.5;for(const w of [...roda,...rodaC])w.rotation.x=put;
 const idle=Math.sin(t*22)*.0022*m;truk.position.y=idle;
 const terang=t<2?.35+.65*m:1;L.forEach(l=>l.material.opacity=.95*terang);kerucut.forEach(k=>k.material.opacity=.3*terang);
 sorot.position.set(0,1,z+KZ+1.4);sorot.target.position.set(0,0,z+KZ+7);
 const s=((t-3)%6.5)/3.6,ps=t<3||s>1?99:5-s*11.6;pindai.value=ps;tirai.visible=ps<90;tirai.position.z=ps;
 const g=t*.16;kam.position.set(-4.15+Math.sin(g)*.38+mx*.5,1.72+Math.sin(g*.7)*.12-my*.25,10.2+Math.cos(g*.8)*.3);kam.lookAt(-.05,1.75,0);
 debu.position.y=Math.sin(t*.12)*.5;debu.position.x=Math.sin(t*.07)*.6;debu.rotation.y=Math.sin(t*.03)*.05;
 R.render(S,kam);
}
const amat=new ResizeObserver(ukur);amat.observe(wadah);ukur();
addEventListener('pointermove',e=>{if(e.pointerType==='mouse'){tx=e.clientX/innerWidth*2-1;ty=e.clientY/innerHeight*2-1}});
if(diam)beku=true;
kanvas.classList.add('siap');
const jalan=n=>{
 if(beku||!document.body.classList.contains('luar'))return void setTimeout(()=>requestAnimationFrame(jalan),400);
 requestAnimationFrame(jalan);if(n-akhir<15||!W)return;
 const d=n-akhir;akhir=n;if(!mulai)mulai=n;mx+=(tx-mx)*.045;my+=(ty-my)*.045;gambar((n-mulai)/1000);
 // komputer lambat: turunkan ketajaman, lalu diamkan gambar
 if(d<400&&++hitung>20){lambat=lambat*.95+d*.05;if(lambat>48&&hitung>90){hitung=0;lambat=0;if(rasio>.8){rasio=Math.max(.75,rasio*.7);ukur()}else{beku=true;gambar(9)}}}
};
window.adeganUji=t=>{beku=true;gambar(t)};
if(beku)gambar(9);requestAnimationFrame(jalan);
})();
