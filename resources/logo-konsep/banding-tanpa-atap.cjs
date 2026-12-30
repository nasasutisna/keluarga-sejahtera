const fs=require('fs'),{chromium}=require('playwright');
const d='resources/logo-konsep/';
const u=f=>'data:image/svg+xml;base64,'+fs.readFileSync(d+f).toString('base64');
const cell=(f,t)=>`<div><img width="320" src="${u(f)}"><h2>${t}</h2><img width="64" src="${u(f)}"> <img width="32" src="${u(f)}"></div>`;
(async()=>{const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:730,height:500}});
await p.setContent(`<body style="margin:0;padding:24px;display:flex;gap:42px;background:#f6f3ec;font-family:sans-serif;text-align:center;color:#14524a">${cell('konsep-tanpa-atap-hijau.svg','Latar hijau')}${cell('konsep-tanpa-atap-putih.svg','Latar putih')}</body>`);
await p.screenshot({path:d+'perbandingan-tanpa-atap.png'});await b.close();})();
