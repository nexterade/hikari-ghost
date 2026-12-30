/* A small Markdown renderer for chat text. Everything is escaped before any tag is
   added, links are limited to http, https and mailto, and pictures on the web
   become links, so reading an old chat never calls out to anyone. */
window.md=(()=>{
  const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const link=(href,label)=>'<a href="'+href+'" target="_blank" rel="noopener noreferrer">'+label+'</a>';
  const styles=s=>s.replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/__([^_]+)__/g,'<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\w)/g,'$1<em>$2</em>').replace(/~~([^~]+)~~/g,'<del>$1</del>');
  function inline(t){
    const kept=[],keep=h=>'\u0001'+(kept.push(h)-1)+'\u0001';
    t=t.replace(/[\u0001\u0002]/g,'').replace(/`([^`\n]+)`/g,(m,c)=>keep('<code>'+esc(c)+'</code>'));
    t=t.replace(/!?\[([^\]]*)\]\(((?:https?:|mailto:)(?:[^()\s]|\([^()\s]*\))+)(?:\s+"[^"]*")?\)/g,(m,label,u)=>keep(link(esc(u),styles(esc(label||u)))));
    t=t.replace(/https?:\/\/[^\s<>"'\u0001]+[^\s<>"'\u0001.,;:!?)\]]/g,u=>keep(link(esc(u),esc(u))));
    t=styles(esc(t));
    for(let n=0;n<3&&t.includes('\u0001');n++)t=t.replace(/\u0001(\d+)\u0001/g,(m,i)=>kept[i]);
    return t;
  }
  const FENCE=/^\s*(```+|~~~+)\s*([\w+#.-]*)/,ITEM=/^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/,HEAD=/^(#{1,6})\s+(.*)$/,RULE=/^\s*([-*_])(\s*\1){2,}\s*$/,SEP=/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  const cells=l=>l.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(c=>c.trim().replace(/\\\|/g,'|'));
  function render(src,depth){
    const L=src.replace(/\r\n?/g,'\n').split('\n'),o=[];let i=0,m;
    while(i<L.length){
      const l=L[i];
      if(m=l.match(FENCE)){
        const f=m[1],code=[];i++;
        while(i<L.length&&!L[i].trim().startsWith(f))code.push(L[i++]);
        i++;
        o.push('<div class="g-code"><div><span>'+esc(m[2]||'code')+'</span><button type="button" data-code>Copy</button></div><pre><code>'+esc(code.join('\n'))+'</code></pre></div>');continue;
      }
      if(!l.trim()){i++;continue}
      if(m=l.match(HEAD)){const n=Math.min(m[1].length+2,6);o.push('<h'+n+'>'+inline(m[2])+'</h'+n+'>');i++;continue}
      if(RULE.test(l)){o.push('<hr>');i++;continue}
      if(/^\s*>/.test(l)&&depth<6){
        const q=[];while(i<L.length&&/^\s*>/.test(L[i]))q.push(L[i++].replace(/^\s*> ?/,''));
        o.push('<blockquote>'+render(q.join('\n'),depth+1)+'</blockquote>');continue;
      }
      if(l.includes('|')&&i+1<L.length&&L[i+1].includes('-')&&SEP.test(L[i+1])){
        const head=cells(l),rows=[];i+=2;
        while(i<L.length&&L[i].trim()&&L[i].includes('|'))rows.push(cells(L[i++]));
        o.push('<div class="g-table"><table><thead><tr>'+head.map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+head.map((_,k)=>'<td>'+inline(r[k]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');continue;
      }
      if((m=l.match(ITEM))&&depth<6){
        const base=m[1].length,ordered=/\d/.test(m[2]),items=[],from=ordered?parseInt(m[2],10):1;
        while(i<L.length){
          const x=L[i];let n=x.match(ITEM);
          if(n&&n[1].length<=base){if(n[1].length<base||/\d/.test(n[2])!==ordered)break;items.push([n[3]]);i++}
          else if(!x.trim()){const next=L[i+1]||'';if(/^\s/.test(next)&&next.trim()){items[items.length-1].push('');i++}else if((n=next.match(ITEM))&&n[1].length>=base)i++;else break}
          else if(/^\s/.test(x)){items[items.length-1].push(x.slice(Math.min(x.match(/^\s*/)[0].length,base+(ordered?3:2))));i++}
          else break;
        }
        const tag=ordered?'ol':'ul';
        o.push('<'+tag+(from!==1?' start="'+from+'"':'')+'>'+items.map(it=>'<li>'+inline(it[0])+(it.length>1?render(it.slice(1).join('\n'),depth+1):'')+'</li>').join('')+'</'+tag+'>');continue;
      }
      const p=[l];i++;
      while(i<L.length&&L[i].trim()&&!FENCE.test(L[i])&&!HEAD.test(L[i])&&!ITEM.test(L[i])&&!RULE.test(L[i])&&!/^\s*>/.test(L[i])&&!(L[i].includes('|')&&SEP.test(L[i+1]||'')))p.push(L[i++]);
      o.push('<p>'+p.map(inline).join('<br>')+'</p>');
    }
    return o.join('');
  }
  return text=>render(String(text),0);
})();
