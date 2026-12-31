const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
let apps=[],storeName='App Store',query='';
const icon=a=>{const l=esc((a.name||'?')[0].toUpperCase());
  return a.icon?`<img class="icon" src="${esc(a.icon)}" alt="" data-l="${l}">`:`<div class="icon">${l}</div>`};
// Missing images: icons become a letter tile, screenshots are hidden
document.addEventListener('error',e=>{const t=e.target;if(t.tagName!=='IMG')return;
  if(t.dataset.l){const d=document.createElement('div');d.className='icon';d.textContent=t.dataset.l;t.replaceWith(d)}else t.remove()},true);
const link=a=>`#app-${encodeURIComponent(a.id)}`;
// Size and download count for GitHub release links
async function github(a){
  const m=(a.download||'').match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/releases\/(?:download\/([^/]+)|latest\/download)\/([^/?#]+)/);
  if(!m)return;
  const [,repo,tag,file]=m, url=`https://api.github.com/repos/${repo}/releases/${tag?'tags/'+tag:'latest'}`;
  const key='gh:'+a.download;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  if(!saved||Date.now()-saved.at>600000){ // refresh every 10 minutes
    try{
      const r=await fetch(url,{signal:AbortSignal.timeout(5000)});
      if(r.ok){
        const x=(await r.json()).assets.find(x=>x.name===decodeURIComponent(file));
        if(x){saved={bytes:x.size,count:x.download_count,at:Date.now()};
          try{localStorage.setItem(key,JSON.stringify(saved))}catch{}}
      }
    }catch{}
  }
  if(saved){a.size=(saved.bytes/1048576).toFixed(2)+' MB';a.downloads=saved.count}
}
const count=n=>new Intl.NumberFormat('en-IN',{notation:'compact'}).format(n);

const sk=(c,style='')=>`<span class="sk ${c}" style="${style}"></span>`;
const skItem=`<div class="item" aria-hidden="true">${sk('icon')}<div class="text">${sk('line short')}${sk('line')}${sk('line short')}</div></div>`;
const item=a=>a.state==='loading'?skItem
  :a.state==='error'?`<div class="item">${icon(a)}<div class="text"><b>${esc(a.name)}</b><div class="muted">Couldn’t load this app.</div></div><button class="pill" data-retry="${esc(a.id)}">Retry</button></div>`
  :`<a class="item" href="${link(a)}">${icon(a)}<div class="text"><b>${esc(a.name)}</b><div class="muted clip">${esc(a.developer||a.shortDesc)}</div><div class="muted small">${esc(a.size)}${a.downloads!=null?` · ${count(a.downloads)} downloads`:''}</div></div></a>`;

// The first app in apps.json is featured at the top
function feature(){
  const a=apps[0];
  if(!a||query)return '';
  if(a.state==='loading')return sk('feature','height:290px');
  if(a.state==='error')return '';
  return `<a class="feature" href="${link(a)}"><div class="peek">${a.screenshots.slice(0,3).map(s=>`<img src="${esc(s)}" alt="">`).join('')}</div><div class="row">${icon(a)}<div class="text"><h2>${esc(a.name)}</h2><div class="muted clip">${esc(a.shortDesc)}</div></div></div></a>`;
}
function results(){
  const q=query.trim().toLowerCase();
  const list=apps.filter(a=>`${a.name} ${a.shortDesc||''}`.toLowerCase().includes(q));
  $('#feature').innerHTML=feature();
  $('#results').innerHTML=list.map(item).join('')||'<p class="muted">No apps found. Try another name.</p>';
}
function home(){
  $('#app').innerHTML=`<header class="top"><h1>${esc(storeName)}</h1><input id="q" type="search" placeholder="Search apps" aria-label="Search apps" value="${esc(query)}"></header><div id="feature"></div><h2>All apps</h2><div class="list" id="results"></div>`;
  $('#q').oninput=e=>{query=e.target.value;results()};
  results();
}
function detail(a){
  const back='<a class="back" href="#">‹ All apps</a>';
  if(a.state==='loading'){$('#app').innerHTML=`${back}<div class="head">${sk('icon')}<div class="text">${sk('line')}${sk('line short')}</div></div>${sk('','height:70px;margin:20px 0')}${sk('','height:380px')}`;return}
  if(a.state==='error'){$('#app').innerHTML=back+item(a);return}
  const stats=[['Version',a.version],['Size',a.size],['Android',a.android],['Downloads',a.downloads!=null?count(a.downloads):'']].filter(x=>x[1]);
  $('#app').innerHTML=`${back}
  <div class="head">${icon(a)}<div><h1>${esc(a.name)}</h1><div class="muted">${esc(a.developer)}</div></div></div>
  <div class="stats">${stats.map(([k,v])=>`<div><b>${esc(v)}</b><span class="muted small">${k}</span></div>`).join('')}</div>
  <div class="actions">${a.download?`<a class="btn" href="${esc(a.download)}" download>Install</a>`:'<span class="btn" aria-disabled="true">Coming soon</span>'}<button class="btn alt" id="share">Share</button></div>
  <div class="shots">${a.screenshots.map(s=>`<img src="${esc(s)}" alt="Screenshot of ${esc(a.name)}">`).join('')}</div>
  <section><h2>About this app</h2><p class="desc">${esc(a.description)}</p></section>
  ${a.whatsNew?`<section><h2>What’s new</h2><p class="desc">${esc(a.whatsNew)}</p></section>`:''}
  ${a.updated?`<p class="muted small">Updated ${esc(a.updated)}</p>`:''}`;
  $('#share').onclick=async e=>{try{navigator.share?await navigator.share({title:a.name,url:location.href}):(await navigator.clipboard.writeText(location.href),e.target.textContent='Link copied')}catch{}};
}
const current=()=>apps.find(x=>location.hash===link(x));
// Cross-fade between states, with a simple fade on older browsers
function smooth(draw){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return draw();
  if(document.startViewTransition)return void document.startViewTransition(draw);
  draw();$('#app').animate([{opacity:0},{opacity:1}],250);
}
function route(){smooth(()=>{const a=current();a?detail(a):home();scrollTo(0,0)})}
// Redraw only what a finished request affects
function update(changed){
  const a=current();
  if(!a)smooth(results);else if(a===changed)smooth(()=>detail(a));
}

// github.com page links can't be fetched by a browser, so switch to the raw file address
const raw=u=>String(u).replace(/^https:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?\/(?:(?:blob|raw)\/)?(?!releases\/)(?:(main|master)\/)?(.+?\.(?:json|png|jpe?g|webp|svg))(?:\?raw=true)?$/i,
  (_,user,repo,branch,file)=>`https://raw.githubusercontent.com/${user}/${repo}/${branch||'HEAD'}/${file}`);
// Resolves to the address once the image is fully loaded, or '' if it is broken.
// A very slow image stops blocking the app after 15 seconds.
const preload=src=>new Promise(done=>{
  if(!src)return done('');
  const img=new Image(),timer=setTimeout(done,15000,src);
  img.onload=()=>{clearTimeout(timer);done(src)};
  img.onerror=()=>{clearTimeout(timer);done('')};
  img.src=src;
});
const getJSON=async url=>{
  const r=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
};
// Relative paths in an app.json are resolved against that file's own address
const abs=(path,base)=>{try{const u=new URL(raw(path),base);return path&&/^https?:$/.test(u.protocol)?u.href:''}catch{return ''}};
async function load(a){
  a.state='loading';update(a);
  try{
    const base=new URL(raw(a.json||'apps.json'),location.href);
    let d=a.json?await getJSON(base):a;
    // Accepts {apps:[...]}, an array, or a single app object
    const list=d.apps||(Array.isArray(d)?d:[d]);
    d=list.find(x=>x.id===a.id)||list[0];
    Object.assign(a,d,{id:a.id,json:a.json,
      name:d.name||a.name,
      icon:abs(d.icon,base),download:abs(d.download,base),
      screenshots:(d.screenshots||[]).map(s=>abs(s,base)).filter(Boolean),
});
    // Stay on the skeleton until images and download numbers have arrived
    const [icon,shots]=await Promise.all([preload(a.icon),Promise.all(a.screenshots.map(preload)),github(a).catch(()=>{})]);
    a.icon=icon;a.screenshots=shots.filter(Boolean);
    a.state='ready';
  }catch{a.state='error'}
  update(a);
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-retry]');if(b)load(apps.find(x=>x.id===b.dataset.retry))});

const zoom=$('#zoom');
document.addEventListener('click',e=>{if(e.target.closest('.shots')&&e.target.tagName==='IMG'){zoom.firstChild.src=e.target.src;zoom.classList.add('open')}});
zoom.onclick=()=>zoom.classList.remove('open');
addEventListener('hashchange',()=>{zoom.classList.remove('open');route()});
// Skeletons show right away, before apps.json arrives
$('#app').innerHTML=`<header class="top"><h1>${storeName}</h1></header><div class="list">${skItem.repeat(4)}</div>`;
getJSON('apps.json').then(d=>{
  storeName=d.storeName||storeName;document.title=storeName;
  apps=d.apps.map((e,i)=>{
    const a=typeof e==='string'?{json:e}:{...e};
    a.id=a.id||'app'+(i+1);a.name=a.name||'App';a.state='loading';return a;
  });
  route();
  apps.forEach(load);
})
.catch(e=>$('#app').innerHTML=`<h2>Couldn’t load apps.json</h2><p>Open this site through a web server, not as a file, and check the JSON for mistakes.</p><p class="muted">${esc(e.message)}</p>`);
