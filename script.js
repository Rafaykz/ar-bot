const $=id=>document.getElementById(id);
const PAIRS=['EUR/USD','GBP/USD','USD/JPY','USD/CAD','USD/CHF','AUD/USD','NZD/USD','EUR/GBP','EUR/JPY','EUR/CAD','EUR/CHF','EUR/AUD','EUR/NZD','GBP/JPY','GBP/CAD','GBP/CHF','GBP/AUD','GBP/NZD','AUD/JPY','AUD/CAD','AUD/CHF','AUD/NZD','NZD/JPY','NZD/CAD','NZD/CHF','CAD/JPY','CAD/CHF','CHF/JPY'];
$('pairs').innerHTML=PAIRS.map((p,i)=>`<button type="button" class="pair-btn" aria-pressed="${i===0}" data-pair="${p}">${p}</button>`).join('');
$('pairs').addEventListener('click',e=>{const b=e.target.closest('[data-pair]');if(!b||$('go').disabled)return;$('pair').value=b.dataset.pair;document.querySelectorAll('.pair-btn').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));resetDisplay();});
const ema=(a,n)=>{const k=2/(n+1);let e=a[0];return a.map((v,i)=>i?(e=v*k+e*(1-k)):e)};
const TFMIN={'1min':1,'5min':5,'15min':15,'30min':30};

/* Forex hours: closed from Friday 17:00 to Sunday 17:00 New York time */
function marketOpen(){
  const s=new Date().toLocaleString('en-US',{timeZone:'America/New_York',weekday:'short',hour:'numeric',hour12:false});
  const day=s.split(',')[0].trim(),hr=parseInt(s.split(',')[1]);
  if(day==='Sat')return false;
  if(day==='Fri'&&hr>=17)return false;
  if(day==='Sun'&&hr<17)return false;
  return true;
}
function showMarket(){
  const o=marketOpen(),m=$('mkt');
  m.className=o?'open':'closed';
  m.textContent=o?'MARKET OPEN':'MARKET CLOSED';
  return o;
}
showMarket();setInterval(showMarket,60000);

function updateTimer(){
 const tf=$('tf').value, duration=TFMIN[tf]*60000;
 $('selection').textContent=$('pair').value+' · '+tf;
 if(!marketOpen()){$('countdown').textContent='--:--';$('timer-status').textContent='Market closed';$('timer-progress').style.width='0%';return;}
 const remaining=duration-Date.now()%duration, seconds=Math.ceil(remaining/1000);
 $('countdown').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 $('timer-progress').style.width=(100*(1-remaining/duration))+'%';
 $('timer-status').textContent='UTC interval estimate · '+tf;
}
function resetDisplay(){
 $('sig').textContent='--';$('sig').className='signal AVOID';$('conf').textContent='--';$('bar').style.width='0';
 ['why','state','pats','age','tvw'].forEach(id=>$(id).innerHTML='');updateTimer();
}
$('tf').addEventListener('change',resetDisplay);
$('timeframes').addEventListener('click',e=>{const b=e.target.closest('[data-tf]');if(!b||$('go').disabled)return;$('tf').value=b.dataset.tf;document.querySelectorAll('.tf-btn').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('tf').dispatchEvent(new Event('change'));});
updateTimer();setInterval(updateTimer,250);

async function getCandles(pair,tf,key){
  const url=`https://api.twelvedata.com/time_series?symbol=${encodeURIComponent(pair)}&interval=${tf}&outputsize=120&timezone=UTC&apikey=${key}`;
  const j=await (await fetch(url)).json();
  if(!j.values)throw new Error(j.message||'No data received');
  return j.values.reverse().map(c=>({t:new Date(c.datetime.replace(' ','T')+'Z'),o:+c.open,h:+c.high,l:+c.low,c:+c.close}));
}

function levels(c){
  const sup=[],res=[];
  for(let i=2;i<c.length-2;i++){
    if(c[i].l<c[i-1].l&&c[i].l<c[i-2].l&&c[i].l<c[i+1].l&&c[i].l<c[i+2].l)sup.push(c[i].l);
    if(c[i].h>c[i-1].h&&c[i].h>c[i-2].h&&c[i].h>c[i+1].h&&c[i].h>c[i+2].h)res.push(c[i].h);
  }
  return{sup,res};
}
const nearest=(arr,p)=>arr.length?arr.reduce((a,b)=>Math.abs(b-p)<Math.abs(a-p)?b:a):null;

function patterns(c){
  const out=[],a=c[c.length-1],b=c[c.length-2],d=c[c.length-3];
  const body=x=>Math.abs(x.c-x.o),range=x=>(x.h-x.l)||1e-9;
  const up=x=>x.c>x.o,dn=x=>x.c<x.o;
  const lw=x=>Math.min(x.o,x.c)-x.l,uw=x=>x.h-Math.max(x.o,x.c);
  if(dn(b)&&up(a)&&a.c>=b.o&&a.o<=b.c)out.push({n:'Bullish engulfing',t:1,w:18});
  if(up(b)&&dn(a)&&a.c<=b.o&&a.o>=b.c)out.push({n:'Bearish engulfing',t:-1,w:18});
  if(lw(a)>2*body(a)&&uw(a)<body(a))out.push({n:'Hammer',t:1,w:14});
  if(uw(a)>2*body(a)&&lw(a)<body(a))out.push({n:'Shooting star',t:-1,w:14});
  if(dn(d)&&body(b)<body(d)*0.4&&up(a)&&a.c>(d.o+d.c)/2)out.push({n:'Morning star',t:1,w:20});
  if(up(d)&&body(b)<body(d)*0.4&&dn(a)&&a.c<(d.o+d.c)/2)out.push({n:'Evening star',t:-1,w:20});
  if(a.h<b.h&&a.l>b.l)out.push({n:'Inside bar (wait)',t:0,w:0});
  if(body(a)<range(a)*0.1)out.push({n:'Doji (indecision)',t:0,w:0});
  return out;
}

function analyse(c,thr){
  const closes=c.map(x=>x.c),p=closes[closes.length-1];
  const e9=ema(closes,9),e21=ema(closes,21);
  const trend=e9[e9.length-1]>e21[e21.length-1]?1:-1;
  const {sup,res}=levels(c.slice(0,-1));
  const s=nearest(sup,p),r=nearest(res,p);
  const atr=c.slice(-14).reduce((t,x)=>t+(x.h-x.l),0)/14;
  const pats=patterns(c);
  let score=0;const why=[];
  pats.forEach(x=>{score+=x.t*x.w;why.push(x.n)});
  if(s!==null&&Math.abs(p-s)<atr*0.6){score+=20;why.push('Price at support')}
  if(r!==null&&Math.abs(p-r)<atr*0.6){score-=20;why.push('Price at resistance')}
  const prev=c[c.length-2];
  if(s!==null&&prev.l<s&&p>s){score+=18;why.push('False breakout below support')}
  if(r!==null&&prev.h>r&&p<r){score-=18;why.push('False breakout above resistance')}
  score+=trend*12;why.push(trend>0?'Uptrend (EMA 9 above EMA 21)':'Downtrend (EMA 9 below EMA 21)');
  let dir=score>0?'UP':'DOWN';
  let conf=Math.min(95,Math.round(45+Math.abs(score)*0.7));
  if((dir==='UP'&&trend<0)||(dir==='DOWN'&&trend>0)){conf-=12;why.push('Signal fights the trend')}
  if(s!==null&&r!==null&&Math.abs(p-s)>atr*1.2&&Math.abs(p-r)>atr*1.2){conf-=10;why.push('Price in middle of range')}
  if(pats.some(x=>x.t===0))conf-=6;
  if(conf<thr)dir='AVOID';
  return{dir,conf,why,pats,trend,s,r,p};
}

function render(a,ageMin){
  const sg=$('sig');
  sg.textContent=a.dir==='AVOID'?'AVOID - NO TRADE':a.dir;sg.className='signal '+a.dir;
  $('conf').textContent=a.conf;$('bar').style.width=a.conf+'%';
  $('why').innerHTML=a.why.map(w=>'<li>- '+w+'</li>').join('');
  const f=n=>n===null?'none found':n.toFixed(5);
  $('state').innerHTML=`<li>Price: <b>${a.p.toFixed(5)}</b></li><li>Trend: <b>${a.trend>0?'UP':'DOWN'}</b></li><li>Nearest support: <b>${f(a.s)}</b></li><li>Nearest resistance: <b>${f(a.r)}</b></li>`;
  $('pats').innerHTML=a.pats.length?a.pats.map(x=>`<span class="tag ${x.t>0?'bull':x.t<0?'bear':'neut'}">${x.n}</span>`).join(''):'<span class="tag neut">No pattern on last candle</span>';
  $('age').textContent='Last candle is '+ageMin+' minutes old.';
}

function loadTV(pair,tf){
  const map={'1min':'1m','5min':'5m','15min':'15m','30min':'30m'};
  $('tvw').innerHTML='';
  const s=document.createElement('script');
  s.src='https://s3.tradingview.com/external-embedding/embed-widget-technical-analysis.js';
  s.async=true;
  s.innerHTML=JSON.stringify({interval:map[tf],width:'100%',isTransparent:true,height:400,symbol:'FX:'+pair.replace('/',''),showIntervalTabs:true,locale:'en',colorTheme:'dark'});
  $('tvw').appendChild(s);
}

$('go').onclick=async()=>{
  const pair=$('pair').value,tf=$('tf').value,key=$('key').value.trim()||'46600ac80e714934b31c69cdfaf4c6b8',thr=+$('thr').value;
  const sg=$('sig');
  if(!showMarket()){
    sg.textContent='MARKET CLOSED';sg.className='signal CLOSED';
    $('conf').textContent='--';$('bar').style.width='0';
    $('why').innerHTML='<li>Forex is closed from Friday 17:00 to Sunday 17:00 New York time.</li><li>No trade signal is given while it is closed.</li>';
    return;
  }
  if(!key){alert('Paste your Twelve Data API key first');return}
  $('go').disabled=true;$('tf').disabled=true;document.querySelectorAll('.pair-btn').forEach(b=>b.disabled=true);$('go').textContent='Analysing...';
  try{
    const c=await getCandles(pair,tf,key);
    const ageMin=Math.round((Date.now()-c[c.length-1].t.getTime())/60000);
    if(ageMin>TFMIN[tf]*3+5){
      sg.textContent='NO FRESH DATA';sg.className='signal CLOSED';
      $('why').innerHTML=`<li>The newest candle is ${ageMin} minutes old.</li><li>This pair may be closed or the feed is delayed. No signal given.</li>`;
    }else{render(analyse(c,thr),ageMin);loadTV(pair,tf)}
  }catch(e){alert(e.message)}
  $('go').disabled=false;$('tf').disabled=false;document.querySelectorAll('.pair-btn').forEach(b=>b.disabled=false);$('go').textContent='Generate';
};