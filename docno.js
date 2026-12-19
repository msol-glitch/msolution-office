/* 문서번호 발번 대장 (현황판 유틸, 회사 표준 양식 아래)
   규칙 (12/19 대표 승인): 공문·기록 MS-부서-연도-일련번호 / 표준류 MS-부서-번호 Rev.n / 원청 문서는 원청 번호 그대로 대장에만.
   부서: QC 품질, SF 안전, PC 생산관리, MT 자재, AD 총무·경영. 나간 번호는 지우지 않고 '취소'로만 표시.
   서버: office_docno_list / office_docno_issue / office_docno_save (sql/2026-12-19_docno_PENDING.sql)
   공문 번호를 받으면 공문 표준양식(forms/공문_표준양식.xlsx)에 문서번호·시행일자·수신·제목을 넣은 파일로 바로 받을 수 있음. */
(()=>{'use strict';
const W=window,doc=document,$=i=>doc.getElementById(i),M=()=>W.MSOL||{};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2=n=>String(n).padStart(2,'0');
const toast=(m,e)=>M().toast?M().toast(m,e):console.log(m);
const DEPT=[['QC','품질'],['SF','안전'],['PC','생산관리'],['MT','자재'],['AD','총무·경영']];
const KIND={letter:'공문·기록',std:'표준류',ext:'원청·외부'};
const MODES=[['letter','공문·기록 새 번호'],['std','표준류 새 번호 (Rev.0)'],['rev','표준류 개정 (Rev 올리기)'],['ext','원청·외부 문서 기록'],['existing','이미 쓰던 번호 등록']];
const GONGMUN='forms/공문_표준양식.xlsx';
let L=null,F={q:'',kind:'',dept:''},last=null,busy=false;

// ── 작은 zip 읽기·쓰기 (엑셀 파일 = zip). 공문 양식의 칸 몇 개만 바꾸고 나머지(로고·서식)는 그대로 둠 ──
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0};
async function inflate(b){const ds=new DecompressionStream('deflate-raw');const s=new Blob([b]).stream().pipeThrough(ds);return new Uint8Array(await new Response(s).arrayBuffer())}
async function unzip(buf){const u=new Uint8Array(buf),v=new DataView(buf);let e=u.length-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('엑셀 파일을 읽지 못했습니다');
 const n=v.getUint16(e+10,true);let o=v.getUint32(e+16,true);const out=[],td=new TextDecoder();
 for(let i=0;i<n;i++){const m=v.getUint16(o+10,true),cs=v.getUint32(o+20,true),nl=v.getUint16(o+28,true),xl=v.getUint16(o+30,true),cl=v.getUint16(o+32,true),lo=v.getUint32(o+42,true);
  const name=td.decode(u.subarray(o+46,o+46+nl));const ln=v.getUint16(lo+26,true),lx=v.getUint16(lo+28,true),raw=u.subarray(lo+30+ln+lx,lo+30+ln+lx+cs);
  out.push({name,data:m===0?raw.slice():await inflate(raw)});o+=46+nl+xl+cl}return out}
function zip(files){const te=new TextEncoder(),parts=[],cen=[];let off=0;const d=new Date(),tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
 for(const f of files){const nm=te.encode(f.name),c=crc32(f.data),h=new DataView(new ArrayBuffer(30));
  h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,c,true);h.setUint32(18,f.data.length,true);h.setUint32(22,f.data.length,true);h.setUint16(26,nm.length,true);
  parts.push(new Uint8Array(h.buffer),nm,f.data);const ce=new DataView(new ArrayBuffer(46));ce.setUint32(0,0x02014b50,true);ce.setUint16(4,20,true);ce.setUint16(6,20,true);ce.setUint16(8,0x0800,true);ce.setUint16(12,tm,true);ce.setUint16(14,dt,true);ce.setUint32(16,c,true);ce.setUint32(20,f.data.length,true);ce.setUint32(24,f.data.length,true);ce.setUint16(28,nm.length,true);ce.setUint32(42,off,true);
  cen.push(new Uint8Array(ce.buffer),nm);off+=30+nm.length+f.data.length}
 const cs=cen.reduce((s,a)=>s+a.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
const xe=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
// 공문 양식: B3 문서번호, B4 시행일자, B5 수신, B7 제목. 안내(회색) 글씨를 검은 글씨로 바꿔 채움
async function fillGongmun(buf,v){const fs=await unzip(buf),td=new TextDecoder(),te=new TextEncoder();
 const sh=fs.find(f=>f.name==='xl/worksheets/sheet1.xml'),st=fs.find(f=>f.name==='xl/styles.xml');if(!sh||!st)throw new Error('공문 양식 모양이 달라 채우지 못했습니다');
 let s=td.decode(st.data),x=td.decode(sh.data);
 const fonts=[...s.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/)[1].matchAll(/<font>[\s\S]*?<\/font>|<font\/>/g)].map(m=>m[0]);
 const xfs=[...s.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)[1].matchAll(/<xf\b[^>]*\/>|<xf\b[^>]*>[\s\S]*?<\/xf>/g)].map(m=>m[0]);
 const black={};const nf=[],nx=[];
 const blackOf=si=>{if(black[si]!=null)return black[si];const xf=xfs[si];if(!xf)return si;const fid=+(/fontId="(\d+)"/.exec(xf)||[0,0])[1];
  const f=fonts[fid]||'<font/>',f2=f.replace(/<color [^>]*\/>/,'<color rgb="FF000000"/>');nf.push(f2);const newF=fonts.length+nf.length-1;
  nx.push(xf.replace(/fontId="\d+"/,`fontId="${newF}"`));return black[si]=xfs.length+nx.length-1};
 const put=(ref,val)=>{const re=new RegExp(`<c r="${ref}"([^>]*?)(?:\\/>|>[\\s\\S]*?<\\/c>)`);const m=re.exec(x);if(!m)throw new Error('공문 양식 칸('+ref+')을 찾지 못했습니다');
  const sm=/s="(\d+)"/.exec(m[1]),ns=sm?blackOf(+sm[1]):0;x=x.replace(re,`<c r="${ref}" s="${ns}" t="inlineStr"><is><t xml:space="preserve">${xe(val)}</t></is></c>`)};
 put('B3',v.docno);put('B4',v.date);if(v.recipient)put('B5',v.recipient);if(v.title)put('B7',v.title);
 if(nf.length){s=s.replace(/<fonts([^>]*)count="(\d+)"([^>]*)>([\s\S]*?)<\/fonts>/,(a,p,c,q,b)=>`<fonts${p}count="${+c+nf.length}"${q}>${b}${nf.join('')}</fonts>`);
  s=s.replace(/<cellXfs([^>]*)count="(\d+)"([^>]*)>([\s\S]*?)<\/cellXfs>/,(a,p,c,q,b)=>`<cellXfs${p}count="${+c+nx.length}"${q}>${b}${nx.join('')}</cellXfs>`)}
 sh.data=te.encode(x);st.data=te.encode(s);return zip(fs)}
const today=()=>{const d=new Date();return `${d.getFullYear()}. ${d.getMonth()+1}. ${d.getDate()}.`};
const ymd=()=>{const d=new Date();return `${d.getFullYear()}${p2(d.getMonth()+1)}${p2(d.getDate())}`};
async function gongmun(it){try{const r=await fetch(GONGMUN,{cache:'no-store'});if(!r.ok)throw new Error('공문 양식을 받지 못했습니다');
  const b=await fillGongmun(await r.arrayBuffer(),{docno:it.docno,date:today(),recipient:it.recipient||'',title:it.title||''});
  const a=doc.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=`${ymd()}_${it.docno}_공문.xlsx`;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);toast('번호를 넣은 공문 양식을 받았습니다')}
 catch(e){toast(e.message||String(e),1)}}

// ── 화면 ──
async function load(){const rpc=M().rpc;if(!rpc)return;try{L=await rpc('office_docno_list',{p:F});render()}catch(e){L={err:/office_docno_list/.test(e.message||'')?'서버에 발번 대장이 아직 없습니다 (대표님 승인 후 추가)':(e.message||String(e))};render()}}
function nextOf(mode,dept){if(!L||!L.next)return '';const n=L.next[dept];if(!n)return '';if(mode==='letter')return n.letter;if(mode==='std')return n.std+' Rev.0';return ''}
function render(){const box=$('dnw');if(!box)return;const mode=$('dnm')?.value||'letter',dept=$('dnd')?.value||'QC';
 const opt=(a,v)=>a.map(([k,t])=>`<option value="${k}"${k===v?' selected':''}>${esc(t)}</option>`).join('');
 const keep=id=>($(id)?.value)||'';const vals={t:keep('dnt'),r:keep('dnr'),n:keep('dnx'),b:keep('dnb'),o:keep('dno')};
 const items=(L&&L.items)||[];
 box.innerHTML=`<div class="ic" style="background:#5a5650">No.</div><h3>문서번호 대장</h3>
 <p>번호를 받으면 대장에 쌓이고, 공문은 번호·날짜·수신·제목을 넣은 공문 양식으로 바로 받습니다. 공문·기록 MS-부서-연도-번호, 표준류 MS-부서-번호 Rev.n, 원청 양식은 원청 번호 그대로 기록만.</p>
 <form class="dnf" id="dnf">
  <label>종류<select id="dnm">${opt(MODES,mode)}</select></label>
  ${mode==='letter'||mode==='std'?`<label>부서<select id="dnd">${opt(DEPT.map(([k,t])=>[k,k+' '+t]),dept)}</select></label>`:''}
  ${mode==='ext'?`<label>부서(선택)<select id="dnd"><option value="">없음</option>${opt(DEPT.map(([k,t])=>[k,k+' '+t]),dept)}</select></label>`:''}
  ${mode==='rev'?`<label>개정할 표준<select id="dnb">${((L&&L.bases)||[]).map(b=>`<option value="${esc(b.base)}"${b.base===vals.b?' selected':''}>${esc(b.base)} (지금 Rev.${b.rev}) ${esc(b.title)}</option>`).join('')||'<option value="">대장에 표준 번호가 없습니다</option>'}</select></label>`:''}
  ${mode==='ext'||mode==='existing'?`<label>${mode==='ext'?'원청 문서번호':'쓰던 번호'}<input id="dno" maxlength="80" value="${esc(vals.o)}" placeholder="${mode==='ext'?'예: 원청 양식에 적힌 번호':'예: MS-QC-2026-002, MS-SF-04'}"></label>`:''}
  <label class="wide">제목<input id="dnt" maxlength="200" required value="${esc(vals.t)}" placeholder="예: 11월분 품질 클레임 검토 결과 회신"></label>
  ${mode==='letter'||mode==='ext'||mode==='existing'?`<label>수신<input id="dnr" maxlength="120" value="${esc(vals.r)}" placeholder="예: 서연오토비전 품질팀"></label>`:''}
  <label>메모<input id="dnx" maxlength="500" value="${esc(vals.n)}" placeholder="선택"></label>
  <div class="dnb"><span class="pv">${nextOf(mode,dept)?`받을 번호: <b>${esc(nextOf(mode,dept))}</b>`:''}</span><button type="submit"${busy?' disabled':''}>${mode==='ext'||mode==='existing'?'대장에 기록':'번호 받기'}</button></div>
 </form>
 ${last?`<div class="dnr"><b>${esc(last.docno)}</b> ${esc(last.title)} <button type="button" data-cp="${esc(last.docno)}">번호 복사</button>${last.kind==='letter'?`<button type="button" class="pri" data-gm="last">공문 양식에 넣어 받기</button>`:''}</div>`:''}
 <div class="dnl"><div class="dnfl"><input id="dnq" placeholder="번호·제목·수신 찾기" value="${esc(F.q)}"><select id="dnk"><option value="">모든 종류</option>${opt(Object.entries(KIND),F.kind)}</select><select id="dnp"><option value="">모든 부서</option>${opt(DEPT,F.dept)}</select><span>${items.length}건</span></div>
 ${L&&L.err?`<p class="dne">${esc(L.err)}</p>`:!L?'<p class="dne">불러오는 중…</p>':items.length?`<div class="dns"><table><thead><tr><th>번호</th><th>종류</th><th>제목</th><th>수신</th><th>낸 사람</th><th>날짜</th><th></th></tr></thead><tbody>${items.map(it=>`<tr class="${it.status==='void'?'void':''}" data-id="${it.id}"><td class="no">${esc(it.docno)}</td><td>${esc(KIND[it.kind]||'')}${it.origin==='existing'?' <small>기존</small>':''}</td><td>${esc(it.title)}${it.status==='void'?` <small>취소: ${esc(it.void_reason||'')}</small>`:''}</td><td>${esc(it.recipient||'')}</td><td>${esc(it.by||'')}</td><td>${it.at?esc(String(it.at).slice(0,10)):''}</td><td class="ac">${it.status==='void'?'':`<button type="button" data-cp="${esc(it.docno)}" title="번호 복사">복사</button>${it.kind==='letter'?`<button type="button" data-gm="${it.id}">공문</button>`:''}${it.mine||L.admin?`<button type="button" data-ed="${it.id}">고치기</button><button type="button" data-vd="${it.id}">취소</button>`:''}`}</td></tr>`).join('')}</tbody></table></div>`:'<p class="dne">대장에 아직 번호가 없습니다.</p>'}</div>`}
async function issue(){const rpc=M().rpc;if(!rpc||busy)return;const mode=$('dnm').value,p={mode,title:$('dnt').value.trim()};
 if($('dnd'))p.dept=$('dnd').value;if($('dnr'))p.recipient=$('dnr').value.trim();if($('dnx'))p.note=$('dnx').value.trim();if($('dnb'))p.base=$('dnb').value;if($('dno'))p.docno=$('dno').value.trim();
 if(p.title.length<2)return toast('제목을 두 글자 이상 적어 주세요',1);
 busy=true;render();try{const r=await rpc('office_docno_issue',{p});last={...r,title:p.title,recipient:p.recipient||''};['dnt','dnr','dnx','dno'].forEach(i=>{const e=$(i);if(e)e.value=''});toast(`${r.docno} ${mode==='ext'||mode==='existing'?'대장에 기록했습니다':'번호를 받았습니다'}`)}
 catch(e){toast(/office_docno_issue/.test(e.message||'')?'서버에 발번 기능이 아직 없습니다 (대표님 승인 후 추가)':(e.message||String(e)),1)}
 finally{busy=false;await load()}}
function init(){const box=$('dnw');if(!box||box._on)return;box._on=1;
 box.addEventListener('submit',e=>{if(e.target.id==='dnf'){e.preventDefault();issue()}});
 box.addEventListener('change',e=>{const id=e.target.id;if(id==='dnm'||id==='dnd'){render();return}if(id==='dnk'||id==='dnp'){F.kind=$('dnk').value;F.dept=$('dnp').value;load()}});
 let qt=0;box.addEventListener('input',e=>{if(e.target.id==='dnq'){clearTimeout(qt);qt=setTimeout(()=>{F.q=e.target.value.trim();load().then(()=>{const q=$('dnq');if(q){q.focus();q.selectionStart=q.selectionEnd=q.value.length}})},350)}});
 box.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const rpc=M().rpc;
  if(b.dataset.cp){try{await navigator.clipboard.writeText(b.dataset.cp);toast('번호를 복사했습니다')}catch(x){toast('복사하지 못했습니다. 번호를 직접 골라 복사해 주세요',1)}return}
  if(b.dataset.gm){const it=b.dataset.gm==='last'?last:((L&&L.items)||[]).find(x=>x.id===+b.dataset.gm);if(it)gongmun(it);return}
  if(b.dataset.vd){const it=L.items.find(x=>x.id===+b.dataset.vd);const why=prompt(`${it.docno} 를 취소합니다. 번호는 대장에 남고 다시 쓰지 않습니다.\n취소 사유:`);if(!why||why.trim().length<2)return;
   try{await rpc('office_docno_save',{p:{id:it.id,void:true,reason:why.trim()}});toast('취소로 표시했습니다');await load()}catch(x){toast(x.message||String(x),1)}return}
  if(b.dataset.ed){const it=L.items.find(x=>x.id===+b.dataset.ed);const t=prompt(`${it.docno} 제목`,it.title);if(t==null)return;const r=prompt('수신 (없으면 비워 두세요)',it.recipient||'');if(r==null)return;
   try{await rpc('office_docno_save',{p:{id:it.id,title:t,recipient:r}});toast('고쳤습니다');await load()}catch(x){toast(x.message||String(x),1)}}});
 load()}
const CSS=`
#dnw{grid-column:1/-1}#dnw .dnf{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:8px;align-items:end}#dnw .dnf label{display:flex;flex-direction:column;gap:3px;font-size:12px;color:var(--sub)}#dnw .dnf .wide{grid-column:span 2}
#dnw input,#dnw select{font:inherit;font-size:13px;padding:6px 8px;border-radius:7px;border:1px solid var(--line,#d6d2c6);background:light-dark(#fff,#1b1a17);color:inherit;min-width:0}
#dnw .dnb{display:flex;gap:8px;align-items:center;justify-content:flex-end;grid-column:1/-1}#dnw .dnb .pv{margin-right:auto;font-size:13px}
#dnw button{min-height:30px;padding:0 12px;border-radius:8px;font-size:13px}#dnw button.pri,#dnw .dnb button{background:#2f2d28;color:#fbfaf6}
#dnw .dnr{margin:10px 0;padding:8px 10px;border-radius:10px;background:light-dark(#f3f0e6,#33312b);display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px}
#dnw .dnfl{display:flex;gap:6px;align-items:center;margin:12px 0 6px;font-size:12px;flex-wrap:wrap}#dnw .dnfl input{flex:1;min-width:160px}
#dnw .dns{max-height:360px;overflow:auto;border:1px solid var(--line,#e4e1d8);border-radius:10px;scrollbar-width:thin}
#dnw table{width:100%;border-collapse:collapse;font-size:13px}#dnw th{position:sticky;top:0;background:light-dark(#efece3,#2c2a25);text-align:left;font-weight:600;padding:6px 8px}#dnw td{padding:6px 8px;border-top:1px solid var(--line,#ece9e0);vertical-align:top}
#dnw td.no{font-weight:700;white-space:nowrap}#dnw td.ac{white-space:nowrap}#dnw td.ac button{min-height:24px;padding:0 7px;font-size:12px;margin-left:3px}#dnw tr.void td{color:var(--sub);text-decoration:line-through}#dnw tr.void td small{text-decoration:none}#dnw small{color:var(--sub)}
#dnw .dne{color:var(--sub);font-size:13px}`;
const st=doc.createElement('style');st.textContent=CSS;doc.head.appendChild(st);
W.MSOL_DOCNO={init,load,fillGongmun,unzip,zip};
if(doc.readyState!=='loading')setTimeout(init,0);else doc.addEventListener('DOMContentLoaded',init);
})();
