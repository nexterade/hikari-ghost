/* HIKARI ./GHOST. The address after # says what is on screen, so the back button,
   reload and bookmarks work without extra code:
     #                      exports found          #/b/<folder>           browse folders
     #/o/<path>             chats of one export    #/o/<path>/c/<i>       one chat
     #/o/<path>/c/<i>/<m>/<word>  a search hit     #/o/<path>/s/<word>    search results */
(()=>{
  const $=s=>document.querySelector(s),main=$('#main'),ask=$('#ask'),input=ask.querySelector('input'),enc=encodeURIComponent;
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const store={get:k=>{try{return localStorage.getItem('hg-'+k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem('hg-'+k,v)}catch(e){}}};
  const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':n<1024?n+' B':Math.round(n/1024)+' KB';
  const day=t=>t?new Date(t*1000).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'';
  const clock=t=>t?new Date(t*1000).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'}):'';
  const scrolls=new Map();
  let seq=0,shown=location.hash,chat=null,path='';

  async function api(name,args){
    const r=await fetch('api/'+name+(args?'?'+args:''),{cache:'no-store'});
    let j=null;try{j=await r.json()}catch(e){}
    if(!r.ok||!j)throw new Error(j&&j.error||(r.status===403?'Not allowed. Reopen the app.':'The server did not answer'));
    return j;
  }
  function toast(t){const e=$('#toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,2200)}
  async function copy(t){
    try{await navigator.clipboard.writeText(t)}catch(e){
      const x=document.createElement('textarea');x.value=t;document.body.appendChild(x);x.select();
      const ok=document.execCommand('copy');x.remove();if(!ok)return toast('Could not copy');
    }
    toast('Copied');
  }
  const unmark=()=>{if(window.CSS&&CSS.highlights)CSS.highlights.delete('hit')};
  const title=(h,sub)=>'<div class="title"><h1>'+esc(h)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>';
  const note=t=>'<p class="note">'+esc(t)+'</p>';

  /* ---- home and folders ---- */
  const card=(x,href)=>'<a class="card" href="'+href+'"><span class="kind">'+(x.kind==='zip'?'ZIP':x.kind==='json'?'JSON':'DIR')+'</span><span class="name"><b>'+esc(x.name)+'</b><small>'+esc([x.p.split('/').slice(0,-1).join('/'),x.size?size(x.size):'',day(x.time)].filter(Boolean).join(' · '))+'</small></span></a>';
  async function home(me){
    main.innerHTML=title('Your chats, on your device','Open a ChatGPT data export. Nothing is uploaded.')+'<div id="found">'+note('Looking for exports…')+'</div>'+
      '<p><a class="button" href="#/b/">Browse folders</a></p>'+
      '<details><summary>How do I get my export?</summary><p>In ChatGPT open Settings, Data controls, Export data. The download link arrives by email. Save the zip in your Download folder; there is no need to unpack it.</p></details><p class="foot" id="foot"></p>';
    api('info').then(j=>{if(me===seq)$('#foot').textContent='v'+j.version+' · looking in '+j.root}).catch(()=>{});
    let j;try{j=await api('scan')}catch(e){if(me===seq)$('#found').innerHTML=note(e.message);return}
    if(me!==seq)return;
    $('#found').innerHTML=(j.items.length?j.items.map(x=>card(x,'#/o/'+enc(x.p))).join(''):note('No export found here yet. Use Browse folders to pick one.'))+
      (j.complete?'':note('The search stopped early. Browse folders if yours is missing.'));
  }
  async function browse(me,dir){
    main.innerHTML=title('Browse',dir||'/')+note('Loading…');
    let j;try{j=await api('ls','p='+enc(dir))}catch(e){if(me===seq)main.innerHTML=title('Browse',dir)+note(e.message);return}
    if(me!==seq)return;
    const here=j.items.some(x=>x.kind==='json');
    main.innerHTML=title('Browse',j.path||'/')+(here?'<p><a class="button primary" href="#/o/'+enc(j.path)+'">Open the export in this folder</a></p>':'')+
      (j.items.length?j.items.map(x=>card(x,(x.kind==='folder'?'#/b/':'#/o/')+enc(x.p))).join(''):note('No folders, zips or conversation files here.'));
  }

  /* ---- one export ---- */
  async function chatList(me){
    main.innerHTML=note('Reading the export…');
    const j=await api('chats','path='+enc(path));
    if(me!==seq)return;
    let month='';
    main.innerHTML=title(path.split('/').pop()||'Chat export',j.chats.length+(j.chats.length===1?' chat':' chats')+(j.files?' · '+j.files+' files':''))+
      j.chats.map(c=>{
        const m=c.time?new Date(c.time*1000).toLocaleDateString(undefined,{month:'long',year:'numeric'}):'No date';
        const h=m===month?'':'<h2>'+esc(month=m)+'</h2>';
        return h+'<a class="card" href="#/o/'+enc(path)+'/c/'+c.i+'"><span class="name"><b>'+esc(c.title)+'</b><small>'+esc(day(c.time))+' · '+c.n+' messages</small></span></a>';
      }).join('');
  }
  const fileUrl=f=>'api/chatfile?path='+enc(path)+'&id='+enc(f.id);
  function fileHtml(f){
    if(!f.ok)return '<span class="file off">📎 '+esc(f.n)+' <small>not in export</small></span>';
    const u=esc(fileUrl(f)+'&name='+enc(f.n));
    if(f.k==='image')return '<img class="pic" loading="lazy" src="'+u+'" alt="'+esc(f.n)+'">';
    if(f.k==='audio')return '<audio controls preload="none" src="'+u+'"></audio>';
    return '<a class="file" href="'+u+'" download="'+esc(f.n)+'">📎 '+esc(f.n)+' <small>'+size(f.s)+'</small></a>';
  }
  const msgHtml=(m,n)=>'<article class="msg '+(m.r==='user'?'me':'ai')+'" data-m="'+n+'">'+(m.f.length?'<div class="files">'+m.f.map(fileHtml).join('')+'</div>':'')+
    (m.x?'<div class="bub">'+md(m.x)+'</div>':'')+'<footer>'+(m.r==='user'?'You':'ChatGPT')+(m.t?' · '+esc(clock(m.t)):'')+(m.x?' <button type="button" data-copy="'+n+'">Copy</button>':'')+'</footer></article>';
  async function chatView(me,i,target,word){
    main.innerHTML=note('Loading…');
    const c=await api('chat','path='+enc(path)+'&i='+i);
    if(me!==seq)return;
    chat=c;
    main.innerHTML=title(c.title,[day(c.time),c.msgs.length+' messages'].filter(Boolean).join(' · '))+'<div id="msgs"></div>';
    const box=$('#msgs');let at=0,last='';
    const more=count=>{
      let h='';
      for(const end=Math.min(c.msgs.length,at+count);at<end;at++){
        const d=day(c.msgs[at].t);
        if(d&&d!==last)h+='<div class="day">'+esc(last=d)+'</div>';
        h+=msgHtml(c.msgs[at],at);
      }
      box.insertAdjacentHTML('beforeend',h);
    };
    if(!c.msgs.length)box.innerHTML=note('This chat has no visible messages.');
    more(Math.max(30,target>=0?target+10:0));
    const found=target>=0&&box.querySelector('[data-m="'+target+'"]');
    if(found){found.classList.add('hit');found.scrollIntoView({block:'start'});mark(found,word)}
    else scrollTo(0,scrolls.get(shown)||0);
    /* the rest arrives in small steps, so a very long chat opens at once */
    const rest=()=>{if(me===seq&&at<c.msgs.length){more(20);setTimeout(rest,30)}else if(me===seq&&!found)scrollTo(0,scrolls.get(shown)||scrollY)};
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
  async function results(me,q){
    main.innerHTML=note('Searching…');
    const r=await api('chatfind','path='+enc(path)+'&q='+enc(q));
    if(me!==seq)return;
    main.innerHTML=title('Search: '+q,r.total?r.total+(r.total===1?' match':' matches')+(r.total>r.hits.length?', showing the first '+r.hits.length:''):'No matches')+
      r.hits.map(h=>'<a class="card" href="#/o/'+enc(path)+'/c/'+h.i+(h.m<0?'':'/'+h.m+'/'+enc(q))+'"><span class="name"><b>'+esc(h.title)+'</b><span class="snip">'+esc(h.pre)+'<mark>'+esc(h.hit)+'</mark>'+esc(h.post)+'</span><small>'+(h.m<0?'Title':h.r==='user'?'You':'ChatGPT')+(h.t?' · '+esc(day(h.t)):'')+'</small></span></a>').join('');
    scrollTo(0,scrolls.get(shown)||0);
  }

  /* ---- routing ---- */
  async function route(){
    scrolls.set(shown,scrollY);shown=location.hash;
    const me=++seq,p=location.hash.slice(2).split('/');
    let a;try{a=p.map(decodeURIComponent)}catch(e){a=['']}
    unmark();chat=null;$('#zoom').hidden=true;clearTimeout(typing);
    path=a[0]==='o'?a[1]||'':'';
    $('#back').hidden=!location.hash||location.hash==='#';
    ask.hidden=a[0]!=='o';
    input.value=a[2]==='s'?a[3]||'':a[2]==='c'?a[5]||'':'';
    try{
      if(a[0]==='b'){await browse(me,a[1]||'')}
      else if(a[0]!=='o'){await home(me)}
      else if(a[2]==='c')await chatView(me,+a[3],a[4]===undefined?-1:+a[4],a[5]||'');
      else if(a[2]==='s')await results(me,a[3]||'');
      else{await chatList(me);if(me===seq)scrollTo(0,scrolls.get(shown)||0)}
    }catch(e){if(me===seq){main.innerHTML=title('Cannot open this')+note(e.message);ask.hidden=true}}
  }
  let typing=0;
  function find(replace){
    clearTimeout(typing);
    const q=input.value.trim(),base='#/o/'+enc(path),to=q?base+'/s/'+enc(q):base;
    if(to===location.hash)return;
    /* typing further changes the results already on screen instead of adding history */
    if(replace&&location.hash.startsWith(base+'/s/')&&q){history.replaceState(null,'',to);route()}else location.hash=to;
  }
  input.addEventListener('input',()=>{clearTimeout(typing);typing=setTimeout(()=>{if(input.value.trim().length>1){find(true);input.focus()}},450)});
  ask.addEventListener('submit',e=>{e.preventDefault();input.blur();find(true)});
  addEventListener('hashchange',route);
  $('#back').onclick=()=>{
    /* a page opened directly has no history to go back to */
    const before=location.hash;history.back();
    setTimeout(()=>{if(location.hash===before)location.hash=/^#\/o\/[^/]+\//.test(before)?before.split('/').slice(0,3).join('/'):''},250);
  };
  main.addEventListener('click',e=>{
    const c=e.target.closest('[data-copy]'),code=e.target.closest('[data-code]'),pic=e.target.closest('.pic');
    if(c&&chat)copy(chat.msgs[+c.dataset.copy].x);
    else if(code)copy(code.closest('.code').querySelector('code').textContent);
    else if(pic){$('#zoom img').src=pic.src;$('#zoom').hidden=false}
  });
  $('#zoom').onclick=()=>$('#zoom').hidden=true;
  addEventListener('keydown',e=>{if(e.key==='Escape')$('#zoom').hidden=true});

  /* ---- theme and text size ---- */
  const THEMES=['auto','dark','light'],root=document.documentElement;
  let theme=store.get('theme'),font=+store.get('font')||15;
  if(!THEMES.includes(theme))theme='dark';
  const look=()=>{root.dataset.theme=theme;root.style.setProperty('--text',font+'px')};
  $('#theme').onclick=()=>{theme=THEMES[(THEMES.indexOf(theme)+1)%3];store.set('theme',theme);look();toast('Theme: '+theme)};
  const resize=d=>{font=Math.min(22,Math.max(12,font+d));store.set('font',font);look();toast('Text size '+font)};
  $('#smaller').onclick=()=>resize(-1);$('#bigger').onclick=()=>resize(1);
  look();route();
})();
