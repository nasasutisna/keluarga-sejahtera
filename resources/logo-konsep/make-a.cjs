const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const wrap=b=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22806f"/><stop offset="1" stop-color="#0a2a28"/></linearGradient></defs><rect width="512" height="512" rx="116" fill="url(#bg)"/>${b}</svg>`;
const s=(d,c,w,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C='#fbf7ec',G='#dda63f';
const K='M126 260V412M224 260L134 340M160 318L230 412',S='M382 278C366 260 344 256 328 258C300 260 282 274 282 296C282 320 304 328 332 336C366 346 386 356 386 378C386 400 366 414 334 414C310 414 290 406 278 392';
const ks=(t='')=>`<g ${t}>`+s(K,C,42)+s(S,C,42)+'</g>';
const o={
 // A1: koin rupiah di bawah atap
 a1: s('M76 222L256 92L436 222',G,34)+`<circle cx="256" cy="200" r="48" fill="${G}"/><circle cx="256" cy="200" r="35" fill="none" stroke="#154b44" stroke-width="5"/><text x="256" y="213" font-family="Arial,sans-serif" font-size="36" font-weight="700" text-anchor="middle" fill="#154b44">Rp</text>`+ks('transform="translate(0 18)"'),
 // A2: diagram batang naik di bawah atap
 a2: s('M84 196L256 72L428 196',G,34)+s('M208 222V204M256 222V180M304 222V156',G,30)+ks('transform="translate(0 20)"'),
 // A3: atap sekaligus grafik naik berpanah
 a3: s('M80 224L212 122L282 176L420 80',G,36)+s('M352 76H424V148',G,36)+ks()
};
(async()=>{
 for(const k in o)fs.writeFileSync(path.join(__dirname,`konsep-${k}.svg`),wrap(o[k]));
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1140,height:500}});
 const cell=k=>`<div><img width=320 src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"><h2>${k.toUpperCase()}</h2>${[64,32].map(n=>`<img width=${n} src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"> `).join('')}</div>`;
 await p.setContent(`<body style="margin:0;padding:24px;display:flex;gap:42px;background:#f6f3ec;font-family:sans-serif;text-align:center;color:#14524a">${Object.keys(o).map(cell).join('')}</body>`);
 await p.screenshot({path:path.join(__dirname,'perbandingan-a.png')});await b.close();
})();
