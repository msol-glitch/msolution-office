/* 낙서장 (현황판 홈) — 겉은 노란 노트, 안은 사무 도구 모음.
   메모·펜 / 사진 용량 줄이기·형식 바꾸기·PDF 묶기 / 계산기 / 엑셀 비교기 / 사진대지 / 보내기.
   모든 처리는 이 브라우저 안에서만 함. 서버 표 변경 없음, 유료 서비스 없음, 외부 라이브러리 없음.
   현황판(index.html)이 window.MSOL 로 연결 함수(내 정보, 할 일 넣기, 공용방 올리기, 설정 저장)를 넘겨 줌.
   다른 회사에 옮길 때는 이 파일과 index.html 의 낙서장 칸·window.MSOL 연결만 가져가면 됨. */
(()=>{'use strict';
const W=window,doc=document;
const $=i=>doc.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fsz=n=>n>=1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB';
const pad2=n=>String(n).padStart(2,'0');
const ymd=d=>d.getFullYear()+'-'+pad2(d.getMonth()+1)+'-'+pad2(d.getDate());
const stamp=()=>{const d=new Date();return ymd(d).replace(/-/g,'')+'_'+pad2(d.getHours())+pad2(d.getMinutes())};
const nf=(v,dp=10)=>{if(v==null||v===''||!isFinite(v))return'';const r=Math.round(v*10**dp)/10**dp;return r.toLocaleString('ko-KR',{maximumFractionDigits:dp})};
const M=()=>W.MSOL||{};
const toast=(m,e)=>{if(M().toast)M().toast(m,e);else console.log(m)};
function dl(blob,name){const u=URL.createObjectURL(blob),a=doc.createElement('a');a.href=u;a.download=name;doc.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
const toBlob=(c,type='image/jpeg',q=.9)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('그림 변환 실패')),type,q));
const u8=async b=>new Uint8Array(await b.arrayBuffer());
async function loadImg(f){if(W.createImageBitmap){try{return await createImageBitmap(f,{imageOrientation:'from-image'})}catch(e){}}
 return await new Promise((ok,no)=>{const u=URL.createObjectURL(f),im=new Image();im.onload=()=>ok(im);im.onerror=()=>no(new Error((f.name||'사진')+'을 읽지 못했습니다'));im.src=u})}
async function copyImg(blob){try{if(!navigator.clipboard?.write||!W.ClipboardItem)throw 0;
  const png=blob.type==='image/png'?blob:await toBlob(await blobCanvas(blob),'image/png');
  await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);toast('그림을 복사했습니다. 카톡 대화창에 Ctrl+V로 붙여 넣으세요');return true}
 catch(e){toast('이 브라우저는 그림 복사가 안 됩니다. 저장한 파일을 카톡에 끌어다 놓으세요');return false}}
async function blobCanvas(b){const im=await loadImg(b),c=doc.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);return c}

// ── ZIP: 읽기(엑셀 xlsx 열기)·쓰기(여러 파일 묶기, xlsx 만들기) ──
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(a){let c=0xFFFFFFFF;for(let i=0;i<a.length;i++)c=CRC[(c^a[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function inflate(data){const s=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return new Uint8Array(await new Response(s).arrayBuffer())}
async function unzip(buf){const a=buf instanceof Uint8Array?buf:new Uint8Array(buf),v=new DataView(a.buffer,a.byteOffset,a.byteLength);
 let e=-1;for(let i=a.length-22;i>=Math.max(0,a.length-65557);i--)if(v.getUint32(i,true)===0x06054b50){e=i;break}
 if(e<0)throw new Error('엑셀(xlsx) 파일이 아니거나 깨진 파일입니다');
 const n=v.getUint16(e+10,true);let p=v.getUint32(e+16,true);const out=new Map(),td=new TextDecoder();
 for(let k=0;k<n;k++){if(v.getUint32(p,true)!==0x02014b50)break;const meth=v.getUint16(p+10,true),cs=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true);
  const name=td.decode(a.subarray(p+46,p+46+nl));p+=46+nl+xl+cl;
  const ds=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true),raw=a.subarray(ds,ds+cs);
  out.set(name,()=>meth===0?Promise.resolve(raw):meth===8?inflate(raw):Promise.reject(new Error('지원하지 않는 압축 방식')))}
 return out}
function zipStore(files){const te=new TextEncoder(),parts=[],cen=[];let off=0;const d=new Date();
 const dt=((d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1))&0xFFFF,dd=(((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate())&0xFFFF;
 for(const f of files){const nm=te.encode(f.name),data=typeof f.data==='string'?te.encode(f.data):f.data,crc=crc32(data);
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(8,0,true);h.setUint16(10,dt,true);h.setUint16(12,dd,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nm.length,true);h.setUint16(28,0,true);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint16(12,dt,true);c.setUint16(14,dd,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
  parts.push(new Uint8Array(h.buffer),nm,data);cen.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+data.length}
 const cs=cen.reduce((s,x)=>s+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/zip'})}

// ── 엑셀·CSV 읽기 → {sheets:[{name,rows:[[셀]]}]} ──
const xmlDec=s=>s.replace(/_x([0-9A-Fa-f]{4})_/g,(_,h)=>String.fromCharCode(parseInt(h,16))).replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,(m,e)=>e==='lt'?'<':e==='gt'?'>':e==='amp'?'&':e==='quot'?'"':e==='apos'?"'":String.fromCodePoint(e[1]==='x'?parseInt(e.slice(2),16):+e.slice(1)));
const colNum=r=>{let n=0;for(const ch of r){const c=ch.charCodeAt(0);if(c<65||c>90)break;n=n*26+c-64}return n-1};
const colName=n=>{let s='';n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=Math.floor((n-1)/26)}return s};
async function readXlsx(buf){const z=await unzip(buf),td=new TextDecoder(),get=async n=>z.has(n)?td.decode(await z.get(n)()):'';
 const ss=[];const sx=await get('xl/sharedStrings.xml');for(const m of sx.matchAll(/<si>([\s\S]*?)<\/si>/g)){let t='';for(const x of m[1].replace(/<rPh\b[\s\S]*?<\/rPh>/g,'').matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))t+=x[1];ss.push(xmlDec(t))}
 const wb=await get('xl/workbook.xml'),rel=await get('xl/_rels/workbook.xml.rels'),R={};
 for(const m of rel.matchAll(/<Relationship\b[^>]*>/g)){const id=/Id="([^"]+)"/.exec(m[0])?.[1],t=/Target="([^"]+)"/.exec(m[0])?.[1];if(id&&t)R[id]=t.startsWith('/')?t.slice(1):'xl/'+t.replace(/^\.\//,'')}
 const sheets=[];for(const m of wb.matchAll(/<sheet\b[^>]*>/g)){const name=xmlDec(/name="([^"]*)"/.exec(m[0])?.[1]||''),id=/r:id="([^"]+)"/.exec(m[0])?.[1]||/\bid="([^"]+)"/.exec(m[0])?.[1];if(R[id])sheets.push({name,path:R[id]})}
 if(!sheets.length)[...z.keys()].filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort().forEach((p,i)=>sheets.push({name:'시트'+(i+1),path:p}));
 for(const s of sheets){const x=await get(s.path),rows=[];let ri=-1;
  for(const rm of x.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)){const rn=/\br="(\d+)"/.exec(rm[1]);ri=rn?+rn[1]-1:ri+1;const row=[];let ci=-1;
   for(const c of (rm[2]||'').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){const ref=/\br="([A-Z]+)\d+"/.exec(c[1]);ci=ref?colNum(ref[1]):ci+1;const t=/\bt="(\w+)"/.exec(c[1])?.[1],body=c[2]||'';let v=null;
    if(t==='inlineStr'){v='';for(const y of body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g))v+=y[1];v=xmlDec(v)}
    else{const vv=/<v>([\s\S]*?)<\/v>/.exec(body)?.[1];if(vv!=null){v=t==='s'?(ss[+vv]??''):t==='str'||t==='e'?xmlDec(vv):t==='b'?(vv==='1'?'TRUE':'FALSE'):(isNaN(+vv)?xmlDec(vv):+vv)}}
    if(v!=null&&v!=='')row[ci]=v}
   rows[ri]=row}
  s.rows=Array.from(rows,r=>r?Array.from(r,c=>c??''):[]);delete s.path}
 return{sheets}}
function parseCSV(text){const rows=[];let row=[],f='',q=false,i=0;const sep=(text.split('\n',1)[0].match(/\t/g)||[]).length>(text.split('\n',1)[0].match(/,/g)||[]).length?'\t':',';
 if(text.charCodeAt(0)===0xFEFF)i=1;
 for(;i<text.length;i++){const ch=text[i];if(q){if(ch==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=ch}
  else if(ch==='"'&&f==='')q=true;else if(ch===sep){row.push(f);f=''}else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=ch}
 if(f!==''||row.length){row.push(f);rows.push(row)}
 return rows.map(r=>r.map(c=>{const t=c.trim(),n=t.replace(/,/g,'');return t!==''&&/^-?\d+(\.\d+)?$/.test(n)?+n:t}))}
async function readTable(file){const name=file.name||'',buf=await file.arrayBuffer(),a=new Uint8Array(buf);
 if(a[0]===0x50&&a[1]===0x4b)return{name,...await readXlsx(buf)};
 if(a[0]===0xD0&&a[1]===0xCF)throw new Error(name+': 옛 엑셀(xls) 형식입니다. 엑셀에서 "다른 이름으로 저장 → xlsx"로 바꿔 넣어 주세요');
 let t=new TextDecoder('utf-8').decode(a);if(t.includes('\uFFFD')){try{t=new TextDecoder('euc-kr').decode(a)}catch(e){}}
 return{name,sheets:[{name:'CSV',rows:parseCSV(t)}]}}

// ── 엑셀(xlsx) 만들기: 표 하나, 첫 줄 굵게, 숫자는 천 단위 쉼표 ──
function xlsxBlob(rows,sheet='결과',widths){const xe=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
 const body=rows.map((r,i)=>`<row r="${i+1}">${r.map((v,j)=>{const ref=colName(j)+(i+1);if(v==null||v==='')return'';if(typeof v==='number'&&isFinite(v))return`<c r="${ref}"${i===0?' s="1"':' s="2"'}><v>${v}</v></c>`;return`<c r="${ref}" t="inlineStr"${i===0?' s="1"':''}><is><t xml:space="preserve">${xe(v)}</t></is></c>`}).join('')}</row>`).join('');
 const nc=Math.max(1,...rows.map(r=>r.length)),cols=`<cols>${Array.from({length:nc},(_,j)=>`<col min="${j+1}" max="${j+1}" width="${(widths&&widths[j])||14}" customWidth="1"/>`).join('')}</cols>`;
 const files=[
  {name:'[Content_Types].xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'},
  {name:'_rels/.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
  {name:'xl/workbook.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xe(sheet.slice(0,31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`},
  {name:'xl/_rels/workbook.xml.rels',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'},
  {name:'xl/styles.xml',data:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="맑은 고딕"/></font><font><b/><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FF999999"/></left><right style="thin"><color rgb="FF999999"/></right><top style="thin"><color rgb="FF999999"/></top><bottom style="thin"><color rgb="FF999999"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'},
  {name:'xl/worksheets/sheet1.xml',data:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols}<sheetData>${body}</sheetData><autoFilter ref="A1:${colName(nc-1)}${Math.max(1,rows.length)}"/></worksheet>`}];
 return new Blob([zipStore(files)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}

// ── PDF 만들기: JPEG 그림을 한 쪽에 하나씩 (글꼴 없이 그림만이라 한글도 그대로) ──
function jpegSize(a){let i=2;while(i<a.length){if(a[i]!==0xFF){i++;continue}const m=a[i+1];if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC)return{h:(a[i+5]<<8)|a[i+6],w:(a[i+7]<<8)|a[i+8]};i+=2+((a[i+2]<<8)|a[i+3])}return null}
function pdfFromJpegs(pages){const te=new TextEncoder(),parts=[],off=[];let pos=0;const put=x=>{const b=typeof x==='string'?te.encode(x):x;parts.push(b);pos+=b.length};
 const obj=(n,body,stream)=>{off[n]=pos;put(`${n} 0 obj\n${body}\n`);if(stream){put('stream\n');put(stream);put('\nendstream\n')}put('endobj\n')};
 put('%PDF-1.4\n');put(new Uint8Array([37,226,227,207,211,10]));
 const N=pages.length,kids=pages.map((_,i)=>`${3+i*3} 0 R`).join(' ');
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,`<< /Type /Pages /Kids [${kids}] /Count ${N} >>`);
 pages.forEach((p,i)=>{const n=3+i*3,sz=jpegSize(p.jpeg)||{w:p.w,h:p.h},PW=p.pw||595.28,PH=p.ph||841.89,mg=p.margin??0;
  const k=Math.min((PW-2*mg)/sz.w,(PH-2*mg)/sz.h),w=sz.w*k,h=sz.h*k,x=(PW-w)/2,y=(PH-h)/2,cs=te.encode(`q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im${i} Do Q`);
  obj(n,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${n+2} 0 R >> >> /Contents ${n+1} 0 R >>`);
  obj(n+1,`<< /Length ${cs.length} >>`,cs);
  obj(n+2,`<< /Type /XObject /Subtype /Image /Width ${sz.w} /Height ${sz.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,p.jpeg)});
 const xo=pos,cnt=3+N*3;put(`xref\n0 ${cnt}\n0000000000 65535 f \n`);for(let n=1;n<cnt;n++)put(String(off[n]).padStart(10,'0')+' 00000 n \n');
 put(`trailer\n<< /Size ${cnt} /Root 1 0 R >>\nstartxref\n${xo}\n%%EOF\n`);return new Blob(parts,{type:'application/pdf'})}

// ── 계산기: 사칙연산·괄호·% (100+10% = 110, 200×15% = 30) ──
function calc(src){const s=String(src).replace(/[×xX]/g,'*').replace(/÷/g,'/').replace(/，/g,',').replace(/\s+/g,'');let i=0;
 const num=()=>{const m=/^(\d[\d,]*(\.\d+)?|\.\d+)/.exec(s.slice(i));if(!m)throw new Error('숫자가 와야 할 자리: '+(s.slice(i,i+6)||'끝'));i+=m[0].length;return +m[0].replace(/,/g,'')};
 const fac=()=>{if(s[i]==='-'){i++;const f=fac();return{v:-f.v,p:f.p}}if(s[i]==='+'){i++;return fac()}
  let v;if(s[i]==='('){i++;v=exp();if(s[i]!==')')throw new Error('괄호가 닫히지 않았습니다');i++}else v=num();
  if(s[i]==='%'){i++;return{v,p:true}}return{v,p:false}};
 const term=base=>{let f=fac(),v;const more=s[i]==='*'||s[i]==='/';v=f.p?(!more&&base!=null?base*f.v/100:f.v/100):f.v;
  while(s[i]==='*'||s[i]==='/'){const op=s[i++],g=fac(),w=g.p?g.v/100:g.v;if(op==='/'){if(w===0)throw new Error('0으로 나눌 수 없습니다');v/=w}else v*=w}return v};
 const exp=()=>{let v=term(null);while(s[i]==='+'||s[i]==='-'){const op=s[i++],t=term(v);v=op==='+'?v+t:v-t}return v};
 if(!s)return null;const v=exp();if(i<s.length)throw new Error('알 수 없는 기호: '+s[i]);return Math.round(v*1e10)/1e10}
const vatOf=(amt,base)=>{amt=+amt||0;if(base==='supply'){const vat=Math.floor(amt*.1);return{supply:amt,vat,total:amt+vat}}const supply=Math.round(amt/1.1);return{supply,vat:amt-supply,total:amt}};

// ── 엑셀 비교 엔진 ──
const MODES={
 stock:{n:'어제 재고 vs 오늘 재고',a:'어제',b:'오늘',col:/재고|수량|qty/i,tag:d=>d>0?'증가':d<0?'감소':'',onlyA:'오늘 없음',onlyB:'새로 생김'},
 po:{n:'발주 수량 vs 입고 수량',a:'발주',b:'입고',col:/발주|입고|수량|qty/i,tag:d=>d<0?'미입고':d>0?'초과 입고':'',onlyA:'입고 없음(미입고)',onlyB:'발주 없이 입고'},
 plan:{n:'생산계획 vs 생산실적',a:'계획',b:'실적',col:/계획|실적|생산|수량|qty/i,tag:d=>d<0?'미달':d>0?'초과':'',onlyA:'실적 없음(미달)',onlyB:'계획 없이 생산'},
 count:{n:'전산 재고 vs 실사 재고',a:'전산',b:'실사',col:/재고|실사|전산|수량|qty/i,tag:d=>d>0?'실사 많음':d<0?'실사 적음':'',onlyA:'실사 없음',onlyB:'전산 없음'},
 price:{n:'변경 전 vs 변경 후 단가표',a:'변경 전',b:'변경 후',all:true,col:/단가|금액|가격|price/i,onlyA:'빠진 품목',onlyB:'새 품목'},
 ship:{n:'출하계획 vs 출하실적',a:'계획',b:'실적',col:/출하|계획|실적|수량|qty/i,tag:(d,a,b)=>a>0&&!b?'누락':d<0?'부족':d>0?'초과':'',onlyA:'누락 품번',onlyB:'계획 없이 출하'}};
const KEYRX=[/^품번$|품번/,/품목\s*코드|품목번호|품목\s*no/i,/자재\s*코드|자재\s*번호/,/part\s*(no|number)|p\/n/i,/코드|code/i,/품명|품목명/];
const NAMERX=/품명|품목명|자재명|명칭|규격|name/i;
function headerRow(rows){let best=0,bs=-1;for(let r=0;r<Math.min(20,rows.length);r++){const s=(rows[r]||[]).filter(c=>typeof c==='string'&&c.trim()&&isNaN(+c)).length;if(s>bs){bs=s;best=r}}return best}
function tableOf(rows){const h=headerRow(rows),hd=(rows[h]||[]).map(c=>String(c??'').trim()),n=Math.max(hd.length,...rows.slice(h+1,h+200).map(r=>r?.length||0));
 const cols=Array.from({length:n},(_,j)=>hd[j]||('열 '+colName(j)));const seen={};cols.forEach((c,j)=>{if(seen[c])cols[j]=c+' ('+colName(j)+')';seen[c]=1});
 return{h,cols,data:rows.slice(h+1).filter(r=>r&&r.some(c=>c!==''&&c!=null))}}
function guessKey(cols){for(const rx of KEYRX){const j=cols.findIndex(c=>rx.test(c));if(j>=0)return j}return 0}
function guessName(cols,key){const j=cols.findIndex((c,k)=>k!==key&&NAMERX.test(c));return j}
function numCols(t){return t.cols.map((c,j)=>{let n=0,k=0;for(const r of t.data.slice(0,300)){const v=r[j];if(v===''||v==null)continue;k++;if(typeof v==='number'||!isNaN(+String(v).replace(/,/g,'')))n++}return k&&n/k>.8?j:-1}).filter(j=>j>=0)}
function guessVal(t,mode,key){const nc=numCols(t).filter(j=>j!==key),rx=MODES[mode]?.col;const m=nc.filter(j=>rx&&rx.test(t.cols[j]));return (m.length?m[m.length-1]:nc[nc.length-1])??-1}
const keyNorm=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
const toNum=v=>{if(typeof v==='number')return v;const n=+String(v??'').replace(/,/g,'').trim();return String(v??'').trim()===''||isNaN(n)?null:n};
function compare(A,B,o){const md=MODES[o.mode]||MODES.stock,gA=new Map(),gB=new Map(),dup={a:0,b:0};
 const grp=(t,key,val,name,G,side)=>{for(const r of t.data){const k=keyNorm(r[key]);if(!k)continue;let g=G.get(k);if(g){dup[side]++;g.n++}else{g={key:String(r[key]).trim(),name:name>=0?String(r[name]??''):'',v:0,n:1,row:r};G.set(k,g)}if(val>=0){const x=toNum(r[val]);if(x!=null)g.v+=x}}};
 grp(A,o.keyA,o.valA,o.nameA,gA,'a');grp(B,o.keyB,o.valB,o.nameB,gB,'b');
 const out=[],keys=new Set([...gA.keys(),...gB.keys()]),cnt={};const add=t=>{if(t)cnt[t]=(cnt[t]||0)+1};
 if(md.all){const common=A.cols.map((c,j)=>[c,j,B.cols.indexOf(c)]).filter(([c,j,k])=>k>=0&&j!==o.keyA&&k!==o.keyB);
  for(const k of keys){const a=gA.get(k),b=gB.get(k);if(!b){out.push({key:a.key,name:a.name,tag:md.onlyA,chg:''});add(md.onlyA);continue}if(!a){out.push({key:b.key,name:b.name,tag:md.onlyB,chg:''});add(md.onlyB);continue}
   const ch=[];for(const[c,j,kk]of common){const x=a.row[j],y=b.row[kk],nx=toNum(x),ny=toNum(y);const same=nx!=null&&ny!=null?Math.abs(nx-ny)<1e-9:String(x??'').trim()===String(y??'').trim();if(!same)ch.push({c,x,y})}
   const tag=ch.length?'변경':'';add(tag||'같음');out.push({key:a.key,name:a.name||b.name,tag,chg:ch.map(z=>`${z.c}: ${typeof z.x==='number'?nf(z.x):z.x||'빈칸'} → ${typeof z.y==='number'?nf(z.y):z.y||'빈칸'}`).join(' / '),a:ch[0]&&toNum(ch[0].x),b:ch[0]&&toNum(ch[0].y),d:ch.length===1&&toNum(ch[0].x)!=null&&toNum(ch[0].y)!=null?toNum(ch[0].y)-toNum(ch[0].x):null})}}
 else for(const k of keys){const a=gA.get(k),b=gB.get(k);
  if(!b){out.push({key:a.key,name:a.name,a:a.v,b:null,d:-a.v,tag:md.onlyA});add(md.onlyA);continue}
  if(!a){out.push({key:b.key,name:b.name,a:null,b:b.v,d:b.v,tag:md.onlyB});add(md.onlyB);continue}
  const d=Math.round((b.v-a.v)*1e6)/1e6,tag=md.tag(d,a.v,b.v);add(tag||'같음');out.push({key:a.key,name:a.name||b.name,a:a.v,b:b.v,d,tag,dup:a.n>1||b.n>1})}
 const rank=r=>r.tag?0:1;out.sort((x,y)=>rank(x)-rank(y)||Math.abs(y.d||0)-Math.abs(x.d||0)||String(x.key).localeCompare(String(y.key)));
 return{rows:out,cnt,total:keys.size,dup,mode:o.mode}}

// ── 사진대지 배치: 종이(A4 세로, 1240×1754 = 150dpi) 위에 그릴 것 목록을 만듦. 그리기는 drawPage 가 함 ──
const SHEETS={ba:{n:'개선 전·후',per:2},s2:{n:'2분할',per:2,c:1,r:2},s4:{n:'4분할',per:4,c:2,r:2},s6:{n:'6분할',per:6,c:2,r:3},s8:{n:'8분할',per:8,c:2,r:4},flow:{n:'공정 순서',per:6,c:2,r:3}};
const PW=1240,PH=1754,MG=70;
function sheetLayout(o,photos){const L=SHEETS[o.kind]||SHEETS.s4,per=L.per,np=Math.max(1,Math.ceil(photos.length/per)),pages=[];
 for(let p=0;p<np;p++){const it=[];let y=MG;
  it.push({t:'text',x:PW/2,y:y+44,s:46,b:1,a:'center',v:o.title||L.n+' 사진대지'});y+=86;
  // 머리 줄: 작성일·작성자·장소(라인) + 결재란
  const sign=o.sign?330:0,hw=PW-2*MG-sign-(sign?16:0),hh=sign?120:60;
  it.push({t:'rect',x:MG,y,w:hw,h:hh});
  const cells=[['작성일',o.date||''],['작성자',o.who||''],['장소·라인',o.place||'']];const cw=hw/3;
  cells.forEach(([k,v],i)=>{const cx=MG+cw*i;if(i)it.push({t:'line',x1:cx,y1:y,x2:cx,y2:y+hh});it.push({t:'text',x:cx+14,y:y+(sign?44:38),s:20,c:'#555',v:k});it.push({t:'text',x:cx+14,y:y+(sign?88:38),s:24,b:1,v:v,mw:cw-28,dx:sign?0:110})});
  if(sign){const sx=PW-MG-sign,sw=sign/3;it.push({t:'rect',x:sx,y,w:sign,h:hh});it.push({t:'line',x1:sx,y1:y+36,x2:sx+sign,y2:y+36});['담당','검토','승인'].forEach((k,i)=>{if(i)it.push({t:'line',x1:sx+sw*i,y1:y,x2:sx+sw*i,y2:y+hh});it.push({t:'text',x:sx+sw*i+sw/2,y:y+26,s:18,a:'center',v:k})})}
  y+=hh+24;const bot=PH-MG-40,ph=photos.slice(p*per,p*per+per);
  if(o.kind==='ba'){const cw=(PW-2*MG-30)/2,tagH=50,txtH=Math.max(160,Math.min(260,o.effect?220:260)),eff=o.effect?150:0,imH=bot-y-tagH-txtH-eff-(eff?20:0);
   ['개선 전','개선 후'].forEach((k,i)=>{const x=MG+i*(cw+30),q=ph[i];it.push({t:'fill',x,y,w:cw,h:tagH,c:i?'#2f2f2f':'#7a7a7a'});it.push({t:'text',x:x+cw/2,y:y+34,s:26,b:1,a:'center',c:'#fff',v:k});
    it.push({t:'rect',x,y:y+tagH,w:cw,h:imH});if(q)it.push({t:'img',k:p*per+i,x:x+6,y:y+tagH+6,w:cw-12,h:imH-12});
    it.push({t:'rect',x,y:y+tagH+imH,w:cw,h:txtH});it.push({t:'text',x:x+14,y:y+tagH+imH+30,s:19,c:'#555',v:i?'개선 내용':'문제점'});it.push({t:'para',x:x+14,y:y+tagH+imH+66,w:cw-28,h:txtH-76,s:23,v:q?.cap||''})});
   if(eff){const ey=y+tagH+imH+txtH+20;it.push({t:'rect',x:MG,y:ey,w:PW-2*MG,h:eff});it.push({t:'text',x:MG+14,y:ey+30,s:19,c:'#555',v:'개선 효과'});it.push({t:'para',x:MG+14,y:ey+66,w:PW-2*MG-28,h:eff-76,s:23,v:o.effect})}}
  else{const c=L.c,r=L.r,gx=o.kind==='flow'?60:24,gy=o.kind==='flow'?34:20,cw=(PW-2*MG-gx*(c-1))/c,ch=(bot-y-gy*(r-1))/r,capH=o.kind==='flow'?Math.min(150,ch*.36):Math.min(110,ch*.24);
   for(let i=0;i<per;i++){const q=ph[i],col=i%c,row=Math.floor(i/c),x=MG+col*(cw+gx),yy=y+row*(ch+gy),n=p*per+i+1;if(!q&&o.kind==='flow')continue;
    it.push({t:'rect',x,y:yy,w:cw,h:ch});it.push({t:'line',x1:x,y1:yy+ch-capH,x2:x+cw,y2:yy+ch-capH});
    if(q)it.push({t:'img',k:p*per+i,x:x+6,y:yy+6,w:cw-12,h:ch-capH-12});
    if(o.kind==='flow'){it.push({t:'fill',x,y:yy,w:56,h:44,c:'#2f2f2f'});it.push({t:'text',x:x+28,y:yy+32,s:24,b:1,a:'center',c:'#fff',v:String(n)});
     const nx=i+1<per&&ph[i+1];if(nx){if(col<c-1)it.push({t:'arrow',x1:x+cw+8,y1:yy+(ch-capH)/2,x2:x+cw+gx-8,y2:yy+(ch-capH)/2});else it.push({t:'arrow',x1:x+cw/2,y1:yy+ch+4,x2:MG+cw/2,y2:yy+ch+gy-4,bend:1})}}
    it.push({t:'para',x:x+12,y:yy+ch-capH+32,w:cw-24,h:capH-38,s:o.kind==='flow'?22:21,v:q?(o.kind==='flow'?`${n}. `:`${n}) `)+(q.cap||''):''})}
   if(p===np-1&&o.kind==='flow'&&!ph.length)it.push({t:'text',x:PW/2,y:y+200,s:24,a:'center',c:'#888',v:'사진을 넣으세요'})}
  it.push({t:'text',x:MG,y:PH-MG,s:18,c:'#666',v:o.company||'주식회사 엠솔루션'});it.push({t:'text',x:PW-MG,y:PH-MG,s:18,c:'#666',a:'right',v:`${p+1} / ${np}`});
  pages.push(it)}
 return pages}
const FONT='"Malgun Gothic","맑은 고딕","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
function wrap(g,text,w){const out=[];for(const para of String(text||'').split('\n')){let line='';for(const ch of para){if(g.measureText(line+ch).width>w&&line){out.push(line);line=ch}else line+=ch}out.push(line)}return out}
function drawPage(c,items,imgs){const g=c.getContext('2d');c.width=PW;c.height=PH;g.fillStyle='#fff';g.fillRect(0,0,PW,PH);g.strokeStyle='#333';g.lineWidth=2;g.textBaseline='alphabetic';
 for(const t of items){g.fillStyle=t.c||'#111';
  if(t.t==='rect')g.strokeRect(t.x,t.y,t.w,t.h);else if(t.t==='fill')g.fillRect(t.x,t.y,t.w,t.h);
  else if(t.t==='line'){g.beginPath();g.moveTo(t.x1,t.y1);g.lineTo(t.x2,t.y2);g.stroke()}
  else if(t.t==='arrow'){g.save();g.strokeStyle='#444';g.fillStyle='#444';g.lineWidth=5;g.beginPath();let ax=t.x2,ay=t.y2,ang;if(t.bend){const my=(t.y1+t.y2)/2;g.moveTo(t.x1,t.y1);g.lineTo(t.x1,my);g.lineTo(t.x2,my);g.lineTo(t.x2,t.y2-14);ang=Math.PI/2}else{g.moveTo(t.x1,t.y1);g.lineTo(t.x2-14,t.y2);ang=0}g.stroke();g.translate(ax,ay);g.rotate(ang);g.beginPath();g.moveTo(0,0);g.lineTo(-18,-11);g.lineTo(-18,11);g.closePath();g.fill();g.restore()}
  else if(t.t==='text'){g.font=`${t.b?'bold ':''}${t.s}px ${FONT}`;g.textAlign=t.a||'left';let v=String(t.v??'');if(t.mw){while(v&&g.measureText(v).width>t.mw)v=v.slice(0,-1)}g.fillText(v,t.x+(t.dx||0),t.y)}
  else if(t.t==='para'){g.font=`${t.s}px ${FONT}`;g.textAlign='left';const lh=t.s*1.35,max=Math.max(1,Math.floor(t.h/lh)+1);const L=wrap(g,t.v,t.w);L.slice(0,max).forEach((l,i)=>g.fillText(i===max-1&&L.length>max?l.slice(0,-1)+'…':l,t.x,t.y+i*lh))}
  else if(t.t==='img'){const im=imgs[t.k];if(!im)continue;const k=Math.min(t.w/im.width,t.h/im.height),w=im.width*k,h=im.height*k;g.drawImage(im,t.x+(t.w-w)/2,t.y+(t.h-h)/2,w,h)}}}

// ── 화면 ──
const CSS=`
.pad{background:light-dark(#fff3a6,#39341f)!important;color:light-dark(#3a3220,#efe6c4);}.pad:not([hidden]){display:flex!important;}.pad{flex-direction:column;position:relative}
.pad>h3 .k{background:light-dark(#f0d96a,#5a5025)!important;color:light-dark(#5b4a12,#f3e7b5)!important}
.pad>h3 .r{color:light-dark(#8a7a40,#bfb488)}
.padt{flex:1;min-height:150px;width:100%;box-sizing:border-box;resize:none;border:0;outline:0;background:transparent;color:inherit;font-family:inherit;font-size:15px;line-height:28px;padding:2px 4px 2px 34px;
 background-image:linear-gradient(90deg,transparent 26px,rgba(200,80,60,.45) 26px,rgba(200,80,60,.45) 27px,transparent 27px),repeating-linear-gradient(transparent 0 27px,light-dark(rgba(120,100,40,.22),rgba(240,225,170,.13)) 27px 28px);background-attachment:local}
.padb{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}.padb button{min-height:26px;padding:0 9px;font-size:12px;border-radius:13px;background:light-dark(rgba(255,255,255,.65),rgba(0,0,0,.25));color:inherit;border:1px solid light-dark(rgba(120,100,40,.25),rgba(240,225,170,.2))}
.pad.drop{outline:3px dashed #b08a1c;outline-offset:-6px}
.pad[data-c=p]{background:light-dark(#ffdbe4,#3e2a31)!important}.pad[data-c=g]{background:light-dark(#e2f3c8,#2a3524)!important}.pad[data-c=o]{background:light-dark(#ffe1c4,#3e2f21)!important}.pad[data-c=w]{background:light-dark(#fbfaf6,#2d2c29)!important}
.pad>h3{display:flex;align-items:center;gap:6px}.pad>h3 .r{margin-left:auto}.pad>h3 .r.bad{color:#c8483a;font-weight:700}
.pcs{display:flex;gap:5px;margin-left:8px}.pc{width:16px;height:16px;min-height:0;padding:0;border-radius:50%;border:1px solid rgba(0,0,0,.25)!important;cursor:pointer}
.pc[data-pc=y]{background:#f6e27a!important}.pc[data-pc=p]{background:#f4b6c6!important}.pc[data-pc=g]{background:#bfe39a!important}.pc[data-pc=o]{background:#f8c592!important}.pc[data-pc=w]{background:#fbfaf6!important}
.pc.on{outline:2px solid light-dark(#3a3220,#efe6c4);outline-offset:1px}
.pimgs{display:flex;gap:5px;overflow-x:auto;padding:4px 0 2px;flex:none}.pimgs button{flex:none;width:52px;height:40px;min-height:0;padding:0;border-radius:6px;overflow:hidden;border:1px solid light-dark(rgba(120,100,40,.3),rgba(240,225,170,.25));background:#fff}
.pimgs img{width:100%;height:100%;object-fit:cover;display:block}
.pinl{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;flex:none}.pinl select,.pinl input{font:inherit;font-size:12px;padding:3px 6px;border-radius:6px;border:1px solid light-dark(#d8cfa8,#5b5434);background:light-dark(#fff,#1f1d12);color:inherit;min-height:26px;box-sizing:border-box}
.pinl #pet{flex:1 1 160px}.pinl button{min-height:26px;padding:0 10px;font-size:12px;border-radius:13px}
.padb{flex:none}.padb button.pri,.pinl button.pri{background:#3a3220!important;color:#fff7d6!important;border-color:#3a3220}.padb2 button{font-size:11.5px;min-height:24px;opacity:.9}
#padv{width:min(1100px,96vw);max-width:none;max-height:94vh;padding:0;border:0;border-radius:14px;background:light-dark(#fffbe2,#2b2818);color:light-dark(#2e2918,#efe8cc);overflow:hidden}#padv::backdrop{background:rgba(20,18,10,.55)}
#padv .pvh{display:flex;align-items:center;gap:6px;padding:10px 14px;background:light-dark(#f6e68f,#3e381f);flex-wrap:wrap}#padv .pvh button{min-height:30px;padding:0 12px;font-size:13px;border-radius:8px}
#padv .pvb{overflow:auto;max-height:calc(94vh - 56px);text-align:center;background:#222}#padv .pvb img{max-width:100%;display:inline-block}
#padd{width:min(1100px,96vw);max-width:none;height:min(820px,94vh);padding:0;border:0;border-radius:16px;background:light-dark(#fffbe2,#2b2818);color:light-dark(#2e2918,#efe8cc);overflow:hidden}
#padd::backdrop{background:rgba(20,18,10,.5)}
#padd .pw{display:flex;flex-direction:column;height:100%}
#padd .ph{display:flex;align-items:center;gap:6px;padding:10px 14px;background:light-dark(#f6e68f,#3e381f);flex-wrap:wrap}
#padd .ph b{font-size:16px;margin-right:8px}#padd .ph [data-tab]{min-height:30px;padding:0 12px;border-radius:15px;font-size:13px;background:transparent;color:inherit;border:1px solid transparent}
#padd .ph [data-tab].on{background:light-dark(#fff,#2b2818);border-color:light-dark(rgba(120,100,40,.3),rgba(240,225,170,.25));font-weight:700}
#padd .ph .x{margin-left:auto;width:32px;height:32px;min-height:0;padding:0;border-radius:50%;font-size:18px;background:light-dark(#fff,#2b2818);color:inherit}
#padd .pb{flex:1;min-height:0;overflow:auto;padding:14px 16px}
#padd .pb section{display:none}#padd .pb section.on{display:block}
#padd .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:8px 0}
#padd .bar button,#padd .bar select,#padd .bar label.btn{min-height:32px;padding:0 12px;font-size:13px;border-radius:8px}
#padd button.pri{background:#3a3220;color:#fff7d6}
#padd .hint{font-size:12px;color:light-dark(#7a6d44,#bfb488);margin:4px 0}
#padd .zone{border:2px dashed light-dark(rgba(120,100,40,.45),rgba(240,225,170,.35));border-radius:12px;padding:14px;text-align:center;font-size:13px;color:light-dark(#6b5d2f,#cfc497);cursor:pointer}
#padd .zone.drop{background:light-dark(#fff0a0,#4a4223)}
#padd input[type=text],#padd input[type=number],#padd input[type=date],#padd textarea,#padd select{font:inherit;font-size:14px;padding:6px 8px;border-radius:8px;border:1px solid light-dark(#d8cfa8,#5b5434);background:light-dark(#fff,#1f1d12);color:inherit;box-sizing:border-box}
.mwrap{position:relative;height:calc(100% - 52px);min-height:360px}
.mwrap .padt{position:absolute;inset:0;height:100%;font-size:17px;line-height:32px;background-image:linear-gradient(90deg,transparent 30px,rgba(200,80,60,.45) 30px,rgba(200,80,60,.45) 31px,transparent 31px),repeating-linear-gradient(transparent 0 31px,light-dark(rgba(120,100,40,.25),rgba(240,225,170,.13)) 31px 32px);padding-left:40px}
.mwrap canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;touch-action:none}
.mwrap.pen canvas{pointer-events:auto;cursor:crosshair}
#padd section[data-s=memo]{height:100%}
.pthumbs{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0}
.pthumbs figure{margin:0;width:150px;background:light-dark(#fff,#1f1d12);border-radius:10px;padding:6px;box-shadow:0 2px 8px rgba(0,0,0,.12);font-size:11px;position:relative}
.pthumbs img{width:138px;height:100px;object-fit:contain;background:#eee;border-radius:6px;display:block}
.pthumbs figcaption{margin-top:4px;word-break:break-all}.pthumbs .xx{position:absolute;top:2px;right:2px;width:24px;height:24px;min-height:0;padding:0;border-radius:50%;font-size:13px}
.pthumbs input{width:100%;margin-top:4px;font-size:12px!important;padding:4px 6px!important}
.pthumbs .pu{margin-top:4px;width:100%;min-height:22px;padding:0;font-size:11px;border-radius:6px}.pthumbs s{opacity:.6}
.pthumbs .mv{display:flex;gap:4px;margin-top:4px}.pthumbs .mv button{flex:1;min-height:22px;padding:0;font-size:11px}
.cgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}
.cbox{background:light-dark(#fff,#1f1d12);border-radius:12px;padding:12px 14px;box-shadow:0 2px 8px rgba(0,0,0,.08)}
.cbox h4{margin:0 0 8px;font-size:14px}
.cbox .big{font-size:26px;font-weight:700;text-align:right;margin:6px 0;word-break:break-all}
.cbox table{width:100%;border-collapse:collapse;font-size:13px}.cbox td,.cbox th{padding:4px;border-bottom:1px solid light-dark(#eee4c0,#3d3822);text-align:right}.cbox td:first-child,.cbox th:first-child{text-align:left}
.cbox table input{width:100%;padding:4px 6px!important}
.chist{font-size:12px;max-height:120px;overflow:auto;margin:6px 0 0;padding:0;list-style:none}.chist li{display:flex;justify-content:space-between;gap:8px;padding:2px 0;border-bottom:1px dotted light-dark(#e5dcb5,#3d3822);cursor:pointer}
.kpad{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-top:8px}.kpad button{min-height:38px;padding:0;font-size:16px;border-radius:8px}
.cmpf{display:grid;grid-template-columns:1fr 1fr;gap:12px}.cmpf .cbox select{width:100%;margin-top:4px}
.cmpf label{display:block;font-size:12px;margin-top:6px}
.cres{margin-top:10px;overflow:auto;max-height:52vh;border-radius:10px;background:light-dark(#fff,#1f1d12)}
.cres table{width:100%;border-collapse:collapse;font-size:13px}.cres th{position:sticky;top:0;background:light-dark(#f3ead0,#3a3420);text-align:left;padding:6px 8px;font-weight:700}
.cres td{padding:5px 8px;border-bottom:1px solid light-dark(#eee4c0,#3d3822)}.cres td.n{text-align:right;font-variant-numeric:tabular-nums}
.cres .tg{display:inline-block;padding:1px 8px;border-radius:10px;font-size:12px;background:light-dark(#f1e6bf,#4a4223)}.cres .tg.bad{background:#c8483a;color:#fff}.cres .tg.good{background:#3f7a3a;color:#fff}
.csum{font-size:13px;margin-top:8px}.csum b{margin-right:10px}
.sform{display:grid;grid-template-columns:300px 1fr;gap:14px}.sform .cbox label{display:block;font-size:12px;margin:8px 0 2px}.sform .cbox input,.sform .cbox select,.sform .cbox textarea{width:100%}
.sprev{display:flex;flex-direction:column;gap:12px;align-items:center}.sprev img{width:min(100%,560px);box-shadow:0 4px 18px rgba(0,0,0,.2);background:#fff}
@media (max-width:760px){.sform,.cmpf{grid-template-columns:1fr}#padd{height:96vh}}
`;
let P=null;// 상태
const LS={memo:'msol-pad-memo',ink:'msol-pad-ink',hist:'msol-pad-calc'};
const lsGet=(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}};
const lsSet=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};

// 홈 낙서장: 쓰기·저장·일정 넣기·색 바꾸기·사진 붙이기를 큰 창 없이 바로 (2.8)
const COLORS=[['y','노랑'],['p','분홍'],['g','연두'],['o','살구'],['w','흰색']];
function init(){const box=$('wPad');if(!box||box.dataset.ok)return;box.dataset.ok=1;
 const st=doc.createElement('style');st.textContent=CSS;doc.head.appendChild(st);
 P={memo:lsGet(LS.memo,{t:'',ts:0}),ph:[],sh:[],tA:null,tB:null,res:null,rows:[['',null,null]],imgs:[],saved:0,err:0};
 box.innerHTML=`<h3><span class="k">PAD</span>낙서장<span class="pcs">${COLORS.map(([k,n])=>`<button type="button" class="pc" data-pc="${k}" title="${n}" aria-label="낙서장 색 ${n}"></button>`).join('')}</span><span class="r" id="pst">나만 보임</span></h3>
 <textarea class="padt" id="padt" spellcheck="false" placeholder="아무거나 적으세요. 저절로 저장되고, 저장을 눌러도 됩니다.&#10;스크린샷은 Ctrl+V로 바로 붙습니다."></textarea>
 <div class="pimgs" id="pimgs" hidden></div>
 <div class="pinl" id="pev" hidden><select id="pek" aria-label="종류"><option value="event">일정</option><option value="todo">할 일</option></select><input type="date" id="ped" aria-label="날짜"><input type="time" id="peh" aria-label="시간"><input type="text" id="pet" maxlength="300" placeholder="내용 (고른 글이나 지금 줄이 들어갑니다)"><button type="button" class="pri" data-pa="evok">넣기</button><button type="button" data-pa="evx">닫기</button></div>
 <div class="padb"><button type="button" class="pri" data-pa="save">저장</button><button type="button" data-pa="ev">일정 추가</button><button type="button" data-pa="img">사진 붙이기</button><input type="file" id="pimf" accept="image/*" multiple hidden><button type="button" data-pt="memo">크게·펜</button></div>
 <div class="padb padb2"><button type="button" data-pt="photo">사진 도구</button><button type="button" data-pt="calc">계산기</button><button type="button" data-pt="cmp">엑셀 비교</button><button type="button" data-pt="sheet">사진대지</button><button type="button" data-pt="send">보내기</button></div>`;
 const t=$('padt');t.value=P.memo.t;t.addEventListener('input',()=>memoSave(t.value));
 t.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();saveNow()}});
 box.addEventListener('click',e=>{const b=e.target.closest('[data-pt],[data-pa],[data-pc],[data-pi]');if(!b)return;
  if(b.dataset.pt)open(b.dataset.pt);else if(b.dataset.pc)colorSet(b.dataset.pc);else if(b.dataset.pi)imgView(b.dataset.pi);else padAct(b.dataset.pa)});
 $('pimf').onchange=e=>{imgAdd([...e.target.files]);e.target.value=''};
 $('pet').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();padAct('evok')}});
 dropOn(box,fs=>homeFiles(fs));
 t.addEventListener('paste',e=>{const fs=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);if(fs.length){e.preventDefault();e.stopPropagation();homeFiles(fs)}});
 addEventListener('pagehide',()=>{if(mTimer)saveNow(1)});
 colorShow();imgLoad();stShow()}
function homeFiles(fs){const im=fs.filter(f=>/^image\//.test(f.type));if(im.length)imgAdd(im);const rest=fs.filter(f=>!/^image\//.test(f.type));if(rest.length)routeFiles(rest)}
function dropOn(el,fn){['dragenter','dragover'].forEach(k=>el.addEventListener(k,e=>{if([...(e.dataTransfer?.types||[])].includes('Files')){e.preventDefault();el.classList.add('drop')}}));
 ['dragleave','drop'].forEach(k=>el.addEventListener(k,()=>el.classList.remove('drop')));
 el.addEventListener('drop',e=>{const fs=[...(e.dataTransfer?.files||[])];if(fs.length){e.preventDefault();e.stopPropagation();fn(fs)}})}
function routeFiles(fs){const im=fs.filter(f=>/^image\//.test(f.type)),tb=fs.filter(f=>/\.(xlsx|xlsm|csv|txt|xls)$/i.test(f.name||''));
 if(tb.length){open('cmp');tb.slice(0,2).forEach((f,i)=>cmpLoad(!P.tA||i===1&&!P.tB?(P.tA?'B':'A'):'B',f))}
 if(im.length){open('photo');photoAdd(im)}
 if(!im.length&&!tb.length)toast('사진(그림) 파일이나 엑셀·CSV 파일을 넣어 주세요')}
// 메모 저장: 이 PC에 바로, 서버(내 화면 설정)에는 2초 뒤 한 번, 저장 버튼·Ctrl+S는 바로. 다른 PC에서도 같은 메모가 보임
let mTimer=null,saving=null;
function memoSave(v){P.memo={t:v.slice(0,20000),ts:Date.now()};lsSet(LS.memo,P.memo);['padt','padm'].forEach(id=>{const e=$(id);if(e&&e!==doc.activeElement&&e.value!==v)e.value=v});
 P.err=0;stShow('쓰는 중');clearTimeout(mTimer);mTimer=setTimeout(()=>saveNow(1),2000)}
async function saveNow(auto){clearTimeout(mTimer);mTimer=null;const ta=[$('padt'),$('padm')].find(e=>e&&e===doc.activeElement);if(ta&&ta.value!==P.memo.t)memoSave(ta.value),clearTimeout(mTimer),mTimer=null;
 const m=P.memo,f=M().savePrefMeta;if(!f){stShow();return}
 stShow('저장 중');const ok=await (saving=Promise.resolve(f({pad:m})));saving=null;
 if(ok===false){P.err=1;stShow();if(!auto)toast('서버 저장이 안 됐습니다. 글은 이 PC에 남아 있으니 잠시 뒤 저장을 다시 눌러 주세요',1);return}
 P.saved=Date.now();P.err=0;stShow();if(!auto)toast('낙서장을 저장했습니다')}
function stShow(s){const e=$('pst');if(!e)return;const hm=d=>pad2(d.getHours())+':'+pad2(d.getMinutes());
 e.textContent=s||(P.err?'저장 안 됨 · 저장을 눌러 주세요':P.saved?`나만 보임 · ${hm(new Date(P.saved))} 저장됨`:'나만 보임');e.classList.toggle('bad',!!P.err&&!s)}
function sync(){if(!P)return;const s=M().prefMeta?.()?.pad;if([$('padt'),$('padm')].includes(doc.activeElement))return colorShow();// 쓰는 중에는 다른 PC 글로 바꾸지 않음
 
 if(s&&s.ts>P.memo.ts&&!mTimer&&!saving){P.memo=s;lsSet(LS.memo,s);['padt','padm'].forEach(id=>{const e=$(id);if(e&&e!==doc.activeElement)e.value=s.t})}
 else if(P.memo.ts&&(!s||s.ts<P.memo.ts)&&!mTimer&&!saving&&!P.pushed){P.pushed=1;saveNow(1)}// 이 PC에만 있고 서버에 못 올라간 글을 올림
 colorShow()}
const memoSaved=()=>{clearTimeout(mTimer);mTimer=null};
// 일정·할 일 바로 넣기: 고른 글, 없으면 커서가 있는 줄
function lineAtCursor(t){const v=t.value,a=t.selectionStart,b=t.selectionEnd;if(b>a)return v.slice(a,b).trim();const s=v.lastIndexOf('\n',a-1)+1,e=v.indexOf('\n',a);return v.slice(s,e<0?v.length:e).trim()}
async function padAct(a){const t=$('padt'),ev=$('pev');
 if(a==='save')return saveNow();
 if(a==='ev'){if(!ev.hidden){ev.hidden=true;return}$('pet').value=lineAtCursor(t).slice(0,300);if(!$('ped').value)$('ped').value=ymd(new Date());ev.hidden=false;$('pet').focus();return}
 if(a==='evx'){ev.hidden=true;t.focus();return}
 if(a==='evok'){const k=$('pek').value,x=$('pet').value.trim(),d=$('ped').value,h=$('peh').value;if(!x){$('pet').focus();return toast('넣을 내용을 적어 주세요',1)}
  if(!M().plan)return toast('현황판을 새로고침(F5)해 주세요',1);const b=ev.querySelector('[data-pa=evok]');b.disabled=true;
  try{if(await M().plan(k,x,d,h)){ev.hidden=true;$('pet').value='';$('peh').value=''}}finally{b.disabled=false}return}
 if(a==='img'){try{if(navigator.clipboard?.read){const its=await navigator.clipboard.read(),fs=[];for(const it of its){const ty=it.types.find(x=>/^image\//.test(x));if(ty){const bl=await it.getType(ty);fs.push(new File([bl],'붙인그림.png',{type:ty}))}}if(fs.length)return imgAdd(fs)}}catch(e){}
  $('pimf').click()}}
// 색: 내 화면 설정에 저장 (다른 PC에서도 같은 색)
function colorSet(c){P.pc=c;colorShow();M().savePrefMeta?.({padc:c})}
function colorShow(c){const box=$('wPad');if(!box)return;c=c||P?.pc||M().prefMeta?.()?.padc||'y';box.dataset.c=c;box.querySelectorAll('[data-pc]').forEach(b=>b.classList.toggle('on',b.dataset.pc===c))}
// 붙인 사진: 줄여서(긴 쪽 1600px) 이 PC 안(브라우저 저장소)에 저장. 서버로는 안 올라감
const IDB=()=>new Promise((ok,no)=>{if(!W.indexedDB)return no(new Error('저장소 없음'));const r=indexedDB.open('msol-pad',1);r.onupgradeneeded=()=>r.result.createObjectStore('img',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
async function idb(mode,fn){const db=await IDB();return await new Promise((ok,no)=>{const tx=db.transaction('img',mode),st=tx.objectStore('img');const r=fn(st);tx.oncomplete=()=>{db.close();ok(r&&r.result)};tx.onerror=()=>{db.close();no(tx.error)}})}
async function imgLoad(){try{const L=await idb('readonly',s=>s.getAll());P.imgs.forEach(x=>URL.revokeObjectURL(x.u));P.imgs=(L||[]).sort((a,b)=>a.ts-b.ts).map(x=>({...x,u:URL.createObjectURL(x.blob)}));imgShow()}catch(e){}}
async function imgAdd(fs){let n=0;for(const f of fs){if(!f||!/^image\//.test(f.type))continue;if(P.imgs.length>=40){toast('낙서장 사진은 40장까지입니다. 안 쓰는 사진을 지워 주세요',1);break}
  try{const c=await fitCanvas(f,1600),blob=await toBlob(c,'image/jpeg',.85),x={id:Date.now()+'_'+n,ts:Date.now(),name:f.name||'사진',blob,w:c.width,h:c.height};
   await idb('readwrite',s=>s.put(x));P.imgs.push({...x,u:URL.createObjectURL(blob)});n++}catch(e){toast((f.name||'사진')+'을 저장하지 못했습니다',1)}}
 imgShow();if(n)toast(`사진 ${n}장을 낙서장에 저장했습니다 (이 PC)`)}
function imgShow(){const e=$('pimgs');if(!e)return;e.hidden=!P.imgs.length;e.innerHTML=P.imgs.map(x=>`<button type="button" data-pi="${esc(x.id)}" title="${esc(x.name)}"><img src="${x.u}" alt=""></button>`).join('')}
function imgView(id){const x=P.imgs.find(i=>i.id===id);if(!x)return;let d=$('padv');if(!d){d=doc.createElement('dialog');d.id='padv';doc.body.appendChild(d)}
 d.innerHTML=`<div class="pvh"><b>낙서장 사진</b><small>${new Date(x.ts).toLocaleString('ko-KR')}</small><span style="flex:1"></span><button type="button" data-v="copy">그림 복사</button><button type="button" data-v="get">저장</button><button type="button" data-v="share">공용방에 올리기</button><button type="button" data-v="sheet">사진대지로</button><button type="button" data-v="del">지우기</button><button type="button" data-v="x" aria-label="닫기">×</button></div><div class="pvb"><img src="${x.u}" alt=""></div>`;
 d.onclick=async e=>{if(e.target===d)return d.close();const v=e.target.dataset?.v;if(!v)return;const f=new File([x.blob],`낙서장_${stamp()}.jpg`,{type:'image/jpeg'});
  if(v==='x')d.close();else if(v==='copy')copyImg(x.blob);else if(v==='get')dl(x.blob,f.name);else if(v==='share'){d.close();M().share?.('',[f])}else if(v==='sheet'){d.close();open('sheet');sheetAdd([f])}
  else if(v==='del'){if(e.target.dataset.sure!=='1'){e.target.dataset.sure='1';e.target.textContent='한 번 더 누르면 지웁니다';return}
   await idb('readwrite',s=>s.delete(x.id));URL.revokeObjectURL(x.u);P.imgs=P.imgs.filter(i=>i.id!==x.id);imgShow();d.close();toast('사진을 지웠습니다')}};
 d.showModal?d.showModal():d.setAttribute('open','')}

// ── 큰 창 ──
const TABS=[['memo','메모·펜'],['photo','사진'],['calc','계산기'],['cmp','엑셀 비교'],['sheet','사진대지']];
function dlgEl(){let d=$('padd');if(d)return d;d=doc.createElement('dialog');d.id='padd';doc.body.appendChild(d);
 d.innerHTML=`<div class="pw"><div class="ph"><b>낙서장</b>${TABS.map(([k,n])=>`<button type="button" data-tab="${k}">${n}</button>`).join('')}<button type="button" class="x" data-close aria-label="닫기">×</button></div><div class="pb">
 <section data-s="memo"><div class="bar"><button type="button" data-m="text" class="pri">글쓰기</button><button type="button" data-m="pen">펜</button><select id="pinkc" aria-label="펜 색"><option value="#222">검정</option><option value="#c8302a">빨강</option><option value="#1f5fa8">파랑</option><option value="#2f7d32">초록</option></select><select id="pinkw" aria-label="펜 굵기"><option value="2">가늘게</option><option value="4" selected>보통</option><option value="9">굵게</option></select><button type="button" data-m="eraser">지우개</button><button type="button" data-m="clear">그림 다 지우기</button>
  <span style="flex:1"></span><button type="button" data-send="todo">내 할 일로</button><button type="button" data-send="share">공용방에 올리기</button><button type="button" data-send="copy">그림으로 복사</button><button type="button" data-send="png">그림으로 저장</button><button type="button" data-send="print">인쇄</button><button type="button" data-send="mobile" hidden>휴대폰 공유</button></div>
  <div class="mwrap" id="pmw"><textarea class="padt" id="padm" spellcheck="false" placeholder="여기 쓴 글은 홈 낙서장과 같습니다. 펜을 누르면 위에 그릴 수 있습니다."></textarea><canvas id="pink"></canvas></div>
  <p class="hint">글은 저절로 저장되고 다른 PC에서도 보입니다(나만 봄). 펜 그림은 이 PC에만 남습니다. '내 할 일로'는 고른 글(없으면 첫 줄)을 넣습니다. 카톡에는 '그림으로 복사' 뒤 대화창에 Ctrl+V.</p></section>
 <section data-s="photo"><div class="zone" id="pzone">사진을 여기로 끌어다 놓거나, 누르거나, Ctrl+V로 붙여 넣으세요 (여러 장)<input type="file" id="pfile" accept="image/*" multiple hidden></div>
  <div class="bar"><label>긴 쪽 <select id="pmax"><option value="0">원래 크기</option><option value="2560">2560px</option><option value="1920" selected>1920px</option><option value="1280">1280px</option><option value="1024">1024px</option><option value="800">800px</option></select></label>
  <label>형식 <select id="pfmt"><option value="image/jpeg">JPG</option><option value="image/png">PNG</option><option value="image/webp">WEBP</option></select></label>
  <label>품질 <select id="pq"><option value=".9">좋게 90%</option><option value=".8" selected>보통 80%</option><option value=".65">작게 65%</option><option value=".5">아주 작게 50%</option></select></label></div>
  <div class="bar"><button type="button" class="pri" data-p="apply">용량 줄이기</button><button type="button" data-p="undo">원래대로</button><button type="button" data-p="get">내려받기</button><button type="button" data-p="pdf">PDF 한 파일로</button><button type="button" data-p="sheet">사진대지로 보내기</button><button type="button" data-p="share">공용방에 올리기</button><button type="button" data-p="clear">모두 빼기</button></div>
  <p class="hint" id="psum">사진은 이 브라우저 안에서만 바뀝니다. 원본 파일은 그대로입니다. 여러 장 받기는 묶음(zip) 한 파일로 받습니다.</p><div class="pthumbs" id="plist"></div></section>
 <section data-s="calc"><div class="cgrid">
  <div class="cbox"><h4>계산기</h4><input type="text" id="cin" inputmode="decimal" placeholder="예: (1200+350)×12 또는 50000+10%" style="width:100%;font-size:17px!important"><div class="big" id="cout">0</div>
   <div class="kpad">${['7','8','9','÷','(','4','5','6','×',')','1','2','3','-','%','0','00','.','+','⌫'].map(k=>`<button type="button" data-k="${k}">${k}</button>`).join('')}<button type="button" data-k="C" style="grid-column:span 2">지우기</button><button type="button" data-k="=" class="pri" style="grid-column:span 3">= 기록</button></div><ul class="chist" id="chist"></ul></div>
  <div class="cbox"><h4>부가세 (10%)</h4><div class="bar"><input type="text" id="vin" inputmode="numeric" placeholder="금액" style="flex:1"><select id="vbase"><option value="supply">공급가액 기준</option><option value="total">합계(부가세 포함) 기준</option></select></div>
   <table><tr><td>공급가액</td><td id="vs">-</td></tr><tr><td>부가세</td><td id="vv">-</td></tr><tr><th>합계</th><th id="vt">-</th></tr></table><p class="hint">부가세는 원 미만 버림. 합계 기준은 공급가액을 원 단위 반올림하고 나머지를 부가세로 둡니다.</p></div>
  <div class="cbox"><h4>단가 × 수량</h4><table id="qtab"><thead><tr><th>품목</th><th>단가</th><th>수량</th><th>금액</th><th></th></tr></thead><tbody></tbody></table>
   <div class="bar"><button type="button" id="qadd">줄 추가</button><button type="button" id="qcopy">복사(엑셀 붙여넣기)</button><button type="button" id="qxls">엑셀로 받기</button></div>
   <table><tr><td>공급가액 합계</td><td id="qs">0</td></tr><tr><td>부가세 (원 미만 버림)</td><td id="qv">0</td></tr><tr><th>총액</th><th id="qt">0</th></tr></table></div>
  <div class="cbox"><h4>증감률·달성률</h4><div class="bar"><input type="text" id="ra" inputmode="decimal" placeholder="이전 (또는 계획)" style="flex:1"><input type="text" id="rb" inputmode="decimal" placeholder="이후 (또는 실적)" style="flex:1"></div>
   <table><tr><td>차이</td><td id="rd">-</td></tr><tr><td>증감률</td><td id="rr">-</td></tr><tr><td>달성률 (이후÷이전)</td><td id="rp">-</td></tr></table></div></div></section>
 <section data-s="cmp"><div class="bar"><label>무엇을 비교할까요 <select id="cmode">${Object.entries(MODES).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('')}</select></label></div>
  <div class="cmpf">${['A','B'].map(s=>`<div class="cbox"><h4 id="cl${s}">${s}</h4><div class="zone" id="cz${s}">엑셀(xlsx)·CSV 파일을 끌어다 놓거나 누르세요<input type="file" id="cf${s}" accept=".xlsx,.xlsm,.csv,.txt" hidden></div><div id="cs${s}"></div></div>`).join('')}</div>
  <div class="bar"><button type="button" class="pri" id="cgo" disabled>비교하기</button><label><input type="checkbox" id="call"> 같은 것도 모두 보기</label><span style="flex:1"></span><button type="button" id="cxls" disabled>결과 엑셀로 받기</button><button type="button" id="ccopy" disabled>결과 복사</button><button type="button" id="cshare" disabled>공용방에 올리기</button></div>
  <p class="hint">파일은 이 브라우저 안에서만 읽습니다. 품번(기준 칸)이 같은 줄끼리 맞춰 보고, 같은 품번이 여러 줄이면 수량을 더합니다. 첫 시트가 아니면 시트를 고르세요.</p>
  <div class="csum" id="csum"></div><div class="cres" id="cres"></div></section>
 <section data-s="sheet"><div class="sform"><div class="cbox"><label>양식<select id="skind">${Object.entries(SHEETS).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('')}</select></label>
  <label>제목<input type="text" id="stitle" maxlength="60" placeholder="예: 2라인 지그 개선"></label><label>작성일<input type="date" id="sdate"></label><label>작성자<input type="text" id="swho" maxlength="20"></label><label>장소·라인<input type="text" id="splace" maxlength="30" placeholder="예: SP3k G/BOX"></label>
  <label id="seffl">개선 효과 (개선 전·후만)<textarea id="seff" rows="3" maxlength="300" placeholder="예: 불량 월 12건 → 0건"></textarea></label><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="ssign" style="width:auto"> 결재란 넣기 (담당·검토·승인)</label>
  <div class="zone" id="szone" style="margin-top:10px">사진 넣기 (끌어다 놓기·누르기·Ctrl+V)<input type="file" id="sfile" accept="image/*" multiple hidden></div>
  <div class="bar"><button type="button" class="pri" data-s2="pdf">PDF 받기</button><button type="button" data-s2="jpg">그림으로 받기</button><button type="button" data-s2="copy">그림 복사</button><button type="button" data-s2="print">인쇄</button><button type="button" data-s2="share">공용방에 올리기</button></div>
  <p class="hint" id="shint">사진마다 설명을 쓰면 사진 밑에 들어갑니다. 개선 전·후는 첫 사진이 개선 전, 둘째가 개선 후입니다.</p><div class="pthumbs" id="slist"></div></div>
  <div class="sprev" id="sprev"></div></div></section>
 </div></div>`;
 d.addEventListener('click',e=>{if(e.target===d||e.target.dataset.close!=null)close()});d.addEventListener('cancel',e=>{e.preventDefault();close()});
 d.querySelector('.ph').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)tab(b.dataset.tab)});
 memoUI(d);photoUI(d);calcUI(d);cmpUI(d);sheetUI(d);
 d.addEventListener('paste',e=>{const s=d.querySelector('section.on')?.dataset.s;const fs=[...(e.clipboardData?.items||[])].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);if(!fs.length)return;e.stopPropagation();
  if(s==='photo'){e.preventDefault();photoAdd(fs)}else if(s==='sheet'){e.preventDefault();sheetAdd(fs)}else if(s==='memo'){e.preventDefault();routeFiles(fs)}});
 return d}
function open(k){if(k==='send')k='memo';const d=dlgEl();if(!d.open){d.showModal?d.showModal():d.setAttribute('open','')}tab(k)}
function close(){const d=$('padd');if(!d)return;inkSave();d.close?d.close():d.removeAttribute('open')}
function tab(k){const d=$('padd');d.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('on',b.dataset.tab===k));d.querySelectorAll('section[data-s]').forEach(s=>s.classList.toggle('on',s.dataset.s===k));
 if(k==='memo'){const m=$('padm');m.value=P.memo.t;inkFit()}if(k==='sheet')sheetPrev();if(k==='calc')qRender()}

// ── 메모·펜 ──
let mode='text',drawing=false,last=null;
function memoUI(d){const m=$('padm');m.addEventListener('input',()=>memoSave(m.value));
 d.querySelector('section[data-s=memo] .bar').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.m==='clear'){const c=$('pink');c.getContext('2d').clearRect(0,0,c.width,c.height);inkSave();return}
  if(b.dataset.m){mode=b.dataset.m;$('pmw').classList.toggle('pen',mode!=='text');d.querySelectorAll('[data-m]').forEach(x=>x.classList.toggle('pri',x.dataset.m===mode));return}
  if(b.dataset.send)memoSend(b.dataset.send)});
 const mb=d.querySelector('[data-send=mobile]');mb.hidden=!(navigator.canShare&&navigator.canShare({files:[new File([''],'a.png',{type:'image/png'})]}));
 const c=$('pink'),pt=e=>{const r=c.getBoundingClientRect();return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height}};
 c.addEventListener('pointerdown',e=>{if(mode==='text')return;drawing=true;last=pt(e);c.setPointerCapture?.(e.pointerId)});
 c.addEventListener('pointermove',e=>{if(!drawing)return;const p=pt(e),g=c.getContext('2d');g.lineCap='round';g.lineJoin='round';
  if(mode==='eraser'){g.globalCompositeOperation='destination-out';g.lineWidth=24}else{g.globalCompositeOperation='source-over';g.strokeStyle=$('pinkc').value;g.lineWidth=+$('pinkw').value*(c.width/c.getBoundingClientRect().width||1)}
  g.beginPath();g.moveTo(last.x,last.y);g.lineTo(p.x,p.y);g.stroke();last=p});
 ['pointerup','pointercancel','pointerleave'].forEach(k=>c.addEventListener(k,()=>{if(drawing){drawing=false;inkSave()}}))}
function inkFit(){const c=$('pink');if(!c)return;const r=c.getBoundingClientRect();if(!r.width)return;const w=Math.round(r.width*(W.devicePixelRatio||1)),h=Math.round(r.height*(W.devicePixelRatio||1));
 if(c.width===w&&c.height===h&&c.dataset.ok)return;c.width=w;c.height=h;c.dataset.ok=1;const u=lsGet(LS.ink,'');if(u){const im=new Image();im.onload=()=>c.getContext('2d').drawImage(im,0,0,w,h);im.src=u}}
function inkSave(){const c=$('pink');if(!c||!c.dataset.ok)return;try{const g=c.getContext('2d'),a=g.getImageData(0,0,c.width,c.height).data;let any=false;for(let i=3;i<a.length;i+=16)if(a[i]){any=true;break}lsSet(LS.ink,any?c.toDataURL('image/png'):'')}catch(e){}}
async function memoCanvas(){const W0=1080,g0=doc.createElement('canvas').getContext('2d');g0.font=`28px ${FONT}`;const lines=wrap(g0,P.memo.t||' ',W0-140),lh=48,ink=lsGet(LS.ink,'');
 let H=Math.max(700,120+lines.length*lh+60);let im=null;if(ink){im=await new Promise(ok=>{const x=new Image();x.onload=()=>ok(x);x.onerror=()=>ok(null);x.src=ink})}
 if(im)H=Math.max(H,Math.round(im.height*W0/im.width)+40);
 const c=doc.createElement('canvas');c.width=W0;c.height=H;const g=c.getContext('2d');g.fillStyle='#fff3a6';g.fillRect(0,0,W0,H);
 g.strokeStyle='rgba(120,100,40,.25)';g.lineWidth=2;for(let y=110;y<H;y+=lh){g.beginPath();g.moveTo(0,y+12);g.lineTo(W0,y+12);g.stroke()}g.strokeStyle='rgba(200,80,60,.5)';g.beginPath();g.moveTo(90,0);g.lineTo(90,H);g.stroke();
 g.fillStyle='#3a3220';g.font=`bold 30px ${FONT}`;g.fillText('낙서장',110,60);g.font=`20px ${FONT}`;g.fillStyle='#8a7a40';const d=new Date();g.fillText(`${ymd(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}${M().me?.()?.name?' · '+M().me().name:''}`,250,60);
 g.fillStyle='#2e2918';g.font=`28px ${FONT}`;lines.forEach((l,i)=>g.fillText(l,110,110+i*lh));
 if(im)g.drawImage(im,0,0,W0,im.height*W0/im.width);return c}
async function memoSend(k){const sel=(()=>{const m=$('padm');return m.value.slice(m.selectionStart,m.selectionEnd).trim()})();
 if(k==='todo'){const t=(sel||P.memo.t.split('\n').map(s=>s.trim()).find(Boolean)||'').replace(/^[-•□☐✓*·\s]+/,'').slice(0,300);if(!t)return toast('넣을 글이 없습니다');if(M().todo)await M().todo(t);return}
 if(k==='print'){const c=await memoCanvas();printImgs([c.toDataURL('image/png')]);return}
 const c=await memoCanvas(),b=await toBlob(c,'image/png'),f=new File([b],`낙서장_${stamp()}.png`,{type:'image/png'});
 if(k==='png')return dl(b,f.name);if(k==='copy')return copyImg(b);
 if(k==='mobile'){try{await navigator.share({files:[f],title:'낙서장'})}catch(e){}return}
 if(k==='share'){const ink=lsGet(LS.ink,'');close();M().share?.(sel||P.memo.t,ink?[f]:[]);}}
function printImgs(urls,landscape){const f=doc.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';doc.body.appendChild(f);
 const w=f.contentWindow,d=w.document;d.open();d.write(`<!doctype html><html><head><title>인쇄</title><style>@page{size:A4 ${landscape?'landscape':'portrait'};margin:0}body{margin:0}img{display:block;width:100%;height:100vh;object-fit:contain;page-break-after:always}img:last-child{page-break-after:auto}</style></head><body>${urls.map(u=>`<img src="${u}">`).join('')}</body></html>`);d.close();
 const go=()=>{try{w.focus();w.print()}catch(e){}setTimeout(()=>f.remove(),60000)};const ims=[...d.images];let n=ims.length;if(!n)go();ims.forEach(i=>i.complete?--n||go():i.onload=i.onerror=()=>--n||go())}

// ── 사진: 용량 줄이기·형식 바꾸기·PDF 묶기 ──
function photoUI(d){const z=$('pzone'),fi=$('pfile');z.onclick=e=>{if(e.target!==fi)fi.click()};fi.onchange=()=>{photoAdd([...fi.files]);fi.value=''};dropOn(z,photoAdd);
 ['pmax','pfmt','pq'].forEach(i=>$(i).onchange=()=>{if(P.ph.some(p=>p.o))photoApply().catch(x=>toast(x.message||String(x),1));else photoSum()});
 d.querySelector('section[data-s=photo]').addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.px!=null){P.ph.splice(+b.dataset.px,1);photoList();return}
  if(b.dataset.pu!=null){photoUndo(+b.dataset.pu);return}
  const a=b.dataset.p;if(!a)return;if(a==='clear'){P.ph=[];photoList();return}if(!P.ph.length)return toast('먼저 사진을 넣어 주세요');
  if(a==='undo'){photoUndo();return}
  b.disabled=true;const tx=b.textContent;b.textContent='만드는 중…';try{
   if(a==='apply')await photoApply();
   if(a==='get'){const out=P.ph.map(p=>p.f);if(out.length===1)dl(out[0],out[0].name);else dl(zipStore(await Promise.all(out.map(async f=>({name:f.name,data:await u8(f)})))),`사진_${stamp()}.zip`)}
   if(a==='pdf'){const pages=[];for(const p of P.ph){const c=await fitCanvas(p.f,+$('pmax').value||2000);pages.push({jpeg:await u8(await toBlob(c,'image/jpeg',+$('pq').value)),w:c.width,h:c.height,...(c.width>c.height?{pw:841.89,ph:595.28}:{}),margin:20})}const b2=pdfFromJpegs(pages);dl(b2,`사진_${stamp()}.pdf`);toast(`PDF ${pages.length}쪽 · ${fsz(b2.size)}`)}
   if(a==='sheet'){sheetAdd(P.ph.map(p=>p.f));tab('sheet')}
   if(a==='share'){close();M().share?.('',P.ph.map(p=>p.f))}}
  catch(x){toast(x.message||String(x),1)}finally{b.disabled=false;b.textContent=tx}})}
async function photoAdd(fs){for(const f of fs){if(!f||!/^image\//.test(f.type))continue;if(P.ph.length>=60){toast('한 번에 60장까지');break}P.ph.push({f,u:URL.createObjectURL(f)})}photoList()}
function photoList(){$('plist').innerHTML=P.ph.map((p,i)=>`<figure><img src="${p.u}" alt=""><figcaption>${esc(p.f.name||'붙여넣은 사진')}<br>${p.o?`<s>${fsz(p.o.size)}</s> → <b>${fsz(p.f.size)}</b>${p.dim?` · ${p.dim}`:''}`:fsz(p.f.size)}</figcaption>${p.o?`<button type="button" class="pu" data-pu="${i}">원래대로</button>`:''}<button type="button" class="xx" data-px="${i}" aria-label="빼기">×</button></figure>`).join('');photoSum()}
function photoSum(){const o=P.ph.reduce((s,p)=>s+(p.o||p.f).size,0),n=P.ph.reduce((s,p)=>s+p.f.size,0),done=P.ph.filter(p=>p.o).length;
 $('psum').textContent=!P.ph.length?'사진은 이 브라우저 안에서만 바뀝니다. 원본 파일은 그대로입니다.':done?`${P.ph.length}장 · ${fsz(o)} → ${fsz(n)} 로 줄였습니다. 이대로 PDF·사진대지·공용방으로 이어집니다. 크기·형식·품질을 바꾸면 원본에서 다시 줄입니다.`:`${P.ph.length}장 · 지금 ${fsz(o)}. '용량 줄이기'를 누르면 이 자리에서 바로 줄어듭니다. 원본은 '원래대로'로 되돌릴 수 있습니다.`}
// 용량 줄이기: 그 자리에서 바꿈. 원본(p.o)은 남겨 두고, 다시 줄일 때는 늘 원본에서 줄임
async function photoApply(){const max=+$('pmax').value,type=$('pfmt').value,q=+$('pq').value,ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type],used={};let i=0;
 for(const p of P.ph){i++;$('psum').textContent=`줄이는 중… ${i}/${P.ph.length}`;const src=p.o||p.f,c=await fitCanvas(src,max),b=await toBlob(c,type,q);
  let n=(src.name&&src.name!=='image.png'?src.name.replace(/\.[^.]+$/,''):'사진_'+stamp());if(used[n])n+='_'+(++used[n]);else used[n]=1;
  const f=new File([b],`${n}.${ext}`,{type});if(f.size>=src.size&&src.type===type){if(p.o){p.f=p.o;p.o=null;p.dim='';URL.revokeObjectURL(p.u);p.u=URL.createObjectURL(p.f)}continue}// 줄지 않으면 원본 그대로
  p.o=src;p.f=f;p.dim=c.width+'×'+c.height;URL.revokeObjectURL(p.u);p.u=URL.createObjectURL(f)}
 photoList();const o=P.ph.reduce((s,p)=>s+(p.o||p.f).size,0),n=P.ph.reduce((s,p)=>s+p.f.size,0);toast(`${fsz(o)} → ${fsz(n)} 로 줄였습니다`)}
function photoUndo(i){(i==null?P.ph:[P.ph[i]]).forEach(p=>{if(!p||!p.o)return;p.f=p.o;p.o=null;p.dim='';URL.revokeObjectURL(p.u);p.u=URL.createObjectURL(p.f)});photoList()}
async function fitCanvas(f,max){const im=await loadImg(f),k=max?Math.min(1,max/Math.max(im.width,im.height)):1,c=doc.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(im,0,0,c.width,c.height);im.close?.();return c}

// ── 계산기 ──
function calcUI(){const ci=$('cin'),co=$('cout'),run=()=>{try{const v=calc(ci.value);co.textContent=v==null?'0':nf(v);co.style.color=''}catch(e){co.textContent=e.message;co.style.color='#b33'}};
 ci.addEventListener('input',run);ci.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();rec()}});
 const rec=()=>{try{const v=calc(ci.value);if(v==null)return;const h=lsGet(LS.hist,[]);h.unshift({e:ci.value,v});lsSet(LS.hist,h.slice(0,30));hist();ci.value=String(v);run()}catch(e){}};
 const hist=()=>{$('chist').innerHTML=lsGet(LS.hist,[]).map((h,i)=>`<li data-h="${i}"><span>${esc(h.e)}</span><b>${nf(h.v)}</b></li>`).join('')};hist();
 $('chist').onclick=e=>{const li=e.target.closest('li');if(!li)return;const h=lsGet(LS.hist,[])[+li.dataset.h];ci.value=String(h.v);run();ci.focus()};
 doc.querySelector('.kpad').onclick=e=>{const k=e.target.closest('button')?.dataset.k;if(!k)return;if(k==='C')ci.value='';else if(k==='⌫')ci.value=ci.value.slice(0,-1);else if(k==='=')return rec();else ci.value+=k;run();ci.focus()};
 const vat=()=>{const n=toNum($('vin').value);if(n==null){['vs','vv','vt'].forEach(i=>$(i).textContent='-');return}const r=vatOf(n,$('vbase').value);$('vs').textContent=nf(r.supply);$('vv').textContent=nf(r.vat);$('vt').textContent=nf(r.total)};
 $('vin').oninput=vat;$('vbase').onchange=vat;
 const rate=()=>{const a=toNum($('ra').value),b=toNum($('rb').value);if(a==null||b==null){['rd','rr','rp'].forEach(i=>$(i).textContent='-');return}$('rd').textContent=(b-a>0?'+':'')+nf(b-a);$('rr').textContent=a?((b-a)/Math.abs(a)*100>0?'+':'')+nf((b-a)/Math.abs(a)*100,2)+'%':'이전 값이 0';$('rp').textContent=a?nf(b/a*100,2)+'%':'-'};
 $('ra').oninput=rate;$('rb').oninput=rate;
 $('qadd').onclick=()=>{P.rows.push(['',null,null]);qRender()};
 $('qtab').addEventListener('input',e=>{const i=e.target.closest('tr')?.dataset.r,j=+e.target.dataset.c;if(i==null)return;P.rows[+i][j]=j?toNum(e.target.value):e.target.value;qTot()});
 $('qtab').addEventListener('click',e=>{const x=e.target.dataset.qx;if(x!=null){P.rows.splice(+x,1);if(!P.rows.length)P.rows.push(['',null,null]);qRender()}});
 $('qcopy').onclick=async()=>{const t=qRows().map(r=>r.join('\t')).join('\n');try{await navigator.clipboard.writeText(t);toast('복사했습니다. 엑셀에 붙여 넣으세요')}catch(e){toast('복사가 막혀 있습니다',1)}};
 $('qxls').onclick=()=>dl(xlsxBlob(qRows(),'단가x수량',[24,12,10,14]),`단가수량_${stamp()}.xlsx`)}
const qAmt=r=>r[1]!=null&&r[2]!=null?Math.round(r[1]*r[2]*100)/100:null;
function qRows(){const s=P.rows.reduce((a,r)=>a+(qAmt(r)||0),0),v=Math.floor(s*.1);return[['품목','단가','수량','금액'],...P.rows.filter(r=>r[0]||r[1]!=null||r[2]!=null).map(r=>[r[0],r[1],r[2],qAmt(r)]),[],['공급가액 합계','','',s],['부가세','','',v],['총액','','',s+v]]}
function qRender(){const tb=$('qtab')?.tBodies[0];if(!tb)return;tb.innerHTML=P.rows.map((r,i)=>`<tr data-r="${i}"><td><input type="text" data-c="0" value="${esc(r[0])}"></td><td><input type="text" inputmode="decimal" data-c="1" value="${r[1]??''}"></td><td><input type="text" inputmode="decimal" data-c="2" value="${r[2]??''}"></td><td class="am">${nf(qAmt(P.rows[i]))}</td><td><button type="button" data-qx="${i}" aria-label="줄 빼기" style="min-height:24px;padding:0 6px">×</button></td></tr>`).join('');qTot()}
function qTot(){const tb=$('qtab').tBodies[0];[...tb.rows].forEach((tr,i)=>tr.querySelector('.am').textContent=nf(qAmt(P.rows[i])));const s=P.rows.reduce((a,r)=>a+(qAmt(r)||0),0),v=Math.floor(s*.1);$('qs').textContent=nf(s);$('qv').textContent=nf(v);$('qt').textContent=nf(s+v)}

// ── 엑셀 비교 ──
function cmpUI(){['A','B'].forEach(s=>{const z=$('cz'+s),fi=$('cf'+s);z.onclick=e=>{if(e.target!==fi)fi.click()};fi.onchange=()=>{if(fi.files[0])cmpLoad(s,fi.files[0]);fi.value=''};dropOn(z,fs=>cmpLoad(s,fs[0]))});
 $('cmode').onchange=()=>{cmpLabels();['A','B'].forEach(s=>{const t=P['t'+s];if(t)cmpPick(s,t.sheet)})};cmpLabels();
 $('cgo').onclick=cmpRun;$('call').onchange=cmpShow;
 $('cxls').onclick=()=>{const r=P.res;if(!r)return;dl(xlsxBlob(cmpRows(r,true),'비교 결과',[18,24,12,12,12,16,40]),`비교_${MODES[r.mode].a}_${MODES[r.mode].b}_${stamp()}.xlsx`)};
 $('ccopy').onclick=async()=>{const r=P.res;if(!r)return;try{await navigator.clipboard.writeText(cmpRows(r,!$('call').checked?false:true).map(x=>x.join('\t')).join('\n'));toast('복사했습니다. 엑셀이나 카톡에 붙여 넣으세요')}catch(e){toast('복사가 막혀 있습니다',1)}};
 $('cshare').onclick=()=>{const r=P.res;if(!r)return;const md=MODES[r.mode],f=new File([xlsxBlob(cmpRows(r,true),'비교 결과',[18,24,12,12,12,16,40])],`비교_${md.a}_${md.b}_${stamp()}.xlsx`,{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});close();M().share?.(`[${md.n}] ${cmpSummary(r)}`,[f])}}
function cmpLabels(){const md=MODES[$('cmode').value];$('clA').textContent='A · '+md.a;$('clB').textContent='B · '+md.b}
async function cmpLoad(s,f){if(!f)return;$('cs'+s).innerHTML='<p class="hint">읽는 중…</p>';try{const T=await readTable(f);if(!T.sheets.length)throw new Error('시트가 없습니다');P['t'+s]={file:T.name,sheets:T.sheets,sheet:0};cmpPick(s,0)}catch(e){P['t'+s]=null;$('cs'+s).innerHTML=`<p class="hint" style="color:#b33">${esc(e.message)}</p>`;cmpReady()}}
function cmpPick(s,si){const T=P['t'+s],mode=$('cmode').value;T.sheet=si;const t=T.t=tableOf(T.sheets[si].rows||[]);const key=guessKey(t.cols),val=guessVal(t,mode,key),name=guessName(t.cols,key);T.key=key;T.val=val;T.name=name;
 const opt=(sel,none)=>`${none?`<option value="-1"${sel<0?' selected':''}>${none}</option>`:''}${t.cols.map((c,j)=>`<option value="${j}"${j===sel?' selected':''}>${esc(c)}</option>`).join('')}`;
 $('cs'+s).innerHTML=`<p class="hint">${esc(T.file)} · ${t.data.length}줄${t.h?` · ${t.h+1}번째 줄을 제목 줄로 봄`:''}</p>${T.sheets.length>1?`<label>시트<select data-k="sheet">${T.sheets.map((x,i)=>`<option value="${i}"${i===si?' selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`:''}
  <label>기준 칸 (품번)<select data-k="key">${opt(key)}</select></label><label>품명 칸<select data-k="name">${opt(name,'없음')}</select></label>${MODES[mode].all?'<p class="hint">단가표는 같은 이름의 칸을 모두 비교합니다.</p>':`<label>비교할 수량 칸<select data-k="val">${opt(val,'고르세요')}</select></label>`}`;
 $('cs'+s).querySelectorAll('select').forEach(x=>x.onchange=()=>{const k=x.dataset.k;if(k==='sheet')return cmpPick(s,+x.value);T[k]=+x.value;cmpReady()});cmpReady()}
function cmpReady(){const ok=P.tA?.t&&P.tB?.t&&(MODES[$('cmode').value].all||(P.tA.val>=0&&P.tB.val>=0));$('cgo').disabled=!ok}
function cmpRun(){const A=P.tA,B=P.tB;P.res=compare(A.t,B.t,{mode:$('cmode').value,keyA:A.key,keyB:B.key,valA:A.val,valB:B.val,nameA:A.name,nameB:B.name});['cxls','ccopy','cshare'].forEach(i=>$(i).disabled=false);cmpShow()}
function cmpSummary(r){const md=MODES[r.mode];return`비교 ${nf(r.total)}품번 · `+Object.entries(r.cnt).sort((a,b)=>(a[0]==='같음')-(b[0]==='같음')).map(([k,v])=>`${k} ${nf(v)}`).join(' · ')+(r.dup.a||r.dup.b?` · 같은 품번 여러 줄 합침(${md.a} ${r.dup.a}, ${md.b} ${r.dup.b})`:'')}
function cmpRows(r,all){const md=MODES[r.mode],L=r.rows.filter(x=>all||x.tag);return md.all?[['품번','품명','판정','바뀐 내용'],...L.map(x=>[x.key,x.name,x.tag||'같음',x.chg])]:[['품번','품명',md.a,md.b,'차이','판정'],...L.map(x=>[x.key,x.name,x.a,x.b,x.d,x.tag||'같음'])]}
const BAD=/미입고|미달|누락|부족|감소|실사 적음|빠진|없음/,GOOD=/증가|새로|새 품목/;
function cmpShow(){const r=P.res;if(!r)return;const md=MODES[r.mode],all=$('call').checked,L=r.rows.filter(x=>all||x.tag),lim=L.slice(0,1500);
 $('csum').innerHTML=`<b>${esc(md.n)}</b>${esc(cmpSummary(r))}`;
 const tg=t=>t?`<span class="tg${BAD.test(t)?' bad':GOOD.test(t)?' good':''}">${esc(t)}</span>`:'<span class="tg">같음</span>';
 $('cres').innerHTML=!L.length?'<p class="hint" style="padding:12px">다른 곳이 없습니다. 두 파일이 같습니다.</p>':md.all?`<table><tr><th>품번</th><th>품명</th><th>판정</th><th>바뀐 내용</th></tr>${lim.map(x=>`<tr><td>${esc(x.key)}</td><td>${esc(x.name)}</td><td>${tg(x.tag)}</td><td>${esc(x.chg)}</td></tr>`).join('')}</table>`
  :`<table><tr><th>품번</th><th>품명</th><th>${esc(md.a)}</th><th>${esc(md.b)}</th><th>차이</th><th>판정</th></tr>${lim.map(x=>`<tr><td>${esc(x.key)}${x.dup?' <small title="같은 품번 여러 줄을 더함">＋</small>':''}</td><td>${esc(x.name)}</td><td class="n">${nf(x.a)}</td><td class="n">${nf(x.b)}</td><td class="n">${x.d>0?'+':''}${nf(x.d)}</td><td>${tg(x.tag)}</td></tr>`).join('')}</table>`+(L.length>1500?`<p class="hint" style="padding:8px">화면에는 1,500줄까지만 보입니다. 전체는 '결과 엑셀로 받기'로 받으세요.</p>`:'')}

// ── 사진대지 ──
function sheetUI(d){const z=$('szone'),fi=$('sfile');z.onclick=e=>{if(e.target!==fi)fi.click()};fi.onchange=()=>{sheetAdd([...fi.files]);fi.value=''};dropOn(z,sheetAdd);
 $('sdate').value=ymd(new Date());
 let tm;d.querySelector('section[data-s=sheet] .cbox').addEventListener('input',e=>{if(e.target.dataset.cap!=null)P.sh[+e.target.dataset.cap].cap=e.target.value;clearTimeout(tm);tm=setTimeout(sheetPrev,350)});
 $('skind').onchange=()=>{$('seffl').hidden=$('skind').value!=='ba';sheetPrev()};$('ssign').onchange=sheetPrev;
 $('slist').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const i=+b.dataset.i;if(b.dataset.a==='x')P.sh.splice(i,1);else{const j=i+(+b.dataset.a);if(j<0||j>=P.sh.length)return;[P.sh[i],P.sh[j]]=[P.sh[j],P.sh[i]]}sheetList();sheetPrev()});
 d.querySelector('section[data-s=sheet]').addEventListener('click',async e=>{const b=e.target.closest('[data-s2]');if(!b)return;if(!P.sh.length)return toast('먼저 사진을 넣어 주세요');const a=b.dataset.s2,tx=b.textContent;b.disabled=true;b.textContent='만드는 중…';
  try{const cs=await sheetRender(),nm=`사진대지_${($('stitle').value||SHEETS[$('skind').value].n).replace(/[\\/:*?"<>|]/g,'_')}_${stamp()}`;
   if(a==='pdf'){const pages=[];for(const c of cs)pages.push({jpeg:await u8(await toBlob(c,'image/jpeg',.9)),w:c.width,h:c.height});dl(pdfFromJpegs(pages),nm+'.pdf')}
   if(a==='jpg'){if(cs.length===1)dl(await toBlob(cs[0],'image/jpeg',.92),nm+'.jpg');else dl(zipStore(await Promise.all(cs.map(async(c,i)=>({name:`${nm}_${i+1}.jpg`,data:await u8(await toBlob(c,'image/jpeg',.92))})))),nm+'.zip')}
   if(a==='copy'){await copyImg(await toBlob(cs[0],'image/png'));if(cs.length>1)toast(`첫 쪽만 복사했습니다(전체 ${cs.length}쪽). 나머지는 '그림으로 받기'로`)}
   if(a==='print')printImgs(cs.map(c=>c.toDataURL('image/jpeg',.92)));
   if(a==='share'){const pages=[];for(const c of cs)pages.push({jpeg:await u8(await toBlob(c,'image/jpeg',.88)),w:c.width,h:c.height});close();M().share?.(($('stitle').value||'사진대지')+($('splace').value?' · '+$('splace').value:''),[new File([pdfFromJpegs(pages)],nm+'.pdf',{type:'application/pdf'})])}}
  catch(x){toast(x.message||String(x),1)}finally{b.disabled=false;b.textContent=tx}})}
async function sheetAdd(fs){for(const f of fs){if(!f||!/^image\//.test(f.type))continue;if(P.sh.length>=48){toast('48장까지');break}P.sh.push({f,u:URL.createObjectURL(f),cap:''})}
 if($('swho')&&!$('swho').value)$('swho').value=M().me?.()?.name||'';sheetList();sheetPrev()}
function sheetList(){const ba=$('skind').value==='ba';$('slist').innerHTML=P.sh.map((p,i)=>`<figure><img src="${p.u}" alt=""><figcaption>${ba&&i<2?(i?'개선 후':'개선 전'):i+1+'번'}</figcaption><input type="text" data-cap="${i}" maxlength="120" placeholder="${ba&&i<2?(i?'개선 내용':'문제점'):'설명'}" value="${esc(p.cap)}"><div class="mv"><button type="button" data-i="${i}" data-a="-1">앞으로</button><button type="button" data-i="${i}" data-a="1">뒤로</button></div><button type="button" class="xx" data-i="${i}" data-a="x" aria-label="빼기">×</button></figure>`).join('')}
function sheetOpt(){return{kind:$('skind').value,title:$('stitle').value.trim(),date:$('sdate').value,who:$('swho').value.trim(),place:$('splace').value.trim(),effect:$('skind').value==='ba'?$('seff').value.trim():'',sign:$('ssign').checked}}
async function sheetRender(){const pages=sheetLayout(sheetOpt(),P.sh),imgs=[];for(const p of P.sh)imgs.push(p.im||(p.im=await loadImg(p.f)));return pages.map(it=>{const c=doc.createElement('canvas');drawPage(c,it,imgs);return c})}
let spv=0;async function sheetPrev(){const box=$('sprev');if(!box||!$('padd')?.open)return;sheetList();const n=++spv;try{const cs=await sheetRender();if(n!==spv)return;box.innerHTML=cs.map(c=>`<img src="${c.toDataURL('image/jpeg',.8)}" alt="미리보기">`).join('')+(P.sh.length?'':'<p class="hint">사진을 넣으면 여기 미리보기가 나옵니다.</p>')}catch(e){box.textContent=e.message}}

W.MSOL_PAD={init,sync,open,memoSaved,calc,vatOf,compare,tableOf,readTable,readXlsx,parseCSV,xlsxBlob,zipStore,unzip,pdfFromJpegs,jpegSize,sheetLayout,MODES,SHEETS,guessKey,guessVal,crc32};
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',init);else init();
})();
