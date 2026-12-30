/* What the shared look (look.js) and the app (app.js) both use. */
'use strict';
const $=s=>document.querySelector(s),R=document.documentElement;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const ea=s=>esc(s).replace(/"/g,'&quot;');
const DEF={v:2,vib:'15',accent:'neon',custom:'#7c5cff',fxstyle:'waves',fxlines:'all',fps:'60',parallax:true,paper:'none',paperTone:'own',paperStr:'normal',menuAnim:true,smooth:true,crAuto:true,ui:true,keep:true,uifont:'system',codefont:'jetbrains'};
let S={...DEF};try{
  const kept=JSON.parse(localStorage.getItem('hg-set'));
  /* settings saved by 1.1 with its untouched look move to the new default */
  if(kept&&!kept.v&&kept.accent==='hikari'&&kept.fxstyle==='shapes'){delete kept.accent;delete kept.fxstyle}
  Object.assign(S,kept,{v:2});
}catch(e){}
const saveS=()=>{try{localStorage.setItem('hg-set',JSON.stringify(S))}catch(e){}};
/* what is on screen */
let active=null,sbOpen,th='dark',fs=16;
const FONTS={system:['System default',''],roboto:['Roboto','"HG Roboto"'],jetbrains:['JetBrains Mono','"HG Mono"']};
const OPTS={get fxstyle(){return FXS},paperTone:{own:'The paper\'s own color',theme:'Follow day / night mode'},paperStr:{soft:'Soft',normal:'Normal',strong:'Strong'},vib:{'0':'Off','15':'Light','30':'Medium','55':'Strong'},fps:{'60':'60 fps (smooth)','30':'30 fps (saves battery)'},fxlines:{home:'On the Home screen',all:'Everywhere',off:'Off'},
  get uifont(){return Object.fromEntries(Object.entries(FONTS).map(([k,v])=>[k,v[0]]))},get codefont(){return this.uifont}};
const opts=k=>Object.entries(OPTS[k]).map(([v,n])=>'<option value="'+v+'"'+(S[k]===v?' selected':'')+'>'+n+'</option>').join('');
