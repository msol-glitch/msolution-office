// 현황판 보안 규칙(CSP) 점검: 같은 주소에서 불러오는 파일(스크립트·그림·fetch)이 규칙에 막히지 않는지 봄.
// jsdom 시험은 CSP를 무시하므로, 올리기 전에 이것도 돌릴 것.  node tools/csp-check.js index.html
const fs=require('fs');const f=process.argv[2]||'index.html',s=fs.readFileSync(f,'utf8');
const m=/http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(s);if(!m){console.log('CSP 없음');process.exit(0)}
const P={};m[1].split(';').map(x=>x.trim()).filter(Boolean).forEach(d=>{const[k,...v]=d.split(/\s+/);P[k]=v});
const has=(dir,src)=>(P[dir]||P['default-src']||[]).includes(src);let bad=0;
const chk=(what,dir,list)=>{if(list.length&&!has(dir,"'self'")){bad++;console.log(`막힘: ${dir}에 'self' 없음 → ${what}: ${[...new Set(list)].join(', ')}`)}};
const local=u=>u&&!/^(https?:|data:|blob:|\$\{|#|javascript:)/.test(u);
chk('스크립트 파일','script-src',[...s.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(x=>x[1]).filter(local));
chk('그림','img-src',[...s.matchAll(/url\(([^)"']+)\)/g)].map(x=>x[1]).filter(local));
chk('fetch','connect-src',[...s.matchAll(/fetch\('([^']+)'/g)].map(x=>x[1]).filter(local));
console.log(bad?`문제 ${bad}건`:'통과: 같은 주소 파일이 모두 허용됨');process.exit(bad?1:0);
