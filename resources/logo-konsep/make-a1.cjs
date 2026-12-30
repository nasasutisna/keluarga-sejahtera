const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const wrap=b=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22806f"/><stop offset="1" stop-color="#0a2a28"/></linearGradient></defs><rect width="512" height="512" rx="116" fill="url(#bg)"/>${b}</svg>`;
const s=(d,c,w,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C='#fbf7ec',G='#dda63f';
const K='M126 260V412M224 260L134 340M160 318L230 412',S='M382 278C366 260 344 256 328 258C300 260 282 274 282 296C282 320 304 328 332 336C366 346 386 356 386 378C386 400 366 414 334 414C310 414 290 406 278 392';
const ks=(t='')=>`<g ${t}>`+s(K,C,42)+s(S,C,42)+'</g>';
// ayah, ibu, anak (titik pusat 0,0)
const fam=(c,edge)=>`<g fill="${c}"><circle cx="-23" cy="-23" r="14"/><path d="M-46 32V14Q-46 -5 -23 -5Q0 -5 0 14V32Z"/><circle cx="23" cy="-23" r="14"/><path d="M0 32L12 2Q23 -10 34 2L46 32Z"/><g stroke="${edge}" stroke-width="6"><circle cx="0" cy="0" r="13"/><path d="M-18 38V31Q-18 15 0 15Q18 15 18 31V38Z"/></g></g>`;
const roof=s('M70 206L256 62L442 206',G,34);
const low=ks('transform="translate(256 368) scale(.86) translate(-256 -337)"');
const o={
 // A1-1: keluarga di dalam koin emas
 'a1-1': roof+`<circle cx="256" cy="192" r="70" fill="${G}"/><circle cx="256" cy="192" r="60" fill="none" stroke="#154b44" stroke-width="4"/><g transform="translate(256 187)">${fam('#154b44',G)}</g>`+low,
 // A1-2: keluarga tanpa koin
 'a1-2': roof+`<g transform="translate(256 185) scale(1.5)">${fam(G,'#1b5d52')}</g>`+low
};
(async()=>{
 for(const k in o)fs.writeFileSync(path.join(__dirname,`konsep-${k}.svg`),wrap(o[k]));
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1140,height:500}});
 const cell=k=>`<div><img width=320 src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"><h2>${k.toUpperCase()}</h2>${[64,32].map(n=>`<img width=${n} src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"> `).join('')}</div>`;
 await p.setContent(`<body style="margin:0;padding:24px;display:flex;gap:42px;background:#f6f3ec;font-family:sans-serif;text-align:center;color:#14524a">${Object.keys(o).map(cell).join('')}</body>`);
 await p.screenshot({path:path.join(__dirname,'perbandingan-a1.png')});await b.close();
})();
