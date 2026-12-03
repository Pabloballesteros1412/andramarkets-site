// Andra Markets Simulators: the paper trading terminal behind the Trading Simulator and the
// Panic Test (owner-approved mock, 1 Dec 2026; DESIGN.md, The terminal). It runs entirely in
// the browser. Each market's daily open, high, low, close and volume come from
// assets/simdata-ohlc-<market>.js (window.ANDRA_SIMDATA, written by tools/build_site.py),
// loaded when a session opens. Sessions played are kept in this browser's localStorage only.
(()=>{
"use strict";
const root=document.getElementById('term'),cfgEl=document.getElementById('term-config');
if(!root||!cfgEl)return;
const CFG=JSON.parse(cfgEl.textContent),PANIC=CFG.game==='panic',INTRA=CFG.game==='intra';
// INTRA: the Trading Simulator, one session of the US market in five-minute bars. A step of the clock is then a
// bar, not a day: DAYS counts the session's bars, DATES holds each bar's start.
// Links made before 2 Dec 2026 point here with a start day or a length: those games are Trade the History's now.
if(INTRA){const q=new URLSearchParams(location.search),g=q.get('g');if(q.get('len')||q.get('m')||(g&&g<'2020')){location.replace('../trade-the-history/'+location.search);return}}
const BASE=(document.querySelector('.term-page')||root).getAttribute('data-base')||'../../';
const $=n=>root.querySelector('[data-t="'+n+'"]'),TP=n=>root.querySelector('[data-tp="'+n+'"]');
const fmt=(n,d=2)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sgn=(n,d=2,suf='')=>{const r=+n.toFixed(d);return r===0?fmt(0,d)+suf:(r>0?'+':'−')+fmt(Math.abs(r),d)+suf};
const usd=(n,d=2)=>(n<0?'−':'')+'$'+fmt(Math.abs(n),d);
const usdS=n=>{const r=+n.toFixed(2);return (r>0?'+':r<0?'−':'')+'$'+fmt(Math.abs(n))};
const cl=(n,d=2)=>{const r=+n.toFixed(d);return r>0?'tup':r<0?'tdn':''};
const mv=(n,d=2,suf='%')=>`<span class="${cl(n,d)}">${sgn(n,d,suf)}</span>`;
const mvU=n=>`<span class="${cl(n)}">${usdS(n)}</span>`;
const kfmt=n=>n>=1e6?(n/1e6).toFixed(2)+'M':n>=1e3?(n/1e3).toFixed(0)+'K':String(Math.round(n));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

// ---------- the session: its length, its markets, its hidden days ----------
const LENS={6:'Six hidden months',24:'Two hidden years',36:'Three hidden years',60:'Five hidden years',120:'Ten hidden years'};
const CAP=100000,MAXLEV=2,RATE=0.02/252,BORROW=0.01/252,HALF=0.0001,SLIP=0.0003,COMM=0.0002;
const REAL_FROM='1962-01-02'; // the S&P 500 has opens, highs and lows from here; games are drawn from then on
const STORE=PANIC?'andra-term-panic':INTRA?'andra-term-intra':'andra-term-games';
const ETD=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}),ETT=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}),ETL=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',weekday:'long',day:'numeric',month:'long',year:'numeric'}),ETS=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',weekday:'short',day:'numeric',month:'short'});
const etDay=ms=>ETD.format(ms),etTime=ms=>ETT.format(ms),AT=INTRA?'at':'on';let STEPS=INTRA?78:1; // interest is by the day: a bar earns a 78th of it
// An invented session (assets/session-gen.js): a day that never happened, in one-minute bars, for the eight markets and fifty
// companies. INV: one is on. LIVE: it is the league's, drawn by the server and handed out a minute at a time; `have` counts
// the bars received, the clock follows them and every order is filled by the server. BMIN: the minutes in a bar.
const GEN=window.AndraGen;let CAL=[],INV=false,LIVE=false,BMIN=5,SPM=1,have=0,lgDT=1200,lgLocal=false,invSeed=0;
let SESS=[],sessI=0;
// whole sessions among the bars: runs of one New York day with 70 bars or more (an early close has fewer)
function sessions(R){const out=[];let i=0;while(i<R.t.length){const d=etDay(R.t[i]);let j=i;while(j<R.t.length&&etDay(R.t[j])===d)j++;if(j-i>=70)out.push({i,n:j-i,day:d,t:R.t[i]});i=j}return out}
function cover(r,R,start){let q=0,hit=0;for(let i=start;i<start+DAYS;i++){while(q<r.t.length&&r.t[q]<R.t[i])q++;if(q<r.t.length&&r.t[q]===R.t[i])hit++}return hit/DAYS}
const MONTHN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const params=new URLSearchParams(location.search);
const MK={};CFG.markets.forEach(m=>MK[m.key]=m);
let MONTHS=24,DAYS=504,W0=0,TOT=0,SY=[],BM='SPX',BMLAB=PANIC?'Holding on':'S&P 500 held',DATES=[],ready=false,crash=null,rawP=null;
const LG=window.AndraLeague,LEAGUE=INTRA&&LG&&LG.ready; // the league session: the day's draw comes from the server, and so does the score
let mode=PANIC?'crash':/^inv-\d+$/.test(params.get('g')||'')&&GEN?'invented':params.get('g')?'shared':LEAGUE&&GEN&&params.get('league')?'league':'daily',lenSel=LENS[+params.get('len')]&&+params.get('len')!==36?+params.get('len'):24;
let primary=PANIC?(CFG.panic.includes(params.get('m'))?params.get('m'):CFG.panic[0]):'sp500';
const DP={},NAME={},D={},RAW={};
const F=(k,v)=>fmt(v,DP[k]);
const iso=d=>d.toISOString().slice(0,10),todayIso=()=>iso(new Date());
const monthYear=d=>MONTHN[d.getUTCMonth()]+' '+d.getUTCFullYear();
const longDay=d=>d.getUTCDate()+' '+MONTHN[d.getUTCMonth()]+' '+d.getUTCFullYear();
function rng(seed){let a=seed>>>0;return ()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}
function hash(x){let h=2166136261;for(let i=0;i<x.length;i++){h^=x.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function loadGames(){try{return JSON.parse(localStorage.getItem(STORE))||[]}catch(e){return []}}
function saveGame(g){const all=loadGames();all.unshift(g);try{localStorage.setItem(STORE,JSON.stringify(all.slice(0,100)))}catch(e){}return all}
// A market's packed history: closes as integers, the open, high and low as their distance from the close.
function unpack(d){const c=d.c.split(','),o=d.o.split(','),h=d.h.split(','),l=d.l.split(','),v=d.v.split(','),n=c.length;
  const R={t:new Float64Array(n),o:new Float64Array(n),h:new Float64Array(n),l:new Float64Array(n),c:new Float64Array(n),v:new Float64Array(n)};
  const dts=d.dt?d.dt.split(','):null;let t=dts?d.first*1000:Date.parse(d.first+'T00:00:00Z');
  for(let i=0;i<n;i++){if(i)t+=dts?+dts[i-1]*6e4:parseInt(d.gaps.charAt(i-1),36)*864e5;const ci=+c[i];R.t[i]=t;R.c[i]=ci/d.scale;R.o[i]=(ci+ +o[i])/d.scale;R.h[i]=(ci+ +h[i])/d.scale;R.l[i]=(ci+ +l[i])/d.scale;R.v[i]=+v[i]*d.vscale}
  return R}
function loadRaw(key){return new Promise((res,rej)=>{if(RAW[key])return res(RAW[key]);const name=MK[key].set||'ohlc-'+key,done=()=>res(RAW[key]=unpack(window.ANDRA_SIMDATA[name]));
  if(window.ANDRA_SIMDATA&&window.ANDRA_SIMDATA[name])return done();
  const sc=document.createElement('script');sc.src=BASE+'assets/'+MK[key].file;sc.onload=done;sc.onerror=()=>rej(new Error(key));document.head.appendChild(sc)})}
// the first session on or after a day, or -1
function indexOfDate(R,day){const t=Date.parse(day+'T00:00:00Z'),n=R.t.length;if(isNaN(t)||R.t[n-1]<t)return -1;let a=0,b=n-1;while(a<b){const m=(a+b)>>1;if(R.t[m]>=t)b=m;else a=m+1}return a}
// Every fall of 25% or more from a record close (the Panic Test starts at that record).
function crashes(R){const c=R.c,out=[];let peak=0,low=0,deep=false;
  for(let i=1;i<c.length;i++){if(c[i]>=c[peak]){if(deep)out.push({peak,low,back:i});peak=i;low=i;deep=false}else{if(c[i]<c[low])low=i;if(c[low]/c[peak]<=.75)deep=true}}
  if(deep)out.push({peak,low,back:-1});
  return out.filter(x=>x.peak+252<c.length).map(x=>{x.fall=c[x.low]/c[x.peak]-1;return x})}
// One market on the session's calendar (the primary market's sessions), rebased so its era does not show.
// A day the market was shut repeats its last close; a session with a close only opens at the close before.
function align(key,r,R,start){const m=MK[key],o=[],h=[],l=[],c=[],v=[],n=r.t.length;let q=-1;
  for(let i=start-W0;i<start+DAYS;i++){const T=R.t[i];while(q+1<n&&r.t[q+1]<=T)q++;
    if(q>=0&&r.t[q]===T){o.push(r.o[q]);h.push(r.h[q]);l.push(r.l[q]);c.push(r.c[q]);v.push(r.v[q])}
    else{const pc=q>=0?r.c[q]:r.o[0];o.push(pc);h.push(pc);l.push(pc);c.push(pc);v.push(0)}}
  for(let i=1;i<c.length;i++)if(h[i]===l[i]&&c[i]!==c[i-1]){o[i]=c[i-1];h[i]=Math.max(o[i],c[i]);l[i]=Math.min(o[i],c[i])}
  const f=m.base/(W0>0?c[W0-1]:o[0]);[o,h,l,c].forEach(a=>{for(let i=0;i<a.length;i++)a[i]*=f});
  const vs=v.slice(W0).filter(x=>x>0).sort((a,b)=>a-b),vf=vs.length?1e6/vs[vs.length>>1]:0;for(let i=0;i<v.length;i++)v[i]*=vf;
  D[m.sym]={f,all:{o,h,l,c,v},o:o.slice(W0),h:h.slice(W0),l:l.slice(W0),c:c.slice(W0),v:v.slice(W0),pc0:m.base};
  DP[m.sym]=m.dp;NAME[m.sym]=m.name;return {k:m.sym,n:m.name,g:m.group,key}}

// ---------- indicators (per market, worked out once) ----------
const IC={};
function ind(k){if(IC[k])return IC[k];const A=D[k].all,a=A.c,N=TOT,sl=x=>x.slice(W0);
  const roll=(n,f)=>{const o=new Array(N).fill(null);for(let i=n-1;i<N;i++)o[i]=f(i-n+1,i);return o};
  const mean=(x,p,q)=>{let t=0;for(let i=p;i<=q;i++)t+=x[i];return t/(q-p+1)};
  const SMA=n=>roll(n,(p,q)=>mean(a,p,q));
  const EMA=(x,n)=>{const kk=2/(n+1),o=[];let e=null;x.forEach(v=>{if(v==null){o.push(null);return}e=e==null?v:v*kk+e*(1-kk);o.push(e)});return o};
  const avg3=x=>x.map((v,i)=>i<2||x[i-2]==null||v==null?null:(x[i]+x[i-1]+x[i-2])/3);
  const s20=SMA(20),sd=roll(20,(p,q)=>{const m=mean(a,p,q);let t=0;for(let i=p;i<=q;i++)t+=(a[i]-m)**2;return Math.sqrt(t/20)});
  const rsi=new Array(N).fill(null);{let g=0,l=0;for(let i=1;i<N;i++){const d=a[i]-a[i-1],u=Math.max(d,0),w=Math.max(-d,0);if(i<=14){g+=u/14;l+=w/14}else{g=(g*13+u)/14;l=(l*13+w)/14}if(i>=14)rsi[i]=l===0?100:100-100/(1+g/l)}}
  const e12=EMA(a,12),e26=EMA(a,26),macd=e12.map((v,i)=>v-e26[i]),sig=EMA(macd,9);
  const hh=n=>roll(n,(p,q)=>{let m=-Infinity;for(let i=p;i<=q;i++)m=Math.max(m,A.h[i]);return m}),ll=n=>roll(n,(p,q)=>{let m=Infinity;for(let i=p;i<=q;i++)m=Math.min(m,A.l[i]);return m});
  const h14=hh(14),l14=ll(14),kRaw=a.map((v,i)=>h14[i]==null?null:h14[i]===l14[i]?50:(v-l14[i])/(h14[i]-l14[i])*100),stK=avg3(kRaw),stD=avg3(stK);
  const atr=new Array(N).fill(null);{let t=0;for(let i=1;i<N;i++){const tr=Math.max(A.h[i]-A.l[i],Math.abs(A.h[i]-a[i-1]),Math.abs(A.l[i]-a[i-1]));if(i<=14){t+=tr/14;if(i===14)atr[i]=t}else{t=(t*13+tr)/14;atr[i]=t}}}
  // VWAP from the session's first bar (or the game's), with a band of one standard deviation; Ichimoku 9, 26, 52
  const vw=new Array(N).fill(null),vwU=vw.slice(),vwL=vw.slice();{let pv=0,vv=0,p2=0;for(let i=W0;i<N;i++){const tp=(A.h[i]+A.l[i]+a[i])/3,v=A.v[i]||0;pv+=tp*v;vv+=v;p2+=tp*tp*v;
    const m=vv?pv/vv:tp,sd=vv?Math.sqrt(Math.max(0,p2/vv-m*m)):0;vw[i]=m;vwU[i]=m+sd;vwL[i]=m-sd}}
  const mid=(x,y)=>x.map((v,i)=>v==null||y[i]==null?null:(v+y[i])/2),tk=mid(hh(9),ll(9)),kj=mid(hh(26),ll(26)),s52=mid(hh(52),ll(52)),
    sa=new Array(N+26).fill(null),sb=sa.slice(),chk=new Array(N).fill(null);
  for(let i=0;i<N;i++){if(tk[i]!=null&&kj[i]!=null)sa[i+26]=(tk[i]+kj[i])/2;if(s52[i]!=null)sb[i+26]=s52[i];if(i>=26)chk[i-26]=a[i]}
  let pk=-Infinity;const g=D[k];
  return IC[k]={vwap:sl(vw),vwU:sl(vwU),vwL:sl(vwL),tk:sl(tk),kj:sl(kj),sa:sl(sa),sb:sl(sb),chk:sl(chk),sma20:sl(s20),sma50:sl(SMA(50)),sma200:sl(SMA(200)),ema21:sl(EMA(a,21)),
    bbU:sl(s20.map((m,i)=>m==null?null:m+2*sd[i])),bbL:sl(s20.map((m,i)=>m==null?null:m-2*sd[i])),donH:sl(hh(20)),donL:sl(ll(20)),
    rsi:sl(rsi),macd:sl(macd),sig:sl(sig),hist:sl(macd.map((v,i)=>v-sig[i])),stK:sl(stK),stD:sl(stD),atr:sl(atr),
    vma:sl(roll(20,(p,q)=>mean(A.v,p,q))),dd:g.c.map((v,i)=>{pk=Math.max(pk,g.h[i]);return (v/pk-1)*100})}}
const OVL=[{k:'vol',n:'Volume',p:'with 20-day average',c:'#8a9093'},{k:'sma20',n:'SMA',p:'20',c:'#5aa9ff'},{k:'sma50',n:'SMA',p:'50',c:'#e8d45c'},{k:'sma200',n:'SMA',p:'200',c:'#b48cff'},{k:'ema21',n:'EMA',p:'21',c:'#4fd1d9'},{k:'bb',n:'Bollinger Bands',p:'20, 2',c:'#9aa8ff'},{k:'don',n:'Donchian channel',p:'20',c:'#f2f3f3',d:[5,3]},{k:'fib',n:'Fibonacci, automatic',p:'high to low',c:'#8a9093',d:[1,2]},{k:'vwap',n:'VWAP',p:'with a band of one deviation',c:'#5aa9ff'},{k:'vp',n:'Volume profile',p:'of the bars in view',c:'#8a9093'},{k:'ichi',n:'Ichimoku',p:'9, 26, 52',c:'#4fd1d9'}];
const OSC=[{k:'rsi',n:'RSI',p:'14',c:'#b48cff'},{k:'macd',n:'MACD',p:'12, 26, 9',c:'#5aa9ff'},{k:'stoch',n:'Stochastic',p:'14, 3',c:'#4fd1d9'},{k:'atr',n:'ATR',p:'14',c:'#e8d45c'},{k:'ddp',n:'Drawdown',p:'from the high',c:'#ff4b52'}];
let on=new Set(['vol']);try{const v=JSON.parse(localStorage.getItem('andra-term-ind'));if(Array.isArray(v))on=new Set(v)}catch(e){}
const saveInd=()=>{try{localStorage.setItem('andra-term-ind',JSON.stringify([...on]))}catch(e){}};

// ---------- state ----------
let sel='SPX',day=0,frac=0,playing=false,paused=false,over=false,speed=2,lastT=0;
let cash=CAP,realised=0,fees=0,fin=0,oid=0,wid=0,maxLev=0,called=false;
const P={};
const WO=[],fills=[],trades=[],alerts=[],eqHist=[],expHist=[];
const DRAW={};
let side=1,otype='MKT',tif='GTC',type='candle',tf=0,vSpan=126,follow=true,vStart=0,cmp='',layout=1,minis=[];
let tool='cursor',draft=null,selDraw=-1,drag=null,hoverX=null,hoverY=null,hoverI=null,view=null,lines=[],sound=true,pend=null,dirty=true;
const LAST=()=>over?DAYS-1:day;
const prevC=(k,d)=>d>0?D[k].c[d-1]:D[k].pc0,refC=(k,d)=>INTRA?D[k].pc0:prevC(k,d);
// a session's path: open, then the day's low and high in the order that fits its close
function pathP(k,d,f){const g=D[k],o=g.o[d],c=g.c[d],a=c>=o?g.l[d]:g.h[d],b=c>=o?g.h[d]:g.l[d],pt=[[0,o],[.28,a],[.72,b],[1,c]];
  for(let i=1;i<4;i++)if(f<=pt[i][0]){const t=(f-pt[i-1][0])/(pt[i][0]-pt[i-1][0]);return pt[i-1][1]+(pt[i][1]-pt[i-1][1])*t}return c}
const px=k=>over?D[k].c[DAYS-1]:pathP(k,day,frac);
function liveHL(k){if(over)return [D[k].h[DAYS-1],D[k].l[DAYS-1]];const g=D[k],o=g.o[day],c=g.c[day],p=px(k),a=c>=o?g.l[day]:g.h[day],b=c>=o?g.h[day]:g.l[day],v=[o,p];if(frac>=.28)v.push(a);if(frac>=.72)v.push(b);return [Math.max(...v),Math.min(...v)]}
const equity=()=>cash+SY.reduce((t,s)=>t+P[s.k].u*px(s.k),0)+(DV.length?dvValue():0);
const gross=()=>SY.reduce((t,s)=>t+Math.abs(P[s.k].u)*px(s.k),0)+(DV.length?dvGross():0);
const openPL=()=>SY.reduce((t,s)=>t+P[s.k].u*(px(s.k)-P[s.k].avg),0);
const bmAt=i=>CAP*D[BM].c[i]/D[BM].o[0],bmNow=()=>CAP*px(BM)/D[BM].o[0];
let revealed=false;const shortDay=d=>d.getUTCDate()+' '+MONTHN[d.getUTCMonth()].slice(0,3)+' '+d.getUTCFullYear();
const when=d=>INTRA&&DATES[d]?etTime(DATES[d].getTime()):revealed&&DATES[d]?shortDay(DATES[d]):MONTHS>24?`Y${Math.floor(d/252)+1} M${Math.floor(d/21)%12+1} D${d%21+1}`:`M${Math.floor(d/21)+1} D${d%21+1}`;
const hhmm=()=>{if(INTRA&&DATES[day])return etTime(DATES[day].getTime()+Math.min(.999,frac)*3e5);const m=570+Math.floor(frac*390);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};

// ---------- sound and messages ----------
let actx;function beep(f=880,d=.08,n=1){if(!sound)return;try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();for(let i=0;i<n;i++){const o=actx.createOscillator(),g=actx.createGain(),t=actx.currentTime+i*.12;o.frequency.value=f*(1+i*.25);g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(actx.destination);o.start(t);o.stop(t+d)}}catch(e){}}
let toastT;function toast(t,b,bad){const el=$('toast');el.className='toast on'+(bad?' bad':'');el.innerHTML=`<b>${t}</b><span>${b}</span>`;clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),2800)}

// ---------- orders ----------
const OTN={MKT:'market',LMT:'limit',STP:'stop',STL:'stop-limit',TRL:'trailing stop'};
function fill(k,sd,q,price,tag,o={}){
  if(LIVE&&!o.srv&&!lgLocal)return lgOrder(k,sd,q,tag,o); // the league's server fills the order and answers with its price
  const p=P[k],u1=p.u+sd*q,eq=equity(),g1=gross()-Math.abs(p.u)*px(k)+Math.abs(u1)*px(k);
  if(!o.srv&&Math.abs(u1)>Math.abs(p.u)+1e-9&&g1>MAXLEV*eq+1){toast('Order rejected',`${k}: not enough buying power for ${fmt(q)}.`,true);beep(220,.15);return false}
  let res=null;const fee=Math.max(1,q*price*COMM);
  if(p.u===0||Math.sign(p.u)===sd){if(p.u===0){p.d0=day;p.note=o.note||''}p.avg=(p.avg*Math.abs(p.u)+price*q)/(Math.abs(p.u)+q)}
  else{const c=Math.min(q,Math.abs(p.u));res=(price-p.avg)*c*Math.sign(p.u);realised+=res;trades.unshift({k,sd:Math.sign(p.u),q:c,entry:p.avg,exit:price,d0:p.d0,d1:day,res,note:p.note||'',how:tag,w:c*p.avg/Math.max(1,eq)});if(q>Math.abs(p.u)+1e-9){p.avg=price;p.d0=day;p.note=o.note||'';p.sl=p.tp=p.tp1=p.trail=null}}
  p.u=Math.abs(u1)<1e-9?0:u1;cash-=sd*q*price+fee;fees+=fee;
  if(p.u===0){p.avg=0;p.sl=p.tp=p.tp1=p.trail=null}else if(Math.sign(p.u)===sd){if(o.sl)p.sl=o.sl;if(o.tp)p.tp=o.tp;if(o.tp1){p.tp1=o.tp1;p.tp1p=o.tp1p||.5}}
  if(o.oco)for(let i=WO.length-1;i>=0;i--)if(WO[i].k===k&&WO[i].oco&&WO[i]!==o)WO.splice(i,1);
  const id='AM-'+String(++oid).padStart(4,'0');
  const mid=px(k),slip=Math.max(0,(price-mid)*sd)*q;fills.unshift({id,d:day,t:hhmm(),k,sd,q,price,tag,res,fee,slip});
  toast(`${id} filled`,`${sd>0?'Bought':'Sold'} ${fmt(q)} ${k} at ${F(k,price)}${tag!=='MKT'?' · '+tag:''}${slip>0?` · ${F(k,Math.abs(price-mid))} from the last price`:''}`);beep(sd>0?880:660);dirty=true;return true}
function place(o){
  if(!playing||over)return 'The market is closed.';
  const p=px(o.k),sd=o.sd,rej='Rejected: not enough buying power.';
  if(o.ot==='MKT')return fill(o.k,sd,o.q,p*(1+sd*HALF),'MKT',o)?'':rej;
  if(o.ot==='LMT'&&(sd>0?p<=o.price:p>=o.price))return fill(o.k,sd,o.q,p*(1+sd*HALF),'LMT',o)?'':rej;
  if(o.ot==='STP'&&(sd>0?p>=o.price:p<=o.price))return fill(o.k,sd,o.q,p*(1+sd*SLIP),'STP',o)?'':rej;
  if(o.ot==='TRL')o.price=p+sd*o.dist;
  o.id='W-'+String(++wid).padStart(4,'0');o.d=day;WO.unshift(o);dirty=true;
  toast('Order working',`${sd>0?'Buy':'Sell'} ${fmt(o.q)} ${o.k} ${OTN[o.ot]} ${F(o.k,o.price)}`);beep(520,.05);return ''}
function closePos(k,tag='MKT',at,part=1){const p=P[k];if(!p.u)return;const sd=-Math.sign(p.u);fill(k,sd,Math.abs(p.u)*part,at||px(k)*(1+sd*HALF),tag)}
function flatten(){if(!ready)return;WO.length=0;SY.forEach(s=>closePos(s.k));if(DV.length)dvCloseAll(false);dirty=true}
function check(){
  for(let i=WO.length-1;i>=0;i--){const o=WO[i],p=px(o.k),sd=o.sd;let at=null;if(LIVE&&P[o.k].busy)continue;
    if(o.ot==='TRL'){o.price=sd<0?Math.max(o.price,p-o.dist):Math.min(o.price,p+o.dist)}
    // a limit fills at its price, or at the market when the market is already better (a stop-limit just turned into a limit)
    if(o.ot==='LMT'&&(sd>0?p<=o.price:p>=o.price))at=sd>0?Math.min(o.price,p*(1+HALF)):Math.max(o.price,p*(1-HALF));
    if((o.ot==='STP'||o.ot==='TRL')&&(sd>0?p>=o.price:p<=o.price))at=p*(1+sd*SLIP);
    if(o.ot==='STL'&&(sd>0?p>=o.price:p<=o.price)){o.ot='LMT';o.price=o.limit;dirty=true;continue}
    if(at!=null){WO.splice(WO.indexOf(o),1);if(fill(o.k,sd,o.q,at,o.ot,o))hold=true}}
  SY.forEach(s=>{const q=P[s.k];if(!q.u)return;const p=px(s.k),L=q.u>0;
    if(q.trail){const n=L?p-q.trail:p+q.trail;q.sl=q.sl==null?n:L?Math.max(q.sl,n):Math.min(q.sl,n)}
    if(q.sl&&(L?p<=q.sl:p>=q.sl)){closePos(s.k,'SL',p*(1-Math.sign(q.u)*SLIP));hold=true}else if(q.tp1&&(L?p>=q.tp1:p<=q.tp1)){const part=q.tp1p||.5,at=q.tp1;q.tp1=null;closePos(s.k,'TP1',at,part);hold=true}else if(q.tp&&(L?p>=q.tp:p<=q.tp)){closePos(s.k,'TP',q.tp);hold=true}});
  for(let i=alerts.length-1;i>=0;i--){const a=alerts[i],p=px(a.k);if(a.up?p>=a.price:p<=a.price){alerts.splice(i,1);toast('Price alert',`${a.k} ${a.up?'rose to':'fell to'} ${F(a.k,a.price)}.`);beep(1040,.1,2);hold=true;alertHit=true}}
  const g=gross(),eq=equity();if(g>0){maxLev=Math.max(maxLev,g/eq);if(eq/g<.25){called=true;toast('MARGIN CALL','Equity under 25% of your positions: everything was closed.',true);beep(200,.3);flatten()}}
}
function endDay(){
  const i0=cash*RATE/STEPS,short=SY.reduce((t,s)=>t+Math.max(0,-P[s.k].u)*px(s.k),0)*BORROW/STEPS;cash+=i0-short;fin+=i0-short;
  const nDay=INTRA?0:WO.filter(o=>o.tif==='DAY').length;if(nDay){for(let i=WO.length-1;i>=0;i--)if(WO[i].tif==='DAY')WO.splice(i,1);dirty=true;toast('Day orders expired',`${nDay} order${nDay>1?'s':''} cancelled at the close.`)}
  eqHist.push(equity());expHist.push(gross()/equity());day++;frac=0;if(day>=DAYS){day=DAYS-1;frac=1;finish()}}
// With Auto-pause on, the clock stops at the moment something of yours happens: a fill you were waiting for, or an alert.
let hold=false,autoPause=false,alertHit=false,hideDr=false;try{autoPause=localStorage.getItem('andra-term-autopause')==='1'}catch(e){}
function advance(dt){let rem=dt;hold=false;while(rem>1e-9&&!over&&!(hold&&autoPause)){const st=Math.min(rem,.04,1-frac);frac+=st;rem-=st;check();if(frac>=1-1e-9)endDay()}}

// ---------- chart ----------
const cv=$('cv'),ctx=cv.getContext('2d'),cv2=$('cv2'),ctx2=cv2.getContext('2d'),PADR=76,PANE=92;
// The chart has two grounds (owner, 3 Dec 2026): light, as on TradingView, which it opens with, and the terminal's own dark.
// The drawing code names the dark colours; C() gives each its counterpart on the light ground.
const LT={'rgba(242,243,243,.08)':'rgba(19,23,34,.08)','rgba(242,243,243,.03)':'rgba(19,23,34,.04)','rgba(0,0,0,.85)':'rgba(255,255,255,.9)','#8a9093':'#787b86','#f2f3f3':'#131722','rgba(242,243,243,.05)':'#eef0f4','rgba(242,243,243,.06)':'#eef0f4','#1fd27a':'#00773b','#ff4b52':'#d01c25','#000':'#fff','rgba(31,210,122,.32)':'rgba(22,163,84,.42)','rgba(255,75,82,.32)':'rgba(214,48,58,.42)','#2b2f33':'#e0e3eb','#a3a8aa':'#5d606b','#e8d45c':'#b8860b','rgba(242,243,243,.3)':'rgba(19,23,34,.35)','rgba(242,243,243,.25)':'rgba(19,23,34,.3)','rgba(242,243,243,.45)':'rgba(19,23,34,.5)','#1c1f22':'#e0e3eb','#5aa9ff':'#2962ff','#b48cff':'#7e57c2','#4fd1d9':'#0097a7','#9aa8ff':'#5c6bc0','rgba(154,168,255,.07)':'rgba(92,107,192,.1)'};
// Candles, volume and fills wear Your fund's heat-map green and red on both grounds (owner, 3 Dec 2026); text keeps colours that pass AA.
const KU='#16a354',KD='#d6303a';let light=true;try{light=localStorage.getItem('andra-term-chart')!=='dark'}catch(e){}
const C=x=>light?(LT[x]||x):x;
function fit(c,g,W,H){const dpr=window.devicePixelRatio||1;if(c.width!==Math.round(W*dpr)||c.height!==Math.round(H*dpr)){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr)}g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,W,H)}
function line(g,arr,X,Y,a,b){let st=false;g.beginPath();for(let i=a;i<=b;i++){const v=arr[i];if(v==null){st=false;continue}st?g.lineTo(X(i),Y(v)):g.moveTo(X(i),Y(v));st=true}g.stroke()}
function vport(){const last=LAST(),span=Math.max(10,Math.min(DAYS,Math.round(vSpan)));
  const s=follow?Math.max(0,Math.min(last-span+1+Math.round(span*.12),DAYS-span)):Math.max(0,Math.min(Math.round(vStart),Math.max(0,last-3)));
  return {last,span,startI:s,ve:Math.min(last,s+span-1)}}
function series(k){const g=D[k],last=LAST(),p=px(k),[lh,ll]=liveHL(k),lv=!over;
  return {O:i=>g.o[i],H:i=>i===last&&lv?lh:g.h[i],L:i=>i===last&&lv?ll:g.l[i],C:i=>i===last&&lv?p:g.c[i],V:i=>i===last&&lv?g.v[i]*frac:g.v[i],p}}
function bars(S,vp,G){const out=[];for(let s=Math.floor(vp.startI/G)*G;s<=vp.ve;s+=G){const e=Math.min(vp.last,s+G-1),a=Math.max(s,0);let h=-Infinity,l=Infinity,v=0;for(let i=a;i<=e;i++){h=Math.max(h,S.H(i));l=Math.min(l,S.L(i));v+=S.V(i)}out.push({a,e,o:S.O(a),h,l,c:S.C(e),v})}return out}
const autoG=span=>span>1300?21:span>520?10:span>170?5:1;
function draw(){
  if(!ready)return;const W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;fit(cv,ctx,W,H);
  const k=sel,I=ind(k),S=series(k),vp=vport(),{last,span,startI,ve}=vp,done=Math.min(over?DAYS-1:day-1,ve),p=S.p,f=v=>F(k,v);
  const padT=44,padB=20,pw=W-PADR,ph=H-padT-padB,vOn=on.has('vol'),pH=vOn?ph*.8:ph;
  const X=i=>(i-startI+.5)/span*pw;
  hoverI=hoverX==null||hoverX<0||hoverX>pw?null:Math.max(startI,Math.min(ve,Math.floor(startI+hoverX/pw*span)));
  let lo=Infinity,hi=-Infinity;const inc=v=>{if(v!=null&&isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v)}};
  for(let i=startI;i<=ve;i++){inc(S.H(i));inc(S.L(i));if(on.has('bb')&&i<=done){inc(I.bbU[i]);inc(I.bbL[i])}}
  let cmpF=null;if(cmp&&cmp!==k){const Sc=series(cmp),b0=Sc.C(startI),a0=S.C(startI);cmpF=i=>a0*Sc.C(i)/b0;for(let i=startI;i<=ve;i++)inc(cmpF(i))}
  const q=P[k];[q.u?q.avg:null,q.sl,q.tp].forEach(v=>{if(v&&v>lo*.9&&v<hi*1.1)inc(v)});
  if(!isFinite(lo)){lo=p*.99;hi=p*1.01}const m=(hi-lo)*.07||p*.01;lo-=m;hi+=m;const Y=v=>padT+(1-(v-lo)/(hi-lo))*pH;
  view={startI,span,pw,last,ve,X,Y,padT,pH,ph,lo,hi,iOf:x=>startI+x/pw*span-.5,vOf:y=>hi-(y-padT)/pH*(hi-lo)};
  ctx.font='400 11px Inter, sans-serif';ctx.textBaseline='middle';
  const stp=Math.pow(10,Math.floor(Math.log10((hi-lo)/4))),st=[1,2,2.5,5,10].map(z=>z*stp).find(z=>(hi-lo)/z<=7),ad=st>=1?0:Math.min(DP[k],Math.max(1,Math.ceil(-Math.log10(st))+1));
  for(let v=Math.ceil(lo/st)*st;v<=hi;v+=st){const y=Math.round(Y(v))+.5;ctx.strokeStyle=C('rgba(242,243,243,.06)');ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(pw,y);ctx.stroke();ctx.fillStyle=C('#8a9093');ctx.textAlign='left';ctx.fillText(fmt(v,ad),pw+8,y)}
  ctx.textAlign='center';ctx.textBaseline='alphabetic';
  if(INTRA){const every=span<=30?30:60;for(let i=Math.max(0,startI);i<startI+span&&i<DAYS;i++){const hm=etTime(DATES[i].getTime());if((+hm.slice(0,2)*60+ +hm.slice(3))%every)continue;const x=Math.round(X(i)-pw/span/2)+.5;ctx.strokeStyle=C('rgba(242,243,243,.05)');ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+ph);ctx.stroke();ctx.fillStyle=C('#8a9093');ctx.fillText(hm,x+16,H-5)}}
  else if(revealed){const vis=span/21,ms=vis<=7?1:vis<=26?3:vis<=62?6:12;for(let i=Math.max(1,startI);i<startI+span&&i<DAYS;i++){const a=DATES[i],b=DATES[i-1];if(a.getUTCMonth()===b.getUTCMonth()||(a.getUTCFullYear()*12+a.getUTCMonth())%ms)continue;const x=Math.round(X(i)-pw/span/2)+.5;ctx.strokeStyle=C('rgba(242,243,243,.05)');ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+ph);ctx.stroke();ctx.fillStyle=C('#8a9093');ctx.fillText(ms>=12?String(a.getUTCFullYear()):MONTHN[a.getUTCMonth()].slice(0,3)+' '+String(a.getUTCFullYear()).slice(2),x+18,H-5)}}
  else{const vis=span/21,ms=vis<=3?0:vis<=7?1:vis<=26?3:vis<=62?6:12;if(ms)for(let mth=0;mth<=MONTHS;mth+=ms){const i=mth*21;if(i<startI||i>=startI+span)continue;const x=Math.round(X(i)-pw/span/2)+.5;ctx.strokeStyle=C('rgba(242,243,243,.05)');ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+ph);ctx.stroke();ctx.fillStyle=C('#8a9093');ctx.fillText(MONTHS>24&&mth%12===0?'Y'+(mth/12+1):'M'+(mth+1),x+12,H-5)}
   else for(let i=Math.ceil(startI/5)*5;i<startI+span&&i<DAYS;i+=5){ctx.fillStyle=C('#8a9093');ctx.fillText('D'+(i+1),X(i),H-5)}}
  ctx.save();ctx.beginPath();ctx.rect(0,padT-6,pw,ph+8);ctx.clip();
  if(on.has('bb')){ctx.fillStyle=C('rgba(154,168,255,.07)');ctx.beginPath();let b=true;for(let i=startI;i<=done;i++){if(I.bbU[i]==null)continue;b?ctx.moveTo(X(i),Y(I.bbU[i])):ctx.lineTo(X(i),Y(I.bbU[i]));b=false}for(let i=done;i>=startI;i--)if(I.bbL[i]!=null)ctx.lineTo(X(i),Y(I.bbL[i]));ctx.fill()}
  if(on.has('fib')){let h=-Infinity,l=Infinity,hI=0,lI=0;for(let i=0;i<=last;i++){if(S.H(i)>h){h=S.H(i);hI=i}if(S.L(i)<l){l=S.L(i);lI=i}}const dn=hI<lI;ctx.setLineDash([1,2]);ctx.font='400 10px Inter, sans-serif';ctx.textAlign='left';
    [0,.236,.382,.5,.618,.786,1].forEach(r=>{const v=dn?l+(h-l)*r:h-(h-l)*r,y=Math.round(Y(v))+.5;ctx.strokeStyle=C('rgba(242,243,243,.25)');ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(pw,y);ctx.stroke();ctx.fillStyle=C('#8a9093');ctx.fillText((r*100).toFixed(1)+'%',4,y-3)});ctx.setLineDash([])}
  const G=tf?tf*SPM:autoG(span);$('tfSeg').title=INTRA?(G*BMIN)+'-minute candles':(G===1?'Daily':G===5?'Weekly':G===10?'Two-week':'Monthly')+' candles';
  const B=bars(S,vp,G);B.forEach(b=>b.x=(X(b.a)+X(b.e))/2);const cw=Math.max(1.5,G/span*pw*.68);
  if(vOn){const vm=Math.max(...B.map(b=>b.v),1),vb=padT+ph,vh=ph*.17;B.forEach(b=>{ctx.fillStyle=b.c>=b.o?'rgba(22,163,84,.42)':'rgba(214,48,58,.42)';const hgt=b.v/vm*vh;ctx.fillRect(b.x-cw/2,vb-hgt,cw,hgt)});
    if(G===1){ctx.strokeStyle=C('rgba(242,243,243,.45)');ctx.lineWidth=1;line(ctx,I.vma,X,v=>vb-v/vm*vh,startI,done)}}
  if(type==='candle')B.forEach(b=>{const col=b.c>=b.o?KU:KD,x=Math.round(b.x)+.5;ctx.strokeStyle=col;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,Y(b.h));ctx.lineTo(x,Y(b.l));ctx.stroke();const top=Y(Math.max(b.o,b.c));ctx.fillStyle=col;ctx.fillRect(b.x-cw/2,top,cw,Math.max(1,Y(Math.min(b.o,b.c))-top))});
  else{ctx.strokeStyle=C('#f2f3f3');ctx.lineWidth=1.5;ctx.beginPath();for(let i=startI;i<=ve;i++)i===startI?ctx.moveTo(X(i),Y(S.C(i))):ctx.lineTo(X(i),Y(S.C(i)));ctx.stroke()}
  if(cmpF){ctx.strokeStyle=C('#a3a8aa');ctx.lineWidth=1.3;ctx.beginPath();for(let i=startI;i<=ve;i++)i===startI?ctx.moveTo(X(i),Y(cmpF(i))):ctx.lineTo(X(i),Y(cmpF(i)));ctx.stroke();ctx.fillStyle=C('#a3a8aa');ctx.font='600 10px Inter, sans-serif';ctx.textAlign='left';ctx.fillText(cmp,Math.min(pw-40,X(ve)+6),Y(cmpF(ve))+3)}
  if(on.has('vp')){// the volume traded at each price in view, as bars from the right edge; the busiest price marked
    const nb=28,vb=new Array(nb).fill(0),e2=Math.min(done,ve);let vlo=Infinity,vhi=-Infinity;for(let i=startI;i<=e2;i++){vlo=Math.min(vlo,S.L(i));vhi=Math.max(vhi,S.H(i))}
    if(e2>=startI&&vhi>vlo){for(let i=startI;i<=e2;i++){const b=Math.min(nb-1,Math.floor(((S.H(i)+S.L(i)+S.C(i))/3-vlo)/(vhi-vlo)*nb));vb[b]+=S.V(i)||0}
      const mx=Math.max(...vb)||1,pc=vb.indexOf(mx);vb.forEach((v,b)=>{const y0=Y(vlo+(vhi-vlo)*(b+1)/nb),y1=Y(vlo+(vhi-vlo)*b/nb),w=v/mx*pw*.2;
        ctx.fillStyle=b===pc?(light?'rgba(41,98,255,.28)':'rgba(77,163,255,.3)'):C('rgba(242,243,243,.08)');ctx.fillRect(pw-w,y0+.5,w,Math.max(1,y1-y0-1))})}}
  if(on.has('ichi')){const e3=Math.min(done+26,ve+26);ctx.fillStyle=C('rgba(154,168,255,.07)');ctx.beginPath();let b=true;
    for(let i=startI;i<=e3;i++){if(I.sa[i]==null||I.sb[i]==null)continue;b?ctx.moveTo(X(i),Y(I.sa[i])):ctx.lineTo(X(i),Y(I.sa[i]));b=false}
    for(let i=e3;i>=startI;i--){if(I.sa[i]==null||I.sb[i]==null)continue;ctx.lineTo(X(i),Y(I.sb[i]))}ctx.fill();
    ctx.lineWidth=1;ctx.strokeStyle=C('#9aa8ff');line(ctx,I.sa,X,Y,startI,e3);line(ctx,I.sb,X,Y,startI,e3);
    ctx.lineWidth=1.3;ctx.strokeStyle=C('#4fd1d9');line(ctx,I.tk,X,Y,startI,done);ctx.strokeStyle=C('#e8d45c');line(ctx,I.kj,X,Y,startI,done);
    ctx.strokeStyle=C('#b48cff');line(ctx,I.chk,X,Y,startI,done-26)}
  if(on.has('vwap')){ctx.setLineDash([3,3]);ctx.lineWidth=1;ctx.strokeStyle=C('#5aa9ff');line(ctx,I.vwU,X,Y,startI,done);line(ctx,I.vwL,X,Y,startI,done);ctx.setLineDash([])}
  OVL.forEach(o=>{if(!on.has(o.k)||o.k==='fib'||o.k==='vol'||o.k==='vp'||o.k==='ichi')return;ctx.strokeStyle=C(o.c);ctx.lineWidth=1.3;ctx.setLineDash(o.d||[]);if(o.k==='bb'){line(ctx,I.bbU,X,Y,startI,done);line(ctx,I.bbL,X,Y,startI,done)}else if(o.k==='don'){line(ctx,I.donH,X,Y,startI,done);line(ctx,I.donL,X,Y,startI,done)}else line(ctx,I[o.k],X,Y,startI,done);ctx.setLineDash([])});
  drawings(X,Y,pw);
  if(CAL.length&&INV&&k===sel){ctx.font='500 10px Inter, sans-serif';ctx.textBaseline='middle';ctx.textAlign='left';
    let rEdge=-1e9,row=0;CAL.forEach(e=>{if(e.m<startI||e.m>ve)return;const x=Math.round(X(e.m))+.5,lab=CSH[e.n]||e.n,w=ctx.measureText(lab).width+10;row=x<rEdge+4?row+1:0;rEdge=Math.max(rEdge,x+w);const fy=padT+2+row*17;
      ctx.strokeStyle=C('rgba(242,243,243,.25)');ctx.setLineDash([2,3]);ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+ph);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle=C('#f2f3f3');ctx.fillRect(x,fy,w,15);ctx.fillStyle=C('#000');ctx.fillText(lab,x+5,fy+8)})}
  fills.forEach(fl=>{if(fl.k!==k||fl.d<startI||fl.d>ve)return;const x=X(fl.d),y=Y(fl.price);ctx.fillStyle=fl.sd>0?KU:KD;ctx.beginPath();if(fl.sd>0){ctx.moveTo(x,y+5);ctx.lineTo(x-4,y+12);ctx.lineTo(x+4,y+12)}else{ctx.moveTo(x,y-5);ctx.lineTo(x-4,y-12);ctx.lineTo(x+4,y-12)}ctx.fill()});
  ctx.restore();
  if(revealed)drawReveal(S,X,Y,startI,ve,pw,padT,pH);
  // an open position with a target or a stop is a box from the bar it was opened: the room to the target, the room to the stop
  if(q.u&&(q.sl||q.tp)){const x0=Math.max(0,X(q.d0)-pw/span/2),zone=(v,col)=>{if(!v)return;const y0=Y(q.avg),y1=Y(Math.max(lo,Math.min(hi,v)));ctx.fillStyle=col;ctx.fillRect(x0,Math.min(y0,y1),pw-x0,Math.abs(y1-y0))};
    zone(q.tp,light?'rgba(41,98,255,.18)':'rgba(77,163,255,.16)');zone(q.sl,light?'rgba(214,48,58,.16)':'rgba(214,48,58,.18)')}
  // position, stops, working orders and alerts: lines you can drag
  lines=[];
  const hl=(v,col,txt,dash,kind,ref)=>{if(v==null||v<lo||v>hi)return;const y=Math.round(Y(v))+.5;ctx.strokeStyle=col;ctx.lineWidth=1;ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(pw,y);ctx.stroke();ctx.setLineDash([]);ctx.font='600 10px Inter, sans-serif';const w=ctx.measureText(txt).width+10;ctx.fillStyle=C('#000');ctx.fillRect(pw-w-4,y-8,w,16);ctx.strokeRect(pw-w-4+.5,y-8+.5,w-1,15);ctx.fillStyle=col;ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(txt,pw-w+1,y+.5);if(kind)lines.push({y,kind,ref})};
  if(q.u){hl(q.avg,C('#f2f3f3'),`${q.u>0?'LONG':'SHORT'} ${fmt(Math.abs(q.u))} @ ${f(q.avg)}  ${usdS(q.u*(p-q.avg))}`,[6,3]);hl(q.sl,C('#ff4b52'),(q.trail?'TRAIL ':'SL ')+f(q.sl||0),[2,3],'sl',q);hl(q.tp,C('#1fd27a'),'TP '+f(q.tp||0),[2,3],'tp',q);if(q.tp1)hl(q.tp1,C('#1fd27a'),`TP1 ${Math.round((q.tp1p||.5)*100)}% `+f(q.tp1),[2,3],'tp1',q)}
  WO.forEach(o=>{if(o.k===k)hl(o.price,C('#a3a8aa'),`${o.sd>0?'BUY':'SELL'} ${o.ot==='STL'?'STP-L':o.ot==='TRL'?'TRAIL':o.ot} ${fmt(o.q)} @ ${f(o.price)}`,[4,3],o.ot==='TRL'?null:'wo',o)});
  alerts.forEach(a=>{if(a.k===k)hl(a.price,C('#e8d45c'),'ALERT '+f(a.price),[1,3],'al',a)});
  // the price now: its tag on the price axis alone, with no line across the chart (owner, 2 Dec 2026)
  {const y=Math.round(Y(p))+.5;if(p>=lo&&p<=hi){ctx.fillStyle=C('#f2f3f3');ctx.fillRect(pw+1,y-9,PADR-1,18);ctx.fillStyle=C('#000');ctx.font='600 11px Inter, sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(f(p),pw+7,y+.5)}}
  if(hoverI!=null){const x=Math.round(X(hoverI))+.5;ctx.strokeStyle=C('rgba(242,243,243,.3)');ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+ph);ctx.stroke();
    if(hoverY!=null&&hoverY>padT&&hoverY<padT+pH){const y=Math.round(hoverY)+.5;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(pw,y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=C('#2b2f33');ctx.fillRect(pw+1,y-9,PADR-1,18);ctx.fillStyle=C('#f2f3f3');ctx.font='500 11px Inter, sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(f(view.vOf(hoverY)),pw+7,y+.5)}ctx.setLineDash([])}
  const at=hoverI??ve,ch=(S.C(at)/prevC(k,at)-1)*100;
  let h=`<span class="head"><span>${when(at)}</span><span>O<b>${f(S.O(at))}</b></span><span>H<b>${f(S.H(at))}</b></span><span>L<b>${f(S.L(at))}</b></span><span>C<b>${f(S.C(at))}</b></span><span>${mv(ch)}</span><span>Vol<b>${kfmt(S.V(at))}</b></span></span>`;
  const ai=Math.min(at,done);
  OVL.forEach(o=>{if(!on.has(o.k)||o.k==='vol')return;let v='';if(ai>=0){if(o.k==='bb')v=I.bbU[ai]==null?'':f(I.bbU[ai])+' / '+f(I.bbL[ai]);else if(o.k==='don')v=f(I.donH[ai])+' / '+f(I.donL[ai]);else if(o.k==='ichi')v=I.tk[ai]==null?'':f(I.tk[ai])+' / '+f(I.kj[ai]);else if(o.k==='vp')v='';else if(o.k!=='fib')v=I[o.k][ai]==null?'':f(I[o.k][ai])}
    h+=`<span><i style="border-top-color:${o.c};border-top-style:${o.d?'dashed':'solid'}"></i><span class="k">${o.n}${/^\d+$/.test(o.p)?' '+o.p:''}</span>${v}<button data-off="${o.k}" title="Remove">×</button></span>`});
  if($('vals').dataset.h!==h){$('vals').innerHTML=h;$('vals').dataset.h=h}
  drawSubs(I,done);
  if(layout>1)root.querySelectorAll('.mini').forEach((el,j)=>{if(j<layout-1&&minis[j])drawMini(el,minis[j],vp);else if(j<layout-1)el.querySelector('.mhd').innerHTML='<span class="mut">No other market traded in these years</span>'});
}
function drawMini(el,k,vp){const c=el.querySelector('canvas'),g=c.getContext('2d'),W=c.clientWidth,H=c.clientHeight;if(!W||!H)return;fit(c,g,W,H);
  const S=series(k),pw=W-66,padT=8,ph=H-padT-8,X=i=>(i-vp.startI+.5)/vp.span*pw;let lo=Infinity,hi=-Infinity;for(let i=vp.startI;i<=vp.ve;i++){hi=Math.max(hi,S.H(i));lo=Math.min(lo,S.L(i))}const m=(hi-lo)*.08||1;lo-=m;hi+=m;const Y=v=>padT+(1-(v-lo)/(hi-lo))*ph;
  const G=tf||autoG(vp.span),B=bars(S,vp,G),cw=Math.max(1.2,G/vp.span*pw*.66);
  B.forEach(b=>{const col=b.c>=b.o?KU:KD,x=(X(b.a)+X(b.e))/2,xr=Math.round(x)+.5;g.strokeStyle=col;g.lineWidth=1;g.beginPath();g.moveTo(xr,Y(b.h));g.lineTo(xr,Y(b.l));g.stroke();const top=Y(Math.max(b.o,b.c));g.fillStyle=col;g.fillRect(x-cw/2,top,cw,Math.max(1,Y(Math.min(b.o,b.c))-top))});
  const q=P[k];if(q.u&&q.avg>lo&&q.avg<hi){const y=Math.round(Y(q.avg))+.5;g.strokeStyle=C('#f2f3f3');g.setLineDash([6,3]);g.beginPath();g.moveTo(0,y);g.lineTo(pw,y);g.stroke();g.setLineDash([])}
  const y=Math.round(Y(S.p))+.5;g.fillStyle=C('#f2f3f3');g.fillRect(pw+1,y-8,65,16);g.fillStyle=C('#000');g.font='600 10px Inter, sans-serif';g.textBaseline='middle';g.fillText(F(k,S.p),pw+5,y+.5);
  const c2=(S.p/prevC(k,vp.last)-1)*100;el.querySelector('.mhd').innerHTML=`<b>${k}</b><span>${F(k,S.p)}</span>${mv(c2)}<span class="mut">click to open</span>`}
function drawSubs(I,done){
  const list=OSC.filter(o=>on.has(o.k));$('subs').hidden=!list.length;if(!list.length||!view)return;
  const W=cv2.clientWidth||cv.clientWidth,H=list.length*PANE;cv2.style.height=H+'px';fit(cv2,ctx2,W,H);
  const {startI,pw,X}=view,g=ctx2,at=Math.max(0,Math.min(hoverI??done,done)),f=v=>F(sel,v);
  list.forEach((o,j)=>{const top=j*PANE,t=top+22,b=top+PANE-6;g.strokeStyle=C('#1c1f22');g.lineWidth=1;g.beginPath();g.moveTo(0,top+.5);g.lineTo(W,top+.5);g.stroke();
    let lo=0,hi=100,ls=[],guides=[],label=o.n+' '+o.p,vt='';const mx=(arr,mn)=>{let m=mn?Infinity:-Infinity;for(let i=startI;i<=done;i++)if(arr[i]!=null)m=mn?Math.min(m,arr[i]):Math.max(m,arr[i]);return isFinite(m)?m:0};
    if(o.k==='rsi'){guides=[30,70];ls=[[I.rsi,o.c]];vt=I.rsi[at]==null?'':I.rsi[at].toFixed(1)}
    if(o.k==='stoch'){guides=[20,80];ls=[[I.stK,o.c],[I.stD,C('#e8d45c')]];vt=(I.stK[at]??0).toFixed(1)+'  %D '+(I.stD[at]??0).toFixed(1)}
    if(o.k==='atr'){hi=mx(I.atr)*1.15||1;ls=[[I.atr,o.c]];vt=I.atr[at]==null?'':f(I.atr[at])}
    if(o.k==='macd'){const a=Math.max(Math.abs(mx(I.macd)),Math.abs(mx(I.macd,1)),Math.abs(mx(I.sig)),Math.abs(mx(I.sig,1)))*1.15||1;lo=-a;hi=a;guides=[0];ls=[[I.macd,o.c],[I.sig,C('#e8d45c')]];vt=f(I.macd[at]??0)+'  signal '+f(I.sig[at]??0)}
    if(o.k==='ddp'){lo=Math.min(-1,mx(I.dd,1)*1.15);hi=0;guides=[0];vt=sgn(I.dd[at]??0,1,'%')}
    const Y=v=>t+(1-(v-lo)/(hi-lo))*(b-t);g.font='400 10px Inter, sans-serif';g.textBaseline='middle';g.textAlign='left';
    guides.forEach(v=>{const y=Math.round(Y(v))+.5;g.strokeStyle=C('rgba(242,243,243,.08)');g.beginPath();g.moveTo(0,y);g.lineTo(pw,y);g.stroke();g.fillStyle=C('#8a9093');g.fillText(String(v),pw+8,y)});
    g.save();g.beginPath();g.rect(0,top+1,pw,PANE-2);g.clip();
    if(o.k==='rsi'){g.fillStyle=C('rgba(242,243,243,.03)');g.fillRect(0,Y(100),pw,Y(70)-Y(100));g.fillRect(0,Y(30),pw,Y(0)-Y(30))}
    if(o.k==='macd'){const bw=Math.max(1,pw/view.span*.6);for(let i=startI;i<=done;i++){const v=I.hist[i],y0=Y(0),y1=Y(v);g.fillStyle=v>=0?'rgba(22,163,84,.6)':'rgba(214,48,58,.6)';g.fillRect(X(i)-bw/2,Math.min(y0,y1),bw,Math.max(1,Math.abs(y1-y0)))}}
    if(o.k==='ddp'&&done>=startI){g.fillStyle='rgba(214,48,58,.16)';g.beginPath();g.moveTo(X(startI),Y(0));for(let i=startI;i<=done;i++)g.lineTo(X(i),Y(I.dd[i]));g.lineTo(X(done),Y(0));g.fill();ls=[[I.dd,o.c]]}
    ls.forEach(([arr,c])=>{g.strokeStyle=c;g.lineWidth=1.3;line(g,arr,X,Y,startI,done)});g.restore();
    g.font='500 11px Inter, sans-serif';g.textBaseline='alphabetic';g.fillStyle=C('#8a9093');g.fillText(label,8,top+15);const lw=g.measureText(label).width;g.fillStyle=o.k==='ddp'?C('#ff4b52'):C('#f2f3f3');g.fillText(vt,lw+16,top+15);
    if(hoverI!=null){const x=Math.round(X(hoverI))+.5;g.strokeStyle=C('rgba(242,243,243,.3)');g.setLineDash([3,3]);g.beginPath();g.moveTo(x,t);g.lineTo(x,b);g.stroke();g.setLineDash([])}});
}

// ---------- drawing tools ----------
const NEED={trend:2,hline:1,chan:3,fib:2,rect:2,ruler:2};
function segs(d,X,Y,pw){const a=d.pts[0],b=d.pts[1],c=d.pts[2],P2=q=>[X(q.i),Y(q.v)];
  if(d.t==='hline')return [[0,Y(a.v),pw,Y(a.v)]];
  if(!b)return [];
  if(d.t==='trend')return [[...P2(a),...P2(b)]];
  if(d.t==='rect'||d.t==='fib'||d.t==='ruler'){const [x1,y1]=P2(a),[x2,y2]=P2(b);return [[x1,y1,x2,y1],[x2,y1,x2,y2],[x2,y2,x1,y2],[x1,y2,x1,y1]]}
  if(d.t==='chan'){const s=[[...P2(a),...P2(b)]];if(c){const on2=a.v+(b.v-a.v)*(c.i-a.i)/((b.i-a.i)||1e-9),dv=c.v-on2;s.push([X(a.i),Y(a.v+dv),X(b.i),Y(b.v+dv)])}return s}
  return []}
function drawings(X,Y,pw){const list=hideDr?[]:DRAW[sel].slice();if(draft&&draft.cur)list.push({...draft,pts:[...draft.pts,draft.cur],ghost:true});
  list.forEach((d,j)=>{const seld=j===selDraw&&!d.ghost;ctx.strokeStyle=C('#f2f3f3');ctx.fillStyle=C('#f2f3f3');ctx.lineWidth=seld?2:1.2;ctx.globalAlpha=d.ghost?.6:1;ctx.setLineDash([]);
    if(d.t==='text'){ctx.font='500 12px Inter, sans-serif';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(d.txt,X(d.pts[0].i),Y(d.pts[0].v));if(seld){const w=ctx.measureText(d.txt).width;ctx.strokeRect(X(d.pts[0].i)-3,Y(d.pts[0].v)-9,w+6,18)}ctx.globalAlpha=1;return}
    const sg=segs(d,X,Y,pw);
    if(d.t==='rect'&&d.pts[1]){ctx.fillStyle=C('rgba(242,243,243,.06)');ctx.fillRect(X(d.pts[0].i),Y(d.pts[0].v),X(d.pts[1].i)-X(d.pts[0].i),Y(d.pts[1].v)-Y(d.pts[0].v))}
    if(d.t==='chan'&&sg[1]){ctx.fillStyle=C('rgba(242,243,243,.05)');ctx.beginPath();ctx.moveTo(sg[0][0],sg[0][1]);ctx.lineTo(sg[0][2],sg[0][3]);ctx.lineTo(sg[1][2],sg[1][3]);ctx.lineTo(sg[1][0],sg[1][1]);ctx.fill()}
    if(d.t==='ruler'&&d.pts[1]){const a=d.pts[0],b=d.pts[1],x1=X(a.i),y1=Y(a.v),x2=X(b.i),y2=Y(b.v),upm=b.v>=a.v;
      ctx.fillStyle=light?'rgba(41,98,255,.12)':'rgba(77,163,255,.14)';ctx.strokeStyle=light?'#2962ff':'#4da3ff';ctx.fillRect(Math.min(x1,x2),Math.min(y1,y2),Math.abs(x2-x1),Math.abs(y2-y1));
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
      const n=Math.round(b.i-a.i),mins=Math.abs(n)*BMIN,dv=b.v-a.v,pc=dv/a.v*100,
        tl=INTRA?(mins>=60?Math.floor(mins/60)+'h '+(mins%60)+'m':mins+'m'):Math.abs(n)+(Math.abs(n)===1?' session':' sessions'),
        lab=`${dv>=0?'+':'−'}${F(sel,Math.abs(dv))} (${pc>=0?'+':'−'}${Math.abs(pc).toFixed(2)}%) · ${tl}`;
      ctx.font='500 11px Inter, sans-serif';const w=ctx.measureText(lab).width+16,cx=(x1+x2)/2,ty=upm?Math.min(y1,y2)-26:Math.max(y1,y2)+6;
      ctx.fillStyle=light?'#2962ff':'#4da3ff';ctx.fillRect(cx-w/2,ty,w,20);ctx.fillStyle=light?'#fff':'#000';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(lab,cx,ty+10);
      ctx.globalAlpha=1;return}
    if(d.t==='fib'&&d.pts[1]){const a=d.pts[0],b=d.pts[1],x1=Math.min(X(a.i),X(b.i));ctx.font='400 10px Inter, sans-serif';ctx.textAlign='left';ctx.textBaseline='bottom';
      [0,.236,.382,.5,.618,.786,1].forEach(r=>{const v=b.v+(a.v-b.v)*r,y=Math.round(Y(v))+.5;ctx.globalAlpha=(d.ghost?.6:1)*(r===0||r===1?1:.6);ctx.beginPath();ctx.moveTo(x1,y);ctx.lineTo(pw,y);ctx.stroke();ctx.fillStyle=C('#a3a8aa');ctx.fillText(`${(r*100).toFixed(1)}%  ${F(sel,v)}`,x1+4,y-2)});ctx.globalAlpha=1;return}
    sg.forEach(s=>{ctx.beginPath();ctx.moveTo(s[0],s[1]);ctx.lineTo(s[2],s[3]);ctx.stroke()});
    if(d.t==='hline'){ctx.font='500 10px Inter, sans-serif';ctx.textAlign='left';ctx.textBaseline='bottom';ctx.fillStyle=C('#a3a8aa');ctx.fillText(F(sel,d.pts[0].v),4,Y(d.pts[0].v)-2)}
    if(seld||d.ghost)d.pts.forEach(q=>{if(d.t==='hline')return;ctx.fillStyle=C('#000');ctx.beginPath();ctx.arc(X(q.i),Y(q.v),3.5,0,7);ctx.fill();ctx.stroke()});
    ctx.globalAlpha=1})}
function hitDraw(x,y){if(!view)return -1;const L=DRAW[sel];for(let j=L.length-1;j>=0;j--){const d=L[j];
  if(d.t==='text'){const px0=view.X(d.pts[0].i),py=view.Y(d.pts[0].v);if(x>=px0-4&&x<=px0+d.txt.length*7+6&&Math.abs(y-py)<10)return j;continue}
  const sg=d.t==='fib'?[[0,view.Y(d.pts[0].v),view.pw,view.Y(d.pts[0].v)],[0,view.Y(d.pts[1].v),view.pw,view.Y(d.pts[1].v)]]:segs(d,view.X,view.Y,view.pw);
  for(const s of sg){const dx=s[2]-s[0],dy=s[3]-s[1],t=Math.max(0,Math.min(1,((x-s[0])*dx+(y-s[1])*dy)/((dx*dx+dy*dy)||1)));if(Math.hypot(x-(s[0]+t*dx),y-(s[1]+t*dy))<6)return j}}return -1}
function setTool(t){tool=t;draft=null;$('txtIn').hidden=true;root.querySelectorAll('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===t));$('plot').style.cursor=t==='cursor'?'crosshair':'cell'}
const redraw=()=>{if(!playing||over)draw()};
const where=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
$('plot').addEventListener('pointerdown',e=>{if(e.target!==cv||!view||!ready||e.button)return;const {x,y}=where(e);if(x>view.pw||y<view.padT)return;
  const pt={i:view.iOf(x),v:view.vOf(y)};
  if(tool==='alert'){alerts.push({k:sel,price:pt.v,up:pt.v>px(sel)});toast('Alert set',`${sel} at ${F(sel,pt.v)}`);setTool('cursor');redraw();return}
  if(tool==='text'){const t=$('txtIn');t.hidden=false;t.style.left=Math.min(x,view.pw-170)+'px';t.style.top=(y-12)+'px';t.value='';t.dataset.i=pt.i;t.dataset.v=pt.v;setTimeout(()=>t.focus(),0);return}
  if(tool!=='cursor'){draft=draft||{t:tool,pts:[]};draft.pts.push(pt);draft.cur=null;if(draft.pts.length>=NEED[tool]){DRAW[sel].push({t:draft.t,pts:draft.pts});selDraw=DRAW[sel].length-1;setTool('cursor')}redraw();return}
  cv.setPointerCapture(e.pointerId);
  // a finger needs more room than a mouse to take hold of a line: the nearest one within reach
  const reach=e.pointerType==='mouse'?6:20,ln=lines.filter(l=>Math.abs(l.y-y)<reach).sort((p,q)=>Math.abs(p.y-y)-Math.abs(q.y-y))[0];if(ln){drag={kind:'line',ln};return}
  selDraw=hitDraw(x,y);drag={kind:'pan',x0:x,s0:view.startI,moved:false};redraw()});
$('plot').addEventListener('pointermove',e=>{const {x,y}=where(e);hoverX=x;hoverY=y;
  if(drag&&view){if(drag.kind==='line'){const v=view.vOf(y),l=drag.ln;if(l.kind==='wo'||l.kind==='al')l.ref.price=v;else if(l.kind==='sl'){l.ref.sl=v;l.ref.trail=null}else if(l.kind==='tp1')l.ref.tp1=v;else l.ref.tp=v;drag.moved=true;dirty=true}
    else{const dx=x-drag.x0;if(Math.abs(dx)>3)drag.moved=true;if(drag.moved){follow=false;vStart=drag.s0-dx/view.pw*view.span;syncRange()}}}
  if(draft&&view)draft.cur={i:view.iOf(x),v:view.vOf(y)};
  if(tool==='cursor'&&!drag)$('plot').style.cursor=lines.some(l=>Math.abs(l.y-y)<6)&&x<(view?view.pw:0)?'ns-resize':'crosshair';
  redraw()});
const endDrag=e=>{if(!drag)return;const {x,y}=where(e);
  if(drag.kind==='line'&&drag.moved){const l=drag.ln;if(l.kind==='al')l.ref.up=l.ref.price>px(sel);toast('Moved',`${l.kind==='sl'?'Stop loss':l.kind==='tp'?'Take profit':l.kind==='tp1'?'First target':l.kind==='al'?'Alert':'Order'} now at ${F(sel,l.kind==='sl'?l.ref.sl:l.kind==='tp'?l.ref.tp:l.kind==='tp1'?l.ref.tp1:l.ref.price)}`)}
  if(drag.kind==='pan'&&!drag.moved&&selDraw<0&&otype!=='MKT'&&otype!=='TRL'&&view&&x<view.pw){$('opx').value=view.vOf(y).toFixed(DP[sel]);ticket()}
  drag=null;redraw()};
$('plot').addEventListener('pointerup',endDrag);$('plot').addEventListener('pointercancel',()=>{drag=null});
$('plot').addEventListener('pointerleave',()=>{hoverX=hoverY=null;redraw()});
$('plot').addEventListener('wheel',e=>{if(!view||e.target!==cv)return;e.preventDefault();const {x}=where(e),a=view.iOf(x),ns=Math.max(10,Math.min(DAYS,vSpan*(e.deltaY>0?1.18:1/1.18)));if(!follow)vStart=a-(a-view.startI)*ns/view.span;vSpan=ns;syncRange();redraw()},{passive:false});
$('plot').addEventListener('dblclick',e=>{if(e.target===cv){follow=true;syncRange();redraw()}});
$('subs').addEventListener('pointermove',e=>{hoverX=where(e).x;hoverY=null;redraw()});$('subs').addEventListener('pointerleave',()=>{hoverX=null;redraw()});
$('txtIn').addEventListener('keydown',e=>{e.stopPropagation();const t=e.target;if(e.key==='Enter'&&t.value.trim()){DRAW[sel].push({t:'text',pts:[{i:+t.dataset.i,v:+t.dataset.v}],txt:t.value.trim()});setTool('cursor');redraw()}else if(e.key==='Escape')setTool('cursor')});
root.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>setTool(b.dataset.tool));
const delDraw=()=>{if(!ready)return;if(selDraw>=0){DRAW[sel].splice(selDraw,1);selDraw=-1}else if(DRAW[sel].length&&confirm(`Delete all ${DRAW[sel].length} drawings on ${sel}?`))DRAW[sel].length=0;redraw()};
$('delDraw').onclick=()=>{delDraw();saveLayout()};$('hideDraw').onclick=()=>{hideDr=!hideDr;$('hideDraw').setAttribute('aria-pressed',hideDr);selDraw=-1;redraw()};
function syncRange(){root.querySelectorAll('[data-range]').forEach(b=>b.setAttribute('aria-pressed',follow&&Math.round(vSpan)===(+b.dataset.range*SPM||DAYS)));$('live').setAttribute('aria-pressed',follow)}

// ---------- panels ----------
let lastUi=0,prints=[],lastPrint=0,curTab='pos';
function ui(now){
  if(!ready)return;const k=sel,p=px(k),g=D[k],last=LAST(),pc=refC(k,last),eq=equity(),gr=gross(),bm=bmNow(),f=v=>F(k,v);
  const tq=SY.map(s=>{const v=px(s.k),c=(v/refC(s.k,last)-1)*100;return `<button class="tq" data-sym="${s.k}"><b>${s.k}</b><span>${F(s.k,v)}</span>${mv(c)}</button>`}).join('');const many=SY.length>4,tp=$('tape');tp.innerHTML=many?tq+tq:tq;tp.classList.toggle('still',!many);
  let grp='';$('wl').innerHTML=SY.map(s=>{const v=px(s.k),c=(v/refC(s.k,last)-1)*100,u=P[s.k].u,h=s.g!==grp?`<tr class="grp"><td colspan="3">${grp=s.g}</td></tr>`:'';return `${h}<tr data-sym="${s.k}" aria-current="${s.k===k}" title="${s.n}"><td><span class="s">${s.k}</span>${u?`<span class="pos">${u>0?'L':'S'}</span>`:''}</td><td class="rt">${F(s.k,v)}</td><td class="rt">${mv(c)}</td></tr>`}).join('');
  const [lh,ll]=liveHL(k),I=ind(k),di=Math.max(0,last-1);let qo=g.o[last],qh=lh,ql=ll,qv=over?g.v[last]:g.v[last]*frac;
  if(INTRA){qo=g.o[0];for(let i=0;i<last;i++){qh=Math.max(qh,g.h[i]);ql=Math.min(ql,g.l[i]);qv+=g.v[i]}}
  $('qSym').textContent=NAME[k];
  $('quote').innerHTML=[['Last',f(p)],['Change',mv((p/pc-1)*100)],['Open',f(qo)],['High',f(qh)],['Low',f(ql)],['Prev close',f(pc)],['Volume',kfmt(qv)],['ATR 14',I.atr[di]==null?'—':f(I.atr[di])],['From high',mv(I.dd[di]??0,1)]].map(([a,v])=>`<dt>${a}</dt><dd>${v}</dd>`).join('');
  $('rng').style.left=(qh>ql?(p-ql)/(qh-ql)*100:50)+'%';
  $('eq').textContent=usd(eq);const lev=eq>0?gr/eq:0,dayPL=INTRA?eq-CAP:eq-(eqHist.length?eqHist[eqHist.length-1]:CAP),op=openPL();
  $('acct').innerHTML=[['Cash',usd(cash)],['Buying power',usd(Math.max(0,MAXLEV*eq-gr))],['Leverage',fmt(lev)+'×'],['Day P&L',mvU(dayPL)],['Open P&L',mvU(op)],['Realised',mvU(realised)],['Costs',usd(fees-Math.min(0,fin))],['Return',mv((eq/CAP-1)*100)],[BMLAB,mv((bm/CAP-1)*100)]].map(([a,v])=>`<dt>${a}</dt><dd>${v}</dd>`).join('');
  $('lev').style.width=Math.min(100,lev/MAXLEV*100)+'%';$('levBar').classList.toggle('hot',lev>1.5);
  $('stEq').textContent=usd(eq);$('stDay').innerHTML=mvU(dayPL);$('stOpen').innerHTML=mvU(op);$('stBm').innerHTML=mv((eq-bm)/CAP*100,1,' pts');
  $('clk').textContent=over?'Market closed':!playing?'Pre-market':INTRA?`${paused?'Paused · ':''}${hhmm()} New York · bar ${day+1} of ${DAYS}`:`${paused?'Paused · ':''}${when(day)} of ${MONTHS>24?MONTHS/12+' years':MONTHS+' months'} · ${hhmm()}`;$('clock').classList.toggle('live',playing&&!paused&&!over);
  $('chSym').textContent=k;$('tkSym').textContent=k;
  const bid=p*(1-HALF),ask=p*(1+HALF);$('bid').textContent=f(bid);$('ask').textContent=f(ask);
  // depth and prints: invented around the live price
  const tk=Math.max(Math.pow(10,-DP[k]),+(p*.0002).toFixed(DP[k])),slot=Math.floor(now/700),hsh=(i,s)=>{let x=(i*7919+s*104729+slot*31+k.charCodeAt(0)*977)>>>0;x^=x<<13;x>>>=0;x^=x>>17;x^=x<<5;return ((x>>>0)%900+80)*(1+i*.25)};
  const A=[],B=[];let ca=0,cb=0;for(let i=0;i<9;i++){ca+=hsh(i,1);cb+=hsh(i,2);A.push([ask+i*tk,hsh(i,1),ca]);B.push([bid-i*tk,hsh(i,2),cb])}const mxc=Math.max(ca,cb);
  $('dom').innerHTML=A.slice().reverse().map(r=>`<div class="row ra"><i style="width:${r[2]/mxc*100}%"></i><span>${f(r[0])}</span><span>${kfmt(r[1])}</span></div>`).join('')+`<div class="sp">${f(p)}<span>spread ${f(ask-bid)}</span></div>`+B.map(r=>`<div class="row rb"><i style="width:${r[2]/mxc*100}%"></i><span>${f(r[0])}</span><span>${kfmt(r[1])}</span></div>`).join('');
  if(playing&&!paused&&!over){const n=1+Math.floor(Math.random()*3);for(let i=0;i<n;i++){const pr=p+(Math.floor(Math.random()*3)-1)*tk;prints.unshift({t:hhmm()+':'+String(Math.floor(Math.random()*60)).padStart(2,'0'),p:pr,s:Math.round(Math.exp(Math.random()*3)*20),d:pr>lastPrint?1:pr<lastPrint?-1:0});lastPrint=pr}prints.length=Math.min(prints.length,40)}
  $('ts').innerHTML=prints.map(r=>`<div class="row"><span>${r.t}</span><span class="${r.d>0?'tup':r.d<0?'tdn':''}">${f(r.p)}</span><span>${r.s}</span></div>`).join('');
  const pos=SY.filter(s=>P[s.k].u);$('nPos').textContent=(pos.length+DV.length)||'';
  if(curTab==='pos')TP('pos').innerHTML=pos.length?`<table class="tgr"><thead><tr><th>Market</th><th>Side</th><th class="rt">Qty</th><th class="rt">Avg</th><th class="rt">Last</th><th class="rt">P&amp;L</th><th class="rt">%</th><th class="rt">Stop</th><th class="rt">Target</th><th></th></tr></thead><tbody>${pos.map(s=>{const q=P[s.k],v=px(s.k),pl=q.u*(v-q.avg);return `<tr><td><b>${s.k}</b></td><td><span class="${q.u>0?'tagL':'tagS'}">${q.u>0?'LONG':'SHORT'}</span></td><td class="rt">${fmt(Math.abs(q.u))}</td><td class="rt">${F(s.k,q.avg)}</td><td class="rt">${F(s.k,v)}</td><td class="rt">${mvU(pl)}</td><td class="rt">${mv((v/q.avg-1)*100*Math.sign(q.u))}</td><td class="rt">${q.sl?F(s.k,q.sl)+(q.trail?' ↟':''):'—'}</td><td class="rt">${q.tp?F(s.k,q.tp):'—'}</td><td class="rt"><button class="x" data-half="${s.k}" title="Close half">½</button><button class="x" data-close="${s.k}">Close</button></td></tr>`}).join('')}</tbody></table>`:(DV.length?'':'<p class="empty">No open positions. Pick a market, set a quantity, and buy or sell: selling with no position opens a short.</p>');if(curTab==='pos'&&DV.length)TP('pos').insertAdjacentHTML('beforeend',dvPosHtml());if(curTab==='opt'||curTab==='fut')dvRender();
  if(CAL.length)calTick();
  if(curTab==='acc')drawAcct();
  ticket();
  if(dirty){dirty=false;
    $('nOrd').textContent=WO.length||'';TP('ord').innerHTML=WO.length?`<table class="tgr"><thead><tr><th>Order</th><th>Placed</th><th>Market</th><th>Side</th><th>Type</th><th class="rt">Qty</th><th class="rt">Price</th><th>Valid</th><th>OCO</th><th></th></tr></thead><tbody>${WO.map((o,i)=>`<tr><td class="mut">${o.id}</td><td class="mut">${when(o.d)}</td><td><b>${o.k}</b></td><td>${o.sd>0?'Buy':'Sell'}</td><td>${OTN[o.ot]}${o.ot==='STL'?' → '+F(o.k,o.limit):o.ot==='TRL'?' by '+F(o.k,o.dist):''}</td><td class="rt">${fmt(o.q)}</td><td class="rt">${F(o.k,o.price)}</td><td>${o.tif}</td><td>${o.oco?'Yes':'—'}</td><td class="rt"><button class="x" data-cancel="${i}">Cancel</button></td></tr>`).join('')}</tbody></table>`:'<p class="empty">No working orders. Limit, stop and trailing orders wait here until the price reaches them; drag their line on the chart to change the price.</p>';
    $('nFil').textContent=fills.length||'';TP('fil').innerHTML=fills.length?`<table class="tgr"><thead><tr><th>Order</th><th>When</th><th>Market</th><th>Side</th><th>Type</th><th class="rt">Qty</th><th class="rt">Price</th><th class="rt">Value</th><th class="rt">Fee</th><th class="rt" title="What the spread and any slippage cost against the last price">Spread, slip</th><th class="rt">Result</th></tr></thead><tbody>${fills.map(x=>`<tr><td class="mut">${x.id}</td><td class="mut">${INTRA?x.t:when(x.d)+' '+x.t}</td><td><b>${x.k}</b></td><td>${x.sd>0?'Buy':'Sell'}</td><td>${x.tag}</td><td class="rt">${fmt(x.q)}</td><td class="rt">${F(x.k,x.price)}</td><td class="rt">${usd(x.q*x.price*(x.m||1),0)}</td><td class="rt">${usd(x.fee)}</td><td class="rt mut">${x.slip==null?'—':usd(x.slip)}</td><td class="rt">${x.res==null?'—':mvU(x.res)}</td></tr>`).join('')}</tbody></table>`:'<p class="empty">No fills yet.</p>';
    $('nTrd').textContent=trades.length||'';TP('trd').innerHTML=trades.length?`<table class="tgr"><thead><tr><th>Market</th><th>Side</th><th class="rt">Qty</th><th class="rt">Entry</th><th class="rt">Exit</th><th>Opened</th><th class="rt">${INTRA?'Bars':'Days'}</th><th>Exit by</th><th class="rt">Result</th><th>Journal</th></tr></thead><tbody>${trades.map((t,i)=>`<tr><td><b>${t.k}</b></td><td><span class="${t.sd>0?'tagL':'tagS'}">${t.sd>0?'LONG':'SHORT'}</span></td><td class="rt">${fmt(t.q)}</td><td class="rt">${F(t.k,t.entry)}</td><td class="rt">${F(t.k,t.exit)}</td><td class="mut">${when(t.d0)}</td><td class="rt">${t.d1-t.d0}</td><td>${t.how}</td><td class="rt">${mvU(t.res)}</td><td><input data-note="${i}" value="${esc(t.note)}" placeholder="Why did you take it? What did you learn?" maxlength="120"></td></tr>`).join('')}</tbody></table>`:'<p class="empty">Closed trades land here with their result and your note. Write why you took each one: the review reads them back to you.</p>'}
}
// the day's calendar (invented sessions): a word before the news that matters, the figure when it comes out
const CSH={'Factory activity (PMI)':'PMI','Consumer confidence':'Confidence','Jobless claims':'Claims','Retail sales, month':'Retail','Consumer prices, year':'CPI','Housing starts':'Housing','Treasury auction, 10 years':'Auction','Services activity (PMI)':'Services','Factory orders, month':'Orders','Central bank minutes':'Minutes'};
const calClock=m=>{const t=570+m;return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
function calTick(){if(!ready)return;const cur=Math.floor(LAST());let ch=false;
  CAL.forEach(e=>{if(!LIVE&&e.act==null&&cur>=e.m){e.act=e.real==null?'':e.real}
    if(!e.warned&&e.w>=2&&cur>=e.m-5&&cur<e.m&&playing&&!over){e.warned=true;toast('In five minutes',`${e.n} at ${calClock(e.m)}`)}
    if(e.act!=null&&!e.told){e.told=true;ch=true;if(cur-e.m<3&&!over)toast(e.n,e.act?`${e.act}, expected ${e.exp}`:'Out now');beep(880,.06)}});
  if(curTab==='cal'&&(ch||TP('cal').dataset.m!==String(cur))){TP('cal').dataset.m=cur;
    TP('cal').innerHTML=`<table class="tgr"><thead><tr><th>Time</th><th>Release</th><th>Weight</th><th class="rt">Expected</th><th class="rt">Previous</th><th class="rt">Actual</th><th></th></tr></thead><tbody>${CAL.map(e=>{const left=e.m-cur;
      return `<tr${left>0&&left<=10?' class="calnext"':''}><td>${calClock(e.m)}</td><td>${e.n}</td><td class="calw">${'●'.repeat(e.w)}<i>${'●'.repeat(3-e.w)}</i></td><td class="rt">${e.exp??'—'}</td><td class="rt">${e.prev??'—'}</td><td class="rt"><b>${e.act==null?'—':e.act||'—'}</b></td><td class="mut">${e.act!=null?'out':left<=60?'in '+left+' min':'later'}</td></tr>`}).join('')}</tbody></table><p class="calsrc">Invented, like the day's prices: when each release comes is known, not what it says or which of them the market will care about.</p>`}}
function drawAcct(){const c=$('cvA'),g=c.getContext('2d'),W=c.clientWidth,H=c.clientHeight;if(!W||!H)return;fit(c,g,W,H);
  const e=[CAP,...eqHist,equity()],b=[CAP];for(let i=0;i<eqHist.length;i++)b.push(bmAt(i));b.push(bmNow());
  const lo=Math.min(...e,...b),hi=Math.max(...e,...b),pad=(hi-lo)*.1||100,pw=W-70,X=i=>e.length<2?0:i/(e.length-1)*pw,Y=v=>8+(1-(v-(lo-pad))/((hi+pad)-(lo-pad)))*(H-16);
  g.font='400 10px Inter, sans-serif';g.textBaseline='middle';[lo,CAP,hi].forEach(v=>{const y=Math.round(Y(v))+.5;g.strokeStyle='rgba(242,243,243,.07)';g.beginPath();g.moveTo(0,y);g.lineTo(pw,y);g.stroke();g.fillStyle='#8a9093';g.fillText(usd(v,0),pw+6,y)});
  g.setLineDash([4,3]);g.strokeStyle='#8a9093';g.lineWidth=1.2;g.beginPath();b.forEach((v,i)=>i?g.lineTo(X(i),Y(v)):g.moveTo(X(i),Y(v)));g.stroke();g.setLineDash([]);
  g.strokeStyle='#f2f3f3';g.lineWidth=1.6;g.beginPath();e.forEach((v,i)=>i?g.lineTo(X(i),Y(v)):g.moveTo(X(i),Y(v)));g.stroke();
  g.fillStyle='#f2f3f3';g.fillText('Your account',8,12);g.fillStyle='#8a9093';g.fillText(BMLAB+' (dashed)',86,12);
  let pk=-1,dd=0;e.forEach(v=>{pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)});const w=trades.filter(t=>t.res>0).length;
  $('accKv').innerHTML=[['Equity',usd(e[e.length-1])],['Deepest fall',mv(dd*100,1)],['Commissions',usd(fees)],['Interest and borrow',mvU(fin)],['Closed trades',trades.length?`${w} of ${trades.length} at a gain`:'—'],['Highest leverage',fmt(maxLev)+'×']].map(([a,v])=>`<dt>${a}</dt><dd>${v}</dd>`).join('')}
function num(id){const v=parseFloat($(id).value.replace(/,/g,''));return isFinite(v)&&v>0?v:null}
function build(){const a=num('opx'),o={k:sel,sd:side,q:num('qty'),ot:otype,tif,oco:$('oco').checked,sl:num('osl'),tp:num('otp'),tp1:num('otp1'),tp1p:+$('otp1p').value/100};if(otype==='TRL')o.dist=a;else if(otype!=='MKT')o.price=a;if(otype==='STL')o.limit=num('olm');return o}
function valid(o){if(!playing||over)return 'The market is closed.';if(!(o.q>0))return 'Enter a quantity.';if(o.ot==='TRL'&&!(o.dist>0))return 'Enter the trailing distance.';if(o.ot!=='MKT'&&o.ot!=='TRL'&&!(o.price>0))return 'Enter a price.';if(o.ot==='STL'&&!(o.limit>0))return 'Enter the limit price.';return ''}
const descr=o=>`${o.sd>0?'Buy':'Sell'} ${fmt(o.q||0)} ${o.k} ${o.ot==='MKT'?'at market':o.ot==='TRL'?'trailing by '+(o.dist?F(o.k,o.dist):''):OTN[o.ot]+' '+(o.price?F(o.k,o.price):'')}`;
function ticket(){
  if(!ready)return;const o=build(),p=px(sel),q=o.q||0,price=o.ot==='MKT'||o.ot==='TRL'?p*(1+side*HALF):(o.price||p),eq=equity(),u1=P[sel].u+side*q,g1=gross()-Math.abs(P[sel].u)*p+Math.abs(u1)*p;
  $('sum').innerHTML=[['Order value',usd(q*price,0)],['Commission',usd(q?Math.max(1,q*price*COMM):0)],['Position after',u1?`${u1>0?'Long':'Short'} ${fmt(Math.abs(u1))}`:'Flat'],['Leverage after',fmt(eq>0?g1/eq:0)+'×']].map(([a,v])=>`<dt>${a}</dt><dd>${v}</dd>`).join('');
  const b=$('send');b.className='go '+(side>0?'buy':'sell');b.textContent=descr(o);b.disabled=!playing||over;
  $('bBuy').setAttribute('aria-pressed',side>0);$('bSell').setAttribute('aria-pressed',side<0)}
function setType(t){if(!ready)return;otype=t;root.querySelectorAll('[data-ot]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.ot===t));$('opx').disabled=t==='MKT';$('olmRow').hidden=t!=='STL';
  $('pxLab').textContent={MKT:'Price',LMT:'Limit price',STP:'Stop price',STL:'Stop price',TRL:'Trail by'}[t];const p=px(sel);
  $('opx').value=t==='MKT'?'':t==='TRL'?(ind(sel).atr[Math.max(0,LAST()-1)]*2||p*.02).toFixed(DP[sel]):p.toFixed(DP[sel]);if(t==='STL')$('olm').value=p.toFixed(DP[sel]);$('opx').placeholder=t==='MKT'?'market':''}
function submit(o){const e=place(o);$('err').textContent=e||'';if(!e){$('osl').value='';$('otp').value='';$('otp1').value=''}frame0()}
function send(){sendO(build())}
function sendO(o){const e=valid(o);$('err').textContent=e;if(e)return;if($('one').checked){submit(o);return}
  pend=o;const p=px(o.k),val=o.q*(o.price||p);$('dlgT').textContent=descr(o);
  $('dlgSum').innerHTML=[['Market',`${o.k} · ${NAME[o.k]}`],['Type',OTN[o.ot]+(o.ot==='STL'?', limit '+F(o.k,o.limit):'')],['Estimated value',usd(val,0)],['Commission',usd(Math.max(1,val*COMM))],['Stop loss / take profit',`${o.sl?F(o.k,o.sl):'none'} / ${o.tp?F(o.k,o.tp):'none'}`],['Valid',o.tif==='DAY'?'This session only':'Until cancelled'],['OCO',o.oco?'Yes':'No']].map(([a,v])=>`<dt>${a}</dt><dd>${v}</dd>`).join('');
  $('dlgOk').className='ok '+(o.sd>0?'buy':'sell');$('dlgNote').value='';// the clock waits while the order is read and confirmed: the price on the window is the price you get
  dlgHeld=!paused;if(dlgHeld)setPause(true);$('dlg').hidden=false;setTimeout(()=>$('dlgNote').focus(),0)}
let dlgHeld=false;
const closeDlg=ok=>{$('dlg').hidden=true;const o=pend;pend=null;if(ok&&o){o.note=$('dlgNote').value.trim();submit(o)}if(dlgHeld){dlgHeld=false;setPause(false)}};
$('dlgOk').onclick=()=>closeDlg(true);$('dlgNo').onclick=()=>closeDlg(false);
$('dlg').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')closeDlg(true);else if(e.key==='Escape')closeDlg(false)});
const sizeQty=()=>{const v=equity()*.2/px(sel);$('qty').value=v>=100?String(Math.round(v)):v.toFixed(2)};
function pick(k){if(!D[k]||k===sel)return;const j=minis.indexOf(k);if(j>=0)minis[j]=sel;sel=k;selDraw=-1;draft=null;sizeQty();if(otype!=='MKT')setType(otype);dirty=true;frame0()}

// ---------- loop ----------
function frame(t){if(playing&&!over){if(!paused){const dt=Math.min(.25,(t-lastT)/1000);
    // a live session runs at the server's pace: the clock never passes the last bar received, and catches up when it is behind
    if(LIVE){const lim=have-(day+frac)-(have>=DAYS?0:1e-4);if(lim>0)advance(Math.min(lim,dt*1000/lgDT*(lim>1.6?2.5:1)))}
    else advance(dt*speed*SPM);if((hold&&autoPause||alertHit)&&!over&&!LIVE)setPause(true);alertHit=false}lastT=t;if(!over){draw();if(t-lastUi>110){lastUi=t;ui(t)}}requestAnimationFrame(frame)}}
function frame0(){draw();ui(performance.now())}
function episodeFor(from,to){let best=null,most=-1;const a=from.getUTCFullYear()*12+from.getUTCMonth(),b=to.getUTCFullYear()*12+to.getUTCMonth();
  (CFG.episodes[primary]||[]).forEach(e=>{const ea=+e.from.slice(0,4)*12+ +e.from.slice(5,7)-1,eb=+e.to.slice(0,4)*12+ +e.to.slice(5,7)-1,o=Math.min(b,eb)-Math.max(a,ea);if(o>most){most=o;best=e}});return best}
// ---------- the close: rivals on the same days, a guess, then the period named and dated ----------
// What rules and chance made of the same sessions. Holding the benchmark; the 200-day rule (in the benchmark when it
// closed above its 200-day average the day before, in cash when below); every market in equal parts; and 1,000
// random traders who each take your trades again (their size, their length, their side) on random days and markets.
function rivals(eq){
  const c=D[BM].c,o0=D[BM].o[0],ma=ind(BM).sma200,rr=(k,i)=>i?D[k].c[i]/D[k].c[i-1]-1:D[k].c[0]/D[k].o[0]-1;
  const run=f=>{let v=CAP,pk=CAP,dd=0;for(let i=0;i<DAYS;i++){v*=1+f(i);pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)}return {ret:(v/CAP-1)*100,dd:dd*100}};
  let pk=-1,dd=0;[CAP,...eqHist].forEach(v=>{pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)});
  const list=[{n:'You',you:true,ret:(eq/CAP-1)*100,dd:dd*100},Object.assign({n:PANIC?'Holding on':INTRA?'Holding the S&P 500 from the open':'Holding the S&P 500'},run(i=>rr(BM,i)))];
  let was=true;list.push(Object.assign({n:INTRA?'The 200-bar rule':'The 200-day rule',h:INTRA?'In the market while the bar before closed above the average of the last 200 bars, in cash while below':'In the market while it closed above its 200-day average the day before, in cash at 2% a year while below'},
    run(i=>{const inM=i===0||ma[i-1]==null||c[i-1]>=ma[i-1],cost=inM!==was?.0003:0;was=inM;return (inM?rr(BM,i):RATE/STEPS)-cost})));
  if(SY.length>1)list.push(Object.assign({n:`${SY.length} markets in equal parts`,h:'Every market on the watchlist, a share each, rebalanced every session'},run(i=>SY.reduce((t,x)=>t+rr(x.k,i),0)/SY.length)));
  const mine=trades.filter(t=>!(PANIC&&t.d0===0&&t.k===BM&&t.how==='CLOSE'));let luck=null;
  if(!PANIC&&mine.length){const you=(trades.reduce((t,x)=>t+x.res,0)-fees)/CAP*100,vals=[];
    for(let n=0;n<1000;n++){let v=0;for(const t of mine){const L=Math.max(1,Math.min(DAYS-1,t.d1-t.d0)),k=SY[Math.floor(Math.random()*SY.length)].k,d0=Math.floor(Math.random()*(DAYS-L)),sz=t.w*CAP;
      v+=sz*(D[k].c[d0+L]/D[k].c[d0]-1)*t.sd-2*Math.max(1,sz*COMM)}vals.push(v/CAP*100)}
    vals.sort((x,y)=>x-y);let below=0;vals.forEach(v=>{if(v<you-1e-9)below++});
    luck={you,vals,below,word:below>=900?'Skill':'Luck',med:vals[500]};list.push({n:'The median random trader',h:'Trades only, without interest on cash',ret:luck.med,dd:null})}
  return {list:list.sort((x,y)=>y.ret-x.ret),luck}}
function drawLuck(cv,L){const g=cv.getContext('2d'),W=cv.clientWidth,H=cv.clientHeight;if(!W||!H)return;fit(cv,g,W,H);
  const lo=Math.min(L.vals[0],L.you),hi=Math.max(L.vals[999],L.you),sp=(hi-lo)||1,N=44,bins=new Array(N).fill(0);L.vals.forEach(v=>bins[Math.min(N-1,Math.floor((v-lo)/sp*N))]++);
  const mx=Math.max(...bins),X=v=>(v-lo)/sp*(W-2)+1,base=H-14;g.fillStyle='rgba(242,243,243,.28)';bins.forEach((n,i)=>{const h=n/mx*(base-14);g.fillRect(i/N*(W-2)+1,base-h,(W-2)/N-1,h)});
  g.strokeStyle='#2b2f33';g.beginPath();g.moveTo(0,base+.5);g.lineTo(W,base+.5);g.stroke();
  const x=Math.round(X(L.you))+.5;g.strokeStyle='#f2f3f3';g.lineWidth=1.5;g.beginPath();g.moveTo(x,6);g.lineTo(x,base);g.stroke();
  g.font='600 10px Inter, sans-serif';g.fillStyle='#f2f3f3';g.textBaseline='top';g.textAlign=x>W-60?'right':'left';g.fillText('You '+sgn(L.you,1,'%'),x+(x>W-60?-5:5),2);
  g.font='400 10px Inter, sans-serif';g.fillStyle='#8a9093';g.textBaseline='alphabetic';g.textAlign='left';g.fillText(sgn(lo,1,'%'),0,H-2);g.textAlign='right';g.fillText(sgn(hi,1,'%'),W,H-2)}
// The chart once the period is named: real dates along the foot, the episodes that began in it, and each market's
// high, low, best and worst session with its date.
let EVT=[];const MARKS={};
function buildEvents(){EVT=[];const at=m=>{const t=Date.parse(m+'-01T00:00:00Z');if(t<=DATES[0].getTime())return 0;for(let i=1;i<DAYS;i++)if(DATES[i].getTime()>=t)return i;return -1},cap=x=>x.charAt(0).toUpperCase()+x.slice(1);
  (CFG.episodes[primary]||[]).forEach(e=>{const i=at(e.from),j=at(e.to);if(i>0&&i<DAYS-8)EVT.push({i,txt:cap(e.title)});else if(i===0&&j!==0)EVT.unshift({i:0,txt:cap(e.title)})})}
function marksOf(k){if(MARKS[k])return MARKS[k];const g=D[k];let hi=0,lo=0,up=1,dn=1;const ch=i=>g.c[i]/g.c[i-1]-1;
  for(let i=1;i<DAYS;i++){if(g.c[i]>g.c[hi])hi=i;if(g.c[i]<g.c[lo])lo=i;if(ch(i)>ch(up))up=i;if(ch(i)<ch(dn))dn=i}
  return MARKS[k]=[{i:hi,top:true,txt:`High ${when(hi)} · ${fmt(g.c[hi]/g.f,DP[k])}`},{i:lo,top:false,txt:`Low ${when(lo)} · ${fmt(g.c[lo]/g.f,DP[k])}`},
    {i:up,top:true,txt:`${INTRA?'Sharpest rise':'Best day'} ${when(up)} ${sgn(ch(up)*100,INTRA?2:1,'%')}`},{i:dn,top:false,txt:`${INTRA?'Sharpest fall':'Worst day'} ${when(dn)} ${sgn(ch(dn)*100,INTRA?2:1,'%')}`}]}
function drawReveal(S,X,Y,startI,ve,pw,padT,pH){ctx.save();ctx.font='500 10px Inter, sans-serif';ctx.textBaseline='middle';
  EVT.forEach((e,n)=>{if(e.i<startI||e.i>ve)return;const x=Math.round(X(e.i))+.5,y=padT+8+(n%2)*13;if(e.i>0){ctx.strokeStyle=C('rgba(242,243,243,.3)');ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x,padT);ctx.lineTo(x,padT+pH);ctx.stroke();ctx.setLineDash([])}
    const w=ctx.measureText(e.txt).width+10,lx=Math.min(x+3,pw-w-2);ctx.fillStyle=C('#000');ctx.fillRect(lx,y-7,w,14);ctx.fillStyle=C('#f2f3f3');ctx.textAlign='left';ctx.fillText(e.txt,lx+5,y+.5)});
  marksOf(sel).forEach(m=>{if(m.i<startI||m.i>ve)return;const x=X(m.i),y=Y(m.top?S.H(m.i):S.L(m.i)),ty=y+(m.top?-13:13),w=ctx.measureText(m.txt).width+8,lx=Math.max(2,Math.min(x-w/2,pw-w-2));
    ctx.strokeStyle=C('#a3a8aa');ctx.beginPath();ctx.moveTo(x,y+(m.top?-2:2));ctx.lineTo(x,ty+(m.top?6:-6));ctx.stroke();ctx.fillStyle=C('rgba(0,0,0,.85)');ctx.fillRect(lx,ty-7,w,14);ctx.fillStyle=C('#a3a8aa');ctx.textAlign='left';ctx.fillText(m.txt,lx+4,ty+.5)});
  ctx.restore()}
function finish(){WO.length=0;alerts.length=0;const acted=fills.filter(x=>x.tag!=='OPEN').length;lgLocal=true;SY.forEach(s=>{if(P[s.k].u)closePos(s.k,'CLOSE',D[s.k].c[DAYS-1])});if(DV.length)dvCloseAll(true);lgLocal=false;over=true;playing=false;dirty=true;
  const eq=equity(),bm=bmAt(DAYS-1),pts=(eq-bm)/CAP*100,ret=(eq/CAP-1)*100,from=DATES[0],to=DATES[DAYS-1],name=MK[primary].name,pkD=PANIC?new Date(rawP.t[crash.peak]):null;
  const ep=INV?null:episodeFor(PANIC?pkD:from,PANIC?new Date(rawP.t[crash.low]):to),period=PANIC?monthYear(pkD):INV?'an invented session':INTRA?ETL.format(from):monthYear(from)+' to '+monthYear(to),G=rivals(eq);
  let word='';
  if(PANIC){word=!acted?'Steady':pts>.05?'Well timed':pts<-.05?'Panic':'Even';$('endRes').textContent=word;
    $('endSum').innerHTML=`You finished ${Math.abs(pts)<.05?'level with holding on':mv(pts,1,' pts')+(pts>0?' ahead of holding on':' behind holding on')}${acted?'':': you never sold'}.`}
  else{word=G.luck?G.luck.word:'';$('endRes').innerHTML=mv(ret);
    $('endSum').innerHTML=`You close at ${usd(eq,0)}: ${mv(pts,1,' pts')} against holding the S&amp;P 500, which returned ${mv((bm/CAP-1)*100)}.`}
  if(mode==='league')leagueSend();
  const games=saveGame({t:Date.now(),mode,market:primary,day:todayIso(),from:INV?(LIVE?'league':'inv-'+invSeed):INTRA?etDay(from.getTime()):iso(PANIC?pkD:from),to:INV?'':INTRA?etDay(to.getTime()):iso(to),len:MONTHS,pts:+pts.toFixed(1),ret:+ret.toFixed(1),v:word});
  const R={ep,period,pts,ret,word,games,name,G,eq,bm};
  // an invented session has no day to guess: it is named at once
  if(INV){$('guess').hidden=true;$('endMore').hidden=true;$('end').hidden=false;reveal(R,null);const er=$('endRes');if(er.focus)er.focus({preventScroll:true});return}
  // which years were these? one right answer among three from other times
  const y0=INTRA?sessI:(PANIC?pkD:from).getUTCFullYear(),lab=y=>INTRA?ETS.format(SESS[y].t):PANIC?String(y):y+'–'+String(y+Math.round(MONTHS/12)).slice(2),first=new Date(rawP.t[0]).getUTCFullYear()+1,lastY=new Date(rawP.t[rawP.t.length-1]).getUTCFullYear()-Math.ceil(MONTHS/12);
  const pool=PANIC?crashes(rawP).map(x=>new Date(rawP.t[x.peak]).getUTCFullYear()):[],ys=[y0];let tries=0;
  while(ys.length<4&&tries++<400){const y=INTRA?Math.floor(Math.random()*SESS.length):pool.length&&tries<60?pool[Math.floor(Math.random()*pool.length)]:first+Math.floor(Math.random()*(lastY-first+1));if(ys.every(z=>Math.abs(z-y)>=(INTRA?1:PANIC?2:5)))ys.push(y)}
  ys.sort((x,y)=>x-y);$('guessQ').textContent=INTRA?'Before you read on: which day was this?':PANIC?'Before you read on: which crash was this? It began in…':MONTHS<12?'Before you read on: which year was this?':'Before you read on: which years were these?';
  $('guessOpts').innerHTML=ys.map(y=>`<button type="button" data-guess="${y}">${!INTRA&&MONTHS<12&&!PANIC?y:lab(y)}</button>`).join('');
  const done=pick=>{if(revealed)return;const right=pick===y0;root.querySelectorAll('[data-guess]').forEach(b=>{b.disabled=true;b.classList.add(+b.dataset.guess===y0?'right':+b.dataset.guess===pick?'wrong':'off')});reveal(R,pick==null?null:right)};
  root.querySelectorAll('[data-guess]').forEach(b=>b.onclick=()=>done(+b.dataset.guess));$('guessSkip').onclick=()=>done(null);
  $('guess').hidden=false;$('endMore').hidden=true;$('end').hidden=false;frame0();const er=$('endRes');if(er.focus)er.focus({preventScroll:true})}
function reveal(R,right){revealed=true;R.right=right;
  try{const all=loadGames();if(all[0]&&all[0].t===R.games[0].t){all[0].g=right;localStorage.setItem(STORE,JSON.stringify(all));R.games=all}}catch(e){}
  const L=R.G.luck,ep=R.ep;$('guessSkip').hidden=true;$('guessQ').textContent=right==null?'':right?'Right.':'Not quite.';
  $('endTxt').innerHTML=`${PANIC?'This was':'You traded'} <b>${R.period}</b>${ep?': '+esc(ep.title):''}.`+(L?` <b>${L.word}</b>: your trades beat ${L.below.toLocaleString('en-US')} of 1,000 random traders who traded as often, as long and as large.`:'');
  $('endMore').hidden=false;$('tag').textContent=R.period;vSpan=DAYS;follow=true;syncRange();buildEvents();dirty=true;review(R.eq,R.bm,R);$('revTab').hidden=false;frame0()}
// the session in its real figures, once it is named
function sessLine(){const g=D[BM],f=g.f,o=g.o[0]/f,c=g.c[DAYS-1]/f;let h=-Infinity,l=Infinity;for(let i=0;i<DAYS;i++){h=Math.max(h,g.h[i]);l=Math.min(l,g.l[i])}
  return `<p>The S&amp;P 500 opened at ${fmt(o)} and closed at ${fmt(c)}, ${mv((c/o-1)*100)} on the session and ${mv((g.c[DAYS-1]/g.pc0-1)*100)} on the close before, between ${fmt(l/f)} and ${fmt(h/f)}.</p>`}
// How you traded (owner-approved mock, 3 Dec 2026): the session's numbers when the bell rings
function statsBlock(){if(!trades.length)return '';
  const T=trades.slice().sort((a,b)=>a.d1-b.d1),w=T.filter(t=>t.res>0),l=T.filter(t=>t.res<=0),sum=a=>a.reduce((x,t)=>x+t.res,0),
    gw=sum(w),gl=-sum(l),pf=gl>0?gw/gl:null,net=sum(T);let run=0,worst=0;T.forEach(t=>{run=t.res<=0?run+1:0;worst=Math.max(worst,run)});
  let pk=-Infinity,dd=0;[CAP,...eqHist].forEach(v=>{pk=Math.max(pk,v);dd=Math.min(dd,v-pk)});
  const hold=T.reduce((x,t)=>x+(t.d1-t.d0),0)/T.length,holdS=INTRA?(()=>{const m=Math.round(hold*BMIN);return m>=60?Math.floor(m/60)+' h '+(m%60)+' min':m+' min'})():fmt(hold,0)+' sessions';
  const tile=(a,v)=>`<div><small>${a}</small><b>${v}</b></div>`;
  let html=`<h3>How you traded</h3><div class="rstats">${[tile('Result of the trades',mvU(net)),tile('Trades',T.length),tile('Won',fmt(w.length/T.length*100,0)+'% <span class="mut">'+w.length+' of '+T.length+'</span>'),
    tile('Average win',w.length?mvU(gw/w.length):'—'),tile('Average loss',l.length?mvU(-gl/l.length):'—'),tile('Profit factor',pf==null?'—':fmt(pf)),
    tile('Deepest drawdown',mvU(dd)),tile('Longest losing run',worst),tile('Average hold',holdS),tile('Paid in commissions',mvU(-fees))].join('')}</div>`;
  if(INTRA){const H=[['9:30',0,30],['10:00',30,90],['11:00',90,150],['12:00',150,210],['13:00',210,270],['14:00',270,330],['15:00',330,390]],v=H.map(h=>sum(T.filter(t=>{const m=t.d1*BMIN;return m>=h[1]&&m<h[2]})));
    const mx=Math.max(1,...v.map(Math.abs)),bw=26,gap=16,W=H.length*(bw+gap)+20,z=78;
    html+=`<div class="rstats2"><div><h4>By the hour the trade was closed</h4><svg viewBox="0 0 ${W} 170" style="max-width:${W}px" role="img" aria-label="Result by hour">${v.map((x,i)=>{const h=Math.abs(x)/mx*58,X0=14+i*(bw+gap),y=x>=0?z-h:z,c=x>=0?KU:KD;
      return (x?`<rect x="${X0}" y="${y}" width="${bw}" height="${Math.max(1,h)}" fill="${c}"/><text x="${X0+bw/2}" y="${x>=0?y-6:y+h+14}" text-anchor="middle" class="${x>=0?'tup':'tdn'}">${usdS(x)}</text>`:'')+`<text x="${X0+bw/2}" y="164" text-anchor="middle" class="mut">${H[i][0]}</text>`}).join('')}<line x1="4" x2="${W-4}" y1="${z}" y2="${z}" stroke="currentColor" opacity=".2"/></svg></div>`}
  else html+='<div class="rstats2"><div></div>';
  const ks=[...new Set(T.map(t=>t.k))].map(k=>{const a=T.filter(t=>t.k===k);return [k,a.length,a.filter(t=>t.res>0).length/a.length*100,sum(a)]}).sort((a,b)=>b[3]-a[3]);
  const top=ks.slice().sort((a,b)=>b[1]-a[1])[0][0];
  html+=`<div><h4>By market</h4><table><thead><tr><th>Market</th><th class="rt">Trades</th><th class="rt">Won</th><th class="rt">Result</th></tr></thead><tbody>${ks.map(x=>`<tr><td>${x[0]}</td><td class="rt">${x[1]}</td><td class="rt">${fmt(x[2],0)}%</td><td class="rt">${mvU(x[3])}</td></tr>`).join('')}</tbody></table>
    <p><button type="button" class="kbtn" data-revchart="${top}">Review ${top} on the chart</button> <span class="mut">every buy and sell marked where it happened</span></p></div></div>`;
  return html}
function review(eq,bm,R){
  const LK=R.G.luck;
  const w=trades.filter(t=>t.res>0),l=trades.filter(t=>t.res<=0),av=a=>a.length?a.reduce((t,x)=>t+x.res,0)/a.length:0;
  let pk=-1,dd=0;eqHist.forEach(v=>{pk=Math.max(pk,v);dd=Math.min(dd,v/pk-1)});let bpk=-1,bdd=0;for(let i=0;i<DAYS;i++){const v=D[BM].c[i];bpk=Math.max(bpk,v);bdd=Math.min(bdd,v/bpk-1)}
  const inM=expHist.filter(x=>x>.05).length/Math.max(1,expHist.length)*100,noted=trades.filter(t=>t.note).length;
  const rows=[['Your return',mv((eq/CAP-1)*100)],[BMLAB,mv((bm/CAP-1)*100)],['Your deepest fall',mv(dd*100,1)],[(PANIC?'The market':'S&P 500')+"'s deepest fall",mv(bdd*100,1)],['Highest leverage',fmt(maxLev)+'×'],['Time with a position',fmt(inM,0)+'%'],['Closed trades',trades.length?`${w.length} of ${trades.length} at a gain`:'—'],['Average gain / loss',trades.length?`${w.length?mvU(av(w)):'—'} / ${l.length?mvU(av(l)):'—'}`:'—'],['Commissions',usd(fees)],['Interest and borrow',mvU(fin)]];
  const L=[];trades.forEach(t=>{if(!D[t.k])return;const g=D[t.k],e=Math.min(DAYS-1,t.d1+(INTRA?12:42)),after=(g.c[e]/t.exit-1)*100*t.sd,r=ind(t.k).rsi[Math.max(0,t.d0-1)],nt=t.note?` Your note: “${esc(t.note)}”.`:'';
    if(t.how==='CLOSE')return;
    if(t.res<0&&after>6)L.push([after,`You closed your ${t.k} ${t.sd>0?'long':'short'} ${AT} ${when(t.d1)} at a loss of ${mvU(t.res)}, and it then moved ${mv(after,1)} your way ${INTRA?'within the hour':'in two months'}.${nt}`,t.how==='SL'?'A stop set too tight gets hit by ordinary noise: compare its distance with the ATR.':'Closing after the move against you often locks in the loss just before it turns.']);
    if(t.res>0&&after<-6)L.push([-after,`You closed your ${t.k} ${t.sd>0?'long':'short'} ${AT} ${when(t.d1)} for ${mvU(t.res)}, before it moved ${mv(after,1)} against that side.${nt}`,'Good exit: this is where the result comes from.']);
    if(t.sd>0&&r>70&&t.res<0&&!(PANIC&&t.d0===0&&t.k===BM))L.push([4,`You bought ${t.k} ${AT} ${when(t.d0)} with the RSI at ${fmt(r,0)} and lost ${mvU(t.res)}.${nt}`,'An RSI above 70 says the market is stretched: buying there carries extra risk.'])});
  L.sort((a,b)=>b[0]-a[0]);const out=L.slice(0,4).map(x=>[x[1],x[2]]);
  if(called)out.unshift(['You had a margin call.','Leverage turns a normal fall into a forced sale at the worst moment. Size positions so a 20% move cannot close you out.']);
  if(maxLev>1.5&&!called)out.push([`You ran up to ${fmt(maxLev)}× leverage.`,'It magnifies losses as much as gains: check what your deepest fall would have been at 1×.']);
  if(fees>CAP*.01)out.push([`You paid ${usd(fees)} in commissions.`,'Every order costs the spread and a fee. Trading often rarely beats holding.']);
  if(trades.length>2&&!noted)out.push(['You wrote no journal notes.','A line on why you took each trade is the fastest way to see your own patterns.']);
  if(!out.length)out.push(PANIC?[trades.length?'Nothing stood out in your trades.':'You held on through the whole fall.',trades.length?'Compare when you sold with where the low came: the Account tab draws both lines.':'Holding on is the benchmark every sale has to beat, and most sales in a crash do not.']
    :[trades.length?'Nothing stood out in your trades.':'You never closed a trade.',trades.length?(INTRA?'Try a slower clock, or work a stop and a target on each position.':'Try a longer session, or work a stop and a target on each position.'):'Holding cash earned 2% a year. The benchmark is buying the S&P 500 '+(INTRA?'at the opening bell':'on day one')+'.']);
  // the hidden period, named
  const ep=R.ep,links=(ep?ep.links:[]).map(x=>`<a href="${BASE}${x[1]}">${esc(x[0])}</a>`).join(' · ');
  let fall='';if(PANIC){const c=rawP,pkD=new Date(c.t[crash.peak]),back=crash.back>=0?new Date(c.t[crash.back]):null,yrs=back?(back-pkD)/(365.25*864e5):0;
    fall=`<p><b>From its record on ${longDay(pkD)} the ${esc(R.name)} fell ${Math.abs(Math.round(crash.fall*100))}% by ${monthYear(new Date(c.t[crash.low]))}${back?` and regained its record in ${monthYear(back)}, ${yrs<1.5?Math.max(1,Math.round(yrs*12))+' months':String(Math.round(yrs*10)/10).replace(/\.0$/,'')+' years'} later`:' and has not regained it yet'}.</b> Prices only.</p>`}
  const link=location.origin+location.pathname+'?g='+R.games[0].from+(INTRA?'':'&m='+primary+(PANIC||MONTHS===24?'':'&len='+MONTHS));
  const text=PANIC?`Panic Test by Andra Markets: ${R.word}. I finished ${sgn(R.pts,1,' pts')} against holding on through a hidden ${R.name} crash. Could you hold on?`
    :`Trading Simulator by Andra Markets, ${mode==='daily'?'daily challenge '+longDay(new Date()):(INTRA?'one hidden session':LENS[MONTHS].toLowerCase())}: ${sgn(R.ret,1,'%')} on a paper $100,000, ${sgn(R.pts,1,' pts')} against holding the S&P 500. Can you beat it?`;
  const rec=R.games.reduce((m,x)=>!m||x.pts>m.pts?x:m,null);
  const hist=R.games.slice(0,8).map(x=>{const d=new Date(x.t);return `<tr><td class="mut">${d.getDate()} ${MONTHN[d.getMonth()].slice(0,3)}</td><td>${esc((MK[x.market]||MK[primary]).name)}</td><td>${INTRA?x.from:x.from.slice(0,4)+(PANIC?'':'–'+x.to.slice(2,4))}</td><td class="rt">${PANIC?esc(x.v||''):mv(x.ret,1)}</td><td class="rt">${mv(x.pts,1,' pts')}</td></tr>`}).join('');
  TP('rev').innerHTML=`<div class="rev"><div class="rev__top"><h3>${PANIC?'The crash':INTRA?'The hidden session':'The hidden period'}</h3><p class="rev__per">${PANIC?'This was ':'You traded '}${R.period}${ep?': '+esc(ep.title):''}.</p>${fall}${ep?`<p>${esc(ep.text)}</p>`:''}${INV?'<p>Every price of this session was made up: a day that never happened, drawn minute by minute.</p>':INTRA?sessLine():''}${links?`<p class="rev__links">${links}</p>`:''}</div>
  <div>${LK?`<h3>Skill or luck</h3><p class="rev__word">${LK.word}</p><p class="rev__luck">Your trades made ${mv(LK.you,1)} of the account after costs. 1,000 random traders took the same trades again, with your sizes, your holding times and your sides, on random days and markets: they made between ${mv(LK.vals[0],1)} and ${mv(LK.vals[999],1)}, and you beat ${LK.below.toLocaleString('en-US')} of them. ${LK.word==='Skill'?'Beating nine in ten is more than chance usually gives.':'Chance alone does this well or better more than one time in ten.'}</p><canvas class="rev__hist" data-t="luckCv" role="img" aria-label="What 1,000 random traders made, and where you stand"></canvas>`:''}<h3>Your session against ${PANIC?'holding on':'holding the S&amp;P 500'}</h3><table><tbody>${rows.map(([a,v])=>`<tr><td class="mut">${a}</td><td class="rt">${v}</td></tr>`).join('')}</tbody></table></div>
  <div><h3>Rivals on the same ${INTRA?'session':'days'}</h3><table class="rev__riv"><thead><tr><th>Who</th><th class="rt">Return</th><th class="rt">Deepest fall</th></tr></thead><tbody>${R.G.list.map(x=>`<tr${x.you?' class="you"':''}><td${x.h?` title="${esc(x.h)}"`:''}>${esc(x.n)}</td><td class="rt">${mv(x.ret,1)}</td><td class="rt">${x.dd==null?'—':mv(x.dd,1)}</td></tr>`).join('')}</tbody></table>${R.right==null?'':`<p class="mut">${R.right?'You named the period before it was shown.':'You did not name the period.'} ${R.games.filter(x=>x.g).length} of ${R.games.filter(x=>x.g!=null).length} named so far.</p>`}
${statsBlock()}
  <h3>What to take from it</h3><ol>${out.slice(0,5).map(([a,t])=>`<li><span>${a}<small>${t}</small></span></li>`).join('')}</ol>
  <h3>Share</h3><p class="rev__share">${esc(text)}</p><p class="rev__btns"><a target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}">LinkedIn</a><a target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link)}">X</a><a target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text+' '+link)}">WhatsApp</a><button type="button" data-copy="${esc(link)}">Copy link</button><span class="mut" data-t="copied" role="status"></span></p>
  <h3>Your sessions</h3><table><thead><tr><th>Date</th><th>Market</th><th>${PANIC?'Crash':'Period'}</th><th class="rt">${PANIC?'Result':'Return'}</th><th class="rt">Against ${PANIC?'holding on':'the S&amp;P 500'}</th></tr></thead><tbody>${hist}</tbody></table>
  <p class="mut">Best: ${mv(rec.pts,1,' pts')}, ${esc((MK[rec.market]||MK[primary]).name)} ${rec.from.slice(0,4)}. Saved in this browser only. ${esc(CFG.src)}. Not investment advice.</p></div></div>`;lastLuck=LK}
function exportCsv(){const q=s=>`"${String(s).replace(/"/g,'""')}"`,rows=[['kind','market','side','quantity','entry_or_price','exit','opened','closed','days','type','fee','result','note']];
  trades.slice().reverse().forEach(t=>rows.push(['trade',t.k,t.sd>0?'long':'short',t.q.toFixed(2),t.entry.toFixed(DP[t.k]),t.exit.toFixed(DP[t.k]),when(t.d0),when(t.d1),t.d1-t.d0,t.how,'',t.res.toFixed(2),t.note]));
  fills.slice().reverse().forEach(x=>rows.push(['fill',x.k,x.sd>0?'buy':'sell',x.q.toFixed(2),x.price.toFixed(DP[x.k]),'',when(x.d)+' '+x.t,'','',x.tag,x.fee.toFixed(2),x.res==null?'':x.res.toFixed(2),'']));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(r=>r.map(q).join(',')).join('\n')],{type:'text/csv'}));a.download='andra-terminal-session.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast('Exported',`${trades.length} trades and ${fills.length} fills.`)}

// ---------- options and futures (owner-approved mock, 3 Dec 2026: docs/proposals/terminal-pro.html) ----------
// Options on any market of the session, priced from the session itself: Black-Scholes on the volatility of the last
// hour, with a smile, expiring at today's close, on Friday or in a month; a hundred units a contract. Futures on the
// S&P 500 and the Nasdaq with their multiplier and margin. Marked at the mid; traded at the bid or the ask; closed
// at the bell (today's options at what they are worth at the close, the rest at their price then). Not in the
// league, whose score the server works out from the instruments it hands out.
const DV=[],DVX={today:0,fri:2,mon:21},DVN={today:'Today',fri:'Friday',mon:'Next month'},FUT={SPX:{m:50,n:'S&P 500 future'},NDX:{m:20,n:'Nasdaq future'}},OM=100,OFEE=.65,FFEE=2.25;
let dvU='SPX',dvEx='today',dvSel=null,dvOn=false;
const ncdf=x=>{const t=1/(1+.2316419*Math.abs(x)),d=.3989423*Math.exp(-x*x/2),p=d*t*(.3193815+t*(-.3565638+t*(1.781478+t*(-1.821256+t*1.330274))));return x>0?1-p:p};
function dvVol(k){const c=D[k].c,i=Math.max(1,Math.min(DAYS-1,Math.floor(day))),r=[];for(let j=Math.max(1,i-59);j<=i;j++)r.push(Math.log(c[j]/c[j-1]));
  if(r.length<5)return .2;const m=r.reduce((a,b)=>a+b,0)/r.length,sd=Math.sqrt(r.reduce((a,b)=>a+(b-m)**2,0)/(r.length-1));return Math.min(1.2,Math.max(.1,sd*Math.sqrt(390/BMIN*252)))}
const dvT=ex=>(Math.max(over?0:1,(DAYS-day-frac)*BMIN)/390+DVX[ex])/252;
const dvIV=(k,K,S)=>{const m=Math.log(K/S);return dvVol(k)*(1+3*Math.abs(m)+(m<0?4*-m:0))};
function bs(S,K,T,v,cp){if(T<=0)return {price:Math.max(0,cp==='C'?S-K:K-S),delta:cp==='C'?(S>K?1:0):(S<K?-1:0),gamma:0,theta:0,vega:0};
  const sd=v*Math.sqrt(T),d1=(Math.log(S/K)+sd*sd/2)/sd,d2=d1-sd,c=S*ncdf(d1)-K*ncdf(d2),pdf=Math.exp(-d1*d1/2)/2.5066282746;
  return {price:Math.max(0,cp==='C'?c:c-S+K),delta:cp==='C'?ncdf(d1):ncdf(d1)-1,gamma:pdf/(S*sd),theta:-S*pdf*v/(2*Math.sqrt(T))/252,vega:S*pdf*Math.sqrt(T)/100}}
const fPx=k=>px(k)*(1+.045*18/365); // a December contract: the index and a little carry
function oq(c){const S=px(c.u),T=c.t==='F'?0:dvT(c.ex),iv=dvIV(c.u,c.K,S),g=bs(S,c.K,T,iv,c.t),hs=Math.max(.01,g.price*.03,S*.00002);return {...g,iv,mid:g.price,bid:Math.max(0,g.price-hs),ask:g.price+hs}}
const dvKey=c=>c.t==='F'?'F:'+c.u:[c.u,c.ex,c.t,c.K].join(':');
const dvName=c=>c.t==='F'?FUT[c.u].n:`${c.u} ${fmt(c.K,c.K<10?2:c.K%1?1:0)} ${c.t==='C'?'call':'put'}, ${DVN[c.ex].toLowerCase()}`;
const dvMark=c=>c.t==='F'?fPx(c.u):oq(c).mid;
function dvValue(){return DV.reduce((t,p)=>t+(p.t==='F'?(fPx(p.u)-p.avg)*p.q*p.m:p.q*dvMark(p)*p.m),0)}
function dvGross(){return DV.reduce((t,p)=>t+(p.t==='F'?Math.abs(p.q)*fPx(p.u)*p.m:p.q>0?p.q*dvMark(p)*p.m:-p.q*p.m*px(p.u)*.15),0)}
function niceStep(x){const e=Math.pow(10,Math.floor(Math.log10(x)));for(const f of [1,2,2.5,5,10])if(f*e>=x)return f*e;return 10*e}
// one trade of n contracts at the bid or the ask (or at `at`, at the close)
function dvTrade(c,sd,n,at,tag){if(!ready||(!over&&(!playing))&&at==null)return;n=Math.round(n);if(!(n>0))return;
  const isF=c.t==='F',m=isF?FUT[c.u].m:OM,mid=isF?fPx(c.u):oq(c).mid,price=at!=null?at:isF?mid*(1+sd*HALF):sd>0?oq(c).ask:oq(c).bid;
  const key=dvKey(c);let p=DV.find(x=>x.key===key);const u0=p?p.q:0,u1=u0+sd*n;
  if(at==null&&Math.abs(u1)>Math.abs(u0)){const eq=equity(),add=isF?n*mid*m:sd>0?n*price*m:n*m*px(c.u)*.15;if(gross()+add>MAXLEV*eq+1){toast('Order rejected',`Not enough buying power for ${n} ${dvName(c)}.`,true);beep(220,.15);return}}
  const fee=n*(isF?FFEE:OFEE),label=isF?c.u+' fut':`${c.u} ${c.K}${c.t}`;DP[label]=DP[c.u]||2;let res=null;
  if(!p){p={...c,key,q:0,avg:0,m,d0:day,label};DV.push(p)}
  if(!u0||Math.sign(u0)===sd){p.avg=(p.avg*Math.abs(u0)+price*n)/(Math.abs(u0)+n);if(!u0)p.d0=day}
  else{const cq=Math.min(n,Math.abs(u0));res=(price-p.avg)*cq*Math.sign(u0)*m;realised+=res;if(isF)cash+=res;
    trades.unshift({k:label,sd:Math.sign(u0),q:cq,entry:p.avg,exit:price,d0:p.d0,d1:Math.min(day,DAYS-1),res,note:'',how:tag||'MKT',w:cq*p.avg*m/Math.max(1,equity()),dv:true});
    if(n>Math.abs(u0)){p.avg=price;p.d0=day}}
  if(!isF)cash-=sd*n*price*m;cash-=fee;fees+=fee;p.q=u1;if(!p.q)DV.splice(DV.indexOf(p),1);
  const id='AM-'+String(++oid).padStart(4,'0');fills.unshift({id,d:Math.min(day,DAYS-1),t:hhmm(),k:label,sd,q:n,price,tag:tag||(isF?'FUT':'OPT'),res,fee,m,slip:Math.abs(price-mid)*n*m});
  if(!over)toast(`${id} filled`,`${sd>0?'Bought':'Sold'} ${n} ${dvName(c)} at ${F(c.u,price)}`);beep(sd>0?880:660);dirty=true;dvDirty=true}
function dvCloseAll(close){DV.slice().forEach(p=>{let at=null;if(close){const S=D[p.u].c[DAYS-1];at=p.t==='F'?S*(1+.045*18/365):p.ex==='today'?Math.max(0,p.t==='C'?S-p.K:p.K-S):dvMark(p)}
  dvTrade(p,-Math.sign(p.q),Math.abs(p.q),at,close?(p.t!=='F'&&p.ex==='today'?'EXPIRY':'CLOSE'):'MKT')})}
// the two tabs
let dvDirty=true,dvLast=0;
function dvSetup(){dvOn=INTRA&&!LIVE&&!PANIC;$('optTab').hidden=$('futTab').hidden=!dvOn;if(!dvOn)return;
  dvU=D.SPX?'SPX':sel;
  TP('opt').innerHTML=`<div class="dvbar"><label>On <select data-t="dvU">${SY.map(s=>`<option value="${s.k}"${s.k===dvU?' selected':''}>${s.k}</option>`).join('')}</select></label>
    <div class="seg" role="group" aria-label="Expiry">${Object.keys(DVN).map(e=>`<button type="button" data-dvex="${e}" aria-pressed="${e===dvEx}">${DVN[e]}</button>`).join('')}</div>
    <label>Contracts <input data-t="dvQ" inputmode="numeric" value="1"></label><span class="mut" data-t="dvInfo"></span></div>
    <div class="dvgrid"><table class="tgr chain"><thead><tr><th class="rt">Delta</th><th class="rt">IV</th><th class="rt">Bid</th><th class="rt">Ask</th><th class="k">Calls · strike · puts</th><th class="rt">Bid</th><th class="rt">Ask</th><th class="rt">IV</th><th class="rt">Delta</th></tr></thead><tbody data-t="dvChain"></tbody></table>
    <div class="dvside" data-t="dvSide"></div></div><p class="calsrc">Click a bid to sell, an ask to buy, a strike to look at it. A contract is 100 units. Priced from this session's own moves; marked at the middle of bid and ask. Today's options settle at the close bell; the rest are sold at their price then.</p>`;
  TP('fut').innerHTML=`<div class="dvbar"><label>Contracts <input data-t="fuQ" inputmode="numeric" value="1"></label><span class="mut">Futures on the indices: a point is worth the multiplier. Margin is 6% of what a contract controls; it counts against your buying power.</span></div>
    <table class="tgr"><thead><tr><th>Future</th><th class="rt">Price</th><th class="rt">Index</th><th class="rt">A point is worth</th><th class="rt">Controls</th><th class="rt">Margin a contract</th><th class="rt">Your position</th><th class="rt">Open P&amp;L</th><th></th></tr></thead><tbody data-t="fuBody"></tbody></table>`;
  $('dvU').onchange=e=>{dvU=e.target.value;dvSel=null;dvDirty=true;dvRender(true)};
  TP('opt').addEventListener('click',e=>{const b=e.target.closest('[data-dvex]');if(b){dvEx=b.dataset.dvex;TP('opt').querySelectorAll('[data-dvex]').forEach(x=>x.setAttribute('aria-pressed',x===b));dvSel=null;dvRender(true)}});
  // prices move under the pointer ten times a second: act on the press, not on the click
  TP('opt').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-dvk]');if(!b)return;e.preventDefault();const c={t:b.dataset.dvt,u:dvU,ex:dvEx,K:+b.dataset.dvk};dvSel={t:c.t,K:c.K};
    const q=Math.max(1,Math.round(+$('dvQ').value||1));if(b.dataset.dvs)dvTrade(c,+b.dataset.dvs,q);dvRender(true)});
  TP('fut').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-fus]');if(!b)return;e.preventDefault();dvTrade({t:'F',u:b.dataset.fuu},+b.dataset.fus,Math.max(1,Math.round(+$('fuQ').value||1)));dvRender(true)});
  TP('pos').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-dvclose]');if(!b)return;e.preventDefault();const p=DV.find(x=>x.key===b.dataset.dvclose);if(p)dvTrade(p,-Math.sign(p.q),Math.abs(p.q));dirty=true})}
function dvRender(force){if(!dvOn||!ready)return;const now=performance.now();if(!force&&now-dvLast<400)return;dvLast=now;
  if(curTab==='opt'){const S=px(dvU),st=niceStep(S*.005),atm=Math.round(S/st)*st,ks=[];for(let i=-4;i<=4;i++)ks.push(+(atm+i*st).toFixed(4));
    if(!dvSel||!ks.includes(dvSel.K))dvSel={t:dvSel?dvSel.t:'C',K:atm};const dp=DP[dvU]>2?DP[dvU]:2,f2=v=>fmt(v,dp);
    $('dvInfo').textContent=`${dvU} ${F(dvU,S)} · volatility ${fmt(dvVol(dvU)*100,1)}% · ${DVN[dvEx].toLowerCase()}`;
    $('dvChain').innerHTML=ks.map(K=>{const c=oq({t:'C',u:dvU,ex:dvEx,K}),p=oq({t:'P',u:dvU,ex:dvEx,K}),sc=dvSel.K===K;
      return `<tr class="${K<=S?'itmc':'itmp'}${Math.abs(K-atm)<1e-9?' atm':''}"><td class="rt">${fmt(c.delta)}</td><td class="rt mut">${fmt(c.iv*100,1)}%</td><td class="rt q" data-dvk="${K}" data-dvt="C" data-dvs="-1">${f2(c.bid)}</td><td class="rt q" data-dvk="${K}" data-dvt="C" data-dvs="1">${f2(c.ask)}</td>
        <td class="k${sc?' sel':''}" data-dvk="${K}" data-dvt="${dvSel.t}">${fmt(K,K%1?1:0)}</td><td class="rt q" data-dvk="${K}" data-dvt="P" data-dvs="-1">${f2(p.bid)}</td><td class="rt q" data-dvk="${K}" data-dvt="P" data-dvs="1">${f2(p.ask)}</td><td class="rt mut">${fmt(p.iv*100,1)}%</td><td class="rt">${fmt(p.delta)}</td></tr>`}).join('');
    const c={t:dvSel.t,u:dvU,ex:dvEx,K:dvSel.K},g=oq(c),n=Math.max(1,Math.round(+$('dvQ').value||1)),cost=g.ask*OM*n,be=c.t==='C'?c.K+g.ask:c.K-g.ask,mine=DV.find(x=>x.key===dvKey(c));
    $('dvSide').innerHTML=`<div class="seg" role="group" aria-label="Call or put"><button type="button" data-dvk="${c.K}" data-dvt="C" aria-pressed="${c.t==='C'}">Call</button><button type="button" data-dvk="${c.K}" data-dvt="P" aria-pressed="${c.t==='P'}">Put</button></div>
      <h4>${dvName(c)}</h4>${payoff(c,g,n)}
      <dl class="kv"><dt>Delta</dt><dd>${fmt(g.delta)}</dd><dt>Gamma</dt><dd>${fmt(g.gamma,3)}</dd><dt>Theta a day</dt><dd>${fmt(g.theta*OM*n,0)}</dd><dt>Vega a point</dt><dd>${fmt(g.vega*OM*n,0)}</dd><dt>Breakeven</dt><dd>${F(dvU,be)}</dd><dt>Yours</dt><dd>${mine?(mine.q>0?'Long ':'Short ')+Math.abs(mine.q):'—'}</dd></dl>
      <div class="dvbtn"><button type="button" class="go buy" data-dvk="${c.K}" data-dvt="${c.t}" data-dvs="1">Buy ${n} at ${f2(g.ask)} · ${usd(cost,0)}</button><button type="button" class="go sell" data-dvk="${c.K}" data-dvt="${c.t}" data-dvs="-1">Sell ${n} at ${f2(g.bid)}</button></div>`}
  if(curTab==='fut')$('fuBody').innerHTML=Object.keys(FUT).filter(k=>D[k]).map(k=>{const f=fPx(k),m=FUT[k].m,p=DV.find(x=>x.key==='F:'+k);
    return `<tr><td><b>${FUT[k].n}</b> <span class="mut">December</span></td><td class="rt">${F(k,f)}</td><td class="rt mut">${F(k,px(k))}</td><td class="rt">${usd(m,0)}</td><td class="rt">${usd(f*m,0)}</td><td class="rt">${usd(f*m*.06,0)}</td><td class="rt">${p?(p.q>0?'Long ':'Short ')+Math.abs(p.q):'—'}</td><td class="rt">${p?mvU((f-p.avg)*p.q*m):'—'}</td>
      <td class="rt"><button type="button" class="kbtn fb" data-fuu="${k}" data-fus="1">Buy</button> <button type="button" class="kbtn fs" data-fuu="${k}" data-fus="-1">Sell</button></td></tr>`}).join('')}
// what the option is worth at expiry (solid) and now (dashed), for n contracts bought at the ask
function payoff(c,g,n){const S=px(c.u),lo=S*.95,hi=S*1.05,W=300,H=90,N=60,prem=g.ask,pts=[],now=[];let mn=Infinity,mx=-Infinity;
  for(let i=0;i<=N;i++){const s=lo+(hi-lo)*i/N,v=(Math.max(0,c.t==='C'?s-c.K:c.K-s)-prem)*OM*n,w=(bs(s,c.K,dvT(c.ex),dvIV(c.u,c.K,s),c.t).price-prem)*OM*n;pts.push([s,v]);now.push([s,w]);mn=Math.min(mn,v,w);mx=Math.max(mx,v,w)}
  const X=s=>8+(s-lo)/(hi-lo)*(W-16),Y=v=>10+(mx-v)/((mx-mn)||1)*(H-24),pl=a=>a.map(([s,v])=>X(s).toFixed(1)+','+Y(v).toFixed(1)).join(' ');
  const maxGain=c.t==='P'?(c.K-prem)*OM*n:null;
  return `<svg class="pay" viewBox="0 0 ${W} ${H}" role="img" aria-label="What the option is worth at expiry"><line x1="0" x2="${W}" y1="${Y(0)}" y2="${Y(0)}" class="z"/><line x1="${X(S)}" x2="${X(S)}" y1="4" y2="${H-8}" class="now"/>
    <polyline points="${pl(now)}" class="dash"/><polyline points="${pl(pts)}" class="exp"/><text x="6" y="${H-2}" class="tdn">−${usd(prem*OM*n,0)} at most</text><text x="${W-6}" y="12" text-anchor="end" class="tup">${maxGain==null?'+ no ceiling':'+'+usd(maxGain,0)+' at most'}</text></svg>`}
function dvPosHtml(){if(!DV.length)return '';return `<table class="tgr"><thead><tr><th>Option or future</th><th>Side</th><th class="rt">Contracts</th><th class="rt">Avg</th><th class="rt">Now</th><th class="rt">P&amp;L</th><th></th></tr></thead><tbody>${DV.map(p=>{const v=dvMark(p),pl=(v-p.avg)*p.q*p.m;
  return `<tr><td><b>${esc(dvName(p))}</b></td><td><span class="${p.q>0?'tagL':'tagS'}">${p.q>0?'LONG':'SHORT'}</span></td><td class="rt">${Math.abs(p.q)}</td><td class="rt">${F(p.u,p.avg)}</td><td class="rt">${F(p.u,v)}</td><td class="rt">${mvU(pl)}</td><td class="rt"><button type="button" class="act" data-dvclose="${p.key}">Close</button></td></tr>`}).join('')}</tbody></table>`}

// ---------- wiring ----------
let lastLuck=null;const tab=t=>{curTab=t;if(t==='cal'){TP('cal').dataset.m='';setTimeout(calTick,0)}root.classList.toggle('rev-open',t==='rev');root.classList.toggle('dv-open',t==='opt');frame0();if(t==='rev'&&lastLuck)setTimeout(()=>{const hc=$('luckCv');if(hc)drawLuck(hc,lastLuck)},0);root.querySelectorAll('[role=tab]').forEach(x=>x.setAttribute('aria-selected',x.dataset.tab===t));['pos','ord','fil','trd','acc','cal','opt','fut','rev'].forEach(z=>TP(z).hidden=z!==t);if(t==='opt'||t==='fut')setTimeout(()=>dvRender(true),0)};
TP('rev').addEventListener('click',e=>{const b=e.target.closest('[data-revchart]');if(!b)return;tab('pos');pick(b.dataset.revchart);const d=root.querySelector('[data-range="0"]');if(d)d.click();frame0()});
const setMax=v=>{root.classList.toggle('max',v);$('max').setAttribute('aria-pressed',v);frame0()};
root.querySelectorAll('[role=tab]').forEach(b=>b.onclick=()=>{if(root.classList.contains('max'))setMax(false);tab(b.dataset.tab);frame0()});
root.addEventListener('click',e=>{const cp=e.target.closest('[data-copy]');if(cp){const done=m=>{const c=$('copied');if(c)c.textContent=m};try{navigator.clipboard.writeText(cp.dataset.copy).then(()=>done('Link copied'),()=>done('Copy the address from the browser bar'))}catch(err){done('Copy the address from the browser bar')}return}
  const t=e.target.closest('[data-sym],[data-close],[data-half],[data-cancel],[data-off],.mini');if(!t||!ready)return;
  if(t.dataset.sym)pick(t.dataset.sym);else if(t.dataset.close){closePos(t.dataset.close);frame0()}else if(t.dataset.half){closePos(t.dataset.half,'MKT',null,.5);frame0()}else if(t.dataset.cancel){WO.splice(+t.dataset.cancel,1);dirty=true;frame0()}else if(t.dataset.off){on.delete(t.dataset.off);saveInd();menu();frame0()}else if(t.dataset.mini)pick(minis[+t.dataset.mini])});
root.addEventListener('input',e=>{const i=e.target.dataset&&e.target.dataset.note;if(i!=null&&trades[+i])trades[+i].note=e.target.value});
const setSpeed=v=>{if(LIVE)return;speed=v;root.querySelectorAll('[data-sp]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.sp===v))};
root.querySelectorAll('[data-sp]').forEach(b=>b.onclick=()=>setSpeed(+b.dataset.sp));
const setPause=v=>{if(!ready||LIVE)return;paused=v;$('pause').textContent=v?'Resume':'Pause';frame0()};
$('pause').onclick=()=>setPause(!paused);
$('step').onclick=()=>{if(!playing||over||LIVE)return;setPause(true);advance(1-frac);frame0()};
$('ap').setAttribute('aria-pressed',autoPause);$('ap').onclick=()=>{autoPause=!autoPause;$('ap').setAttribute('aria-pressed',autoPause);try{localStorage.setItem('andra-term-autopause',autoPause?'1':'0')}catch(e){}};
$('snd').onclick=()=>{sound=!sound;$('snd').setAttribute('aria-pressed',sound);if(sound)beep()};
root.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{type=b.dataset.type;root.querySelectorAll('[data-type]').forEach(x=>x.setAttribute('aria-pressed',x===b));frame0()});
root.querySelectorAll('[data-tf]').forEach(b=>b.onclick=()=>{tf=+b.dataset.tf;root.querySelectorAll('[data-tf]').forEach(x=>x.setAttribute('aria-pressed',x===b));frame0()});
root.querySelectorAll('[data-range]').forEach(b=>b.onclick=()=>{vSpan=+b.dataset.range*SPM||DAYS;follow=true;syncRange();frame0()});
$('live').onclick=()=>{follow=true;syncRange();frame0()};
const setLight=v=>{light=v;root.classList.toggle('chart-light',v);$('lightBtn').setAttribute('aria-pressed',v);try{localStorage.setItem('andra-term-chart',v?'light':'dark')}catch(e){}dirty=true;if(ready)frame0()};
$('lightBtn').onclick=()=>setLight(!light);root.classList.toggle('chart-light',light);$('lightBtn').setAttribute('aria-pressed',light);
root.querySelectorAll('[data-lay]').forEach(b=>b.onclick=()=>{layout=+b.dataset.lay;$('charts').dataset.n=layout;root.querySelectorAll('[data-lay]').forEach(x=>x.setAttribute('aria-pressed',x===b));frame0()});
$('cmpSel').onchange=e=>{cmp=e.target.value;frame0()};
root.querySelectorAll('[data-ot]').forEach(b=>b.onclick=()=>{setType(b.dataset.ot);ticket()});
root.querySelectorAll('[data-tif]').forEach(b=>b.onclick=()=>{tif=b.dataset.tif;root.querySelectorAll('[data-tif]').forEach(x=>x.setAttribute('aria-pressed',x===b))});
root.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{$('qty').value=(equity()*+b.dataset.q/100/px(sel)).toFixed(2);ticket()});
$('bBuy').onclick=()=>{side=1;ticket()};$('bSell').onclick=()=>{side=-1;ticket()};
['qty','opx','olm'].forEach(id=>$(id).oninput=ticket);
$('send').onclick=send;$('max').onclick=()=>setMax(!root.classList.contains('max'));
$('flat').onclick=()=>{flatten();frame0()};$('csv').onclick=exportCsv;
function menu(){const row=o=>`<label class="ind__row"><input type="checkbox" data-ind="${o.k}"${on.has(o.k)?' checked':''}><i style="border-top-color:${o.c};border-top-style:${o.d?'dashed':'solid'}"></i><span>${o.n}</span><span class="par">${o.p}</span></label>`;
  $('indOvl').innerHTML=OVL.map(row).join('');$('indOsc').innerHTML=OSC.map(row).join('');$('indN').textContent=on.size?'· '+on.size:'· none';
  root.querySelectorAll('[data-ind]').forEach(c=>c.onchange=()=>{c.checked?on.add(c.dataset.ind):on.delete(c.dataset.ind);saveInd();$('indN').textContent=on.size?'· '+on.size:'· none';frame0()})}
const pop=$('indPop'),openMenu=o=>{pop.hidden=!o;$('indBtn').setAttribute('aria-expanded',o)};
$('indBtn').onclick=e=>{e.stopPropagation();openMenu(pop.hidden)};pop.onclick=e=>e.stopPropagation();document.addEventListener('click',()=>openMenu(false));
$('indNone').onclick=()=>{on.clear();saveInd();menu();frame0()};$('indDef').onclick=()=>{on=new Set(['vol']);saveInd();menu();frame0()};
// command line (orders typed here go straight through, without the confirmation window)
function run(s){if(!ready)return 'Open the market first.';const t=s.trim().toLowerCase().split(/\s+/).filter(Boolean);if(!t.length)return '';
  const sym=t.map(x=>x.toUpperCase()).find(x=>D[x]);if(sym)pick(sym);
  const v=t[0],n1=+t[1];if(v==='flat'){flatten();return 'Flattened: all positions closed, all orders cancelled.'}
  if(v==='close'){closePos(sel);return `Closed ${sel}.`}
  if(v==='pause'){setPause(true);return 'Paused.'}if(v==='go'||v==='resume'){setPause(false);return 'Running.'}
  if(['buy','sell','short','cover'].includes(v)){const sd=v==='buy'||v==='cover'?1:-1,q=t.slice(1).map(Number).find(n=>isFinite(n)&&n>0)||num('qty'),li=t.findIndex(x=>x==='lmt'||x==='limit'),si=t.findIndex(x=>x==='stp'||x==='stop'),ot=li>0?'LMT':si>0?'STP':'MKT',pr=ot==='MKT'?null:+t[(li>0?li:si)+1];
    if(ot!=='MKT'&&!(pr>0))return 'Give a price after lmt or stp.';const e=place({k:sel,sd,q,ot,price:pr,tif:'GTC'});return e||`${v.toUpperCase()} ${fmt(q)} ${sel} ${ot==='MKT'?'sent':'working at '+F(sel,pr)}.`}
  if((v==='stop'||v==='sl')&&n1>0&&P[sel].u){P[sel].sl=n1;P[sel].trail=null;return `Stop on ${sel} at ${F(sel,n1)}.`}
  if((v==='target'||v==='tp')&&n1>0&&P[sel].u){P[sel].tp=n1;return `Target on ${sel} at ${F(sel,n1)}.`}
  if(v==='trail'&&n1>0&&P[sel].u){P[sel].trail=n1;P[sel].sl=null;return `Trailing stop on ${sel}, ${F(sel,n1)} behind the price.`}
  if(v==='alert'&&n1>0){alerts.push({k:sel,price:n1,up:n1>px(sel)});return `Alert on ${sel} at ${F(sel,n1)}.`}
  return sym?`${sym} · ${NAME[sym]} loaded.`:'Unknown. Try: buy 20 · sell 10 lmt 1012.5 · short 2 btc · stop 990 · target 1050 · trail 15 · alert 1040 · close · flat'}
$('cmd').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){$('cmdMsg').textContent=run(e.target.value);e.target.value='';frame0()}else if(e.key==='Escape')e.target.blur()});
// the layout (owner, 3 Dec 2026): charts, candle length, chart type, speed, order type, time in force and One-click come back as they were left
const LAYK='andra-term-layout-'+(INTRA?'intra':PANIC?'panic':'hist'),LAYA=['lay','tf','type','sp','ot','tif'];
function saveLayout(){if(!ready)return;const o={one:$('one').checked};LAYA.forEach(a=>{const b=root.querySelector(`[data-${a}][aria-pressed="true"]:not([hidden])`);if(b)o[a]=b.dataset[a]});try{localStorage.setItem(LAYK,JSON.stringify(o))}catch(e){}}
function loadLayout(){let o=null;try{o=JSON.parse(localStorage.getItem(LAYK))}catch(e){}if(!o)return;
  LAYA.forEach(a=>{if(o[a]==null||(a==='sp'&&LIVE))return;const b=root.querySelector(`[data-${a}="${o[a]}"]:not([hidden])`);if(b&&b.getAttribute('aria-pressed')!=='true')b.click()});if(o.one!=null)$('one').checked=o.one}
root.addEventListener('click',e=>{if(e.target===$('one')||e.target.closest(LAYA.map(a=>`[data-${a}]`).join(',')))setTimeout(saveLayout,0)});
function breakeven(){const q=P[sel];if(!ready||!q||!q.u){toast('No position',`Nothing open in ${sel}`);return}q.sl=q.avg;q.trail=null;toast('Stop to breakeven',`${sel} stop at ${F(sel,q.avg)}`);dirty=true;frame0()}
$('beBtn').onclick=breakeven;
// the keys (owner-approved mock, 3 Dec 2026): ? lists them all
const keysOpen=v=>{$('keysOv').hidden=!v;if(v)$('keysX').focus()};
$('keysBtn').onclick=()=>keysOpen(true);$('keysX').onclick=()=>keysOpen(false);
$('keysOv').addEventListener('click',e=>{if(e.target===$('keysOv'))keysOpen(false)});
// an order at market from the keyboard goes through the same confirmation as the button, unless One-click is on
function keyOrder(sd,q){if(!ready||!playing||over)return;side=sd;if(otype!=='MKT')setType('MKT');ticket();
  if(q!=null)sendO(Object.assign(build(),{q,sl:null,tp:null,oco:false}));else send()}
function qtyBy(f){const q=num('qty');if(!q)return;const v=q*f;$('qty').value=v>=100?String(Math.round(v)):v.toFixed(2);ticket()}
addEventListener('keydown',e=>{if(e.target.closest('input,select,textarea')||!$('dlg').hidden||e.altKey)return;if(!(e.target===document.body||root.contains(e.target)))return;
  const k=e.key.toLowerCase(),onBtn=/^(BUTTON|A|SUMMARY)$/.test(e.target.tagName);
  if(!$('keysOv').hidden){if(e.key==='Escape'||e.key==='?'){e.preventDefault();keysOpen(false)}return}
  if(e.metaKey||e.ctrlKey){if(k==='z'&&DRAW[sel]&&DRAW[sel].length){e.preventDefault();DRAW[sel].pop();selDraw=-1;saveLayout();redraw()}return}
  if(onBtn&&(e.code==='Space'||e.key==='Enter'))return;
  if(e.key==='?'){e.preventDefault();keysOpen(true)}
  else if(e.code==='Space'){e.preventDefault();if(!ready)begin();else if(!over)setPause(!paused)}
  else if(e.key==='ArrowRight'){e.preventDefault();$('step').click()}
  else if(e.key==='ArrowUp'){e.preventDefault();qtyBy(1.25)}else if(e.key==='ArrowDown'){e.preventDefault();qtyBy(.8)}
  else if(e.key==='/'){e.preventDefault();$('cmd').focus()}
  else if(k==='b')keyOrder(1);else if(k==='s')keyOrder(-1)
  else if(k==='x'){flatten();toast('Closed','Every position closed and every order cancelled');frame0()}
  else if(k==='c'){if(WO.length){WO.length=0;toast('Cancelled','Every working order');dirty=true;frame0()}}
  else if(k==='e')breakeven()
  else if(k==='r'){const q=P[sel];if(ready&&q&&q.u)keyOrder(-Math.sign(q.u),Math.abs(q.u)*2)}
  else if(k==='t')setTool('trend');else if(k==='h')setTool('hline');else if(k==='f')setTool('fib');else if(k==='m')setTool('ruler');else if(k==='g')setTool('rect')
  else if(k==='l')setLight(!light)
  else if(k==='n'){const ks=SY.map(x=>x.k);pick(ks[(ks.indexOf(sel)+1)%ks.length])}
  else if(k==='z')setMax(!root.classList.contains('max'))
  else if(e.key==='Delete'||e.key==='Backspace'){if(selDraw>=0){delDraw();saveLayout()}}
  else if(e.key==='Escape')setTool('cursor')
  else if(e.key==='Enter'&&playing)send();
  else if(/^[1-8]$/.test(e.key)){const bs=[...root.querySelectorAll('[data-sp]')].filter(b=>!b.hidden);const b=bs[+e.key-1];if(b)b.click()}});
addEventListener('resize',frame0);
// ---------- opening a session ----------
const NOTE={6:'About a minute at 2 sessions a second; six minutes at a session every 3 seconds.',24:'About four minutes at 2 sessions a second; faster with 6 or 25, slower to watch each session.',60:'About ten minutes at 2 sessions a second: several cycles.',120:'A full decade: use 6 or 25 sessions a second between decisions.'};
function intro(){
  if(INTRA){root.querySelectorAll('[data-mode]').forEach(b=>{b.hidden=b.dataset.mode==='league'&&!LEAGUE;if(b.dataset.mode==='invented')b.hidden=!GEN;b.setAttribute('aria-pressed',b.dataset.mode===(mode==='daily'||mode==='league'||mode==='invented'?mode:'random'))});
    $('lenNote').textContent=mode==='league'?(LG.signed()?'The league session: an invented day the server draws for you alone, a minute at a time. It runs at its own pace, a candle every six seconds and about eight minutes in all, with no pause. Every order is filled by the server at the open of the next minute. One attempt.':'Sign in on the Account page to play the league session.')
      :mode==='invented'?'An invented day: prices that never happened, for the eight markets and fifty companies. 390 one-minute bars, as many days as you like.'
      :(mode==='daily'?'The same session for everyone today. ':mode==='shared'?'A session someone shared with you. ':'')+'78 five-minute bars: about two and a half minutes at a bar every 2 seconds, four at a bar every 3.';
    $('tag').textContent=mode==='league'?'League session':mode==='invented'?'Invented session':mode==='daily'?'Daily challenge, '+longDay(new Date()):mode==='shared'?'Shared session':'Random session';return}
  if(PANIC){root.querySelectorAll('[data-market]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.market===primary));$('pName').textContent='the '+MK[primary].name;
    $('tag').textContent='A hidden crash · '+MK[primary].name;$('lenNote').textContent='Three years from the record high, about six minutes at 2 sessions a second.';return}
  const m=mode==='daily'?24:lenSel;$('lenTitle').textContent=LENS[m];
  root.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===(mode==='daily'?'daily':'random')));
  root.querySelectorAll('[data-len]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.len===m));
  $('lenNote').textContent=(mode==='daily'?'The same two years for everyone today. ':mode==='shared'?'A period someone shared with you. ':'')+NOTE[m];
  $('tag').textContent=mode==='daily'?'Daily challenge, '+longDay(new Date()):mode==='shared'?'Shared period':'Random period'}
root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{if(ready)return;mode=b.dataset.mode;intro()});
root.querySelectorAll('[data-len]').forEach(b=>b.onclick=()=>{if(ready)return;lenSel=+b.dataset.len;if(mode!=='shared'||!params.get('g'))mode=lenSel===24&&mode==='daily'?'daily':'random';intro()});
root.querySelectorAll('[data-market]').forEach(b=>b.onclick=()=>{if(ready)return;primary=b.dataset.market;params.delete('g');intro()});
let opening=false;
const LG_WHY={signin:'Sign in on the Account page to play the league session.',name:'Choose your public name on the Leagues page first.',closed:'The league rests at the weekend: the next session is on Monday.',
  played:'You have played today\'s league session. The next one opens at midnight, New York time.',banned:'This account cannot play in the leagues.',
  offline:'No connection. Try again.',server:'The league did not answer. Try again in a moment.'};
// An invented session: the eight markets and fifty companies of assets/session-gen.js, 200 minutes of the afternoon before
// (for the averages) and 390 one-minute bars. Played alone, the whole day is drawn here from a number; in the league the bars
// come from the server, so the day starts flat at each instrument's base price and is written in as they arrive.
function invSetup(lg){INV=true;root.querySelectorAll('[data-inv]').forEach(b=>b.hidden=false);LIVE=!!lg;BMIN=1;SPM=5;STEPS=390;DAYS=GEN.N;MONTHS=0;W0=200;TOT=W0+DAYS;root.classList.toggle('live',LIVE);root.classList.add('inv');
  const g=params.get('g')||'';invSeed=LIVE?hash('andra-league-'+lg.day):/^inv-\d+$/.test(g)?+g.slice(4)>>>0:Math.floor(Math.random()*4294967296);
  if(!lg)CAL=GEN.calendar(GEN.regime(GEN.mulberry(invSeed))).map(e=>({...e,real:e.act,act:null}));else if(lg.cal)CAL=lg.cal.map(e=>({...e,act:null}));$('calTab').hidden=!CAL.length;
  const warm=GEN.warm(GEN.mulberry(hash('w'+invSeed))),S=LIVE?null:GEN.session(GEN.mulberry(invSeed),GEN.mulberry(hash('p'+invSeed)));
  const t0=Date.parse('2026-01-05T14:30:00Z');DATES=[];for(let i=0;i<DAYS;i++)DATES.push(new Date(t0+i*6e4));
  SY=[];GEN.UNI.forEach(u=>{const w=warm[u.k],s=S?S[u.k]:null,mk=x=>{const a=x==='v'?w.v.map(v=>v*500):w[x].slice();for(let i=0;i<DAYS;i++)a.push(x==='v'?(s?s.v[i]*500:0):s?s[x][i]:u.base);return a};
    const all={o:mk('o'),h:mk('h'),l:mk('l'),c:mk('c'),v:mk('v')};
    D[u.k]={f:1,all,o:all.o.slice(W0),h:all.h.slice(W0),l:all.l.slice(W0),c:all.c.slice(W0),v:all.v.slice(W0),pc0:u.base};DP[u.k]=u.dp;NAME[u.k]=u.n;SY.push({k:u.k,n:u.n,g:u.g,key:u.k})});
  have=LIVE?0:DAYS;if(LIVE)lgDT=lg.dt||1200;else setSpeed(.2)} // alone, an invented session opens at a candle every five seconds
// one bar of every instrument, as the server sends it: [[open, high, low, close, volume], ...] in the order of GEN.UNI
function setBar(i,row){if(i<0||i>=DAYS)return;GEN.UNI.forEach((u,j)=>{const b=row[j],g=D[u.k];if(!b)return;['o','h','l','c','v'].forEach((x,n)=>{const v=x==='v'?b[n]*500:b[n];g[x][i]=v;g.all[x][W0+i]=v});
    for(let n=i+1;n<DAYS&&n<i+3;n++)['o','h','l','c'].forEach(x=>{g[x][n]=b[3];g.all[x][W0+n]=b[3]})});
  for(const k in IC)delete IC[k];for(const k in MARKS)delete MARKS[k]}
// The league session as it runs: ask for the bars as the server releases them; a session taken up again after a reload first
// runs through what has already happened, with the fills the server holds.
async function lgRun(lg){let first=true;
  while(LIVE&&!over&&have<DAYS){const a=await LG.play({action:'bars',from:have});
    if(a&&a.bars){(a.news||[]).forEach(x=>{const e=CAL.find(c=>c.m===x.m);if(e&&e.act==null)e.act=x.act==null?'':x.act});a.bars.forEach((row,j)=>setBar(a.from+j,row));have=a.from+a.bars.length;dirty=true;
      if(first){first=false;if(lg.fills&&lg.fills.length||have>3){lgLocal=true;(lg.fills||[]).forEach(f=>{const to=Math.min(f.bar,have-1)-(day+frac);if(to>0)advance(to);fill(f.k,f.sd,+f.q,+f.price,'MKT',{srv:true})});lgLocal=false;const to=have-1-(day+frac);if(to>0)advance(to)}}}
    else if(a&&a.error&&a.error!=='offline'&&a.error!=='server'){toast('League',LG_WHY[a.error]||'The session stopped.',true);return}
    await new Promise(r=>setTimeout(r,Math.max(120,a&&a.wait!=null?a.wait:lgDT)))}}
// orders go to the server one at a time, in the order they were made
let lgQ=Promise.resolve();
function lgOrder(k,sd,q,tag,o){const p=P[k];if(p.busy)return false;p.busy=true;
  lgQ=lgQ.then(()=>LG.play({action:'order',k,sd,q})).then(a=>{p.busy=false;
    if(a&&a.ok)fill(k,sd,+a.q,+a.price,tag,Object.assign({},o,{srv:true}));
    else{toast('Order rejected',`${k}: ${a&&a.error==='power'?'not enough buying power.':a&&a.error==='closed'?'the session is over.':'the league did not take it. Try again.'}`,true);beep(220,.15)}
    dirty=true});return true}
// The league session is over: the fills go to the server, which replays them over the session's bars and writes the score.
function leagueSend(){const el=$('endSum'),p=document.createElement('span');p.className='lgres';p.textContent=' Asking the league for your score…';el.appendChild(p);
  const ask=n=>LG.play({action:'finish'}).then(a=>{
    if(a&&a.ok)p.innerHTML=` League: ${mv(+a.points,2,' pts')} against the market, from the fills the server made. <a href="${BASE}leagues/">See your place</a>.`;
    else if(a&&(a.error==='early'||a.error==='offline'||a.error==='server')&&n<10)setTimeout(()=>ask(n+1),1500);
    else p.innerHTML=` The league did not answer. Your session is kept and will be scored: <a href="${BASE}leagues/">open the Leagues page</a>.`});ask(0)}
async function begin(){
  if(opening||ready)return;opening=true;$('lenNote').textContent="Loading the market's history…";
  let lg=null;
  if(mode==='league'){lg=await LG.play({action:'start'});
    if(lg.error){opening=false;$('lenNote').textContent=LG_WHY[lg.error]||LG_WHY.server;return}}
  try{
    if(mode==='league'||mode==='invented')invSetup(lg);else{
    const R=rawP=await loadRaw(primary);let start=-1;
    if(PANIC){const list=crashes(R),g=params.get('g'),sh=g?indexOfDate(R,g):-1,last=loadGames()[0],avoid=last&&last.market===primary?indexOfDate(R,last.from):-1,pool=list.filter(c=>c.peak!==avoid);
      crash=list.find(c=>c.peak===sh)||pool[Math.floor(Math.random()*pool.length)]||list[0];start=crash.peak+1;MONTHS=36;DAYS=Math.min(756,R.t.length-start)}
    else if(INTRA){SESS=sessions(R);if(!SESS.length)throw new Error('no sessions');let si=-1;
      if(mode==='shared'){si=SESS.findIndex(x=>x.day===params.get('g'));if(si<0)mode='random'}
      // today's challenge is drawn from sessions at least five days old: the draw then depends on the date alone, not on when the archive last grew
      if(mode==='daily'){const cut=iso(new Date(Date.now()-5*864e5)),old=SESS.filter(x=>x.day<=cut).length||SESS.length;si=Math.floor(rng(hash('andra-intra-'+todayIso()))()*old)}
      else if(mode==='random')si=Math.floor(Math.random()*SESS.length);
      sessI=si;start=SESS[si].i;DAYS=SESS[si].n;MONTHS=0}
    else{MONTHS=mode==='daily'?24:lenSel;DAYS=MONTHS*21;const lo=Math.max(1,indexOfDate(R,REAL_FROM)),hiS=R.t.length-DAYS;
      if(mode==='shared'){start=indexOfDate(R,params.get('g'));if(start<1||start>hiS)mode='random'}
      if(mode==='daily')start=lo+Math.floor(rng(hash('andra-term-'+todayIso()))()*(hiS-lo+1));
      else if(mode==='random')start=lo+Math.floor(Math.random()*(hiS-lo+1))}
    W0=Math.min(260,start);TOT=W0+DAYS;
    const t0=R.t[start],t1=R.t[start+DAYS-1],T=d=>Date.parse(d+'T00:00:00Z');
    const keys=CFG.markets.filter(m=>m.key===primary||INTRA||(T(m.first)<=t0&&T(m.last)>=t1)).map(m=>m.key);
    const raws=await Promise.all(keys.map(k=>loadRaw(k).catch(()=>null)));
    DATES=[];for(let i=start;i<start+DAYS;i++)DATES.push(new Date(R.t[i]));
    SY=[];keys.forEach((k,j)=>{if(raws[j]&&(!INTRA||k===primary||cover(raws[j],R,start)>=.6))SY.push(align(k,raws[j],R,start))})}
    BM=MK[primary].sym;const want=MK[params.get('m')];sel=!PANIC&&want&&D[want.sym]?want.sym:BM;
    SY.forEach(x=>{P[x.k]={u:0,avg:0,sl:null,tp:null,trail:null,d0:0,note:''};DRAW[x.k]=[]});
    minis=SY.map(x=>x.k).filter(k=>k!==sel).slice(0,3);
    $('cmpSel').innerHTML='<option value="">Compare</option>'+SY.map(x=>`<option value="${x.k}">vs ${x.k}</option>`).join('');
    $('stBmLab').textContent=PANIC?'vs holding on':'vs S&P 500 held';
    if(PANIC){const o=D[BM].o[0];P[BM].u=CAP/o;P[BM].avg=o;cash=0;fills.unshift({id:'AM-0000',d:0,t:'09:30',k:BM,sd:1,q:CAP/o,price:o,tag:'OPEN',res:null,fee:0})}
    intro();$('lenNote').textContent='';ready=true;sizeQty();if(INTRA)vSpan=DAYS;loadLayout();dvSetup();$('start').hidden=true;playing=true;lastT=performance.now();beep(660,.12,2);syncRange();frame0();requestAnimationFrame(frame);if(LIVE)lgRun(lg)
  }catch(e){opening=false;$('lenNote').textContent="The market's history did not load. Try again later."}
}
$('go').onclick=begin;
$('again').onclick=()=>{location.href=location.pathname+(PANIC?'?m='+primary:'')};
$('toRev').onclick=()=>{$('end').hidden=true;tab('rev');frame0()};
if(INTRA)setSpeed(.5); // a bar every two seconds to start: a session then lasts two and a half minutes
menu();intro();
// a mouse click leaves no focus on a button, so the keys keep their meaning
root.addEventListener('pointerup',e=>{const b=e.target.closest('button');if(b&&e.pointerType==='mouse')setTimeout(()=>b.blur(),0)});
})();
