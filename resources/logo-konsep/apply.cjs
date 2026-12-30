const fs=require('fs'),{chromium}=require('playwright');
const src=fs.readFileSync('resources/logo-konsep/konsep-tanpa-atap-putih.svg','utf8')
  .replace('height="512">','height="512" role="img" aria-label="Keluarga Sejahtera">');
fs.writeFileSync('src/assets/brand/logo.svg',src+'\n');
const url=s=>'data:image/svg+xml;base64,'+Buffer.from(s).toString('base64');
// kotak penuh (tanpa sudut bulat)
const square=src.replace(' rx="116"','');
(async()=>{
 const b=await chromium.launch({channel:'chrome'}),p=await b.newPage();
 const shot=async(file,n,html)=>{await p.setViewportSize({width:n,height:n});await p.setContent(`<body style="margin:0">${html}</body>`,{waitUntil:'load'});await p.screenshot({path:file,omitBackground:true});};
 const full=(n,k)=>`<div style="width:${n}px;height:${n}px;background:#fff;display:flex;align-items:center;justify-content:center">${img(square,n*k)}</div>`;
 const img=(s,n)=>`<img style="display:block" width="${n}" height="${n}" src="${url(s)}">`;
 for(const [f,n,s] of [['favicon',64,img(src,64)],['icon-192',192,img(src,192)],['icon-512',512,img(src,512)],['apple-touch-icon',180,full(180,.95)],['icon-maskable-512',512,full(512,.89)]])
  await shot(`src/assets/icon/${f}.png`,n,s);
 await shot('resources/icon.png',1024,full(1024,1));
 // splash: hanya kotak logo yang diganti, tulisan nama tetap
 const old='data:image/png;base64,'+fs.readFileSync('resources/logo-lama/splash.png').toString('base64');
 await shot('resources/splash.png',2732,`<img style="display:block" src="${old}"><div style="position:absolute;left:1018px;top:868px;width:696px;height:696px;background:#f6f3ec"></div><img style="position:absolute;left:1026px;top:876px" width="680" height="680" src="${url(src)}">`);
 await b.close();
})();
