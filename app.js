/* HIKARI ./GHOST. The address after # says what is on screen, so back, reload and tabs work:
     #                      Home                   #/e/<id>              chats of one export
     #/e/<id>/c/<i>         one chat               #/e/<id>/c/<i>/<m>/<word>  a search hit
     #/e/<id>/s/<word>      search results         #/open/<path>         a file of the local server */
'use strict';
const VERSION='1.2.0';
const WHATSNEW=['Fixed: chats with lists showed no messages','Neon Waves is the default look, with a neon icon','Vibration on tap (Settings, Layout)','A Back button while reading a chat or search results'];
const out=$('#out'),empty=$('#empty'),ask=$('#ask'),qbox=ask.querySelector('input'),enc=encodeURIComponent,X=GhostExport;
const APP=/HikariApp/.test(navigator.userAgent);
const size=n=>n>=1048576?(n/1048576).toFixed(n<10485760?1:0)+' MB':n<1024?n+' B':(n/1024).toFixed(n<10240?1:0)+' KB';
const day=t=>t?new Date(t*1000).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
const clock=t=>t?new Date(t*1000).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'';
function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>e.style.display='none',2600)}

/* ---- what is remembered in this browser ---- */
let db=null;
const idb=()=>db?Promise.resolve(db):new Promise((res,rej)=>{const r=indexedDB.open('hikari-ghost',1);r.onupgradeneeded=()=>{r.result.createObjectStore('list',{keyPath:'id'});r.result.createObjectStore('data',{keyPath:'id'})};r.onsuccess=()=>res(db=r.result);r.onerror=()=>rej(r.error)});
const tx=(s,m,f)=>idb().then(d=>new Promise((res,rej)=>{const t=d.transaction(s,m),q=f(t.objectStore(s));t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error)}));
const quiet=p=>p.catch(()=>null);

let lib=[];                 // the exports that were opened: {id,name,size,opened,chats,msgs,path,stamp}
const loaded=new Map();     // id -> {chats, assets (null until the file is there again)}
let tabs=[];                // open chats: {e,i,title}
let server=null,found=[];   // the local server, when the page came from it, and the exports it saw
const meta=id=>lib.find(x=>x.id===id);
const hrefE=id=>'#/e/'+enc(id),hrefC=(id,i)=>hrefE(id)+'/c/'+i;
function saveUi(){try{localStorage.setItem('hg-state',JSON.stringify({tabs,th,fs,sb:sbOpen}))}catch(e){}}

async function api(name,args){
  const r=await fetch('api/'+name+(args?'?'+args:''),{cache:'no-store'});
  let j=null;try{j=await r.json()}catch(e){}
  if(!r.ok||!j)throw new Error(j&&j.error||'The server did not answer');
  return j;
}
const fileUrl=p=>'file?p='+enc(p);

/* ---- opening an export ---- */
async function remember(id,name,bytes,data,more){
  const chats=data.chats,m={id,name,size:bytes,opened:Date.now(),chats:chats.length,msgs:chats.reduce((n,c)=>n+c.msgs.length,0),
    recent:chats.slice(0,9).map((c,i)=>({i,title:c.title,time:c.time,text:((c.msgs[0]||{}).x||'').replace(/^\s*>\s?/gm,'').replace(/[#*_`|]/g,'').replace(/\s+/g,' ').trim().slice(0,160)})),...more};
  loaded.set(id,data);
  lib=[m,...lib.filter(x=>x.id!==id)];
  if(S.keep){await quiet(tx('list','readwrite',o=>o.put(m)));await quiet(tx('data','readwrite',o=>o.put({id,chats})))}
  return m;
}
async function busy(label,job){
  main('empty');active='busy';ask.hidden=true;
  empty.style.display='none';out.innerHTML='<p class="g-note">'+esc(label)+'…</p>';
  await new Promise(r=>setTimeout(r,30));
  try{return await job()}
  catch(e){out.innerHTML=title('Cannot open this',e.message||'The file could not be read');toast(e.message||'The file could not be read');return null}
}
async function openPicked(files){
  if(!files.length)return;
  const zip=files.find(f=>/\.zip$/i.test(f.name));
  const m=await busy('Reading the export',async()=>{
    if(zip)return remember('f:'+zip.name+':'+zip.size,zip.name,zip.size,await X.openZip(X.fromBlob(zip)));
    const list=files.map(f=>({name:f.name,path:f.webkitRelativePath||f.name,size:f.size,blob:async()=>f}));
    const data=await X.openFiles(list),name=(files[0].webkitRelativePath||'').split('/')[0]||files[0].name;
    const bytes=files.reduce((n,f)=>n+f.size,0);
    return remember('f:'+name+':'+bytes,name,bytes,data);
  });
  if(m)go(hrefE(m.id));
}
/* an export the local server can see: nothing to pick again */
async function readPath(path){
  const st=await api('stat','p='+enc(path));
  if(!st.dir&&/\.zip$/i.test(path))return{name:path.split('/').pop(),bytes:st.size,stamp:st.time+':'+st.size,data:await X.openZip(X.fromUrl(fileUrl(path),st.size))};
  let dir=path;
  if(!st.dir){if(!X.EXPORT.test(path))throw new Error('Not an export: pick a zip or conversations.json');dir=path.split('/').slice(0,-1).join('/')}
  const files=(await api('tree','p='+enc(dir))).files.map(f=>({name:f.name,path:f.p,size:f.size,blob:async()=>X.fromUrl(fileUrl(f.p),f.size).slice(0,f.size)}));
  return{name:dir.split('/').pop()||'Export folder',bytes:files.reduce((n,f)=>n+f.size,0),stamp:'dir',data:await X.openFiles(files),path:dir};
}
async function openPath(path){
  const m=await busy('Reading the export',async()=>{
    const r=await readPath(path),p=r.path??path;
    return remember('s:'+p,r.name,r.bytes,r.data,{path:p,stamp:r.stamp});
  });
  if(m){history.replaceState(history.state,'',hrefE(m.id));route()}
}
/* the chats of a known export: from memory, from this browser, or from the file again */
async function getExport(id){
  if(loaded.has(id))return loaded.get(id);
  const m=meta(id);
  if(!m)return null;
  if(m.path!==undefined&&server){
    try{
      const r=await readPath(m.path);
      await remember(id,r.name,r.bytes,r.data,{path:m.path,stamp:r.stamp});
      return loaded.get(id);
    }catch(e){/* the file moved: the kept text still reads */}
  }
  const kept=await quiet(tx('data','readonly',o=>o.get(id)));
  if(!kept)return null;
  const data={chats:kept.chats,assets:null};
  loaded.set(id,data);
  return data;
}
async function forget(id){
  lib=lib.filter(x=>x.id!==id);tabs=tabs.filter(t=>t.e!==id);loaded.delete(id);
  await quiet(tx('list','readwrite',o=>o.delete(id)));await quiet(tx('data','readwrite',o=>o.delete(id)));
  saveUi();if(location.hash.startsWith(hrefE(id)))go('');else{sidebar();if(!active)renderHome()}
}

/* ---- views ---- */
const title=(h,sub)=>'<div class="g-title"><h1>'+esc(h)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>';
const main=cls=>{$('main').className=cls==='home'?'home':''};
const card=(href,head,text,small)=>'<a class="g-card" href="'+href+'"><b>'+esc(head)+'</b>'+(text?'<span>'+text+'</span>':'')+(small?'<small>'+esc(small)+'</small>':'')+'</a>';

function renderHome(){
  active=null;main('home');out.innerHTML='';empty.style.display='';ask.hidden=true;
  const recent=lib.flatMap(m=>(m.recent||[]).slice(0,lib.length>1?4:9).map(c=>({id:hrefC(m.id,c.i),icon:'<em>💬</em>',title:c.title,meta:[day(c.time),m.name].filter(Boolean).join(' · '),text:c.text}))).slice(0,9);
  const feat=[['🔒','Stays on your device','The export is read in this browser. No account, no upload.'],['📦','No unpacking','Pick the zip as it arrived. Only what you open is read, so hundreds of MB are fine.'],['🔎','Search everything','Find words across all chats and jump straight to the message.'],['🖼','Attachments','Pictures, audio and files show inside the chat they belong to.'],['📴','Works offline','Once the page or app is there, no internet is needed.']];
  const stats=[['EXPORTS',lib.length,'#3f8cff'],['CHATS',lib.reduce((n,m)=>n+m.chats,0),'#9b7cf6'],['MESSAGES',lib.reduce((n,m)=>n+m.msgs,0),'var(--fill)'],['MODE',APP?'App':server?'Server':'Browser','var(--okc)']];
  empty.innerHTML=
    '<div class="px"><i class="o1"></i><i class="o2"></i><i class="o3">'+logo('wm')+'</i><div class="hello">'+morphMark(true)+'<div class="hero-text"><h1 class="hero-title" aria-label="Your chats. Your device."><span>Your Chats.</span> <span>Your Device.</span></h1><p>Read your ChatGPT export · nothing is uploaded</p></div></div></div>'
    +'<div class="acts2"><button class="main" data-a="openfile">Open export</button>'+(APP?'':'<button data-a="openfolder">Open folder</button>')+(server?'<button data-a="sidebar">Browse files</button>':'')+'</div>'
    +'<div class="stats">'+stats.map(x=>'<div><small>'+x[0]+'</small><b>'+x[1]+'</b><i style="--bar:'+x[2]+'"></i></div>').join('')+'</div>'
    +(found.length?'<h2>FOUND ON THIS DEVICE</h2>'+found.map(f=>card('#/open/'+enc(f.p),f.name,'',[f.p.split('/').slice(0,-1).join('/'),size(f.size)].filter(Boolean).join(' · '))).join(''):'')
    +(recent.length?'<h2>CONTINUE WHERE YOU LEFT OFF</h2>':'<h2>WHY GHOST</h2>')
    +crHtml(recent.length?recent:feat.map(f=>({icon:'<em>'+f[0]+'</em>',title:f[1],text:f[2]})))
    +presetHtml()
    +'<h2>GET YOUR EXPORT</h2><p class="g-note">In ChatGPT open Settings, Data controls, Export data. The link arrives by email. Save the zip, then tap Open export. There is no need to unpack it.</p>'
    +'<p class="none ver">HIKARI ./GHOST v'+VERSION+' · <a href="https://github.com/nexterade/hikari-ghost" target="_blank" rel="noopener">github.com/nexterade/hikari-ghost</a></p>';
  dashStart();
}
function openDoc(h){go(h)}

function listView(m,data){
  let month='';
  out.innerHTML=title(m.name,data.chats.length+(data.chats.length===1?' chat':' chats')+' · '+m.msgs+' messages · '+size(m.size))+
    data.chats.map((c,i)=>{
      const k=c.time?new Date(c.time*1000).toLocaleDateString(undefined,{month:'long',year:'numeric'}):'No date';
      const h=k===month?'':'<h2 class="g-month">'+esc(month=k)+'</h2>';
      return h+card(hrefC(m.id,i),c.title,'',[day(c.time),c.msgs.length+' messages'].filter(Boolean).join(' · '));
    }).join('');
}
function fileHtml(data,f){
  const have=data.assets&&data.assets.get(f.id),name=f.n||(have?have.name:f.id);
  if(!data.assets)return '<button type="button" class="g-file off" data-a="openfile" title="Pick the export again to see attachments">📎 '+esc(name)+' <small>pick the export again</small></button>';
  if(!have)return '<span class="g-file off">📎 '+esc(name)+' <small>not in export</small></span>';
  const ext=(name.split('.').pop()||'').toLowerCase(),image=f.m.startsWith('image/')||/^(png|jpe?g|gif|webp)$/.test(ext),audio=f.m.startsWith('audio/')||/^(mp3|wav|m4a|ogg)$/.test(ext);
  if(image)return '<img class="g-pic" data-asset="'+ea(f.id)+'" alt="'+ea(name)+'">';
  if(audio)return '<audio controls data-asset="'+ea(f.id)+'"></audio>';
  return '<button type="button" class="g-file" data-save="'+ea(f.id)+'" data-name="'+ea(name)+'">📎 '+esc(name)+' <small>'+size(have.size)+'</small></button>';
}
function msgHtml(data,m,n){
  try{return richMsg(data,m,n)}
  catch(e){console.warn(e);return '<article class="g-msg '+(m.r==='user'?'me':'ai')+'" data-m="'+n+'"><div class="g-bub"><p>'+esc(String(m.x)).replace(/\n/g,'<br>')+'</p></div></article>'}
}
const richMsg=(data,m,n)=>'<article class="g-msg '+(m.r==='user'?'me':'ai')+'" data-m="'+n+'">'+(m.f.length?'<div class="g-files">'+m.f.map(f=>fileHtml(data,f)).join('')+'</div>':'')+
  (m.x?'<div class="g-bub">'+md(m.x)+'</div>':'')+'<div class="g-foot">'+(m.r==='user'?'You':'ChatGPT')+(m.t?' · '+esc(clock(m.t)):'')+(m.x?' <button type="button" data-copy="'+n+'">Copy</button>':'')+'</div></article>';

/* attachments are read only when they come near the screen */
let urls=[],seen=null;
function dropUrls(){if(seen)seen.disconnect();seen=null;urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}
async function assetBlob(data,id){
  const raw=await data.assets.get(id).blob(),type=await X.sniff(raw);
  return new Blob([raw],{type});
}
function watchAssets(data,box){
  if(!seen)seen=new IntersectionObserver(list=>list.forEach(async en=>{
    if(!en.isIntersecting)return;
    const el=en.target;seen.unobserve(el);
    try{
      const b=await assetBlob(data,el.dataset.asset);
      if(!/^(image|audio)\//.test(b.type))throw 0;
      const u=URL.createObjectURL(b);urls.push(u);el.src=u;
    }catch(e){el.outerHTML='<span class="g-file off">📎 cannot be shown</span>'}
  }),{rootMargin:'600px'});
  box.querySelectorAll('[data-asset]:not([src])').forEach(e=>seen.observe(e));
}
async function saveAsset(data,id,name){
  try{
    const raw=await data.assets.get(id).blob(),b=new Blob([raw],{type:'application/octet-stream'});
    if(window.hgSave){
      if(b.size>48*1048576)return toast('Too large to save from the app');
      const r=new FileReader();r.onload=()=>hgSave.save(name,String(r.result).split(',')[1]||'');r.readAsDataURL(b);return;
    }
    const a=document.createElement('a'),u=URL.createObjectURL(b);a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);
  }catch(e){toast('Could not read the file')}
}

let view=null;              // {id, data, i}
function chatView(me,m,data,i,target,word){
  const c=data.chats[i];
  if(!c){out.innerHTML=title('No such chat');return}
  if(!tabs.some(t=>t.e===m.id&&t.i===i)){tabs.push({e:m.id,i,title:c.title});if(tabs.length>12)tabs.shift();saveUi()}
  view.i=i;
  out.innerHTML=backBar+title(c.title,[day(c.time),c.msgs.length+' messages',m.name].filter(Boolean).join(' · '))+'<div id="msgs"></div>';
  const box=$('#msgs');let at=0,last='';
  const more=count=>{
    let h='';
    for(const end=Math.min(c.msgs.length,at+count);at<end;at++){
      const d=day(c.msgs[at].t);
      if(d&&d!==last)h+='<div class="g-day">'+esc(last=d)+'</div>';
      h+=msgHtml(data,c.msgs[at],at);
    }
    box.insertAdjacentHTML('beforeend',h);
    if(data.assets)watchAssets(data,box);
  };
  if(!c.msgs.length)box.innerHTML='<p class="g-note">This chat has no visible messages.</p>';
  more(Math.max(30,target>=0?target+10:0));
  const hit=target>=0&&box.querySelector('[data-m="'+target+'"]');
  if(hit){hit.classList.add('hit');hit.scrollIntoView({block:'start'});mark(hit,word)}
  else scrollTo(0,scrolls.get(shown)||0);
  /* the rest arrives in small steps, so a very long chat opens at once */
  const rest=()=>{if(me===seq&&at<c.msgs.length){more(20);setTimeout(rest,30)}else if(me===seq&&!hit)scrollTo(0,scrolls.get(shown)||scrollY)};
  rest();
}
function mark(el,word){
  if(!word||!window.CSS||!CSS.highlights)return;
  const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),low=word.toLowerCase(),list=[];
  for(let n;n=w.nextNode();){
    const s=n.data.toLowerCase();
    for(let i=s.indexOf(low);i>=0&&i+low.length<=n.length;i=s.indexOf(low,i+low.length)){const r=new Range();r.setStart(n,i);r.setEnd(n,i+low.length);list.push(r)}
  }
  if(list.length){CSS.highlights.set('hit',new Highlight(...list));list[0].startContainer.parentElement.scrollIntoView({block:'center'})}
}
const plain=s=>s.replace(/```\w*|`|\*\*/g,'');
function results(m,data,q){
  const r=X.search(data.chats,q);
  out.innerHTML=backBar+title('Search: '+q,r.total?r.total+(r.total===1?' match':' matches')+(r.total>r.hits.length?', showing the first '+r.hits.length:''):'No matches')+
    r.hits.map(h=>card(hrefC(m.id,h.i)+(h.m<0?'':'/'+h.m+'/'+enc(q)),h.title,esc(plain(h.pre))+'<mark>'+esc(h.hit)+'</mark>'+esc(plain(h.post)),[h.m<0?'Title':h.r==='user'?'You':'ChatGPT',day(h.t)].filter(Boolean).join(' · '))).join('');
  scrollTo(0,scrolls.get(shown)||0);
}

const backBar='<div class="g-back"><button type="button" data-a="back" aria-label="Back">‹ Back</button></div>';
/* how many steps back stay inside the app */
let step=(history.state&&history.state.n)||0;
if(!history.state)history.replaceState({n:0},'');
const back=()=>step>0?history.back():go(view?hrefE(view.id):'');

/* ---- routing ---- */
const scrolls=new Map();
let seq=0,shown=location.hash;
const go=h=>{if((location.hash||'')===h)route();else location.hash=h};
async function route(){
  scrolls.set(shown,scrollY);shown=location.hash;
  const me=++seq,p=location.hash.slice(2).split('/');
  let a;try{a=p.map(decodeURIComponent)}catch(e){a=['']}
  if(window.CSS&&CSS.highlights)CSS.highlights.delete('hit');
  $('#zoom').hidden=true;fabSet(false);menuClose();$('#st').classList.remove('on');clearTimeout(typing);dropUrls();
  if(sbOpen&&innerWidth<900)setSb(false);
  if(a[0]==='open'){view=null;return openPath(p.slice(1).map(decodeURIComponent).join('/'))}
  if(a[0]!=='e'){view=null;renderHome();refresh();scrollTo(0,scrolls.get(shown)||0);return}
  const id=a[1];active=location.hash;main('');empty.style.display='none';ask.hidden=false;
  qbox.value=a[2]==='s'?a[3]||'':a[2]==='c'?a[5]||'':'';
  if(!loaded.has(id))out.innerHTML='<p class="g-note">Opening…</p>';
  const data=await getExport(id);
  if(me!==seq)return;
  const m=meta(id);
  if(!data||!m){view=null;ask.hidden=true;out.innerHTML=title('Cannot open this','The export is no longer remembered here. Open it again.')+'<button data-a="openfile">Open export</button>';return}
  view={id,data,i:-1};
  if(a[2]==='c')chatView(me,m,data,+a[3],a[4]===undefined?-1:+a[4],a[5]||'');
  else if(a[2]==='s')results(m,data,a[3]||'');
  else{listView(m,data);scrollTo(0,scrolls.get(shown)||0)}
  refresh();
}
let typing=0;
function find(){
  clearTimeout(typing);
  if(!view)return;
  const q=qbox.value.trim(),base=hrefE(view.id),to=q?base+'/s/'+enc(q):base;
  if(to===location.hash)return;
  /* typing further changes the results on screen instead of adding history */
  if(location.hash.startsWith(base+'/s/')&&q){history.replaceState(history.state,'',to);route().then(()=>qbox.focus())}else location.hash=to;
}

/* ---- tabs and sidebar ---- */
const row=(href,label,small,on,close)=>'<div class="it'+(on?' on':'')+'" data-go="'+ea(href)+'">'+pageIc()+'<span class="nm">'+esc(label)+(small?'<small>'+esc(small)+'</small>':'')+'</span>'+(close?'<b '+close+' aria-label="Remove">×</b>':'')+'</div>';
const pageIc=()=>'<svg class="ic doc" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.500A1.500 1.500 0 0 1 5.500 4h13A1.500 1.500 0 0 1 20 5.500v9a1.500 1.500 0 0 1-1.500 1.500H10l-4.500 4V16A1.500 1.500 0 0 1 4 14.500Z" fill="currentColor" fill-opacity=".12" stroke="currentColor" stroke-width="1.500"/></svg>';
const head=(t,extra)=>'<div class="sh"><span>'+t+'</span>'+(extra||'')+'</div>';
function sidebar(){
  const q=$('#filter').value.trim().toLowerCase(),has=s=>s.toLowerCase().includes(q);
  const here=view&&view.data;
  $('#sOut').innerHTML=here?head('CHATS · '+here.chats.length)+here.chats.map((c,i)=>({c,i})).filter(x=>has(x.c.title)).slice(0,300).map(x=>row(hrefC(view.id,x.i),x.c.title,day(x.c.time),view.i===x.i)).join(''):'';
  $('#sOpen').innerHTML=tabs.length?head('OPEN')+tabs.map((t,n)=>row(hrefC(t.e,t.i),t.title,'',location.hash===hrefC(t.e,t.i),'data-close="'+n+'"')).join(''):'';
  $('#sHist').innerHTML=head('HISTORY',lib.length?'<button data-a="wipe">Clear</button>':'')+(lib.length?lib.map(m=>row(hrefE(m.id),m.name,m.chats+' chats · '+size(m.size),view&&view.id===m.id,'data-forget="'+ea(m.id)+'"')).join(''):'<div class="none">Nothing opened yet</div>');
  $('#sbcard small').textContent='v'+VERSION+' · '+(APP?'App':server?'Local server':'In this browser');
}
function refresh(){
  const T=$('#tabs');
  T.style.display=tabs.length?'flex':'none';
  T.innerHTML=tabs.map((t,n)=>'<div class="tab'+(location.hash.split('/').slice(0,5).join('/')===hrefC(t.e,t.i)?' on':'')+'" data-go="'+ea(hrefC(t.e,t.i))+'">'+pageIc()+'<span>'+esc(t.title)+'</span><b data-close="'+n+'" aria-label="Close tab">×</b></div>').join('');
  const on=T.querySelector('.on');if(on)on.scrollIntoView({block:'nearest',inline:'nearest'});
  sidebar();setHH();saveUi();
}
function closeTab(n){
  const t=tabs.splice(n,1)[0];
  if(t&&location.hash.startsWith(hrefC(t.e,t.i))){const next=tabs[Math.min(n,tabs.length-1)];go(next?hrefC(next.e,next.i):hrefE(t.e))}
  else refresh();
}
/* the folders of the local server, one at a time */
async function folders(dir){
  try{
    const j=await api('ls','p='+enc(dir));
    const up=j.path?'<div class="it" data-dir="'+ea(j.path.split('/').slice(0,-1).join('/'))+'"><span class="nm">↑ Up</span></div>':'';
    const here=j.items.some(x=>x.kind==='json')?'<div class="it" data-go="#/open/'+ea(enc(j.path))+'"><span class="nm"><b>Open this export</b></span></div>':'';
    $('#sFiles').innerHTML=head('FILES · /'+esc(j.path))+here+up+j.items.map(x=>x.kind==='folder'?'<div class="it" data-dir="'+ea(x.p)+'">📁<span class="nm">'+esc(x.name)+'</span></div>':row('#/open/'+enc(x.p),x.name,size(x.size))).join('');
  }catch(e){toast(e.message)}
}

/* ---- chrome ---- */
function setHH(){R.style.setProperty('--hh',((parseInt(getComputedStyle(R).paddingTop)||0)+$('#top').offsetHeight)+'px')}
function setSb(v){sbOpen=v;document.body.classList.toggle('sbo',v);$('#sb').classList.toggle('on',v);$('#bd').classList.toggle('on',v);saveUi()}
function applyTh(){
  if(paperOn()&&S.paperTone==='theme')applyPaper();
  const tone=paperTone()||th;
  if(tone==='auto')R.removeAttribute('data-theme');else R.setAttribute('data-theme',tone);
  $('.thseg').dataset.v=th;$('meta[name=theme-color]').content=getComputedStyle(R).getPropertyValue('--rail').trim();saveUi();
}
function applyFs(){document.body.style.fontSize=fs+'px'}
function applyFont(){
  const ui=FONTS[S.uifont],code=FONTS[S.codefont];
  if(ui&&ui[1])R.style.setProperty('--ui',ui[1]+',system-ui,sans-serif');else R.style.removeProperty('--ui');
  if(code&&code[1])R.style.setProperty('--mono',code[1]+',ui-monospace,monospace');else R.style.removeProperty('--mono');
}
function applyS(){
  document.body.classList.toggle('fxui',!!S.ui);
  R.style.scrollBehavior=S.smooth?'smooth':'auto';
  applyFont();FX.sync();
}
function syncSet(){
  $('#mode').value=th;
  document.querySelectorAll('[data-k]').forEach(e=>{if(e.tagName==='SELECT'){if(!e.options.length)e.innerHTML=opts(e.dataset.k);e.value=S[e.dataset.k]}else e.checked=!!S[e.dataset.k]});
}
function settings(cat){syncSet();themeList();paperList();$('#st').classList.add('on');stPage(cat?$('#st details.cat'):null)}
function stPage(cat){
  document.querySelectorAll('#st details.cat').forEach(d=>{d.open=d===cat;d.classList.toggle('cur',d===cat)});
  $('#st').classList.toggle('sub',!!cat);
  $('#sttitle').textContent=cat?cat.querySelector('summary').textContent.toLowerCase():'Settings';
  $('#st .box').scrollTop=0;
}
const menu=$('#menu');
function menuOpen(page){
  menu.classList.toggle('still',!S.menuAnim||calmMotion());
  if(sbOpen&&innerWidth<900)setSb(false);
  if(document.activeElement)document.activeElement.blur();
  $('.mmain').hidden=page==='about';$('.mabout').hidden=page!=='about';
  if(page==='about'){
    $('.mver').textContent=VERSION;$('.wnew h3').textContent='New in v'+VERSION;
    $('.wnew ul').innerHTML=WHATSNEW.map(t=>'<li>'+esc(t)+'</li>').join('');
  }
  menu.classList.add('on');$('#menubtn').setAttribute('aria-expanded','true');
}
function menuClose(){menu.classList.remove('on');$('#menubtn').setAttribute('aria-expanded','false')}
const ico=d=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>';
function fabSet(on){
  $('#fab').classList.toggle('on',on);$('#fabs').classList.toggle('on',on);$('#fabm').setAttribute('aria-expanded',on);
  if(!on)return;
  const items=[['M3.500 7a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z','Open export',pick]];
  if(view)items.push(['M17 11a6.500 6.500 0 1 1-13 0 6.500 6.500 0 0 1 13 0ZM16 16l4 4','Search chats',()=>ask.hidden?go(hrefE(view.id)):qbox.focus()],['M4 6h16M4 12h16M4 18h16','All chats',()=>go(hrefE(view.id))]);
  items.push(['M4 11.500 12 5l8 6.500V20H4Z','Home',()=>go('')]);
  $('#fabl').replaceChildren(...items.map(([icon,label,run],k)=>{
    const b=document.createElement('button');b.type='button';b.style.setProperty('--k',items.length-1-k);
    b.innerHTML='<span></span><i>'+ico(icon)+'</i>';b.querySelector('span').textContent=label;
    b.onclick=e=>{e.stopPropagation();fabSet(false);run()};return b;
  }));
  $('#fabl').offsetWidth;
}
function pick(){$('#f').click()}
async function copy(t){
  try{await navigator.clipboard.writeText(t)}catch(e){
    const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();
    const ok=document.execCommand('copy');x.remove();if(!ok)return toast('Could not copy');
  }
  toast('Copied');
}
async function wipe(){
  if(!confirm('Forget all opened exports? Your files are not touched.'))return;
  for(const m of [...lib])await forget(m.id);
  tabs=[];saveUi();go('');
}

function buzz(){
  const ms=+S.vib||0;if(!ms)return;
  try{if(window.hgSave&&hgSave.pulse)hgSave.pulse(ms);else if(navigator.vibrate)navigator.vibrate(ms)}catch(e){}
}
document.addEventListener('click',e=>{if(e.isTrusted&&e.target.closest&&e.target.closest('button,summary,select,input[type=checkbox],a,[data-a],[data-go],[data-dir],[data-close],[data-forget],.g-pic'))buzz()},true);
const ACT={
  back,home:()=>go(''),sidebar:()=>setSb(!sbOpen),openfile:pick,openfolder:()=>$('#fd').click(),
  find:()=>{if(!view){if(lib.length)go(hrefE(lib[0].id));else return toast('Open an export first')}setTimeout(()=>{menuClose();qbox.focus()},60)},
  mainmenu:()=>menuOpen('main'),menuclose:menuClose,about:()=>menuOpen('about'),
  thset:v=>{th=v;applyTh();FX.sync()},
  'f-':()=>{fs=Math.max(12,fs-1);applyFs();saveUi()},'f+':()=>{fs=Math.min(24,fs+1);applyFs();saveUi()},freset:()=>{fs=16;applyFs();saveUi()},
  full:()=>{menuClose();document.fullscreenElement?document.exitFullscreen():R.requestFullscreen&&R.requestFullscreen().catch(()=>toast('Full screen is not available'))},
  settings:()=>{menuClose();settings()},stback:()=>{if($('#st').classList.contains('sub'))stPage(null);else $('#st').classList.remove('on')},
  morelook:()=>settings(true),look:v=>setLook(+v),accent:v=>setAccent(v),paper:v=>setPaper(v),
  top:()=>scrollTo({top:0,behavior:'smooth'}),wipe
};
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-a],[data-go],[data-dir],[data-close],[data-forget],[data-copy],[data-code],[data-save],.g-pic');
  if(!t)return;
  const d=t.dataset;
  if(d.close!==undefined){e.stopPropagation();closeTab(+d.close)}
  else if(d.forget!==undefined){e.stopPropagation();forget(d.forget)}
  else if(d.copy!==undefined){if(view)copy(view.data.chats[view.i].msgs[+d.copy].x)}
  else if(d.code!==undefined)copy(t.closest('.g-code').querySelector('code').textContent);
  else if(d.save!==undefined){if(view&&view.data.assets)saveAsset(view.data,d.save,d.name)}
  else if(d.go!==undefined)go(d.go);
  else if(d.dir!==undefined)folders(d.dir);
  else if(d.a)ACT[d.a]&&ACT[d.a](d.v);
  else if(t.src){$('#zoom img').src=t.src;$('#zoom').hidden=false}
});
$('#zoom').onclick=()=>$('#zoom').hidden=true;
$('#fabm').addEventListener('click',e=>{e.stopPropagation();fabSet(!$('#fab').classList.contains('on'))});
$('#fabs').addEventListener('click',()=>fabSet(false));
$('#st').addEventListener('click',e=>{if(e.target.id==='st')return e.target.classList.remove('on');
  const h=e.target.closest('details.cat>summary');if(h){e.preventDefault();stPage(h.parentNode)}});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.id==='f'||t.id==='fd'){const files=[...t.files];t.value='';return openPicked(files)}
  if(t.id==='mode'){th=t.value;applyTh();FX.sync();return}
  if(t.id==='accc')return themeList();
  const k=t.dataset.k;if(!k)return;
  S[k]=t.type==='checkbox'?t.checked:t.value;
  if(k==='vib')buzz();
  if(k==='fxstyle'||k==='fxlines')S.paper='none';
  saveS();
  if(k==='keep'&&!S.keep){quiet(tx('list','readwrite',o=>o.clear()));quiet(tx('data','readwrite',o=>o.clear()));toast('Kept chats removed from this browser')}
  applyLook();applyTh();applyS();if(k.startsWith('paper'))paperList();
});
$('#themes').addEventListener('input',e=>{if(e.target.id==='accc'){S.custom=e.target.value;S.accent='custom';saveS();applyLook();applyTh()}});
$('#filter').addEventListener('input',sidebar);
qbox.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{if(qbox.value.trim().length>1)find()},450)});
ask.addEventListener('submit',e=>{e.preventDefault();qbox.blur();find()});
addEventListener('keydown',e=>{
  if(e.key==='Escape'){$('#zoom').hidden=true;menuClose();fabSet(false);$('#st').classList.remove('on')}
  else if((e.ctrlKey||e.metaKey)&&e.key==='f'&&view&&!e.shiftKey){e.preventDefault();ACT.find()}
});
addEventListener('scroll',()=>{$('#up').style.display=scrollY>700?'block':'none'},{passive:true});
addEventListener('hashchange',()=>{
  if(history.state&&history.state.n!==undefined)step=history.state.n;else history.replaceState({n:++step},'');
  route();
});
addEventListener('resize',setHH);
/* dropping an export on the page opens it */
addEventListener('dragover',e=>e.preventDefault());
addEventListener('drop',e=>{e.preventDefault();openPicked([...e.dataTransfer.files])});

(async()=>{
  try{
    const st=JSON.parse(localStorage.getItem('hg-state'));
    if(st){tabs=st.tabs||[];th=st.th||'dark';fs=st.fs||16;sbOpen=st.sb}
  }catch(e){}
  if(!('webkitdirectory' in $('#fd'))||APP)$('#odir').hidden=true;
  if(APP)$('#menu [data-a=full]').hidden=true;
  setSb(sbOpen===undefined?innerWidth>=900:!!sbOpen&&innerWidth>=900);
  applyLook();applyTh();applyFs();applyS();
  lib=(await quiet(tx('list','readonly',o=>o.getAll()))||[]).sort((a,b)=>b.opened-a.opened);
  tabs=tabs.filter(t=>meta(t.e));
  if(/^https?:/.test(location.protocol)){
    try{const j=await api('info');if(j.app==='ghost')server=j}catch(e){}
  }
  await route();
  if(server){
    folders('');
    try{found=(await api('scan')).items}catch(e){}
    if(found.length&&!active)renderHome();
  }
  setTimeout(()=>document.body.classList.add('anim'),300);
})();
