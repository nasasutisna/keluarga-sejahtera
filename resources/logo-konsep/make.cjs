const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
const wrap=b=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22806f"/><stop offset="1" stop-color="#0a2a28"/></linearGradient></defs><rect width="512" height="512" rx="116" fill="url(#bg)"/>${b}</svg>`;
const s=(d,c,w,x='')=>`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const C='#fbf7ec',G='#dda63f';
const o={
 // A: atap rumah menaungi huruf K dan S
 a: s('M84 202L256 84L428 202',G,38)+s('M126 260V412M224 260L134 340M160 318L230 412',C,42)+s('M382 278C366 260 344 256 328 258C300 260 282 274 282 296C282 320 304 328 332 336C366 346 386 356 386 378C386 400 366 414 334 414C310 414 290 406 278 392',C,42),
 // B: K dan S bertaut
 b: s('M148 112V400M304 112L152 270M214 208L258 270',C,54)+s('M400 224C384 200 356 192 330 196C296 200 274 220 274 250C274 282 302 292 334 302C374 314 398 328 398 356C398 386 370 404 332 404C302 404 276 394 260 374','#154b44',84)+s('M400 224C384 200 356 192 330 196C296 200 274 220 274 250C274 282 302 292 334 302C374 314 398 328 398 356C398 386 370 404 332 404C302 404 276 394 260 374',G,50),
 // C: KS di dalam bentuk rumah
 c: `<path d="M256 76L440 228V392Q440 436 396 436H116Q72 436 72 392V228Z" fill="${C}" stroke="${C}" stroke-width="24" stroke-linejoin="round"/>`+s('M142 230V380M234 230L150 308M178 284L238 380','#1c6b5e',40)+s('M374 248C360 232 340 228 326 230C300 232 284 244 284 266C284 288 304 296 328 303C360 312 378 322 378 344C378 368 358 382 328 382C306 382 288 374 276 362',G,40)
};
(async()=>{
 for(const k in o)fs.writeFileSync(path.join(__dirname,`konsep-${k}.svg`),wrap(o[k]));
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1140,height:500}});
 const cell=k=>`<div><img width=320 src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"><h2>${k.toUpperCase()}</h2>${[64,32].map(n=>`<img width=${n} src="data:image/svg+xml;base64,${Buffer.from(wrap(o[k])).toString('base64')}"> `).join('')}</div>`;
 await p.setContent(`<body style="margin:0;padding:24px;display:flex;gap:42px;background:#f6f3ec;font-family:sans-serif;text-align:center;color:#14524a">${Object.keys(o).map(cell).join('')}</body>`);
 await p.screenshot({path:path.join(__dirname,'perbandingan.png')});await b.close();
})();
