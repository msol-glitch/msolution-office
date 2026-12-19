/* 이력센터 PC 일괄 등록 (현황판) — 핸드폰·카톡에 모아 둔 사진·글을 PC에서 한꺼번에 이력데이터센터에 올림.
   - 올린 건은 본문 앞에 [PC저장]이 붙고, 핸드폰 이력 화면에 그대로 보이며 현장에서 사진·메모를 이어 붙일 수 있음(기존 qms_history_attach).
   - 올리기 전에 겹침 확인(qms_pc_dupcheck): 같은 사진(지문), 같은 라인·차종 ±30분 기록, 비슷한 기록(이력센터 재발 묶기와 같은 낱말 기준).
   - 비슷한 기록이 있으면 '그 건에 반복 발생으로 붙이기'(qms_pc_import link_to) 또는 '새 건으로'를 고름.
   - 서버 함수 qms_pc_import·qms_pc_dupcheck 가 있어야 동작함 (sql/2026-12-19_pc_import_PENDING.sql, 대표 승인 후 실행).
   현황판(index.html)이 window.MSOL 로 rpc·upload·me·reload 를 넘겨 줌. 다른 회사로 옮길 때는 이 파일과 연결 몇 줄만 가져가면 됨. */
(()=>{'use strict';
const W=window,doc=document,$=i=>doc.getElementById(i),M=()=>W.MSOL||{};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const toast=(m,e)=>M().toast?M().toast(m,e):console.log(m);
const VEH=['KA4','CE1/CT1','SV1','GN7','SP3k'];
const CATS=['불량','설비이상','자재이상','변동점(4M)','변동점·T/O','경험·노하우','기타','미분류'];
const GAP=10*60*1000;// 10분 넘게 떨어진 사진은 다른 건으로 나눔
const MAXP=30;// 한 기록에 자료 30개까지 (이력센터 규칙)
const fmtDT=t=>{const d=new Date(t);return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`};
const md=t=>{const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()}`};

// ── 사진 찍은 때 알아내기: ①사진 속 촬영 시각(EXIF) ②파일 이름(KakaoTalk_20261210_191059 같은) ③파일 저장 시각 ──
function exifTime(buf){const v=new DataView(buf);if(v.byteLength<4||v.getUint16(0)!==0xFFD8)return null;let o=2;
 while(o+4<v.byteLength){if(v.getUint8(o)!==0xFF)return null;const mk=v.getUint8(o+1),len=v.getUint16(o+2);
  if(mk===0xE1&&v.getUint32(o+4)===0x45786966){const t=o+10,le=v.getUint16(t)===0x4949,g16=x=>v.getUint16(x,le),g32=x=>v.getUint32(x,le);
   const read=(ifd,want)=>{if(ifd<=0||t+ifd+2>v.byteLength)return null;const n=g16(t+ifd);for(let i=0;i<n;i++){const e=t+ifd+2+i*12;if(e+12>v.byteLength)break;if(g16(e)===want)return{type:g16(e+2),cnt:g32(e+4),val:g32(e+8),at:e+8}}return null};
   const ascii=en=>{if(!en)return null;const at=en.cnt>4?t+en.val:en.at;let s='';for(let i=0;i<Math.min(en.cnt,19)&&at+i<v.byteLength;i++)s+=String.fromCharCode(v.getUint8(at+i));return s};
   const ifd0=g32(t+4),ex=read(ifd0,0x8769);const s=ascii(ex&&read(ex.val,0x9003))||ascii(read(ifd0,0x0132));
   const m=s&&/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(s);return m?new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]).getTime():null}
  if(mk===0xDA)return null;o+=2+len}return null}
function nameTime(n){const m=/(20\d\d)[-_.]?(\d\d)[-_.]?(\d\d)[-_ T]?(\d\d)[-_.:]?(\d\d)[-_.:]?(\d\d)/.exec(n||'');if(!m)return null;
 const d=new Date(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]);return isNaN(d)||m[2]>12||m[3]>31||m[4]>23?null:d.getTime()}
async function hashOf(buf){const h=await crypto.subtle.digest('SHA-256',buf);return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('')}

let G=[],seq=0,busy=false,checked=false,LINESET=[];
// G: 건 목록 [{key,photos:[{f,u,at,h,src}],at,veh,line,cat,text,res,choice,linkTo,done,err}]
function newGroup(at){return{key:'g'+(++seq),photos:[],at:at||Date.now(),veh:'',line:'',cat:'불량',text:'',res:null,choice:'new',linkTo:null,done:null,err:''}}

async function addFiles(fs){const im=[...fs].filter(f=>f&&/^image\//.test(f.type));if(!im.length)return toast('사진(그림) 파일만 넣을 수 있습니다',1);
 const all=G.flatMap(g=>g.photos.map(p=>p.h)),list=[];
 for(const f of im){const buf=await f.arrayBuffer();const h=await hashOf(buf);
  if(all.includes(h)||list.some(x=>x.h===h)){toast(`${f.name||'사진'}: 이미 넣은 사진이라 뺐습니다`);continue}
  const ex=/jpe?g/i.test(f.type)?exifTime(buf):null,nt=nameTime(f.name),at=ex||nt||f.lastModified||Date.now();
  list.push({f,u:URL.createObjectURL(f),at,h,src:ex?'사진 속 촬영 시각':nt?'파일 이름':'파일 저장 시각'})}
 list.sort((a,b)=>a.at-b.at);
 const open=G.filter(g=>!g.done);
 for(const p of list){let g=open.find(g=>g.photos.length&&g.photos.length<MAXP&&Math.abs(p.at-g.photos[g.photos.length-1].at)<=GAP);
  if(!g){g=newGroup(p.at);const d=defaults();Object.assign(g,d);G.push(g);open.push(g)}g.photos.push(p);if(p.at<g.at)g.at=p.at;g.res=null}
 checked=false;render()}
function defaults(){const v=$('hidv')?.value||'',l=$('hidl')?.value||'',c=$('hidc')?.value||'불량';return{veh:v,line:l,cat:c}}

function dlg(){let d=$('hid');if(d)return d;d=doc.createElement('dialog');d.id='hid';doc.body.appendChild(d);
 const st=doc.createElement('style');st.textContent=CSS;doc.head.appendChild(st);
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 d.addEventListener('click',onClick);d.addEventListener('input',onInput);d.addEventListener('change',onInput);
 d.addEventListener('paste',e=>{const fs=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);if(fs.length){e.preventDefault();e.stopPropagation();addFiles(fs)}});
 return d}
function open(){const d=dlg();render();if(!d.open)d.showModal?d.showModal():d.setAttribute('open','')}
function close(){if(busy)return;const d=$('hid');if(d)d.close?d.close():d.removeAttribute('open')}

function render(){const d=$('hid');if(!d)return;const pend=G.filter(g=>!g.done&&!(g.choice==='skip'));
 const opt=(arr,v,blank)=>(blank?`<option value="">${blank}</option>`:'')+arr.map(x=>`<option${x===v?' selected':''}>${esc(x)}</option>`).join('');
 d.innerHTML=`<div class="hw"><div class="hh"><b>이력센터에 PC로 올리기</b><span>대표·이성희만 · 이력센터에 [PC저장]으로 들어가고 핸드폰에서도 보입니다</span><button type="button" class="x" data-a="close" aria-label="닫기">×</button></div>
 <div class="hb">
  <div class="hz" id="hidz" tabindex="0">핸드폰·카톡에서 모아 둔 사진을 여기로 끌어다 놓거나, 누르거나, Ctrl+V 하세요 (여러 장)<br><small>찍은 시각이 10분 넘게 떨어지면 다른 건으로 나눕니다. 시각은 사진 속 촬영 시각 → 파일 이름 → 파일 저장 시각 순으로 읽습니다.</small><input type="file" id="hidf" accept="image/*" multiple hidden></div>
  <div class="hbar"><span>모든 건에 채우기</span><select id="hidv">${opt(VEH,'', '차종')}</select><input id="hidl" list="hidll" placeholder="라인"><select id="hidc">${opt(CATS,'불량')}</select><button type="button" data-a="fill">채우기</button><span class="sp"></span><button type="button" data-a="text">글만 한 건 추가</button></div>
  <datalist id="hidll">${LINESET.map(l=>`<option value="${esc(l)}">`).join('')}</datalist>
  ${G.map((g,i)=>card(g,i,opt)).join('')||'<p class="em">아직 넣은 사진이 없습니다.</p>'}
 </div>
 <div class="hf"><span id="hidm">${G.length?`${G.length}건 · 사진 ${G.reduce((s,g)=>s+g.photos.length,0)}장 · 올릴 것 ${pend.length}건`:''}</span><span class="sp"></span>
  <button type="button" data-a="check"${!G.length||busy?' disabled':''}>겹치는 것 확인</button><button type="button" class="pri" data-a="go"${!pend.length||busy?' disabled':''}>올리기</button></div></div>`;
 const z=$('hidz'),fi=$('hidf');z.onclick=e=>{if(e.target!==fi)fi.click()};fi.onchange=()=>{addFiles(fi.files);fi.value=''};
 ['dragenter','dragover'].forEach(k=>z.addEventListener(k,e=>{e.preventDefault();z.classList.add('on')}));['dragleave','drop'].forEach(k=>z.addEventListener(k,()=>z.classList.remove('on')));
 z.addEventListener('drop',e=>{e.preventDefault();addFiles(e.dataTransfer?.files||[])})}

function card(g,i,opt){const lock=g.done||busy;const r=g.res;
 let chk='';
 if(g.done)chk=`<p class="ok">올라감 · 이력센터 ${g.done.id}번${g.done.recur?` · 같은 사건 반복 ${g.done.recur}회째`:''}</p>`;
 else if(r){const same=r.same_photo||[],sim=r.similar||[],near=r.same_time||[];
  if(same.length)chk+=`<div class="bad">같은 사진이 이미 PC로 올라가 있습니다: ${same.map(x=>`${x.id}번 ${md(x.at)} ${esc(x.title)}`).join(' / ')}
   <label><input type="radio" name="c${g.key}" value="skip"${g.choice==='skip'?' checked':''}${lock?' disabled':''}> 이 건은 올리지 않음</label></div>`;
  if(sim.length)chk+=`<div class="sim"><b>비슷한 기록이 있습니다.</b> 같은 불량이면 그 건에 붙여 '반복 발생'으로 셉니다.${sim.map(x=>`<label><input type="radio" name="c${g.key}" value="link:${x.id}"${g.choice==='link'&&g.linkTo===x.id?' checked':''}${lock?' disabled':''}> ${x.id}번에 반복 발생으로 붙이기 · ${md(x.at)} ${esc(x.line||x.vehicle||'')} · ${esc(x.title)}${x.recur?` <em>(지금 반복 ${x.recur}회)</em>`:''}<small>겹친 낱말: ${esc((x.words||[]).join(', '))}</small></label>`).join('')}</div>`;
  if(near.length)chk+=`<div class="near">같은 라인·차종에 30분 안 기록: ${near.map(x=>`${x.id}번 ${md(x.at)} ${esc(x.title)}`).join(' / ')}</div>`;
  if(same.length||sim.length)chk+=`<label class="nw"><input type="radio" name="c${g.key}" value="new"${g.choice==='new'?' checked':''}${lock?' disabled':''}> 새 건으로 올리기</label>`;
  else chk+=`<p class="ok2">겹치는 기록 없음 · 새 건으로 올립니다</p>`}
 if(g.err)chk+=`<p class="bad">${esc(g.err)}</p>`;
 return `<section class="hc${g.done?' done':''}${g.choice==='skip'&&!g.done?' skip':''}" data-k="${g.key}"><div class="ht"><b>${i+1}건</b><span>사진 ${g.photos.length}장${g.photos[0]?` · 시각은 ${esc(g.photos[0].src)}`:''}</span><span class="sp"></span>${lock?'':`<button type="button" data-a="del">이 건 빼기</button>`}</div>
 ${g.photos.length?`<div class="hp">${g.photos.map((p,j)=>`<figure><img src="${p.u}" alt=""><figcaption>${md(p.at)} ${p2(new Date(p.at).getHours())}:${p2(new Date(p.at).getMinutes())}</figcaption>${lock?'':`<div><button type="button" data-a="px" data-j="${j}" title="빼기">×</button>${i>0?`<button type="button" data-a="pprev" data-j="${j}" title="앞 건으로">←</button>`:''}${j>0?`<button type="button" data-a="psplit" data-j="${j}" title="여기서 새 건으로 나누기">✂</button>`:''}</div>`}</figure>`).join('')}</div>`:''}
 <div class="hg"><label>일시<input type="datetime-local" data-f="at" value="${fmtDT(g.at)}"${lock?' disabled':''}></label><label>차종<select data-f="veh"${lock?' disabled':''}>${opt(VEH,g.veh,'고르기')}</select></label><label>라인<input data-f="line" list="hidll" value="${esc(g.line)}"${lock?' disabled':''}></label><label>유형<select data-f="cat"${lock?' disabled':''}>${opt(CATS,g.cat)}</select></label></div>
 <textarea data-f="text" rows="2" maxlength="4900" placeholder="무엇이 있었는지 (예: 신슐레이션 패드 터짐 30개, 선별 후 격리)"${lock?' disabled':''}>${esc(g.text)}</textarea>
 <div class="hr">${chk}</div></section>`}

function gOf(el){const k=el.closest('[data-k]')?.dataset.k;return G.find(g=>g.key===k)}
function onInput(e){const t=e.target,g=gOf(t);
 if(t.type==='radio'&&g){const v=t.value;if(v==='skip')g.choice='skip';else if(v==='new'){g.choice='new';g.linkTo=null}else if(v.startsWith('link:')){g.choice='link';g.linkTo=+v.slice(5)}render();return}
 if(!g||!t.dataset.f)return;const f=t.dataset.f;
 if(f==='at'){const d=new Date(t.value);if(!isNaN(d))g.at=d.getTime()}else g[f]=t.value;
 if(e.type==='change'||f!=='text'){g.res=null;checked=false}else{g.res=null;checked=false}
 const m=$('hidm');if(m)m.textContent='바뀐 내용은 올리기 전에 겹침을 다시 확인합니다'}
async function onClick(e){const b=e.target.closest('button[data-a]');if(!b||busy)return;const a=b.dataset.a,g=gOf(b);
 if(a==='close')return close();
 if(a==='text'){const n=newGroup(Date.now());Object.assign(n,defaults());G.push(n);checked=false;return render()}
 if(a==='fill'){const d=defaults();G.filter(x=>!x.done).forEach(x=>{if(d.veh)x.veh=d.veh;if(d.line)x.line=d.line;if(d.cat)x.cat=d.cat;x.res=null});checked=false;return render()}
 if(a==='del'&&g){g.photos.forEach(p=>URL.revokeObjectURL(p.u));G=G.filter(x=>x!==g);return render()}
 if(g&&a==='px'){const p=g.photos.splice(+b.dataset.j,1)[0];URL.revokeObjectURL(p.u);g.res=null;if(!g.photos.length&&!g.text)G=G.filter(x=>x!==g);return render()}
 if(g&&a==='pprev'){const i=G.indexOf(g);const prev=G.slice(0,i).reverse().find(x=>!x.done);if(!prev)return;const p=g.photos.splice(+b.dataset.j,1)[0];prev.photos.push(p);prev.res=g.res=null;if(!g.photos.length&&!g.text)G=G.filter(x=>x!==g);return render()}
 if(g&&a==='psplit'){const j=+b.dataset.j,n=newGroup(g.photos[j].at);Object.assign(n,{veh:g.veh,line:g.line,cat:g.cat});n.photos=g.photos.splice(j);G.splice(G.indexOf(g)+1,0,n);g.res=null;return render()}
 if(a==='check')return check();
 if(a==='go')return go()}

// ── 겹침 확인 ──
async function check(){const rpc=M().rpc;if(!rpc)return toast('현황판을 새로고침(F5)해 주세요',1);
 const L=G.filter(g=>!g.done);if(!L.length)return;
 const miss=L.find(g=>!g.text.trim()&&!g.photos.length);if(miss)return toast('사진도 글도 없는 건이 있습니다',1);
 busy=true;render();
 try{const r=await rpc('qms_pc_dupcheck',{p:{items:L.map(g=>({key:g.key,text:[g.text,g.cat].join(' '),vehicle:g.veh,line:g.line,at:new Date(g.at).toISOString(),hashes:g.photos.map(p=>p.h)}))}});
  if(r&&Array.isArray(r.lines))LINESET=[...new Set([...LINESET,...r.lines])].sort();
  for(const it of (r&&r.items)||[]){const g=G.find(x=>x.key===it.key);if(!g)continue;g.res=it;g.err='';
   if((it.same_photo||[]).length)g.choice='skip';
   else if((it.similar||[]).length){g.choice='link';g.linkTo=it.similar[0].id}// 같은 불량을 새 건으로 또 쌓지 않게: 가장 비슷한 건에 붙이는 것을 먼저 골라 둠 (바꿀 수 있음)
   else{g.choice='new';g.linkTo=null}}
  checked=true}
 catch(x){toast(/qms_pc_dupcheck/.test(x.message||'')?'서버에 겹침 확인 기능이 아직 없습니다 (승인 후 추가)':(x.message||String(x)),1)}
 finally{busy=false;render()}}

// ── 올리기: 건마다 ①기록 만들기(또는 기존 사건에 반복 발생으로) ②사진 줄여서 올리기 ③사진 붙이기 ──
async function shrink(f){let im;try{im=await createImageBitmap(f,{imageOrientation:'from-image'})}catch(e){im=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('사진을 읽지 못했습니다'));i.src=URL.createObjectURL(f)})}
 const k=Math.min(1,1600/Math.max(im.width,im.height)),c=doc.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);
 const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);im.close?.();
 return await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('사진 변환 실패')),'image/jpeg',.85))}
async function go(){const m=M();if(!m.rpc||!m.upload)return toast('현황판을 새로고침(F5)해 주세요',1);
 if(!checked||G.some(g=>!g.done&&!g.res)){await check();if(!checked)return;toast('겹침 확인 결과를 보고 다시 올리기를 눌러 주세요');return}
 const L=G.filter(g=>!g.done&&g.choice!=='skip');if(!L.length)return;
 const bad=L.find(g=>!g.text.trim()||g.text.trim().length<2);if(bad)return toast('건마다 내용을 두 글자 이상 적어 주세요',1);
 busy=true;let ok=0,n=0;const me=m.me?.()?.id;
 for(const g of L){n++;const msg=$('hidm');if(msg)msg.textContent=`올리는 중… ${n}/${L.length}건`;g.err='';render();
  try{const r=await m.rpc('qms_pc_import',{p:{text:g.text.trim(),occurred_at:new Date(g.at).toISOString(),vehicle:g.veh,line_name:g.line,event_category:g.cat,
     hashes:g.photos.map(p=>p.h),files:g.photos.map(p=>(p.f.name||'붙인사진').slice(0,120)),...(g.choice==='link'&&g.linkTo?{link_to:g.linkTo}:{})}});
   const id=r&&r.id;if(!id)throw new Error('기록 번호를 받지 못했습니다');
   g.done={id,recur:r.recur||0};// 기록은 이미 생김 → 사진이 실패해도 이 건을 다시 만들지 않음
   if(g.photos.length){const paths=[];let k=0;
    for(const p of g.photos){const blob=await shrink(p.f),path=`${me}/sf/${id}/${Date.now()}_${k++}.jpg`;await m.upload('quality-evidence',path,blob,'image/jpeg');paths.push(path)}
    await m.rpc('qms_history_attach',{p_event_id:id,p_paths:paths,p_note:null})}
   ok++}
  catch(x){g.err=(g.done?`기록 ${g.done.id}번은 만들어졌는데 사진을 붙이지 못했습니다: `:'')+(x.message||String(x))}}
 busy=false;render();toast(`이력센터에 ${ok}건을 올렸습니다${ok<L.length?` · ${L.length-ok}건은 다시 확인해 주세요`:''}`,ok<L.length);m.reload?.()}

const CSS=`
#hid{border:0;border-radius:14px;padding:0;width:min(1080px,96vw);max-width:none;height:min(860px,94vh);background:light-dark(#fbfaf6,#24231f);color:light-dark(#2b2a27,#ecebe6);overflow:hidden}
#hid::backdrop{background:rgba(15,14,12,.55)}#hid .hw{display:flex;flex-direction:column;height:100%}
#hid .hh{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid light-dark(#e4e1d8,#3a3832)}#hid .hh span{font-size:12px;color:light-dark(#6f6b60,#b5b1a5)}
#hid .x{margin-left:auto;width:32px;height:32px;min-height:0;padding:0;border-radius:50%;font-size:18px}
#hid .hb{flex:1;min-height:0;overflow:auto;padding:12px 16px}#hid .hf{display:flex;align-items:center;gap:8px;padding:10px 16px;border-top:1px solid light-dark(#e4e1d8,#3a3832);font-size:13px}
#hid .sp{flex:1}#hid button{min-height:30px;padding:0 12px;border-radius:8px;font-size:13px}#hid button.pri{background:#2f2d28;color:#fbfaf6}
#hid .hz{border:2px dashed light-dark(#cfcabd,#55524a);border-radius:12px;padding:14px;text-align:center;font-size:13px;cursor:pointer}#hid .hz small{color:light-dark(#7a766b,#a9a59a)}#hid .hz.on{background:light-dark(#f1eee4,#33312b)}
#hid .hbar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:10px 0;font-size:12px}
#hid select,#hid input:not([type=radio]),#hid textarea{font:inherit;font-size:13px;padding:5px 8px;border-radius:7px;border:1px solid light-dark(#d6d2c6,#4a4740);background:light-dark(#fff,#1b1a17);color:inherit;box-sizing:border-box}
#hid .hc{background:light-dark(#fff,#1b1a17);border:1px solid light-dark(#e4e1d8,#3a3832);border-radius:12px;padding:10px 12px;margin:10px 0}#hid .hc.done{opacity:.75}#hid .hc.skip{opacity:.6}
#hid .ht{display:flex;align-items:center;gap:8px;font-size:12px}#hid .ht b{font-size:14px}
#hid .hp{display:flex;gap:8px;overflow-x:auto;padding:8px 0}#hid figure{margin:0;flex:none;width:96px;font-size:11px;text-align:center}#hid figure img{width:96px;height:72px;object-fit:cover;border-radius:6px;display:block;background:#ddd}
#hid figure div{display:flex;gap:2px;justify-content:center;margin-top:2px}#hid figure button{min-height:22px;width:26px;padding:0;font-size:12px}
#hid .hg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:4px 0 6px}#hid .hg label{font-size:11px;display:flex;flex-direction:column;gap:2px}#hid textarea{width:100%;resize:vertical}
#hid .hr{font-size:12px;margin-top:6px}#hid .hr label{display:block;margin:3px 0}#hid .hr small{display:block;margin-left:22px;color:light-dark(#7a766b,#a9a59a)}
#hid .bad{color:#b4392b}#hid .sim{background:light-dark(#fbf3df,#3a3322);border-radius:8px;padding:6px 8px}#hid .near{color:light-dark(#7a6a3a,#d3c08a)}#hid .ok,#hid .ok2{color:#2f7a3a;margin:2px 0}#hid em{font-style:normal;font-weight:700}
#hid .em{color:light-dark(#7a766b,#a9a59a);font-size:13px}
@media (max-width:760px){#hid .hg{grid-template-columns:1fr 1fr}}`;
W.MSOL_HIMPORT={open,addFiles,exifTime,nameTime,_G:()=>G};
})();
