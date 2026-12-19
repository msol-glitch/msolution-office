/* 날씨 연출 (현황판 홈) — 당진 실제 날씨(Open-Meteo)에 맞춰 화면에 가볍게 보여 줌.
   비: 구름이 모여 커지다가 비가 내림 / 눈: 눈송이 + 가끔 구석에서 눈사람 만들기(굴리기→쌓기→얼굴)
   영하 7도 아래: 블록 위쪽에 고드름, 가끔 큰 고드름이 위에서 떨어져 화면 맨 아래에 박힘 → 마우스로 위로 끌어 빼야 빠짐(최대 3개)
   강한 비(시간당 15mm 이상, 기상청 '강한 비' 기준 · 또는 강한 비/소나기 코드): 화면 맨 아래에 물이 낮게 차서 출렁임(최대 화면 높이 6%, 반투명, 클릭 통과)
   센 바람: 가끔 블록이 1~2초 흔들리고 제자리로
   원칙: 그림은 화면 위 투명 캔버스 한 장(클릭·입력 그대로 통과), 블록은 모양만 잠깐 흔들고 자리·글·커서는 안 건드림(쓰는 중인 블록은 안 흔듦).
   홈 화면이 보일 때만 돌고, 다른 창·탭이면 멈춤. 머리줄 '날씨 연출' 단추로 끔(이 PC에 기억). 움직임 줄이기 설정이면 꺼진 채 시작.
   미리 보기: 머리줄 '날씨 연출' 단추 메뉴, 또는 주소 끝에 ?fx=rain / flood / snow / snowman / cold / wind / all */
(()=>{'use strict';
const W=window,doc=document,$=i=>doc.getElementById(i);
const KEY='msol-fx',RM=W.matchMedia&&W.matchMedia('(prefers-reduced-motion: reduce)').matches;
let on=localStorage.getItem(KEY)?localStorage.getItem(KEY)==='on':!RM;
let S={rain:0,snow:0,cold:0,wind:0,flood:0,code:null,t:null,ws:0,pr:0},demo=(new URLSearchParams(location.search).get('fx')||'').toLowerCase();
let cv,cx,dpr=1,w=0,h=0,raf=0,last=0,parts=[],clouds=[],cloudT=0,man=null,manNext=0,fall=null,fallNext=0,gustNext=0,ice=[],iceAt=0,shards=[],lvl=0,stuck=[];
const R=(a,b)=>a+Math.random()*(b-a),now=()=>performance.now();
const RAIN=new Set([51,53,55,56,57,61,63,65,66,67,80,81,82,95,96,99]),SNOW=new Set([71,73,75,77,85,86]);
function apply(){const d=demo,all=d==='all';S.rain=all||d==='rain'?2:(RAIN.has(S.code)?(S.code===65||S.code===82||S.code>=95?2:1):0);
 S.snow=all||d==='snow'||d==='snowman'?2:(SNOW.has(S.code)?(S.code===75||S.code===86?2:1):0);if(S.rain&&S.snow&&!all)S.rain=0;
 S.flood=all||d==='flood'?1:(S.rain&&(S.pr>=15||S.code===65||S.code===82)?Math.min(1,.5+S.pr/60):0);if(d==='flood')S.rain=2;
 S.cold=all||d==='cold'||(S.t!=null&&S.t<=-7)?1:0;S.wind=all||d==='wind'||S.ws>=8?1:0;
 cloudT=S.rain?now():0;manNext=now()+(d==='snowman'?800:d?4000:R(60e3,180e3));fallNext=now()+(d?2500:R(40e3,120e3));gustNext=now()+(d?2500:R(30e3,90e3));seed();btn();tick0()}
function active(){return on&&!doc.hidden&&(!location.hash||location.hash==='#home')&&(S.rain||S.snow||S.cold||S.wind||stuck.length)}
function size(){if(!cv)return;dpr=Math.min(1.5,W.devicePixelRatio||1);w=innerWidth;h=innerHeight;cv.width=w*dpr;cv.height=h*dpr;cx.setTransform(dpr,0,0,dpr,0,0);iceAt=0}
function mk(){if(cv)return;cv=doc.createElement('canvas');cv.id='wxfx';cv.setAttribute('aria-hidden','true');cv.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:40';doc.body.appendChild(cv);cx=cv.getContext('2d');size();addEventListener('resize',size)}
function seed(){parts=[];const n=Math.round((w||1200)*(h||800)/(S.rain?13000:16000));
 if(S.rain)for(let i=0;i<Math.min(170,n*S.rain);i++)parts.push({k:'r',x:R(0,w),y:R(-h,h),v:R(9,15),l:R(10,20)});
 if(S.snow)for(let i=0;i<Math.min(130,n*S.snow*.7);i++)parts.push({k:'s',x:R(0,w),y:R(-h,h),v:R(.5,1.4),r:R(1.2,3.2),p:R(0,6.28)});
 clouds=S.rain?Array.from({length:7},(_,i)=>({x:i%2?w+R(60,260):-R(60,260),tx:(i+.5)*w/7+R(-40,40),y:R(10,60),r:R(50,90)})):[]}

// ── 고드름: 홈 블록 윗변 자리에서 계산(블록을 건드리지 않음) ──
function icicles(){const L=[];doc.querySelectorAll('#v-home .grid>.w:not([hidden])').forEach(el=>{const b=el.getBoundingClientRect();if(b.width<60||b.bottom<0||b.top>h)return;
  const n=Math.max(2,Math.round(b.width/70));for(let i=0;i<n;i++)if(Math.random()<.65)L.push({x:b.left+16+Math.random()*(b.width-32),y:b.top+1,l:R(6,22),wd:R(3,6),dr:R(0,1)})});
 const tb=doc.querySelector('.top')?.getBoundingClientRect();if(tb)for(let x=20;x<tb.right;x+=R(40,90))L.push({x,y:tb.bottom,l:R(8,26),wd:R(3,7),dr:R(0,1)});return L}
function drawIce(t){if(!iceAt||t-iceAt>2500){ice=icicles();iceAt=t}for(const c of ice){const g=cx.createLinearGradient(c.x,c.y,c.x,c.y+c.l);g.addColorStop(0,'rgba(235,245,255,.95)');g.addColorStop(1,'rgba(200,225,245,.35)');
  cx.fillStyle=g;cx.beginPath();cx.moveTo(c.x-c.wd/2,c.y);cx.lineTo(c.x+c.wd/2,c.y);cx.lineTo(c.x+.4,c.y+c.l);cx.closePath();cx.fill();
  const dy=((t/1000+c.dr*7)%7)/7;if(dy<.5){cx.fillStyle='rgba(220,235,250,.8)';cx.beginPath();cx.arc(c.x,c.y+c.l+dy*60,1.4,0,6.28);cx.fill()}}}
function drawFall(t){if(!fall){if(t<fallNext)return;fall={x:R(w*.15,w*.85),y:-80,v:0,l:R(60,95),wd:R(10,15)};return}
 fall.v+=.45;fall.y+=fall.v;const f=fall,g=cx.createLinearGradient(f.x,f.y,f.x,f.y+f.l);g.addColorStop(0,'rgba(240,248,255,.95)');g.addColorStop(1,'rgba(190,220,245,.6)');
 cx.fillStyle=g;cx.beginPath();cx.moveTo(f.x-f.wd/2,f.y);cx.lineTo(f.x+f.wd/2,f.y);cx.lineTo(f.x,f.y+f.l);cx.closePath();cx.fill();
 if(f.y+f.l>=h-6){for(let i=0;i<10;i++)shards.push({x:f.x,y:h-8,vx:R(-3.5,3.5),vy:R(-6,-2),a:1});if(stuck.length<3)stick(f.x,f.l,f.wd);fall=null;fallNext=t+(demo?6000:R(150e3,300e3))}}
function drawShards(){shards=shards.filter(s=>s.a>0);for(const s of shards){s.vy+=.35;s.x+=s.vx;s.y=Math.min(h-3,s.y+s.vy);s.a-=.02;cx.fillStyle=`rgba(225,240,255,${s.a.toFixed(2)})`;cx.fillRect(s.x,s.y,3,3)}}

// ── 박힌 고드름: 화면 맨 아래에 꽂힘. 마우스(손가락)로 잡아 위로 60px 넘게 끌면 쑥 빠짐, 덜 끌면 제자리 ──
function stick(x,l,wd){const el=doc.createElement('div'),H=Math.round(l*.75),Wd=Math.round(wd+10);el.className='fxice';el.title='끌어서 빼기';
 el.style.cssText=`position:fixed;left:${Math.round(x-Wd/2)}px;bottom:-${Math.round(l*.25)}px;width:${Wd}px;height:${H}px;z-index:41;cursor:grab;touch-action:none;transform:rotate(${R(-8,8).toFixed(1)}deg);transform-origin:50% 100%`;
 el.innerHTML=`<svg viewBox="0 0 ${Wd} ${H}" width="${Wd}" height="${H}" aria-hidden="true"><defs><linearGradient id="gi${stuck.length}${Date.now()%1e4}" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#eef7ff"/><stop offset="1" stop-color="#b9d9f2"/></linearGradient></defs><path d="M${Wd/2-wd/2} ${H} L${Wd/2+wd/2} ${H} L${Wd/2+.6} 0 Z" fill="url(#gi${stuck.length}${Date.now()%1e4})" stroke="rgba(120,160,200,.6)" stroke-width=".8"/><path d="M${Wd/2-wd/4} ${H-4} L${Wd/2} 6" stroke="rgba(255,255,255,.8)" stroke-width="1.2"/></svg>`;
 doc.body.appendChild(el);stuck.push(el);let y0=null,dy=0,rot=el.style.transform;
 el.addEventListener('pointerdown',e=>{y0=e.clientY;dy=0;el.setPointerCapture?.(e.pointerId);el.style.cursor='grabbing';el.style.transition='none';e.preventDefault()});
 el.addEventListener('pointermove',e=>{if(y0==null)return;dy=Math.max(0,y0-e.clientY);const k=Math.min(dy,60);el.style.transform=`${rot} translateY(${-k}px) translateX(${Math.sin(dy/3)*1.5}px)`});
 const up=()=>{if(y0==null)return;y0=null;el.style.cursor='grab';
  if(dy>=60){const b=el.getBoundingClientRect();for(let i=0;i<12;i++)shards.push({x:b.left+b.width/2,y:h-4,vx:R(-3,3),vy:R(-7,-3),a:1});
   el.animate?.([{transform:`${rot} translateY(-60px)`,opacity:1},{transform:`translateY(-${Math.round(h*.35)}px) rotate(${R(-200,200)}deg)`,opacity:0}],{duration:700,easing:'cubic-bezier(.2,.7,.4,1)'});
   setTimeout(()=>el.remove(),680);stuck=stuck.filter(x=>x!==el);tick0()}
  else{el.style.transition='transform .25s';el.style.transform=rot}};
 el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up)}
// ── 강한 비에 물 차오름: 천천히 올라와 두 겹 물결로 출렁임 (캔버스라 클릭 통과) ──
function drawWater(t){const target=S.flood?h*.06*S.flood:0;lvl+=(target-lvl)*.004;if(lvl<.5)return;const y=h-lvl,s=t/1000;
 for(const [a,sp,al,c] of [[5,1.1,.32,'90,140,190'],[3.5,1.7,.42,'120,170,215']]){cx.fillStyle=`rgba(${c},${al})`;cx.beginPath();cx.moveTo(0,h);
  for(let x=0;x<=w+20;x+=20)cx.lineTo(x,y+Math.sin(x/90+s*sp)*a+Math.sin(x/37-s*sp*1.3)*a*.4);cx.lineTo(w,h);cx.closePath();cx.fill()}
 cx.strokeStyle='rgba(235,245,255,.55)';cx.lineWidth=1.2;cx.beginPath();for(let x=0;x<=w+20;x+=20){const yy=y+Math.sin(x/37-s*1.7*1.3)*1.4+Math.sin(x/90+s*1.7)*3.5;x?cx.lineTo(x,yy):cx.moveTo(x,yy)}cx.stroke()}

// ── 비 만드는 과정: 구름이 양옆에서 모여 커지고 어두워진 뒤 빗줄기 ──
function drawClouds(t){const k=Math.min(1,(t-cloudT)/6000),dk=S.rain===2?.55:.4;
 for(const c of clouds){const x=c.x+(c.tx-c.x)*ease(k),r=c.r*(.6+.4*k);cx.fillStyle=`rgba(${Math.round(200-90*k)},${Math.round(205-90*k)},${Math.round(212-85*k)},${(.25+dk*k).toFixed(2)})`;
  cx.beginPath();cx.ellipse(x,c.y,r*1.5,r*.55,0,0,6.28);cx.ellipse(x-r*.6,c.y+8,r,r*.45,0,0,6.28);cx.ellipse(x+r*.7,c.y+10,r*.9,r*.4,0,0,6.28);cx.fill()}return k}
const ease=k=>1-Math.pow(1-k,3);

// ── 눈사람 만들기: 큰 덩이 굴러옴 → 작은 덩이 굴러와 올라감 → 머리 → 눈·코·팔 → 잠시 뒤 사라짐 ──
function drawMan(t){if(!man){if(t<manNext)return;man={t0:t,x:w-110};return}
 const s=(t-man.t0)/1000,X=man.x,G=h-14,ball=(x,y,r)=>{cx.fillStyle='#fbfcff';cx.strokeStyle='rgba(150,165,185,.7)';cx.lineWidth=1.2;cx.beginPath();cx.arc(x,y,r,0,6.28);cx.fill();cx.stroke()};
 const a=s<14?1:Math.max(0,1-(s-14)/2);cx.globalAlpha=a;
 const r1=Math.min(30,8+s*7),x1=s<3?w+40-(w+40-X)*ease(s/3):X;ball(x1,G-r1,r1);
 if(s>3.2){const k=Math.min(1,(s-3.2)/2.2),r2=Math.min(21,6+(s-3.2)*7),x2=k<.7?w+30-(w+30-X)*ease(k/.7):X,y2=k<.7?G-r2:G-2*r1+4-r2*ease((k-.7)/.3)+(G-r2-(G-2*r1+4-r2))*(1-ease((k-.7)/.3));ball(x2,y2,r2)}
 if(s>6){const k=Math.min(1,(s-6)/1.2),y3=G-2*30-2*21+8-14;ball(X,y3-(1-k)*40,14*k||.1)}
 if(s>7.6){const y3=G-2*30-2*21+8-14;cx.fillStyle='#2b2a27';cx.beginPath();cx.arc(X-5,y3-3,1.8,0,6.28);cx.arc(X+5,y3-3,1.8,0,6.28);cx.fill();
  cx.fillStyle='#e07a1f';cx.beginPath();cx.moveTo(X,y3+1);cx.lineTo(X+11,y3+3);cx.lineTo(X,y3+5);cx.fill()}
 if(s>8.6){const y2=G-60-21+4;cx.strokeStyle='#6b4a2a';cx.lineWidth=2;cx.beginPath();cx.moveTo(X-19,y2);cx.lineTo(X-36,y2-12);cx.moveTo(X+19,y2);cx.lineTo(X+36,y2-14);cx.stroke()}
 if(s>9.4){const y3=G-2*30-2*21+8-14;cx.fillStyle='#b3202a';cx.fillRect(X-13,y3+9,26,5)}
 cx.globalAlpha=1;if(s>16){man=null;manNext=t+(demo?8000:R(240e3,480e3))}}

// ── 센 바람: 블록이 잠깐 흔들리고 기울었다가 제자리 (쓰는 중인 블록·크게 보기 블록은 제외) ──
function gust(t){if(t<gustNext)return;gustNext=t+(demo?7000:R(120e3,240e3));if(RM)return;const fo=doc.activeElement;
 doc.querySelectorAll('#v-home .grid>.w:not([hidden]):not(.big), #strip .ph').forEach((el,i)=>{if(fo&&fo!==doc.body&&el.contains(fo))return;
  const a=R(1.2,3)*(Math.random()<.5?-1:1),x=R(6,16);el.animate?.([{transform:'none'},{transform:`translateX(${x}px) rotate(${a}deg)`,offset:.3},{transform:`translateX(${-x*.4}px) rotate(${-a*.5}deg)`,offset:.65},{transform:'none'}],{duration:R(1200,1900),delay:i*35,easing:'ease-in-out'})});
 for(let i=0;i<18;i++)shards.push({x:-10,y:R(h*.1,h*.8),vx:R(14,24),vy:R(-1,1),a:.9})}

function tick(t){raf=0;if(!active()){if(cx)cx.clearRect(0,0,w,h);return}
 if(t-last<30){raf=requestAnimationFrame(tick);return}last=t;cx.clearRect(0,0,w,h);
 let rainOn=1;if(S.rain){const k=drawClouds(t);rainOn=k>=1;if(t-cloudT>15*60e3)cloudT=t}// 15분마다 구름이 다시 모이는 과정
 const wx=S.wind?2.2:.4;
 for(const p of parts){if(p.k==='r'){if(!rainOn)continue;p.y+=p.v;p.x+=wx*.6;if(p.y>h-lvl){if(lvl>2&&Math.random()<.15)shards.push({x:p.x,y:h-lvl,vx:R(-1,1),vy:R(-2.5,-1),a:.6});p.y=R(-40,0);p.x=R(-20,w)}cx.strokeStyle='rgba(175,195,220,.55)';cx.lineWidth=1;cx.beginPath();cx.moveTo(p.x,p.y);cx.lineTo(p.x+wx*.8,p.y+p.l);cx.stroke()}
  else{p.y+=p.v;p.p+=.02;p.x+=Math.sin(p.p)*.5+wx*.35;if(p.y>h){p.y=R(-20,0);p.x=R(0,w)}if(p.x>w+5)p.x=-5;cx.fillStyle='rgba(255,255,255,.85)';cx.beginPath();cx.arc(p.x,p.y,p.r,0,6.28);cx.fill()}}
 if(S.flood||lvl>.5)drawWater(t);
 if(S.cold){drawIce(t);drawFall(t)}
 if(S.snow)drawMan(t);
 if(S.wind)gust(t);
 drawShards();
 raf=requestAnimationFrame(tick)}
function tick0(){if(!raf&&active()){mk();if(!parts.length&&(S.rain||S.snow))seed();raf=requestAnimationFrame(tick)}else if(!active()&&cx)cx.clearRect(0,0,w,h)}
const PV=[['real','실제 날씨대로'],['rain','비 (구름이 모여 비)'],['flood','많은 비 (물 차오름)'],['snow','눈'],['snowman','눈사람 만들기'],['cold','영하 7도 고드름 (박히면 끌어 빼기)'],['wind','센 바람'],['all','전부 같이']];
function menu(){let m=$('fxm');if(m){m.remove();return}const b=$('fxs');if(!b)return;m=doc.createElement('div');m.id='fxm';m.setAttribute('role','menu');
 const r=b.getBoundingClientRect();m.style.cssText=`position:fixed;top:${Math.round(r.bottom+6)}px;left:${Math.round(Math.min(r.left,innerWidth-230))}px;z-index:60;width:220px;padding:8px;border-radius:12px;background:light-dark(#fbfaf6,#24231f);color:light-dark(#2b2a27,#ecebe6);box-shadow:0 10px 30px rgba(0,0,0,.25);display:grid;gap:4px;font-size:13px`;
 m.innerHTML=`<button type="button" data-fx="tog" style="min-height:34px">${on?'연출 끄기':'연출 켜기'}</button><small style="color:light-dark(#7a766b,#a9a59a);padding:4px 2px 0">미리 보기 (실제 날씨와 상관없이)</small>`+PV.map(([k,t])=>`<button type="button" data-fx="${k}" style="min-height:32px;text-align:left;padding:0 10px${(demo||'real')===k?';font-weight:700':''}">${t}</button>`).join('');
 doc.body.appendChild(m);m.addEventListener('click',e=>{const k=e.target.dataset.fx;if(!k)return;if(k==='tog')toggle();else{if(!on)toggle();demo=k==='real'?'':k;apply()}m.remove()});
 setTimeout(()=>doc.addEventListener('click',function c(e){if(!m.contains(e.target)&&e.target.id!=='fxs'){m.remove();doc.removeEventListener('click',c)}}),0)}
function btn(){const b=$('fxs');if(!b)return;b.hidden=false;b.textContent=(on?'날씨 연출 켬':'날씨 연출 끔')+(demo?' · 미리 보기':'');b.setAttribute('aria-pressed',on?'true':'false');
 b.title='누르면 켜기·끄기와 미리 보기'+(on?'':' · 지금 꺼짐')+(S.rain||S.snow||S.cold||S.wind?'':' · 지금은 맑아서 보일 연출이 없습니다')}
function set(o){if(o.code==null&&o.t==null)return;S.code=o.code??S.code;S.t=o.t??S.t;S.pr=+o.pr||0;S.ws=Math.max(+o.wind||0,(+o.gust||0)*.7);mk();size();apply()}
function toggle(){on=!on;localStorage.setItem(KEY,on?'on':'off');btn();if(on)tick0();else if(cx)cx.clearRect(0,0,w,h)}
doc.addEventListener('visibilitychange',tick0);addEventListener('hashchange',tick0);
doc.addEventListener('click',e=>{if(e.target&&e.target.id==='fxs')menu()});
W.MSOL_FX={set,toggle,state:()=>({on,...S}),demo:k=>{demo=k||'';apply()}};
if(demo){mk();apply()}btn();
})();
