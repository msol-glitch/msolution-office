/* 공장 실사 표지 (현황판 홈 '공장' 칸) — 12/19 대표 요청.
   평소엔 실사 그림이 보이고, 동을 누르면 그 자리로 확대되며 흐려지고 → 3D 트윈(center.html#z=동)이 같은 자리에서 이어 열림.
   그림은 사내용이라 공개 GitHub에 두지 않고 Supabase 비공개 저장소 center-photos/ph/cover_*.jpg 에 둠(로그인한 사람만 받음).
   갈아 끼우기: '표지 바꾸기'로 새 그림을 올리면 이름이 cover_날짜시각.jpg 로 쌓이고, 가장 최근 것을 씀(예전 그림은 지우지 않음).
   동 자리(누르는 칸)는 그림 크기에 대한 비율(0~1)로 적어 둠 → 같은 구도로 다시 만든 그림이면 그대로 맞음. 구도가 바뀌면 AREAS만 고치면 됨. */
(()=>{'use strict';
const W=window,doc=document,$=i=>doc.getElementById(i),M=()=>W.MSOL||{};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 1219 그림(936×487) 기준 동 자리. id는 3D 트윈 동 id와 같음
const AREAS=[
 {id:'yard',n:'자재창고',p:[[155,153],[328,148],[332,226],[172,238]]},
 {id:'robot',n:'로봇 셀',p:[[95,186],[180,183],[182,262],[98,268]]},
 {id:'inj',n:'사출동',p:[[163,244],[330,226],[336,328],[176,346]],team:null},
 {id:'t1',n:'조립1팀',p:[[330,216],[500,206],[506,292],[336,328]],team:'조립1팀'},
 {id:'t2',n:'조립2팀',p:[[333,128],[465,112],[485,192],[350,208]],team:'조립2팀'},
 {id:'vac',n:'진공동',p:[[447,100],[602,84],[630,182],[476,197]]},
 {id:'t3',n:'조립3팀',p:[[604,72],[715,60],[746,151],[624,170]],team:'조립3팀'},
 {id:'front',n:'앞마당',p:[[486,203],[630,182],[700,190],[680,232],[786,242],[500,286]]},
 {id:'iqc',n:'수입검사·한도견본실',p:[[678,197],[773,186],[786,240],[690,251]]}
].map(a=>({...a,p:a.p.map(([x,y])=>[x/936,y/487])}));
let IMG=null,NAME='',busy=false,HZ=[];
// 위험 표시(12/19): 끝나지 않은 위험제보·순회 지적. 안전통합 제보 화면에서 누른 자리(pos "동:x,y", 이 그림 틀 0~1)가 있으면 그 점에, 없으면 그 팀 동 가운데에 빨간 핀
const TZ={'조립1팀':'t1','조립2팀':'t2','조립3팀':'t3'};
function hzWhere(h){const m=/^([a-z0-9]+):([\d.]+),([\d.]+)$/.exec(h.pos||'');if(m&&AREAS.some(a=>a.id===m[1])){const x=+m[2],y=+m[3];if(x>=0&&x<=1&&y>=0&&y<=1)return{z:m[1],x,y}}const z=TZ[h.team];return z?{z}:null}
async function hzLoad(){try{const r=await M().rpc?.('office_home_hazards');if(Array.isArray(r))HZ=r}catch(e){}}
async function api(path,opt){const c=M().sb,t=await M().token();return fetch(c.url+path,{...opt,headers:{apikey:c.key,Authorization:'Bearer '+t,...(opt&&opt.headers)}})}
async function latest(){const r=await api('/storage/v1/object/list/center-photos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:'ph/',search:'cover_',limit:100,sortBy:{column:'name',order:'desc'}})});
 if(!r.ok)return null;const L=(await r.json()||[]).map(o=>o.name).filter(n=>/^cover_\d{8,14}\.(jpg|jpeg|png|webp)$/i.test(n)).sort().reverse();return L[0]||null}
async function blobOf(name){const r=await api('/storage/v1/object/authenticated/center-photos/ph/'+encodeURIComponent(name),{});if(!r.ok)throw new Error('표지 그림을 받지 못했습니다');return r.blob()}
async function load(){if(!M().token)return;await hzLoad();try{const n=await latest();if(!n){NAME='';IMG=null;draw();return}if(n!==NAME||!IMG){const b=await blobOf(n);const u=URL.createObjectURL(b);const im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=u});IMG={u,w:im.naturalWidth,h:im.naturalHeight};NAME=n}draw()}catch(e){draw()}}
const ctr=p=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];
function counts(){const st=M().teamStatus?.()||{};return st}
function draw(){const box=$('fcv'),mini=$('mini');if(!box)return;
 if(!IMG){box.hidden=false;box.innerHTML=`<div class="fce"><span>공장 실사 표지가 아직 없습니다.</span><label class="fcu">표지 그림 올리기<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-fcu></label></div>`;if(mini)mini.hidden=false;return}
 if(mini)mini.hidden=true;box.hidden=false;const {w,h}=IMG,st=counts();
 box.innerHTML=`<svg class="fcs" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="공장 실사 그림. 동을 누르면 3D 트윈으로 들어갑니다"><image href="${IMG.u}" x="0" y="0" width="${w}" height="${h}"/>`+
  AREAS.map(a=>{const pts=a.p.map(([x,y])=>`${(x*w).toFixed(1)},${(y*h).toFixed(1)}`).join(' '),[cx,cy]=ctr(a.p),s=a.team&&st[a.team]||null;
   const tags=s?[s.s?`<tspan class="r">안전 ${s.s}</tspan>`:'',s.h?`<tspan class="o">이력 ${s.h}</tspan>`:''].filter(Boolean).join(' '):'';
   const hz=HZ.filter(x=>hzWhere(x)?.z===a.id),hl=hz.map(x=>(x.k==='hz'?'위험제보':'순회 지적')+' · '+(x.place?x.place+' · ':'')+x.text).join('\n');
   return `<g class="fca${hz.length?' hz':''}" data-z="${a.id}" tabindex="0" role="link" aria-label="${esc(a.n)}${hz.length?` 위험 ${hz.length}건`:''} 3D로 보기">${hz.length?`<title>${esc(a.n)} 위험 ${hz.length}건\n${esc(hl)}</title>`:''}<polygon points="${pts}"/><text x="${(cx*w).toFixed(1)}" y="${(cy*h).toFixed(1)}">${esc(a.n)}${tags?' '+tags:''}</text></g>`}).join('')+pins(w,h)+`</svg><label class="fcu sm" title="새 그림으로 바꾸기 (예전 그림은 남음)">표지 바꾸기<input type="file" accept="image/jpeg,image/png,image/webp" hidden data-fcu></label>`}
// 핀: 누른 자리가 있는 건은 그 점마다, 없는 건은 동 가운데에 숫자 하나로
function pins(w,h){const out=[],zc={};let off=0;for(const x of HZ){const p=hzWhere(x);if(!p){off++;continue}if(p.x!=null)out.push([p.x*w,p.y*h,1]);else zc[p.z]=(zc[p.z]||0)+1}
 for(const [z,n] of Object.entries(zc)){const a=AREAS.find(q=>q.id===z),[cx,cy]=ctr(a.p);out.push([cx*w,cy*h-22,n])}
 return (off?`<g class="fhz off" transform="translate(14,14)"><rect x="0" y="0" width="150" height="26" rx="13"/><text x="75" y="17.5">동 모름 위험 ${off}건</text></g>`:'')+out.map(([x,y,n])=>`<g class="fhz" transform="translate(${x.toFixed(1)},${y.toFixed(1)})"><circle class="pl" r="13"/><circle r="11"/><text y="4.5">${n>1?n:'!'}</text></g>`).join('')}
// 누르면: 그 동 쪽으로 화면(보는 칸)을 좁혀 확대하면서 흐리게 → 3D 트윈의 같은 동으로
function go(id){if(busy||!IMG)return;const a=AREAS.find(x=>x.id===id);if(!a)return;busy=true;const svg=$('fcv').querySelector('svg'),{w,h}=IMG;
 const xs=a.p.map(q=>q[0]*w),ys=a.p.map(q=>q[1]*h),bx=Math.min(...xs),by=Math.min(...ys),bw=Math.max(...xs)-bx,bh=Math.max(...ys)-by;
 const k=Math.max(bw/w,bh/h)*1.6,tw=w*k,th=h*k,tx=bx+bw/2-tw/2,ty=by+bh/2-th/2;
 try{sessionStorage.setItem('msol-cover-zoom',JSON.stringify({id,name:NAME,box:[tx/w,ty/h,tw/w,th/h],at:Date.now()}))}catch(e){}
 const RM=W.matchMedia&&W.matchMedia('(prefers-reduced-motion: reduce)').matches,T=RM?1:750,t0=performance.now();svg.classList.add('zoom');
 const step=t=>{const q=Math.min(1,(t-t0)/T),e=1-Math.pow(1-q,3);svg.setAttribute('viewBox',`${(tx*e).toFixed(1)} ${(ty*e).toFixed(1)} ${(w+(tw-w)*e).toFixed(1)} ${(h+(th-h)*e).toFixed(1)}`);svg.style.opacity=String(1-0.85*Math.max(0,(q-.45)/.55));
  if(q<1)requestAnimationFrame(step);else location.href='center.html#z='+id};requestAnimationFrame(step)}
async function upload(f){if(!f||!/^image\//.test(f.type))return;try{M().toast?.('표지 그림을 올리는 중…');
 const im=await createImageBitmap(f),k=Math.min(1,1872/im.width),c=doc.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
 const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',.88)),d=new Date(),z=n=>String(n).padStart(2,'0'),name=`cover_${d.getFullYear()}${z(d.getMonth()+1)}${z(d.getDate())}${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.jpg`;
 const r=await api('/storage/v1/object/center-photos/ph/'+name,{method:'POST',headers:{'Content-Type':'image/jpeg','x-upsert':'false'},body:b});if(!r.ok)throw new Error('올리기 실패 ('+r.status+')');
 NAME='';IMG=null;await load();M().toast?.('공장 표지를 바꿨습니다. 예전 그림은 저장소에 남아 있습니다')}catch(e){M().toast?.(e.message||String(e),1)}}
function init(){const box=$('fcv');if(!box||box._on)return;box._on=1;
 box.addEventListener('click',e=>{const g=e.target.closest('[data-z]');if(g)go(g.dataset.z)});
 box.addEventListener('keydown',e=>{if(e.key!=='Enter'&&e.key!==' ')return;const g=e.target.closest('[data-z]');if(g){e.preventDefault();go(g.dataset.z)}});
 box.addEventListener('change',e=>{if(e.target.matches('[data-fcu]')){const f=e.target.files[0];e.target.value='';upload(f)}});
 load();setInterval(()=>{if(!doc.hidden)load()},10*60000)}
const st=doc.createElement('style');st.textContent=`
#fcv{position:relative;flex:1;min-height:0;display:flex}#fcv[hidden]{display:none}
#fcv .fcs{width:100%;height:100%;display:block;border-radius:10px}
#fcv .fca polygon{fill:rgba(255,255,255,0);stroke:rgba(255,255,255,0);stroke-width:2;transition:fill .2s,stroke .2s;cursor:pointer}
#fcv .fca text{font:700 15px/1 sans-serif;fill:#fff;paint-order:stroke;stroke:rgba(20,20,20,.75);stroke-width:3.5px;text-anchor:middle;opacity:0;transition:opacity .2s;pointer-events:none}
#fcv .fca text .r{fill:#ffb3a7}#fcv .fca text .o{fill:#ffd79a}
#fcv .fca:hover polygon,#fcv .fca:focus polygon{fill:rgba(255,255,255,.22);stroke:#fff}#fcv .fca:hover text,#fcv .fca:focus text{opacity:1}#fcv .fca:focus{outline:none}
#fcv .fcs.zoom .fca,#fcv .fcs.zoom .fhz{display:none}
#fcv .fca.hz polygon{fill:rgba(208,2,27,.14);stroke:rgba(208,2,27,.85)}
#fcv .fhz{pointer-events:none}#fcv .fhz circle{fill:#d0021b;stroke:#fff;stroke-width:2}#fcv .fhz circle.pl{fill:none;stroke:#d0021b;stroke-width:3;opacity:.7;transform-box:fill-box;transform-origin:center;animation:fhz 1.4s ease-out infinite}
#fcv .fhz.off rect{fill:#d0021b;stroke:#fff;stroke-width:2}#fcv .fhz text{font:800 13px/1 sans-serif;fill:#fff;text-anchor:middle}
@keyframes fhz{0%{transform:scale(1);opacity:.7}100%{transform:scale(2.1);opacity:0}}@media (prefers-reduced-motion:reduce){#fcv .fhz circle.pl{animation:none}}
#fcv .fce{margin:auto;display:flex;flex-direction:column;gap:8px;align-items:center;font-size:13px;color:var(--sub)}
#fcv .fcu{display:inline-flex;align-items:center;min-height:30px;padding:0 12px;border-radius:8px;border:1px solid var(--line,#d6d2c6);background:var(--card);font-size:12px;cursor:pointer}
#fcv .fcu.sm{position:absolute;right:6px;bottom:6px;opacity:.0;transition:opacity .2s}#fcv:hover .fcu.sm{opacity:.9}`;
doc.head.appendChild(st);
W.MSOL_COVER={init,load,go,draw,AREAS,hzWhere,get HZ(){return HZ}};
if(doc.readyState!=='loading')setTimeout(init,0);else doc.addEventListener('DOMContentLoaded',init);
})();
