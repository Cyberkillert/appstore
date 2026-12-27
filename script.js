const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
let data,query='';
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
      const r=await fetch(url);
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

const get=a=>`<span class="pill">${a.download?'Get':'View'}</span>`;
const item=a=>`<a class="item" href="${link(a)}">${icon(a)}<div class="text"><b>${esc(a.name)}</b><div class="muted clip">${esc(a.shortDesc)}</div><div class="muted small">${esc(a.size)}${a.downloads!=null?` · ${count(a.downloads)} downloads`:''}</div></div>${get(a)}</a>`;

function results(){
  const q=query.trim().toLowerCase();
  const list=data.apps.filter(a=>`${a.name} ${a.shortDesc}`.toLowerCase().includes(q));
  $('#results').innerHTML=list.map(item).join('')||'<p class="muted">No apps found. Try another name.</p>';
}
function home(){
  $('#app').innerHTML=`<header class="top"><h1>${esc(data.storeName)}</h1><input id="q" type="search" placeholder="Search ${data.apps.length} apps" aria-label="Search apps" value="${esc(query)}"></header><div class="list" id="results"></div>`;
  $('#q').oninput=e=>{query=e.target.value;results()};
  results();
}
function detail(a){
  const stats=[['Version',a.version],['Size',a.size],['Android',a.android],['Downloads',a.downloads!=null?count(a.downloads):'']].filter(x=>x[1]);
  $('#app').innerHTML=`<a class="back" href="#">‹ All apps</a>
  <div class="head">${icon(a)}<div><h1>${esc(a.name)}</h1><div class="dev">${esc(a.developer)}</div></div></div>
  <div class="stats">${stats.map(([k,v])=>`<div><b>${esc(v)}</b><span class="muted small">${k}</span></div>`).join('')}</div>
  <div class="actions">${a.download?`<a class="btn" href="${esc(a.download)}" download>Download</a>`:'<span class="btn" aria-disabled="true">Coming soon</span>'}<button class="btn alt" id="share">Share</button></div>
  <div class="shots">${(a.screenshots||[]).map(s=>`<img src="${esc(s)}" alt="Screenshot of ${esc(a.name)}">`).join('')}</div>
  <section><h2>About this app</h2><p class="desc">${esc(a.description)}</p></section>
  ${a.whatsNew?`<section><h2>What’s new</h2><p class="desc">${esc(a.whatsNew)}</p></section>`:''}
  ${a.updated?`<p class="muted small">Updated ${esc(a.updated)}</p>`:''}`;
  $('#share').onclick=async e=>{try{navigator.share?await navigator.share({title:a.name,url:location.href}):(await navigator.clipboard.writeText(location.href),e.target.textContent='Link copied')}catch{}};
}
function route(){
  const a=data.apps.find(x=>location.hash===link(x));
  a?detail(a):home();scrollTo(0,0);
}
const zoom=$('#zoom');
document.addEventListener('click',e=>{if(e.target.closest('.shots')&&e.target.tagName==='IMG'){zoom.firstChild.src=e.target.src;zoom.style.display='grid'}});
zoom.onclick=()=>zoom.style.display='none';
addEventListener('hashchange',()=>{zoom.style.display='none';route()});
fetch('apps.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('file not found');return r.json()})
.then(d=>{data=d;document.title=d.storeName;route();
  // Show the page first, then fill in the GitHub numbers
  Promise.all(d.apps.map(github)).then(()=>{
    const a=d.apps.find(x=>location.hash===link(x));
    a?detail(a):results();
  });
})
.catch(e=>$('#app').innerHTML=`<h2>Couldn’t load apps.json</h2><p>Open this site through a web server, not as a file, and check the JSON for mistakes.</p><p class="muted">${esc(e.message)}</p>`);
