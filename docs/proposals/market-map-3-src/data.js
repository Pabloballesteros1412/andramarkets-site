// node data.js <work folder> : the sketch's extra figures, one script (window.MMPLUS), from files already downloaded.
// Exports: CEPII BACI HS22 V202601 (2024). Borders: Natural Earth 1:50m (world-atlas). Events: USGS, NASA EONET, NASA FIRMS (From orbit).
const fs=require('fs'),W=process.argv[2]+'/',J=f=>JSON.parse(fs.readFileSync(W+f));
const topo=require(W+'x/tj/package/dist/topojson-client.js'),wa=J('dl/atlas/package/countries-50m.json'),tr=J('x/trade.json');
const NM={};fs.readFileSync(W+'x/hs.txt','utf8').trim().split('|').forEach(l=>NM[l.slice(0,4)]=l.slice(5));
const numOf={FRA:'250',USA:'840',IND:'356',CHE:'756',NOR:'578',S19:'158'};
const en=new Intl.DisplayNames(['en'],{type:'region',fallback:'none'}),iso={};for(let a=65;a<91;a++)for(let b=65;b<91;b++){const c=String.fromCharCode(a,b),n=en.of(c);if(n&&!iso[n])iso[n]=c}
Object.assign(iso,{'The Netherlands':'NL','DR Congo':'CD','Democratic Republic of the Congo':'CD','Congo, The Democratic Republic of the':'CD','Republic of the Congo':'CG','Republic of Congo':'CG','Congo':'CG','Myanmar':'MM','Turkey':'TR','Turkiye':'TR','Türkiye':'TR','Czech Republic':'CZ','Hong Kong SAR':'HK','Hong Kong':'HK','Macao SAR':'MO','Macao':'MO','Korea':'KR','Taiwan Province of China':'TW','Trinidad and Tobago':'TT','Bosnia and Herzegovina':'BA','Brunei Darussalam':'BN',"Cote d'Ivoire":'CI',"Cote D'ivoire":'CI',"Côte d'Ivoire":'CI','The Bahamas':'BS','Cabo Verde':'CV','Antigua and Barbuda':'AG'});
const P=JSON.parse(fs.readFileSync(__dirname+'/../../../data/market-map/places.json')),names={};
for(const k in P)for(const x of P[k]){const c=iso[x[3]];if(c)names[x[3]]=c}
const geo={};for(const f of topo.feature(wa,wa.objects.countries).features)geo[f.id]=f;
const nm=(c,d)=>{try{return show[c]||en.of(c)||d}catch(e){return d}};
const show={TW:'Taiwan',US:'United States',GB:'United Kingdom',KR:'South Korea',CD:'DR Congo',CG:'Congo',CI:'Ivory Coast',TR:'Turkey',MM:'Myanmar',HK:'Hong Kong',CZ:'Czech Republic',NL:'Netherlands'};
// a ring that crosses 180 goes on past it, instead of jumping back across the map
const un=r=>{let o=0;return r.map((q,i)=>{if(i){const d=q[0]-r[i-1][0];if(d>180)o-=360;else if(d<-180)o+=360}return[+(q[0]+o).toFixed(2),q[1]]})};
const C={};let gone=[];
// BACI has no Taiwan by name: its 'Other Asia, not elsewhere specified' is Taiwan's trade
for(const k in tr){const t=tr[k];if(k==='S19'){t.i2='TW'}if(k==='NAM')t.i2='NA';const f=geo[numOf[k]||String(t.num).padStart(3,'0')];if(!t.i2||t.i2==='NA'&&k!=='NAM'){gone.push(k);continue}
 const g=!f?[]:(f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates).map(p=>[un(p[0].map(q=>[+q[0].toFixed(2),+q[1].toFixed(2)]))]).filter(p=>p[0].length>5||f.geometry.type==='Polygon');if(!g.length)gone.push(k);
 C[t.i2]={n:nm(t.i2,t.n),t:t.t,x:t.x.map(q=>[NM[q[0]]||q[0],q[1],q[2],+q[3].toFixed(3)]),d:t.d.map(q=>[/^Other Asia/.test(q[1])?'Taiwan':nm(q[0],q[1]),q[2]]),g}}
const q=J('dl/orbit/usgs.json').features.filter(f=>f.properties.mag>=5).map(f=>({k:'quake',n:'M'+f.properties.mag.toFixed(1),w:f.properties.place,t:f.properties.time,p:f.geometry.coordinates.slice(0,2).map(v=>+v.toFixed(3)),z:Math.round(f.geometry.coordinates[2]),m:f.properties.mag}));
const now=Date.parse('2026-12-25T23:48:00Z');
const e=J('dl/orbit/eonet.json').events.map(v=>{const l=v.geometry[v.geometry.length-1],s=v.categories[0].id==='severeStorms';return{k:s?'storm':'volc',n:v.title.split(',')[0],w:v.title.split(', ')[1]||'',t:Date.parse(l.date),p:l.coordinates,m:s?Math.round(l.magnitudeValue*1.852):0,tr:s?v.geometry.map(g=>g.coordinates):null}}).filter(v=>v.k==='storm'?now-v.t<3*864e5:now-v.t<=14*864e5);
global.window={};eval(fs.readFileSync(W+'dl/orbit/data.js','utf8'));const T=window.HFDATA.t;
fs.writeFileSync(W+'x/plus-data.js','window.MMPLUS='+JSON.stringify({at:now,ev:q.concat(e),heat:{at:T.fetched,n:T.total,p:T.points.map(p=>[p[0],p[1],Math.round(p[2])])},iso:names,ct:C,co:J('x/co.json')})+';');
console.log('countries',Object.keys(C).length,'no shape or code',gone.join(),'events',q.length,e.length,'unmatched names',Object.keys(names).length,[...new Set(Object.values(P).flat().map(x=>x[3]))].filter(n=>n&&!iso[n]).join('|'),Object.values(tr).flatMap(t=>t.x.map(x=>x[0])).filter(k=>!NM[k]).join(),fs.statSync(W+'x/plus-data.js').size);
