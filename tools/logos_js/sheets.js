// The companies' and coins' logos as sheets, for Live Markets' heatmap, tables and Crypto's map:
//
//     node tools/logos_js/sheets.js [companies.json's logo folder] [coins' logo folder]
//
// Reads .cache/companies/logos/<TICKER>.svg|png in the order of .cache/companies/companies.json (market by
// market, largest first) and .cache/crypto/logos/<id>.*, cuts each to its mark, takes a plain ground off,
// turns lettering too dark for the black page to white, and packs them, 200 to a sheet, in
// assets/logos/<market>-<n>.webp. data/logo_sheets.json says where each one is: [sheet, x, y, w, h, solid];
// solid marks a logo of one colour, drawn in white on the heatmap's tiles. Run by hand (with the machine's
// Playwright) when companies join (Bitcoin's logo is not kept by the deploy: put bitcoin.png in the coins' folder first); one that is not in a sheet yet is shown by its letters.
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../.."), OUT = path.join(ROOT, "assets", "logos");
const CO = process.argv[2] || path.join(ROOT, ".cache/companies/logos"), COINS = process.argv[3] || path.join(ROOT, ".cache/crypto/logos");
const PER = 200, WIDE = 1520, BIG = 60;

const kind = (f, d) => f.endsWith("svg") ? "image/svg+xml" : d[0] === 0xff ? "image/jpeg" : d.slice(0, 4).toString() === "RIFF" ? "image/webp" : "image/png";
const read = f => { const d = fs.readFileSync(f); return `data:${kind(f, d)};base64,` + d.toString("base64"); };

// In the browser: the logo's mark alone, as a PNG with its size.
const cut = async ([inp, bg]) => {const big=new Set(bg),o={};for(const s in inp){try{const im=new Image();im.src=inp[s];await im.decode();const nw=im.naturalWidth||200,nh=im.naturalHeight||200,f=320/Math.max(nw,nh),W=Math.max(1,Math.round(nw*f)),H=Math.max(1,Math.round(nh*f)),c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.drawImage(im,0,0,W,H);const D=g.getImageData(0,0,W,H),d=D.data;
if(!s.startsWith('coin:')){const cs=[0,W-1,(H-1)*W,H*W-1];let n=0,k=[0,0,0];cs.forEach(j=>{if(d[j*4+3]>200){n++;for(let i=0;i<3;i++)k[i]+=d[j*4+i]}});if(n>=3){k=k.map(x=>x/n);if(cs.every(j=>d[j*4+3]<=200||Math.abs(d[j*4]-k[0])+Math.abs(d[j*4+1]-k[1])+Math.abs(d[j*4+2]-k[2])<60)){const seen=new Uint8Array(W*H),st=[];for(let x=0;x<W;x++)st.push(x,0,x,H-1);for(let y=0;y<H;y++)st.push(0,y,W-1,y);while(st.length){const y=st.pop(),x=st.pop();if(x<0||y<0||x>=W||y>=H)continue;const j=y*W+x,i=j*4;if(seen[j])continue;const far=Math.abs(d[i]-k[0])+Math.abs(d[i+1]-k[1])+Math.abs(d[i+2]-k[2]);if(far>120)continue;seen[j]=1;d[i+3]=far<36?0:Math.round(d[i+3]*(far-36)/84);if(far<60)st.push(x+1,y,x-1,y,x,y+1,x,y-1)}}}}
let x0=W,y0=H,x1=-1,y1=-1,lum=0,n=0;for(let j=0;j<W*H;j++)if(d[j*4+3]>40){const x=j%W,y=(j-x)/W;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);lum+=.2126*d[j*4]+.7152*d[j*4+1]+.0722*d[j*4+2];n++}if(!n)continue;let mr=0,mg=0,mb=0,dv=0;for(let j=0;j<W*H;j++)if(d[j*4+3]>150){mr+=d[j*4]/n;mg+=d[j*4+1]/n;mb+=d[j*4+2]/n}for(let j=0;j<W*H;j++)if(d[j*4+3]>150)dv+=(Math.abs(d[j*4]-mr)+Math.abs(d[j*4+1]-mg)+Math.abs(d[j*4+2]-mb))/n;if(dv<14&&n/((x1-x0+1)*(y1-y0+1))>.93)continue;const solid=dv<70&&n/((x1-x0+1)*(y1-y0+1))<.66?1:0;if(lum/n<62&&!s.startsWith('coin:'))for(let j=0;j<W*H;j++)d[j*4]=d[j*4+1]=d[j*4+2]=255;if(!s.startsWith('coin:')&&!(lum/n<62))for(let j=0;j<W*H;j++){const a=d[j*4],b=d[j*4+1],c=d[j*4+2],mx=Math.max(a,b,c),mn=Math.min(a,b,c);if(d[j*4+3]>20&&mx-mn<26&&mx<150&&n/((x1-x0+1)*(y1-y0+1))<.8)d[j*4]=d[j*4+1]=d[j*4+2]=240}g.putImageData(D,0,0);const w=x1-x0+1,h=y1-y0+1,q=Math.min((big.has(s)?120:76)/w,(big.has(s)?72:46)/h),e=document.createElement('canvas');e.width=Math.max(1,Math.round(w*q));e.height=Math.max(1,Math.round(h*q));const G=e.getContext('2d');G.imageSmoothingQuality='high';G.drawImage(c,x0,y0,w,h,0,0,e.width,e.height);o[s]=[e.toDataURL('image/png'),e.width,e.height,+(w/h).toFixed(2),solid]}catch(x){}}return o};

// In the browser: rows of logos on one transparent sheet.
const pack = async ([items, wide]) => {
  let x = 0, y = 0, row = 0; const at = {};
  for (const [k, , w, h] of items) { if (x + w + 2 > wide) { x = 0; y += row + 2; row = 0; } at[k] = [x, y, w, h]; x += w + 2; row = Math.max(row, h); }
  const c = document.createElement("canvas"); c.width = wide; c.height = y + row; const g = c.getContext("2d");
  for (const [k, src] of items) { const im = new Image(); im.src = src; await im.decode(); g.drawImage(im, at[k][0], at[k][1]); }
  return [c.toDataURL("image/webp", .8), at];
};

(async () => {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, ".cache/companies/companies.json"), "utf8")), groups = {};
  const find = (dir, name) => ["svg", "png", "jpg", "webp"].map(e => path.join(dir, `${name}.${e}`)).find(f => fs.existsSync(f));
  for (const t of data.order) { const f = find(CO, t); if (f) (groups[data.companies[t].market || "us"] = groups[data.companies[t].market || "us"] || []).push([t, f]); }
  if (fs.existsSync(COINS)) groups.coins = fs.readdirSync(COINS).map(f => ["coin:" + f.replace(/\.\w+$/, ""), path.join(COINS, f)]);
  const b = await chromium.launch(), jobs = [], where = {};
  for (const [g, list] of Object.entries(groups)) for (let i = 0; i * PER < list.length; i++) jobs.push([`${g}-${i}`, list.slice(i * PER, (i + 1) * PER), i === 0]);
  fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
  let bytes = 0;
  await Promise.all([0, 1, 2, 3].map(async () => {
    const p = await b.newPage(); let j;
    while ((j = jobs.shift())) {
      const [name, list, first] = j, big = first ? list.slice(0, name === "coins-0" ? 200 : BIG).map(x => x[0]) : [], done = {};
      for (let i = 0; i < list.length; i += 50) Object.assign(done, await p.evaluate(cut, [Object.fromEntries(list.slice(i, i + 50).map(([k, f]) => [k, read(f)])), big]));
      const items = Object.entries(done).map(([k, [src, w, h]]) => [k, src, w, h]).sort((a, c) => c[3] - a[3]);
      if (!items.length) continue;
      const [src, at] = await p.evaluate(pack, [items, WIDE]), buf = Buffer.from(src.split(",")[1], "base64");
      fs.writeFileSync(path.join(OUT, `${name}.webp`), buf); bytes += buf.length;
      for (const k in at) where[k] = [name, ...at[k], done[k][4]];
    }
  }));
  await b.close();
  const keys = Object.keys(where).sort();
  fs.writeFileSync(path.join(ROOT, "data", "logo_sheets.json"), "{\n" + keys.map(k => `${JSON.stringify(k)}:${JSON.stringify(where[k])}`).join(",\n") + "\n}\n");
  console.log(`${keys.length} logos, ${(bytes / 1e6).toFixed(1)} MB in ${fs.readdirSync(OUT).length} sheets`);
})();
