import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
const Q=new URLSearchParams(location.search),W=+Q.get('w')||1600,H=+Q.get('h')||900,MOB=Q.has('m');
const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,k)=>a+(b-a)*k;
const seg=(t,a,b)=>cl((t-a)/(b-a)),io=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,out=x=>1-Math.pow(1-x,3),inn=x=>x*x*x;
const rnd=(s=>()=>{s=(s*16807)%2147483647;return s/2147483647})(7);
const BW=2.1,BH=2.97,TR=.2,BT=.44;      // 책 너비·높이·재단 여백·두께
// ── 그림 (직접 그린 풍경 무늬) ──
const PAL=[
 ['#FF8A5B','#FFD36E','#FFF3D6','#17A2A2','#0E6C8C','#123B6D'],
 ['#1E4BD2','#5C8DFF','#EAF1FF','#2F63F0','#1B2F8F','#0D1A55'],
 ['#F7C531','#FFE48A','#E5402F','#F08A24','#C9402B','#7A1F2B'],
 ['#0F7F6B','#5FCBA8','#FFF1C9','#1F9C7E','#0C6156','#083B3E'],
 ['#D6336C','#FF8FB1','#FFE3D1','#A62A7A','#6A1F78','#34135A']];
function art(p,w,h,o={}){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 let s=g.createLinearGradient(0,0,0,h*.75);s.addColorStop(0,p[0]);s.addColorStop(1,p[1]);g.fillStyle=s;g.fillRect(0,0,w,h);
 g.fillStyle=p[2];g.beginPath();g.arc(w*.64,h*.42,w*.19,0,7);g.fill();
 for(let k=0;k<3;k++){g.strokeStyle=p[2];g.globalAlpha=.5-.13*k;g.lineWidth=w*.006;g.beginPath();g.arc(w*.64,h*.42,w*(.235+.05*k),0,7);g.stroke()}g.globalAlpha=1;
 for(let k=0;k<3;k++){const y0=h*(.56+.12*k);g.beginPath();g.moveTo(0,h);for(let x=0;x<=w;x+=8){const u=x/w;g.lineTo(x,y0-h*.055*Math.sin(u*(4.2+k*1.3)+k*2.1+(o.ph||0))-h*.03*Math.sin(u*9+k))}g.lineTo(w,h);g.fillStyle=p[3+k];g.fill();
  g.save();g.clip();g.globalAlpha=.16;g.strokeStyle='#fff';g.lineWidth=2;for(let j=1;j<9;j++){g.beginPath();for(let x=0;x<=w;x+=12){const u=x/w;g.lineTo(x,y0+j*h*.022-h*.055*Math.sin(u*(4.2+k*1.3)+k*2.1+(o.ph||0))-h*.03*Math.sin(u*9+k))}g.stroke()}g.restore()}
 if(o.title){g.fillStyle='#fff';g.font=`900 ${w*.2}px "Noto Sans CJK KR"`;g.textBaseline='top';g.letterSpacing=`${-w*.008}px`;g.fillText('DAIN',w*.08,h*.045);g.letterSpacing=`${w*.012}px`;g.font=`500 ${w*.036}px "Noto Sans CJK KR"`;g.fillText('PRINT & BOOK BINDING',w*.088,h*.045+w*.265);
  if(o.logo)g.drawImage(o.logo,w*.08,h*.9,w*.3,w*.3*o.logo.height/o.logo.width)}
 return c}
const tex=c=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;return t};
async function main(){
 const logo=new Image();logo.src='logo-dain-white.svg';await logo.decode();await document.fonts.ready;
 const R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setSize(W,H);document.body.append(R.domElement);
 R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.12;
 const S=new THREE.Scene(),BG=new THREE.Color('#070D1E');S.background=BG;S.fog=new THREE.Fog(BG,11,24);
 S.environment=new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04).texture;S.environmentIntensity=.28;
 const key=new THREE.DirectionalLight('#fff4e6',3);key.position.set(-3.5,8,4.5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);Object.assign(key.shadow.camera,{left:-6,right:8,top:6,bottom:-6,near:1,far:22});key.shadow.radius=5;key.shadow.bias=-.0004;key.shadow.normalBias=.02;S.add(key);
 const rim=new THREE.DirectionalLight('#5f8dff',1.6);rim.position.set(6,4,-7);S.add(rim);
 // 바닥
 const fl=new Reflector(new THREE.PlaneGeometry(60,60),{textureWidth:W/2,textureHeight:H/2,color:0x7f7f7f});fl.rotation.x=-Math.PI/2;fl.position.y=-.03;
 fl.material.fragmentShader=`uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;varying vec3 vW;uniform vec3 foc;
 void main(){vec2 p=vUv.xy/vUv.w;vec3 c=vec3(0.);for(int i=-3;i<=3;i++)for(int j=-1;j<=1;j++)c+=texture2D(tDiffuse,p+vec2(float(j)*.0022,float(i)*.0034)).rgb;c/=21.;
 gl_FragColor=vec4(vec3(.00212,.00402,.01298)+c*.17,1.-smoothstep(4.5,10.5,distance(vW.xz,foc.xz)));
 #include <colorspace_fragment>
 }`;fl.material.uniforms.foc={value:new THREE.Vector3()};fl.material.transparent=true;fl.renderOrder=1;fl.material.vertexShader=fl.material.vertexShader.replace('varying vec4 vUv;','varying vec4 vUv;varying vec3 vW;').replace('void main() {','void main() {\nvW=(modelMatrix*vec4(position,1.)).xyz;');S.add(fl);
 const sh=new THREE.Mesh(new THREE.PlaneGeometry(40,40),new THREE.ShadowMaterial({opacity:.55}));sh.rotation.x=-Math.PI/2;sh.position.y=-.025;sh.receiveShadow=true;sh.renderOrder=2;S.add(sh);
 const gc=document.createElement('canvas');gc.width=gc.height=512;{const g=gc.getContext('2d'),q=g.createRadialGradient(256,256,0,256,256,256);for(let i=0;i<=16;i++){const k=i/16;q.addColorStop(k,`rgba(46,96,235,${.62*Math.pow(1-k,2.2)})`)}g.fillStyle='#000';g.fillRect(0,0,512,512);g.fillStyle=q;g.fillRect(0,0,512,512)}
 const halo=new THREE.Mesh(new THREE.PlaneGeometry(26,17),new THREE.MeshBasicMaterial({map:tex(gc),blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,fog:false,toneMapped:false}));S.add(halo);
 // 인쇄 바 CMYK
 const BX=[7.7,6.0,4.3,2.6],IC=['#00B8F0','#FF1E9A','#FFE000','#e8eefc'],press=new THREE.Group();S.add(press);
 const metal=new THREE.MeshStandardMaterial({color:'#27314a',metalness:.85,roughness:.32}),chrome=new THREE.MeshStandardMaterial({color:'#cfd8e8',metalness:1,roughness:.18});
 const glow=[];
 BX.forEach((x,i)=>{const b=new THREE.Mesh(new THREE.BoxGeometry(.34,.3,4),metal);b.position.set(x,1.33,0);b.castShadow=true;press.add(b);
  const m=new THREE.MeshBasicMaterial({color:new THREE.Color(IC[i]).multiplyScalar(2.2),toneMapped:false});const t=new THREE.Mesh(new THREE.BoxGeometry(.05,.03,3.7),m);t.position.set(x,1.17,0);press.add(t);
  const cap=new THREE.Mesh(new THREE.BoxGeometry(.345,.07,4.01),new THREE.MeshBasicMaterial({color:IC[i]}));cap.position.set(x,1.4,0);press.add(cap);
  const l=new THREE.PointLight(IC[i],3.2,2.4,1.6);l.position.set(x,1.3,1.1);press.add(l);glow.push(l);
  const r=new THREE.Mesh(new THREE.CylinderGeometry(.09,.09,3.9,28),chrome);r.rotation.x=Math.PI/2;r.position.set(x+.35,.9,0);r.castShadow=true;press.add(r)});
 for(const z of[-2.05,2.05]){const f=new THREE.Mesh(new THREE.BoxGeometry(5.8,.3,.12),metal);f.position.set(5.15,1.12,z);f.castShadow=true;press.add(f)}
 // 종이
 const A=document.createElement('canvas');A.width=1150;A.height=1490;{const g=A.getContext('2d'),w0=Math.round(1150*BW/(BW+TR));g.fillStyle='#fff';g.fillRect(0,0,1150,1490);g.drawImage(art(PAL[0],w0,1490),0,0);['#00AEEF','#EC008C','#FFF200','#231F20'].forEach((c,i)=>{for(let k=0;k<4;k++){g.fillStyle=c;g.globalAlpha=1-.22*k;g.fillRect(w0+34,300+i*230+k*52,46,46)}});g.globalAlpha=1;g.strokeStyle='#231F20';g.lineWidth=3;for(const y of[60,1430]){g.beginPath();g.arc(w0+57,y,16,0,7);g.moveTo(w0+30,y);g.lineTo(w0+84,y);g.moveTo(w0+57,y-27);g.lineTo(w0+57,y+27);g.stroke()}}const aT=tex(A);
 const pm=new THREE.MeshStandardMaterial({map:aT,roughness:.62,side:THREE.DoubleSide});
 pm.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 wP;').replace('#include <project_vertex>','#include <project_vertex>\nwP=(modelMatrix*vec4(transformed,1.)).xyz;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 wP;').replace('#include <map_fragment>',`
  vec3 a=texture2D(map,vMapUv).rgb;float K=1.-max(a.r,max(a.g,a.b));K*=.6;vec3 ink=1.-a/max(1.-K,.001);
  float e=.03;vec4 on=vec4(1.-smoothstep(${BX[0].toFixed(2)}-e,${BX[0].toFixed(2)}+e,wP.x),1.-smoothstep(${BX[1].toFixed(2)}-e,${BX[1].toFixed(2)}+e,wP.x),1.-smoothstep(${BX[2].toFixed(2)}-e,${BX[2].toFixed(2)}+e,wP.x),1.-smoothstep(${BX[3].toFixed(2)}-e,${BX[3].toFixed(2)}+e,wP.x));
  vec3 col=vec3(1.-ink.r*on.x,1.-ink.g*on.y,1.-ink.b*on.z)*(1.-K*on.w);
  diffuseColor.rgb=mix(vec3(.96),col,gl_FrontFacing?1.:0.);`)};
 const SW=BW+TR,N=46,sheets=[];
 const landT=[],T0=-.9;for(let i=0;i<20;i++)landT.push(1.0+i*.2);
 for(let i=0;i<17;i++){const g=new THREE.PlaneGeometry(SW,BH+.06,N,1);g.rotateX(-Math.PI/2);const m=new THREE.Mesh(g,pm);m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;S.add(m);sheets.push({m,b:g.attributes.position.array.slice()})}
 // 더미: 얇은 묶음
 const NS=44,th=BT/NS,main=new THREE.Group(),trim=new THREE.Group();S.add(main,trim);
 const slabs=[],white=['#fbfaf6','#e6e4de','#f6f4ef','#dcdad4'].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.85}));
 for(let i=0;i<NS;i++){const a=new THREE.Mesh(new THREE.BoxGeometry(BW,th*.96,BH),white[i%4]),b=new THREE.Mesh(new THREE.BoxGeometry(TR,th*.96,BH+.06),white[(i+1)%4]);for(const q of[a,b]){q.castShadow=q.receiveShadow=true}a.position.y=b.position.y=(i+.5)*th;main.add(a);trim.add(b);slabs.push({a,b,j:(rnd()-.5)*.13,k:(rnd()-.5)*.13})}
 const topM=new THREE.MeshStandardMaterial({map:aT,roughness:.62});
 const pl=(w,h,u0,u1)=>{const g=new THREE.PlaneGeometry(w,h);g.rotateX(-Math.PI/2);const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setX(i,mix(u0,u1,u.getX(i)));const m=new THREE.Mesh(g,topM);m.receiveShadow=true;return m};
 const tA=pl(BW,BH,0,BW/SW),tB=pl(TR,BH,BW/SW,1);S.add(tA);trim.add(tB);
 // 칼날
 const blade=new THREE.Group();{const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(.13,.3);s.lineTo(.13,1.5);s.lineTo(0,1.5);const g=new THREE.ExtrudeGeometry(s,{depth:4.4,bevelEnabled:false});g.translate(0,0,-2.2);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:'#dfe7f5',metalness:1,roughness:.16}));m.castShadow=true;blade.add(m);const h=new THREE.Mesh(new THREE.BoxGeometry(.36,.4,4.6),metal);h.position.set(.08,1.55,0);blade.add(h)}S.add(blade);
 // 책 만들기
 const CT=.022;
 function cover(p,o){const cv=art(p,900,1273,{title:1,logo,...o}),fT=tex(cv);
  const oM=new THREE.MeshPhysicalMaterial({map:fT,roughness:.42,clearcoat:.25,clearcoatRoughness:.5,side:THREE.DoubleSide}),iM=new THREE.MeshStandardMaterial({color:'#f4f2ec',roughness:.8}),sM=new THREE.MeshPhysicalMaterial({color:p[4],roughness:.42,clearcoat:.25,side:THREE.DoubleSide});
  const g=new THREE.Group(),w=BW+.01,h=BH+.01;
  const bk=new THREE.Mesh(new THREE.BoxGeometry(w,CT,h),[sM,sM,iM,sM,sM,sM]);bk.position.set(BW/2,-CT/2,0);
  const sp=new THREE.Group(),spm=new THREE.Mesh(new THREE.BoxGeometry(BT+CT,CT,h),[sM,sM,iM,sM,sM,sM]);spm.position.set(-(BT+CT)/2,-CT/2,0);sp.add(spm);
  const fr=new THREE.Group();fr.position.x=-(BT+CT);const fm=new THREE.Mesh(new THREE.BoxGeometry(w,CT*.9,h),[sM,sM,iM,sM,sM,sM]);fm.position.set(-w/2,-CT/2,0);
  const q=new THREE.BufferGeometry(),y=-CT-.002,z=h/2;q.setAttribute('position',new THREE.Float32BufferAttribute([0,y,-z,-w,y,-z,-w,y,z,0,y,z],3));q.setAttribute('uv',new THREE.Float32BufferAttribute([0,1,1,1,1,0,0,0],2));q.setAttribute('normal',new THREE.Float32BufferAttribute([0,-1,0,0,-1,0,0,-1,0,0,-1,0],3));q.setIndex([0,1,2,0,2,3]);oM.side=THREE.DoubleSide;
  // 접었을 때 바깥이 보이도록 앞면 방향 맞춤
  q.setIndex([0,2,1,0,3,2]);oM.side=THREE.FrontSide;let nA=new THREE.Vector3();{const P=q.attributes.position,a=new THREE.Vector3().fromBufferAttribute(P,0),b=new THREE.Vector3().fromBufferAttribute(P,2),c=new THREE.Vector3().fromBufferAttribute(P,1);nA=b.sub(a).cross(c.sub(a));if(nA.y>0)q.setIndex([0,1,2,0,2,3])}
  const qm=new THREE.Mesh(q,oM);fr.add(fm,qm);sp.add(fr);g.add(bk,sp);g.traverse(m=>{if(m.isMesh){m.castShadow=m.receiveShadow=true}});
  return{g,fold(k){const a=io(cl(k*2)),b=io(cl(k*2-.75,0,1.25)/1.25);sp.rotation.z=-Math.PI/2*a;fr.rotation.z=-Math.PI/2*b}}}
 const edge=(()=>{const c=document.createElement('canvas');c.width=64;c.height=256;const g=c.getContext('2d');for(let i=0;i<256;i++){const v=200+rnd()*50;g.fillStyle=`rgb(${v},${v-1},${v-6})`;g.fillRect(0,i,64,1)}return tex(c)})();
 const books=PAL.map((p,i)=>{const G=new THREE.Group(),c=cover(p,{ph:i*1.7});const inner=new THREE.Group();inner.add(c.g);inner.position.set(-BW/2,CT,0);G.add(inner);
  if(i){const e=new THREE.MeshStandardMaterial({map:edge,roughness:.85});const b=new THREE.Mesh(new THREE.BoxGeometry(BW-.03,BT,BH-.03),e);b.position.set(BW/2-.01,BT/2,0);b.castShadow=true;inner.add(b);c.fold(1)}
  const piv=new THREE.Group();piv.add(G);S.add(piv);return{piv,G,c,inner}});
 // 첫 책의 속지는 재단된 더미
 const cam=new THREE.PerspectiveCamera(30,W/H,1,60);
 const veil=document.createElement('canvas');
 const kf=[ // t, 위치, 바라보는 곳
  [0,[6.6,4.0,6.6],[5.6,.75,.1]],[1.5,[4.2,4.4,7.6],[4.0,.7,0]],[3.3,[.2,4.6,8.6],[1.3,.4,0]],[5.0,[-2.0,3.7,8.0],[.35,.3,0]],[6.1,[-2.1,3.2,7.5],[.4,.35,0]],[7.4,[-1.0,4.9,8.8],[-.15,.25,0]],...(MOB?[[9.4,[-.4,2.6,12.4],[0,1.35,0]],[12,[.5,2.3,11.6],[0,1.4,0]]]:[[9.6,[-1.6,2.9,12.6],[.35,1.25,0]],[12,[-1.1,2.6,11.9],[.5,1.3,0]]])];
 function camAt(t){let i=0;while(i<kf.length-2&&t>kf[i+1][0])i++;const a=kf[Math.max(0,i-1)],b=kf[i],c=kf[i+1],d=kf[Math.min(kf.length-1,i+2)],u=seg(t,b[0],c[0]),hm=(k,j)=>{const m1=(c[k][j]-a[k][j])/((c[0]-a[0])||1)*(c[0]-b[0]),m2=(d[k][j]-b[k][j])/((d[0]-b[0])||1)*(c[0]-b[0]),u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*b[k][j]+(u3-2*u2+u)*m1*.8+(-2*u3+3*u2)*c[k][j]+(u3-u2)*m2*.8};
  const p=[0,1,2].map(j=>hm(1,j)),l=[0,1,2].map(j=>hm(2,j)),z=MOB?1.12:1;cam.position.set(l[0]+(p[0]-l[0])*z,l[1]+(p[1]-l[1])*z,l[2]+(p[2]-l[2])*z);cam.lookAt(...l);kL=l;
  const ox=MOB?0:-mix(.215,.192,io(seg(t,8.4,9.8))),oy=MOB?-.13:-.02;cam.setViewOffset(W,H,W*ox,H*oy,W,H)}
 let kL=[0,0,0];window.draw=t=>{
  camAt(t);
  // 쌓인 높이: 종이가 내려앉을수록
  const nl=landT.filter(x=>x<=t).length,hs=cl(.012+(BT-.012)*Math.pow(seg(t,1.0,landT[19]),1.25),.012,BT),vis=Math.max(1,Math.round(hs/th)),tidy=io(seg(t,5.05,5.45));
  const top=vis*th,has=nl>0;
  const cut=6.25,up=io(seg(t,4.6,5.3)),bd=t<cut?inn(seg(t,5.85,cut)):0,lift=io(seg(t,6.5,7.1));
  // 종이 비행
  const act=landT.map((L,i)=>({L,i})).filter(o=>t>o.L-2.1&&t<o.L);
  sheets.forEach((s,i)=>{const o=act.find(a=>a.i%17===i);s.m.visible=!!o;if(!o)return;const u=(t-o.L+2.1)/2.1,x=mix(14,TR/2,1-Math.pow(1-u,1.55)),la=io(seg(u,.8,1)),P=s.m.geometry.attributes.position,j=slabs[o.i%NS];
   for(let v=0;v<P.count;v++){const bx=s.b[v*3],bz=s.b[v*3+2],wx=bx+x,k=cl((wx-1)/1.0),f=k*k*(3-2*k),y=mix(top+.02+(1-la)*(.10+.12*Math.sin((bx+SW/2)*2.2+u*9)),1.01,f*(1-la*.98));P.setXYZ(v,wx+j.j*.6,y+(o.i-nl)*.016,bz+j.k*.6)}P.needsUpdate=true;s.m.geometry.computeVertexNormals()});
  // 더미
  const bookOn=t>=8.25;
  slabs.forEach((s,i)=>{const v=i<vis&&has,j=1-tidy;s.a.visible=v;s.b.visible=v&&t<7.4;s.a.position.x=s.j*j;s.a.position.z=s.k*j;s.b.position.x=0;s.b.position.z=s.k*j;s.b.position.x=s.j*j});
  tA.visible=has&&t<8.6;tA.position.set(slabs[vis-1].j*(1-tidy),top+.003,slabs[vis-1].k*(1-tidy));tB.visible=has;tB.position.set(slabs[vis-1].j*(1-tidy),top+.003,slabs[vis-1].k*(1-tidy));
  const f=seg(t,cut,7.3);trim.position.set(BW/2+TR/2+out(f)*2.6,-inn(cl(f*1.6))*0+Math.sin(cl(f*1.4)*Math.PI)*.12,0);trim.rotation.z=-out(cl(f*1.3))*Math.PI/2*.0-f*.12;trim.visible=has&&t<7.3;
  if(f>0){slabs.forEach((s,i)=>{s.b.position.x+=out(f)*(i/NS)*1.3;s.b.position.y=(i+.5)*th*(1-out(cl(f*1.5))*.75);s.b.rotation.y=(s.j*4)*f});tB.position.x+=out(f)*1.3;tB.position.y=NS*th*(1-out(cl(f*1.5))*.75)+.004}else slabs.forEach((s,i)=>{s.b.position.y=(i+.5)*th;s.b.rotation.y=0});
  blade.visible=t>4.6&&t<7.1;blade.position.set(BW/2+.004,mix(mix(4.2,1.35,up),0,bd)+lift*4.2,0);if(t>=cut)blade.position.y=lift*4.4;
  // 인쇄 바 퇴장
  const pe=inn(seg(t,3.9,5.1)),pi=out(seg(t,-.4,.3));press.position.set(pe*5,pe*1.5,-pe*2);press.visible=t<5.1;glow.forEach((l,i)=>l.intensity=3.2*(1-pe)*(.8+.2*Math.sin(t*9+i*1.6)));
  // 표지
  const b0=books[0],ci=out(seg(t,6.75,7.35)),fo=seg(t,7.3,8.7);b0.piv.visible=t>6.75;b0.c.fold(fo);
  b0.c.g.position.x=-(1-ci)*5.5;
  const st=io(seg(t,8.6,9.7));
  const lay=(b,s,x,z,yaw,lift)=>{b.piv.position.set(x*s,0,z*s);b.piv.rotation.y=yaw*s;b.G.rotation.x=Math.PI/2*s;b.G.position.set(0,Math.sin(s*Math.PI/2)*(BH/2+.005)+Math.sin(s*Math.PI)*.35+(lift||0),0)};
  lay(b0,st,MOB?-.35:-.25,MOB?1.15:.9,MOB?.2:.08);
  // 속지를 책과 함께 움직임
  if(main.parent!==b0.inner)b0.inner.add(main,tA);const mg=t>6.75?CT:0;main.position.set(BW/2,-CT+mg*ci,0);tA.position.x+=BW/2;tA.position.y+=-CT+mg*ci;b0.piv.visible=true;b0.c.g.visible=t>6.75;
  const pos=!MOB?[null,[1.05,-.55,-.16],[2.0,-1.1,-.2],[2.9,-1.65,-.24],[3.75,-2.2,-.28]]:[null,[1.55,.1,-.1],[-2.0,.1,.34],[2.95,-.75,-.26],[-3.25,-.8,.44]];
  books.forEach((b,i)=>{if(!i)return;const s=out(seg(t,8.95+i*.17,10.15+i*.17));b.piv.visible=s>0;const p=pos[i];lay(b,1,p[0],p[1],p[2]);b.piv.position.x=p[0]+(1-s)*Math.sign(p[0])*6;b.piv.rotation.y=p[2]+(1-s)*Math.sign(p[0])*1.2});
  {const d=new THREE.Vector3();cam.getWorldDirection(d);d.y=0;d.normalize();halo.position.set(kL[0]+d.x*7,2.2,kL[2]+d.z*7);halo.lookAt(cam.position.x,2.2,cam.position.z);halo.material.opacity=.75;fl.material.uniforms.foc.value.set(...kL)}
  R.render(S,cam);
  const fade=Math.min(1,seg(t,0,.35)+.0)*(1-seg(t,11.55,12));return fade};
 veil.width=W;veil.height=H;const vg=veil.getContext('2d');
 window.shot=(t,q=.93,sub=1)=>{vg.globalAlpha=1;let f=1;for(let k=0;k<sub;k++){f=draw(Math.max(0,t+k/30/sub*.6));vg.globalAlpha=1/(k+1);vg.drawImage(R.domElement,0,0)}vg.globalAlpha=1-f;vg.fillStyle='#070D1E';vg.fillRect(0,0,W,H);vg.globalAlpha=1;return veil.toDataURL('image/jpeg',q)};
 window.ready=1}
main().catch(e=>{window.err=String(e.stack)});
