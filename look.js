/* Themes, papers, background effects and the Home animations, copied from HIKARI ./DESK. */
'use strict';
/* accent themes: accent color, plus surface tint used at night [bg,rail,card,border,code] */
const THEMES={
  hikari:['Hikari Lime','#c5ee34'],
  oled:['Oled','#1e88ff',['#000000','#000000','#0a0a0b','#1d1f23','#111214']],
  ocean:['Ocean','#38a0ff',['#0f1420','#131a29','#182134','#283450','#1d2840']],
  neon:['Neon','#ff2a93',['#0b0a0d','#0f0e12','#16141a','#2c2833','#1d1a22']],
  sunset:['Sunset','#ff9a3c',['#17110e','#1d1511','#251b15','#41301f','#2d2119']],
  ember:['Ember','#e8813a',['#130e0c','#19120f','#221915','#392a21','#2a1f19']],
  obsidian:['Obsidian','#d9b43a',['#111114','#161519','#1d1c21','#323037','#242329']],
  moon:['Moon','#00c4cf',['#0f141b','#131a23','#19222d','#293646','#1f2a37']],
  menes:['Menes','#49d480',['#10151a','#141b21','#1a232b','#2a3742','#202b34']],
  atticus:['Atticus','#94b961',['#161513','#1b1a17','#22211d','#39372f','#2a2823']],
  tomyris:['Tomyris','#f0549a',['#160f14','#1c131a','#251922','#412a3a','#2e1f2a']],
  bling:['Bling','#52d3a4',['#120f1c','#171324','#1f1a30','#342c4e','#27213c']],
  bump:['Bump','#f76f68',['#151822','#1a1e2b','#222736','#363d52','#2a3042']],
  violet:['Violet','#9d85ff',['#111019','#161421','#1d1a2c','#302b48','#252138']],
  custom:['Custom color','']};
const hex2=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lum=h=>hex2(h).map(v=>(v/=255)<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const mix=(h,to,t)=>'#'+hex2(h).map((v,i)=>Math.round(v+(hex2(to)[i]-v)*t).toString(16).padStart(2,'0')).join('');
/* push the accent toward black or white until it reads on the given background */
const readable=(c,bg)=>{const to=contrast('#000000',bg)>=contrast('#ffffff',bg)?'#000000':'#ffffff';let t=0,x=c;while(contrast(x,bg)<4.5&&t<1)x=mix(c,to,t+=.05);return x};
/* identity: the [./▶] mark. White parts take the text color, the triangle takes the theme color */
const MARK='M76 72h48v16H76z',TRI='M8 8l60 40-60 40z';
const logo=(cls,extra)=>'<svg class="'+cls+'" viewBox="0 0 132 96" aria-hidden="true">'+(extra||'')+'<path class="lm" d="'+MARK+'"/><path class="lt" d="'+TRI+'"/></svg>';
function setFavicon(c){
  const f=$('#fav');if(!f)return;
  f.href='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0d0f14"/><svg x="5" y="5" width="54" height="54" viewBox="0 0 132 96"><path fill="#fff" d="'+MARK+'"/><path fill="'+c+'" d="'+TRI+'"/></svg></svg>');
}
function applyAccent(){
  let el=$('#accent');if(!el){el=document.createElement('style');el.id='accent';document.head.appendChild(el)}
  const k=THEMES[S.accent]?S.accent:'hikari',c=k==='custom'?(/^#[0-9a-f]{6}$/i.test(S.custom)?S.custom:'#7c5cff'):THEMES[k][1],t=THEMES[k][2];
  setFavicon(c);
  if(k==='hikari'){el.textContent='';return}
  const ink=contrast(c,'#101010')>=contrast(c,'#ffffff')?'#101010':'#ffffff';
  const light='--ac:'+readable(c,'#eceef1')+';--soft:'+c+'26';
  const dark='--ac:'+readable(c,t?t[2]:'#16181c')+';--soft:'+c+'24'+(t?';--bg:'+t[0]+';--rail:'+t[1]+';--card:'+t[2]+';--bd:'+t[3]+';--code:'+t[4]:'');
  el.textContent=':root:root{--fill:'+c+';--ink:'+ink+';'+light+'}:root:root[data-theme="dark"]{'+dark+'}@media (prefers-color-scheme:dark){:root:root:not([data-theme="light"]){'+dark+'}}';
}
/* paper textures: a seamless tile drawn once on a canvas, used instead of the moving background */
const PAPERS={none:['No paper (animation)'],paper:['Paper','#f3ead7'],sepia:['Sepia','#e9dcc0'],night:['Night (black paper)','#17171a']};
/* papers removed in 1.30 map to the closest one that is left */
const PAPER_OLD={white:'paper',cream:'paper',washi:'paper',linen:'paper',canvas:'paper',lined:'paper',grid:'paper',dots:'paper',recycled:'paper',parchment:'sepia',kraft:'sepia',black:'night'};
const TILE=320,tiles={};
function paperTile(k,bg,strength){
  const id=k+bg+strength;if(tiles[id])return tiles[id];
  const c=document.createElement('canvas');c.width=c.height=TILE;const g=c.getContext('2d');
  /* fixed seed, so a paper looks the same every time */
  let seed=[...k].reduce((n,ch)=>n*31+ch.charCodeAt(0)|0,7);
  const rnd=(a=0,b=1)=>{seed=seed*1103515245+12345|0;return a+((seed>>>8)/16777216)*(b-a)};
  const night=lum(bg)<.2,m={soft:.55,normal:1,strong:1.7}[strength]||1;
  const ink=(a,light)=>light===undefined?(night?'rgba(255,250,235,'+a*m*.55+')':'rgba(72,52,24,'+a*m+')'):'rgba(255,255,255,'+a*m*(night?.3:1)+')';
  /* everything is repeated on the neighbouring tiles so the edges join */
  const wrap=draw=>{for(const x of[-TILE,0,TILE])for(const y of[-TILE,0,TILE]){g.save();g.translate(x,y);draw();g.restore()}};
  g.fillStyle=bg;g.fillRect(0,0,TILE,TILE);
  const blotch=(n,a,r0,r1)=>{for(let i=0;i<n;i++){const x=rnd(0,TILE),y=rnd(0,TILE),r=rnd(r0,r1),light=rnd()<.4||undefined;
    wrap(()=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,ink(a*(light?2:1),light));gr.addColorStop(1,'rgba(128,128,128,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)})}};
  const fibers=(n,a,len,w,curl)=>{for(let i=0;i<n;i++){const x=rnd(0,TILE),y=rnd(0,TILE),t=rnd(0,6.29),l=rnd(len*.4,len),bx=rnd(-curl,curl),by=rnd(-curl,curl),light=rnd()<.3||undefined,al=a*rnd(.4,1);
    wrap(()=>{g.strokeStyle=ink(al,light);g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(t)*l/2+bx,y+Math.sin(t)*l/2+by,x+Math.cos(t)*l,y+Math.sin(t)*l);g.stroke()})}};
  const specks=(n,a,s)=>{for(let i=0;i<n;i++){const light=rnd()<.45||undefined;g.fillStyle=ink(rnd(a*.3,a),light);const z=rnd(.6,s);g.fillRect(rnd(0,TILE-z),rnd(0,TILE-z),z,z)}};
    specks(9000,.1,1.6);
  if(k==='paper'){blotch(16,.025,30,90);fibers(220,.09,12,.6,4)}
  if(k==='sepia'){blotch(40,.055,20,90);fibers(260,.12,15,.7,6);specks(220,.26,2.2)}
  if(k==='night')fibers(380,.11,14,.7,5);
  return tiles[id]=c.toDataURL('image/png');
}
if(PAPER_OLD[S.paper])S.paper=PAPER_OLD[S.paper];
const paperOn=()=>S.paper!=='none'&&!!PAPERS[S.paper];
/* a paper with its own color also decides light or dark, so code colors stay readable */
const paperTone=()=>paperOn()&&S.paperTone!=='theme'?(lum(PAPERS[S.paper][1])<.2?'dark':'light'):null;
const nightNow=()=>th==='dark'||(th==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches);
function paperColor(k){const own=PAPERS[k][1];return S.paperTone==='theme'&&nightNow()?mix(own,'#0b0c0e',.86):own}
function applyPaper(){
  let el=$('#paperCss');if(!el){el=document.createElement('style');el.id='paperCss';document.head.appendChild(el)}
  document.body.classList.toggle('paper',paperOn());
  if(!paperOn()){el.textContent='';return}
  const bg=paperColor(S.paper),night=lum(bg)<.2,k=THEMES[S.accent]?S.accent:'neon',ac=k==='custom'?S.custom:THEMES[k][1];
  const fg=night?'#e8e5dd':'#241f18';
  const v={bg,fg,mut:readable(mix(bg,fg,.6),mix(bg,fg,.06)),card:mix(bg,'#ffffff',night?.05:.4),code:mix(bg,night?'#ffffff':'#000000',night?.07:.055),
    bd:mix(bg,fg,.18),rail:mix(bg,night?'#000000':'#ffffff',night?.25:.22),ac:readable(ac,mix(bg,'#000000',night?0:.055)),soft:ac+'26'};
  el.textContent=':root:root:root:root{'+Object.entries(v).map(([n,c])=>'--'+n+':'+c).join(';')+';--paper:url("'+paperTile(S.paper,bg,S.paperStr)+'")}';
}
function applyLook(){applyAccent();applyPaper()}
function paperList(){
  $('#papers').innerHTML=Object.entries(PAPERS).map(([k,v])=>'<button type="button" data-a="paper" data-v="'+k+'" role="radio" aria-checked="'+(S.paper===k)+'"><i'+(v[1]?' style="background:url('+paperTile(k,paperColor(k),S.paperStr)+')"':'')+'></i>'+esc(v[0])+'</button>').join('');
}
function setPaper(k){S.paper=k;saveS();applyPaper();applyTh();paperList();FX.sync()}
function themeList(){
  $('#themes').innerHTML=Object.entries(THEMES).map(([k,v])=>{const c=k==='custom'?S.custom:v[1];
    const b= '<button data-a="accent" data-v="'+k+'" role="radio" aria-checked="'+(S.accent===k)+'"><span class="sw" style="--b:'+(v[2]?v[2][2]:'#16181c')+';--c:'+ea(c)+'"></span>'+v[0]+'</button>';
    return k==='custom'?'<div class="cr">'+b+'<input type="color" id="accc" value="'+ea(S.custom)+'" aria-label="Pick a color"></div>':b}).join('');
}
function setAccent(k){S.accent=k;saveS();applyLook();applyTh();themeList()}
const FXS={particles:'Particles (connected, reacts to touch)',circuit:'Circuit lines',aurora:'Aurora / mesh gradient',waves:'Waves',snow:'Falling snow',rain:'Rain',matrix:'Matrix rain',shapes:'Floating shapes',fog:'Fog drift',stars:'Starfield'};
const FX=(()=>{
  const cv=$('#fx'),g=cv.getContext('2d'),CELL=32,TAU=Math.PI*2,calm=matchMedia('(prefers-reduced-motion: reduce)');
  let W=0,H=0,D=1,raf=0,last=0,seen=0,key='',E=null,color='#38a0ff',grid='#888',dark=true,time=0,scroll=0;
  const touch={x:-1e4,y:-1e4,t:0};
  const rnd=(a,b)=>a+Math.random()*(b-a),int=(a,b)=>Math.floor(rnd(a,b)),wrap=(v,m,pad=0)=>((v+pad)%(m+2*pad)+m+2*pad)%(m+2*pad)-pad;
  const many=(per,min,max)=>Math.max(min,Math.min(max,Math.round(W*H/per)));
  const list=(n,f)=>Array.from({length:n},(_,i)=>f(i));
  /* parallax: far things (small z) move less than the page */
  const depth=(y,z,pad)=>wrap(y-(S.parallax?scroll*z*.35:0),H,pad);
  const rgb=()=>/^#[0-9a-f]{6}$/i.test(color)?hex2(color):[56,160,255];
  const hsl=(shift,a)=>{let [r,gg,b]=rgb().map(v=>v/255);const mx=Math.max(r,gg,b),mn=Math.min(r,gg,b),d=mx-mn;
    let h=!d?0:mx===r?((gg-b)/d)%6:mx===gg?(b-r)/d+2:(r-gg)/d+4;const l=(mx+mn)/2,s=d?d/(1-Math.abs(2*l-1)):0;
    return 'hsla('+((h*60+shift+360)%360)+','+Math.round(s*100)+'%,'+Math.round(dark?Math.max(45,l*100):Math.min(55,l*100+10))+'%,'+a+')'};
  const blob=(x,y,rx,ry,c0,c1)=>{g.save();g.translate(x,y);g.scale(rx,ry);const gr=g.createRadialGradient(0,0,0,0,0,1);gr.addColorStop(0,c0);gr.addColorStop(1,c1);g.fillStyle=gr;g.fillRect(-1,-1,2,2);g.restore()};
  const dot=(x,y,r)=>{g.beginPath();g.arc(x,y,r,0,TAU);g.fill()};
  const line=(a,b,c,d)=>{g.beginPath();g.moveTo(a,b);g.lineTo(c,d);g.stroke()};

  const EFFECTS={
  particles(){
    const P=list(many(6000,40,110),()=>({x:rnd(0,W),y:rnd(0,H),vx:rnd(-16,16),vy:rnd(-16,16),z:rnd(.3,1)}));
    return{
      step(dt){for(const p of P){
        const dx=p.x-touch.x,dy=depth(p.y,p.z,20)-touch.y,d=Math.hypot(dx,dy);
        if(touch.t>0&&d<110&&d>1){p.x+=dx/d*(110-d)*dt*2.2;p.y+=dy/d*(110-d)*dt*2.2}
        p.x=wrap(p.x+p.vx*dt,W,20);p.y=wrap(p.y+p.vy*dt,H,20)}},
      draw(){
        const at=P.map(p=>[p.x,depth(p.y,p.z,20),p.z]);g.strokeStyle=g.fillStyle=color;g.lineWidth=1;
        for(let i=0;i<at.length;i++){const a=at[i];
          for(let j=i+1;j<at.length;j++){const b=at[j],dx=a[0]-b[0],dy=a[1]-b[1],q=dx*dx+dy*dy;
            if(q<10000){g.globalAlpha=(1-Math.sqrt(q)/100)*.6;line(a[0],a[1],b[0],b[1])}}
          const near=Math.hypot(a[0]-touch.x,a[1]-touch.y);
          if(touch.t>0&&near<140){g.globalAlpha=(1-near/140)*.7;line(a[0],a[1],touch.x,touch.y)}
          g.globalAlpha=.35+a[2]*.55;dot(a[0],a[1],1+a[2]*1.8)}
      }}
  },
  circuit(){
    const snap=n=>Math.round(rnd(0,n/CELL))*CELL;
    const spawn=(t,anywhere)=>{const h=Math.random()<.5,back=Math.random()<.5?-1:1;
      return Object.assign(t,{x:h?(anywhere?snap(W):back>0?0:Math.ceil(W/CELL)*CELL):snap(W),y:h?snap(H):(anywhere?snap(H):back>0?0:Math.ceil(H/CELL)*CELL),
        dx:h?back:0,dy:h?0:back,v:rnd(45,120),len:rnd(60,190),run:0,pts:[],wait:anywhere?0:rnd(0,1.5)})};
    const T=list(many(22000,8,34),()=>spawn({},true));
    return{
      step(dt){for(const t of T){
        if(t.wait>0){t.wait-=dt;continue}
        let s=t.v*dt;
        while(s>0){
          const pos=t.dx?t.x:t.y,dir=t.dx||t.dy,next=(dir>0?Math.floor(pos/CELL+1.001):Math.ceil(pos/CELL-1.001))*CELL,step=Math.min(s,Math.abs(next-pos));
          t.x+=t.dx*step;t.y+=t.dy*step;s-=step;t.run+=step;
          if(Math.abs((t.dx?t.x:t.y)-next)<.01&&Math.random()<.2){t.pts.unshift({x:t.x,y:t.y});t.pts.length=Math.min(t.pts.length,8);const k=Math.random()<.5?1:-1;[t.dx,t.dy]=t.dx?[0,k]:[k,0]}
        }
        const m=t.len;if(t.x<-m||t.y<-m||t.x>W+m||t.y>H+m)spawn(t,false)}},
      draw(){
        g.strokeStyle=grid;g.globalAlpha=.28;g.lineWidth=1;
        for(let x=CELL;x<W;x+=CELL)line(x+.5,0,x+.5,H);
        for(let y=CELL;y<H;y+=CELL)line(0,y+.5,W,y+.5);
        if(calm.matches)return;
        g.strokeStyle=g.fillStyle=color;g.lineWidth=1.3;g.lineCap='round';
        for(const t of T){
          if(t.wait>0)continue;
          let left=Math.min(t.len,t.run),ax=t.x,ay=t.y,used=0;
          /* head, then the corners behind it, then straight on past the oldest corner */
          const n=t.pts.length,old=t.pts[n-1],bef=t.pts[n-2]||t;
          const end=old?{x:old.x+Math.sign(old.x-bef.x)*1e4,y:old.y+Math.sign(old.y-bef.y)*1e4}:{x:t.x-t.dx*1e4,y:t.y-t.dy*1e4};
          for(const p of [...t.pts,end]){
            if(left<=0)break;
            const d=Math.hypot(p.x-ax,p.y-ay);if(!d)continue;
            const use=Math.min(d,left),ex=ax+(p.x-ax)*use/d,ey=ay+(p.y-ay)*use/d,k=Math.ceil(use/10);
            for(let i=0;i<k;i++){g.globalAlpha=.85*Math.max(0,1-(used+use*i/k)/t.len);line(ax+(ex-ax)*i/k,ay+(ey-ay)*i/k,ax+(ex-ax)*(i+1)/k,ay+(ey-ay)*(i+1)/k)}
            used+=use;left-=use;ax=ex;ay=ey;
          }
          g.globalAlpha=.22;dot(t.x,t.y,5);g.globalAlpha=1;dot(t.x,t.y,1.8);
        }
      }}
  },
  aurora(){
    const B=list(5,i=>({x:rnd(0,1),y:rnd(0,1),a:rnd(0,TAU),b:rnd(0,TAU),s:rnd(.08,.2),h:[0,55,-50,110,25][i]}));
    return{soft:1,step(){},draw(){
      for(const o of B){const x=(o.x+.25*Math.sin(time*o.s+o.a))*W,y=(o.y+.2*Math.cos(time*o.s*.8+o.b))*H;
        blob(x,y,W*.85,H*.34,hsl(o.h,dark?.27:.3),hsl(o.h,0))}
    }}
  },
  waves(){
    return{step(){},draw(){
      for(let i=0;i<4;i++){
        const base=H*(.66+i*.075)-(S.parallax?Math.min(scroll*.04*(i+1),H*.12):0),amp=30-i*4,f=.008+i*.0022,v=time*(.55+i*.25)*(i%2?-1:1);
        g.beginPath();g.moveTo(0,H);
        for(let x=0;x<=W+8;x+=8)g.lineTo(x,base+Math.sin(x*f+v)*amp+Math.sin(x*f*2.3-v*1.4)*amp*.35);
        g.lineTo(W,H);g.closePath();g.globalAlpha=.1+i*.035;g.fillStyle=hsl(i*14,1);g.fill();
        g.globalAlpha=.45;g.strokeStyle=hsl(i*14,1);g.lineWidth=1.2;g.stroke();
      }
    }}
  },
  snow(){
    const F=list(many(3200,60,200),()=>({x:rnd(0,W),y:rnd(0,H),z:[.3,.6,1][int(0,3)],p:rnd(0,TAU)}));
    return{step(dt){const wind=Math.sin(time*.22)*26;for(const f of F){f.y=wrap(f.y+(18+52*f.z)*dt,H,8);f.x=wrap(f.x+(wind*f.z+Math.sin(time+f.p)*9)*dt,W,8)}},
      draw(){g.fillStyle=dark?'#eaf4ff':color;for(const f of F){g.globalAlpha=.25+f.z*.6;dot(f.x,depth(f.y,f.z,8),.6+f.z*2)}}}
  },
  rain(){
    const F=list(many(3600,50,180),()=>({x:rnd(0,W),y:rnd(0,H),z:[.35,.65,1][int(0,3)]}));
    return{step(dt){for(const f of F){f.y=wrap(f.y+(330+420*f.z)*dt,H,30);f.x=wrap(f.x+70*f.z*dt,W,30)}},
      draw(){g.strokeStyle=color;for(const f of F){const y=depth(f.y,f.z,30);g.lineWidth=.6+f.z*.8;g.globalAlpha=.18+f.z*.45;line(f.x,y,f.x-(1.5+f.z*3),y-(8+f.z*18))}}}
  },
  matrix(){
    const N=16,SIZE=15,GL='アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ光0123456789{}<>=+*';
    const ch=()=>GL[int(0,GL.length)],C=list(Math.ceil(W/SIZE),()=>({y:rnd(-H,H),v:rnd(60,210),c:list(N,ch)}));
    return{step(dt){for(const c of C){c.y+=c.v*dt;if(c.y-N*SIZE>H){c.y=rnd(-H*.6,0);c.v=rnd(60,210)}if(Math.random()<dt*5)c.c[int(0,N)]=ch()}},
      draw(){g.font='13px monospace';g.textAlign='center';
        C.forEach((c,i)=>{for(let k=0;k<N;k++){const y=Math.floor(c.y/SIZE-k)*SIZE;if(y<-SIZE||y>H+SIZE)continue;
          g.globalAlpha=k?(1-k/N)*.65:1;g.fillStyle=k?color:(dark?'#ffffff':color);g.fillText(c.c[(k+int(0,1))%N],i*SIZE+SIZE/2,y)}})}}
  },
  shapes(){
    const P=list(many(20000,10,26),i=>({x:rnd(0,W),y:rnd(0,H),z:[.3,.6,1][i%3],n:[3,4,6,0][int(0,4)],a:rnd(0,TAU),va:rnd(-.6,.6),vx:rnd(-9,9),vy:rnd(-14,-4)}));
    return{step(dt){for(const p of P){p.a+=p.va*dt;p.x=wrap(p.x+p.vx*p.z*dt,W,50);p.y=wrap(p.y+p.vy*p.z*dt,H,50)}},
      draw(){g.strokeStyle=g.fillStyle=color;for(const p of P){const r=8+p.z*24,y=depth(p.y,p.z,50);
        g.beginPath();if(!p.n)g.arc(p.x,y,r*.8,0,TAU);else for(let i=0;i<p.n;i++){const a=p.a+i*TAU/p.n;g[i?'lineTo':'moveTo'](p.x+Math.cos(a)*r,y+Math.sin(a)*r)}
        g.closePath();g.globalAlpha=.04+p.z*.05;g.fill();g.globalAlpha=.18+p.z*.4;g.lineWidth=.6+p.z;g.stroke()}}}
  },
  fog(){
    const B=list(12,i=>({x:rnd(0,W),y:rnd(0,H),r:rnd(.45,.9),v:rnd(7,24)*(i%2?-1:1),z:rnd(.3,1),p:rnd(0,TAU)}));
    return{soft:1,step(dt){for(const b of B)b.x=wrap(b.x+b.v*dt,W,W*.7)},
      draw(){for(const b of B)blob(b.x,depth(b.y+Math.sin(time*.2+b.p)*26,b.z,150),W*b.r,W*b.r*.45,hsl(0,dark?.13:.16),hsl(0,0))}}
  },
  stars(){
    const P=list(many(2600,80,240),()=>({x:rnd(0,W),y:rnd(0,H),z:[.2,.5,1][int(0,3)],p:rnd(0,TAU)}));
    return{step(dt){for(const p of P)p.x=wrap(p.x-4*p.z*p.z*dt*3,W,4)},
      draw(){for(const p of P){g.fillStyle=p.z>.6?color:(dark?'#dfe8ff':color);g.globalAlpha=(.3+p.z*.55)*(.7+.3*Math.sin(time*2+p.p));dot(p.x,wrap(p.y-(S.parallax?scroll*p.z*.5:0),H,4),.5+p.z*1.3)}}}
  }};

  function colors(){const c=getComputedStyle(R);color=c.getPropertyValue('--ac').trim()||color;grid=c.getPropertyValue('--bd').trim()||grid;
    const b=c.getPropertyValue('--bg').trim();dark=/^#[0-9a-f]{6}$/i.test(b)?lum(b)<.3:true}
  function build(force){
    const k=EFFECTS[S.fxstyle]?S.fxstyle:'aurora',w=cv.clientWidth,h=cv.clientHeight;
    if(!w||!h||(!force&&k===key&&w===W&&h===H))return;
    W=w;H=h;key=k;E=null;cv.width=1;
    E=EFFECTS[k]();D=E.soft?1:Math.min(devicePixelRatio||1,2);cv.width=W*D;cv.height=H*D;
  }
  function draw(){
    g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);g.globalAlpha=1;
    scroll=scrollY;E.draw();g.globalAlpha=1;
  }
  function frame(now){
    raf=requestAnimationFrame(frame);
    /* a little under the frame time, so a 60 Hz screen is not halved by timer jitter */
    if(now-last<(S.fps==='30'?30:14))return;
    const dt=Math.min(.1,(now-last)/1000);last=now;time+=dt;touch.t-=dt;
    if(now-seen>500){seen=now;colors();build()}
    scroll=scrollY;E.step(dt);draw();
  }
  function sync(){
    const home=$('#empty').style.display!=='none'&&!document.body.classList.contains('editing');
    const on=paperOn()?false:S.fxlines==='all'?!document.body.classList.contains('editing'):S.fxlines!=='off'&&home;
    cv.classList.toggle('on',on);document.body.classList.toggle('fxon',on);
    if(document.body.classList.contains('home')!==home)document.body.classList.toggle('home',home);
    cancelAnimationFrame(raf);raf=0;
    if(!on||document.hidden)return;
    colors();build();if(!E)return;draw();
    if(!calm.matches)raf=requestAnimationFrame(frame);
  }
  const mo=new MutationObserver(sync);
  mo.observe($('#empty'),{attributes:true,attributeFilter:['style']});
  mo.observe(document.body,{attributes:true,attributeFilter:['class']});
  mo.observe(R,{attributes:true,attributeFilter:['data-theme','style']});
  document.addEventListener('visibilitychange',sync);
  addEventListener('resize',sync);
  if(calm.addEventListener)calm.addEventListener('change',sync);
  const poke=e=>{const p=e.touches?e.touches[0]:e;if(p){touch.x=p.clientX;touch.y=p.clientY;touch.t=1.2}};
  ['pointerdown','pointermove','touchstart','touchmove'].forEach(n=>addEventListener(n,poke,{passive:true}));
  return{sync,running:()=>!!raf,color:()=>color,style:()=>key};
})();
/* one-tap looks: a background effect plus an accent */
const PRESETS=[['waves','neon'],['shapes','hikari'],['shapes','neon'],['shapes','oled'],['shapes','ocean'],['circuit','neon'],['circuit','ocean'],['circuit','hikari'],['aurora','neon'],['aurora','ocean'],['aurora','hikari'],['particles','oled'],['particles','ocean'],['waves','ocean'],['waves','hikari']];
const FXN={shapes:'Shapes',circuit:'Circuit',aurora:'Aurora',particles:'Particles',waves:'Waves'};
function thumb(fx,k){
  const c=THEMES[k][1],t=THEMES[k][2],bg=t?t[0]:'#101214';let p='';
  if(fx==='circuit')p='<path d="M0 12H18L26 20H46L54 10H72M8 44V32L18 24H30M40 44L50 32H72" fill="none" stroke="'+c+'" stroke-width="1.4"/><g fill="'+c+'"><circle cx="26" cy="20" r="2"/><circle cx="54" cy="10" r="2"/><circle cx="30" cy="24" r="2"/></g>';
  if(fx==='aurora')p='<defs><radialGradient id="g'+k+'"><stop offset="0" stop-color="'+c+'" stop-opacity=".85"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient><radialGradient id="v'+k+'"><stop offset="0" stop-color="#8b5cf6" stop-opacity=".7"/><stop offset="1" stop-color="#8b5cf6" stop-opacity="0"/></radialGradient></defs><ellipse cx="18" cy="8" rx="34" ry="24" fill="url(#g'+k+')"/><ellipse cx="58" cy="38" rx="34" ry="24" fill="url(#v'+k+')"/>';
  if(fx==='particles')p='<path d="M10 12L26 24L44 10L62 22M26 24L36 36L62 22" fill="none" stroke="'+c+'" stroke-width=".7" opacity=".6"/><g fill="'+c+'"><circle cx="10" cy="12" r="2"/><circle cx="26" cy="24" r="2.6"/><circle cx="44" cy="10" r="1.8"/><circle cx="62" cy="22" r="2.4"/><circle cx="36" cy="36" r="2"/><circle cx="14" cy="36" r="1.4"/></g>';
  if(fx==='waves')p='<g fill="none" stroke="'+c+'" stroke-width="1.6"><path d="M0 22Q12 10 24 22T48 22T72 22T96 22"/><path d="M0 30Q12 18 24 30T48 30T72 30T96 30" opacity=".6"/><path d="M0 38Q12 26 24 38T48 38T72 38T96 38" opacity=".3"/></g>';
  if(fx==='shapes')p='<g fill="none" stroke="'+c+'" stroke-width="1.6"><path d="M14 8L23 24H5Z"/><rect x="46" y="7" width="13" height="13" rx="2" transform="rotate(18 52 13)"/><circle cx="34" cy="31" r="7"/><path d="M62 29l5 9h-10z" opacity=".6"/></g>';
  return '<svg class="fx-'+fx+'" viewBox="0 0 72 44" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="72" height="44" fill="'+bg+'"/><g>'+p+'</g></svg>';
}
function presetHtml(){
  return '<h2>LOOKS</h2><div class="looks">'+PRESETS.map(([f,k],i)=>'<button type="button" data-a="look" data-v="'+i+'" aria-pressed="'+(S.fxstyle===f&&S.accent===k&&S.paper==='none')+'">'+thumb(f,k)+'<span><b>'+FXN[f]+'</b><small><i style="background:'+THEMES[k][1]+'"></i>'+(k==='hikari'?'Lime':THEMES[k][0])+(i?'':' · default')+'</small></span></button>').join('')
    +'<button type="button" data-a="morelook"><svg viewBox="0 0 72 44" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="72" height="44" fill="var(--card)"/><g stroke="var(--fill)" stroke-width="1.6" fill="var(--card)"><path d="M16 13H56M16 22H56M16 31H56"/><circle cx="44" cy="13" r="3.5"/><circle cx="28" cy="22" r="3.5"/><circle cx="48" cy="31" r="3.5"/></g></svg><span><b>More style?</b><small>Open settings</small></span></button></div>';
}
function setLook(i){
  const p=PRESETS[i];if(!p)return;
  S.fxstyle=p[0];S.accent=p[1];S.paper='none';if(S.fxlines==='off'||S.fxlines==='none')S.fxlines='all';
  saveS();applyLook();applyTh();FX.sync();syncSet();themeList();paperList();
  document.querySelectorAll('.looks button').forEach((b,k)=>b.setAttribute('aria-pressed',k===i));
}
const calmMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp01=v=>v<0?0:v>1?1:v,ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
/* the play mark and the underscore, cut into the same number of triangles */
const SHARDS=(()=>{
  const n=4,pt=(i,j)=>[36+60*i/n,8+40*i/n+80*j/n],a=[],b=[];
  for(let i=0;i<n;i++)for(let j=0;j<n-i;j++){
    a.push([pt(i,j),pt(i+1,j),pt(i,j+1)]);
    if(i+j<n-1)a.push([pt(i+1,j),pt(i+1,j+1),pt(i,j+1)]);
  }
  for(let k=0;k<a.length/2;k++){
    const x=14+104*k/8,y=68,w=104/8,h=18;
    b.push([[x,y],[x+w,y],[x,y+h]],[[x+w,y],[x+w,y+h],[x,y+h]]);
  }
  const mid=t=>(t[0][0]+t[1][0]+t[2][0])/3;a.sort((p,q)=>mid(p)-mid(q));
  return a.map((t,i)=>[t,b[i]]);
})();
const morphMark=on=>'<svg class="emblem morph'+(on?'':' idle')+'" viewBox="0 0 132 96" aria-hidden="true">'+SHARDS.map(([a])=>'<polygon points="'+a.join(' ')+'"/>').join('')+'</svg>';
function markFrame(svg,now){
  const t=now%5600,p=t<1900?0:t<3100?(t-1900)/1200:t<4400?1:1-(t-4400)/1200;
  if(svg._p===p)return;svg._p=p;
  svg.childNodes.forEach((el,i)=>{
    const [a,b]=SHARDS[i],d=i/SHARDS.length*.4,e=ease(clamp01((p-d)/.6)),fly=Math.sin(Math.PI*e);
    const pts=a.map((v,k)=>[v[0]+(b[k][0]-v[0])*e,v[1]+(b[k][1]-v[1])*e]);
    const cx=(pts[0][0]+pts[1][0]+pts[2][0])/3,cy=(pts[0][1]+pts[1][1]+pts[2][1])/3;
    const turn=fly*(i%2?1.9:-1.5),c=Math.cos(turn),s=Math.sin(turn),dx=fly*((i*37%23)-11)*1.3,dy=fly*((i*53%19)-12)*1.6;
    el.setAttribute('points',pts.map(([x,y])=>(cx+(x-cx)*c-(y-cy)*s+dx).toFixed(1)+','+(cy+(x-cx)*s+(y-cy)*c+dy).toFixed(1)).join(' '));
    el.style.fillOpacity=1-fly*(i%3)*.25;
  });
}
/* "Open Anything." breaks into triangles that fly apart and settle as "View Everything." */
const PHRASES=[['YOUR ','CHATS.'],['YOUR ','DEVICE.']];
function layoutTitle(cv){
  const h1=cv.parentNode,W=h1.clientWidth;if(!W)return null;
  const cs=getComputedStyle(h1),root=getComputedStyle(R),dpr=Math.min(2,devicePixelRatio||1);
  const fg=root.getPropertyValue('--fg').trim(),ac=root.getPropertyValue('--ac').trim();
  const probe=cv.getContext('2d'),font=px=>'800 '+px+'px '+cs.fontFamily;
  probe.font=font(100);
  const wide=Math.max(...PHRASES.map(p=>probe.measureText(p.join('')).width));
  const size=Math.min(46,Math.floor(100*(W-4)/wide)),H=Math.round(size*1.7),cell=Math.max(5,size/4.5);
  cv.width=W*dpr;cv.height=H*dpr;cv.style.height=H+'px';
  const layers=PHRASES.map(([one,two])=>{
    const o=document.createElement('canvas');o.width=cv.width;o.height=cv.height;const g=o.getContext('2d');
    g.scale(dpr,dpr);g.font=font(size);g.textBaseline='middle';g.fillStyle=fg;g.fillText(one,1,H/2);
    g.fillStyle=ac;g.fillText(two,1+g.measureText(one).width,H/2);
    const data=g.getImageData(0,0,o.width,o.height).data,tris=[];
    const inked=(x,y)=>{for(let v=0;v<cell;v+=2)for(let u=0;u<cell;u+=2){const i=((Math.floor((y+v)*dpr))*o.width+Math.floor((x+u)*dpr))*4+3;if(data[i]>20)return true}return false};
    let k=0;
    for(let y=0;y<H;y+=cell)for(let x=0;x<W;x+=cell){
      if(!inked(x,y))continue;
      for(const t of[[[x,y],[x+cell,y],[x,y+cell]],[[x+cell,y],[x+cell,y+cell],[x,y+cell]]]){
        k++;tris.push({t,d:x/W*.3+(k*29%17)/100,vx:((k*47%31)-15)*3,vy:((k*61%29)-14)*3.4,r:((k*13%11)-5)*.5});
      }
    }
    return{o,tris};
  });
  return{W,H,dpr,layers,key:fg+ac+W+cs.fontFamily};
}
function titleFrame(cv,now){
  const root=getComputedStyle(R),h1=cv.parentNode;
  let L=cv._L;
  if(!L||now-(L.checked||0)>600){
    const key=root.getPropertyValue('--fg').trim()+root.getPropertyValue('--ac').trim()+h1.clientWidth+getComputedStyle(h1).fontFamily;
    if(!L||L.key!==key){L=cv._L=layoutTitle(cv);if(!L)return;cv._still=-1}
    L.checked=now;
  }
  const HOLD=3000,MOVE=1500,cycle=HOLD+MOVE,at=Math.floor(now/cycle)%2,t=now%cycle,u=t<HOLD?0:(t-HOLD)/MOVE;
  if(!u&&cv._still===at)return;
  cv._still=u?-1:at;
  const g=cv.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,cv.width,cv.height);
  if(!u){g.drawImage(L.layers[at].o,0,0);return}
  g.setTransform(L.dpr,0,0,L.dpr,0,0);
  const paint=(layer,progress)=>{
    for(const s of layer.tris){
      const far=progress(s);if(far>=1)continue;
      const [a,b,c]=s.t,cx=(a[0]+b[0]+c[0])/3,cy=(a[1]+b[1]+c[1])/3;
      g.save();g.globalAlpha=1-far;
      g.translate(cx+s.vx*far,cy+s.vy*far);g.rotate(s.r*far);g.translate(-cx,-cy);
      /* a hair larger than the cell, so no seams show while the pieces are still together */
      g.beginPath();g.moveTo(a[0]-.4,a[1]-.4);g.lineTo(b[0]+.6,b[1]-.4);g.lineTo(c[0]-.4,c[1]+.6);g.closePath();g.clip();
      g.drawImage(layer.o,0,0,L.W,L.H);g.restore();
    }
  };
  paint(L.layers[at],s=>ease(clamp01((u-s.d)/.45)));
  paint(L.layers[1-at],s=>1-ease(clamp01((u-.35-s.d*.6)/.45)));
}
/* the card stream: endless, drifting on its own, and draggable */
let CR={n:0,pos:0,to:0,cards:[],hold:false,quiet:0};
function crHtml(cards){
  const n=cards.length,copies=Math.ceil(7/n)*n; /* few cards are repeated, so the stream has no gap */
  Object.assign(CR,{cards,n:copies,pos:((CR.pos%copies)+copies)%copies||0,to:0});CR.to=CR.pos;
  let out='';
  for(let k=0;k<copies;k++){
    const c=cards[k%n];
    out+='<div class="cd'+(c.img?' pic':'')+'" data-k="'+k+'" tabindex="'+(k<n?0:-1)+'" role="button"'+(k<n?'':' aria-hidden="true"')+'>'
      +(c.img?'<img src="'+ea(c.img)+'" alt="" loading="lazy" draggable="false">':'<span class="pv">'+(c.icon||'')+(c.text?'<p>'+esc(c.text)+'</p>':'')+'</span>')
      +'<span class="cap"><b>'+esc(c.title)+'</b>'+(c.meta?'<small>'+esc(c.meta)+'</small>':'')+'</span></div>';
  }
  return '<div class="cr" aria-label="Carousel">'+out+'</div><div class="crn"><button type="button" data-cr="-1" aria-label="Previous">‹</button><span></span><button type="button" data-cr="1" aria-label="Next">›</button></div>';
}
function crPlace(){
  const box=document.querySelector('.cr');if(!box)return;
  const n=CR.n,real=CR.cards.length,first=box.firstElementChild;if(!first)return;
  const step=first.offsetWidth*.68;
  let mid=null;
  for(const c of box.children){
    let o=(+c.dataset.k-CR.pos)%n;if(o>n/2)o-=n;if(o<-n/2)o+=n;
    const a=Math.abs(o),edge=Math.min(n/2,box.clientWidth/step/2+.8);
    c.style.transform='translate3d('+(o*step).toFixed(1)+'px,'+(o*o*6).toFixed(1)+'px,0) rotate('+(o*5).toFixed(2)+'deg) scale('+Math.max(.7,1-a*.08).toFixed(3)+')';
    c.style.opacity=clamp01((edge-a)/.7).toFixed(2);c.style.zIndex=100-Math.round(a*10);c.style.visibility=a>edge?'hidden':'';
    const is=a<.5;c.classList.toggle('mid',is);if(is)mid=c;
  }
  const s=document.querySelector('.crn span'),i=((Math.round(CR.pos)%real)+real)%real;
  if(s)s.textContent=(i+1)+' / '+real;
}
function crGo(d){CR.to=Math.round(CR.to)+d;CR.quiet=Date.now()+5000;if(calmMotion())CR.pos=CR.to;crPlace()}
/* one animation loop for all three, stopped whenever Home is not on screen */
let dashRaf=0,dashLast=0;
function dashFrame(now){
  dashRaf=0;
  const hero=document.querySelector('#empty .px');
  if(!hero||!hero.offsetParent)return;
  const dt=Math.min(.05,(now-dashLast)/1000||0);dashLast=now;
  const calm=calmMotion();
  if(!calm&&hero.getBoundingClientRect().bottom>0){
    const m=hero.querySelector('.emblem.morph');if(m)markFrame(m,now);
    const cv=hero.querySelector('canvas');if(cv)titleFrame(cv,now);
  }
  const box=document.querySelector('.cr');
  if(box){
    const busy=CR.hold||Date.now()<CR.quiet||document.hidden||calm||box.contains(document.activeElement)||$('#st').classList.contains('on')||(sbOpen&&innerWidth<900);
    if(S.crAuto&&!busy)CR.to+=dt*.28;
    const gap=CR.to-CR.pos;
    if(Math.abs(gap)>.001){CR.pos+=gap*Math.min(1,dt*9);crPlace()}
  }
  dashRaf=requestAnimationFrame(dashFrame);
}
function dashStart(){
  $('main').classList.toggle('home',!active);
  const h1=document.querySelector('#empty .hero-title');
  if(h1&&!calmMotion()){h1.classList.add('live');h1.appendChild(document.createElement('canvas'))}
  crPlace();
  if(!dashRaf)dashRaf=requestAnimationFrame(dashFrame);
}
{
  const E=$('#empty');let drag=null,moved=false;
  E.addEventListener('pointerdown',e=>{
    moved=false;
    if(e.target.closest('.cr')){CR.hold=true;drag={x:e.clientX,at:CR.pos,last:e.clientX,v:0}}
    else if(e.target.closest('.crn'))CR.quiet=Date.now()+8000;
  });
  addEventListener('pointermove',e=>{
    if(!drag)return;
    const card=document.querySelector('.cr .cd');if(!card)return;
    const step=card.offsetWidth*.68,dx=e.clientX-drag.x;
    if(Math.abs(dx)>8)moved=true;
    drag.v=(drag.last-e.clientX)/step;drag.last=e.clientX;
    CR.to=CR.pos=drag.at-dx/step;crPlace();
  },{passive:true});
  const up=()=>{if(!drag)return;CR.to=CR.pos+Math.max(-2,Math.min(2,drag.v*7));drag=null;CR.hold=false;CR.quiet=Date.now()+2500};
  addEventListener('pointerup',up);addEventListener('pointercancel',up);
  /* a sideways wheel or trackpad swipe moves the cards; an ordinary wheel keeps scrolling the page */
  E.addEventListener('wheel',e=>{
    if(!e.target.closest('.cr'))return;
    const d=e.shiftKey?e.deltaY||e.deltaX:e.deltaX;
    if(!d||Math.abs(e.deltaX)<Math.abs(e.deltaY)&&!e.shiftKey)return;
    e.preventDefault();CR.to+=d/240;CR.quiet=Date.now()+2500;
  },{passive:false});
  E.addEventListener('click',e=>{
    const b=e.target.closest('[data-cr]');if(b)return crGo(+b.dataset.cr);
    const c=e.target.closest('.cr .cd');if(!c)return;
    if(moved){moved=false;return}
    if(!c.classList.contains('mid')){
      let o=(+c.dataset.k-CR.pos)%CR.n;if(o>CR.n/2)o-=CR.n;if(o<-CR.n/2)o+=CR.n;
      CR.to=Math.round(CR.pos+o);CR.quiet=Date.now()+5000;if(calmMotion()){CR.pos=CR.to;crPlace()}return;
    }
    const it=CR.cards[+c.dataset.k%CR.cards.length];if(it.id){if(innerWidth<900)setSb(false);openDoc(it.id)}
  });
  E.addEventListener('keydown',e=>{if(!e.target.closest('.cr'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();crGo(e.key==='ArrowLeft'?-1:1);const m=document.querySelector('.cr .cd.mid');if(m)m.focus({preventScroll:true})}
    else if(e.key==='Enter'){e.preventDefault();e.target.closest('.cd').click()}});
  addEventListener('resize',()=>{if(!active)crPlace()});
  /* parallax behind the header */
  const move=(k,v)=>{const p=document.querySelector('.px');if(p)p.style.setProperty(k,v)};
  addEventListener('pointermove',e=>{if(S.parallax&&!active){move('--px',(e.clientX/innerWidth-.5).toFixed(3));move('--py',(e.clientY/innerHeight-.5).toFixed(3))}},{passive:true});
  addEventListener('scroll',()=>{if(S.parallax&&!active)move('--sy',Math.min(scrollY,240))},{passive:true});
}
