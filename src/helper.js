(()=>{if(window.__rc)return;
const refs=[],ids=new WeakMap();
const shown=e=>e.checkVisibility?e.checkVisibility({visibilityProperty:true}):e.getClientRects().length>0;
const RSEL={button:'button,input[type=button],input[type=submit],input[type=reset],summary',link:'a[href]',textbox:'textarea,input:not([type]),input[type=text],input[type=email],input[type=search],input[type=url],input[type=tel],input[type=password]',checkbox:'input[type=checkbox]',radio:'input[type=radio]',combobox:'select',heading:'h1,h2,h3,h4,h5,h6'};
const has=(a,b)=>(a||'').replace(/\s+/g,' ').toLowerCase().includes(b.toLowerCase());
const find=t=>{const m=/^(role|text|label|placeholder):(.*)$/s.exec(t);
 const ref=/^@?(?:f\d+)?e(\d+)$/.exec(t);if(ref){const e=refs[ref[1]];if(!e||!e.isConnected)throw Error('stale ref '+t+': take a new snapshot');return[e]}
 if(!m)return document.querySelectorAll(t);
 const v=m[2];
 if(m[1]==='role'){const i=v.indexOf(':'),r=i<0?v:v.slice(0,i),n=i<0?'':v.slice(i+1);
  return[...document.querySelectorAll((RSEL[r]?RSEL[r]+',':'')+'[role='+r+']')].filter(e=>shown(e)&&(!n||has(name(e),n)))}
 if(m[1]==='placeholder')return[...document.querySelectorAll('[placeholder]')].filter(e=>has(e.placeholder,v));
 if(m[1]==='label')return[...new Set([...[...document.querySelectorAll('label')].filter(l=>l.control&&has(l.textContent,v)).map(l=>l.control),...[...document.querySelectorAll('[aria-label]')].filter(e=>has(e.getAttribute('aria-label'),v))])];
 const w=document.createTreeWalker(document.body,4),out=new Set();let n;
 while(n=w.nextNode())if(has(n.data,v)&&!/^(SCRIPT|STYLE)$/.test(n.parentNode.tagName))out.add(n.parentNode);return[...out]};
const moving=e=>document.getAnimations().filter(a=>a.playState==='running'&&a.effect&&a.effect.target&&a.effect.target.contains(e));
const inside=(e,n)=>{for(;n;n=n.parentNode||n.host)if(n===e)return true;return false};
const hit=(x,y)=>{let h=document.elementFromPoint(x,y);while(h&&h.shadowRoot){const n=h.shadowRoot.elementFromPoint(x,y);if(!n||n===h)break;h=n}return h};
const kinds=['pointerdown','mousedown','pointerup','mouseup','click'];let want=null,bad=false,seen=false;
const on=v=>{if(!v.isTrusted)return;if(v.type==='pointerdown'){seen=true;if(!v.composedPath().includes(want))bad=true}
 if(bad){v.preventDefault();v.stopImmediatePropagation()}};
const guard=e=>{landed();if(e.tagName==='IFRAME')return;want=e;kinds.forEach(k=>addEventListener(k,on,true))};
const landed=()=>{if(want)kinds.forEach(k=>removeEventListener(k,on,true));const r=want&&(bad||!seen)?'moved':'ok';want=null;bad=seen=false;return r};
const next=f=>{let r,o;const go=()=>{cancelAnimationFrame(r);clearTimeout(o);m.disconnect();f()};const m=new MutationObserver(go);m.observe(document,{subtree:true,childList:true,attributes:true,characterData:true});r=requestAnimationFrame(go);o=setTimeout(go,100)};
const act=(t,mode,ms)=>new Promise((ok,no)=>{const end=performance.now()+ms;let last,why='not found',runs,scroll=window!==top;
 const tick=()=>{try{const all=find(t);if(all.length>1)return no(Error('strict mode: '+all.length+' elements match '+t));
  const e=all[0];if(e){if(mode===3)return ok(e.textContent);
   let r=e.getBoundingClientRect();
   if(mode===1&&(scroll||r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth)){e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});scroll=false;r=e.getBoundingClientRect()}
   const x=r.x+r.width/2,y=r.y+r.height/2,key=[r.x,r.y,r.width,r.height].join();
   if(!r.width||!r.height||getComputedStyle(e).visibility!=='visible')why='not visible';
   else if(e.matches(':disabled'))why='disabled';
   else if(mode===2){if(e.readOnly)why='read-only';else{e.focus();if(e.select)e.select();else getSelection().selectAllChildren(e);return ok(1)}}
   // A pending animation holds its first position for a few frames, so it isn't still yet.
   else if((runs=moving(e)).length&&(runs.some(a=>a.pending)||key!==last)){why='still moving';last=runs.some(a=>a.pending)?'':key}
   else if(!inside(e,hit(x,y)))why='covered by another element';
   else{guard(e);return ok({x,y})}}
  if(performance.now()>end)return no(Error('timeout waiting for '+t+': '+why));
  why==='still moving'?requestAnimationFrame(tick):next(tick)}catch(x){no(x)}};tick()});
const cut=(s,n)=>{s=(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n)+'…':s};
const ROLE={A:'link',BUTTON:'button',SELECT:'select',TEXTAREA:'textbox',SUMMARY:'button'};
const TYPE={checkbox:'checkbox',radio:'radio',button:'button',submit:'button',reset:'button',image:'button',range:'slider',file:'file'};
const name=e=>{const l=e.getAttribute('aria-labelledby');return cut(e.getAttribute('aria-label')||(l&&l.split(/\s+/).map(i=>(document.getElementById(i)||{}).textContent||'').join(' '))||(e.labels&&e.labels[0]&&e.labels[0].textContent)||(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)?'':e.innerText)||e.alt||e.placeholder||e.title||(e.tagName==='INPUT'&&TYPE[e.type]==='button'&&e.value)||e.name||'',80)};
const snap=(f='')=>{const out=[(f?'Inside iframe '+f+': ':'# ')+cut(document.title,100),location.href.slice(0,200)];let text='';
 const flush=()=>{const t=cut(text,300);if(t)out.push(t);text=''};
 const walk=n=>{for(const c of(n.shadowRoot||n).childNodes){if(out.length>2e4)return;
  if(c.nodeType===3){text+=c.data;continue}if(c.nodeType!==1||/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|HEAD|SVG)$/i.test(c.tagName))continue;
  if(c.checkVisibility&&!c.checkVisibility({visibilityProperty:true})&&getComputedStyle(c).display!=='contents')continue;
  const g=c.tagName,h=/^H([1-6])$/.exec(g);
  const role=c.getAttribute('role')||(g==='INPUT'?TYPE[c.type]||'textbox':g==='A'&&!c.href?'':ROLE[g])||(c.isContentEditable&&!n.isContentEditable?'textbox':'');
  if(/^(link|button|select|textbox|checkbox|radio|slider|file|tab|menuitem|option|switch|combobox|searchbox)$/.test(role)){flush();
   let i=ids.get(c);if(!i){i=refs.length||1;refs[i]=c;ids.set(c,i)}
   let s=f+'e'+i+' '+role+' '+name(c);
   if(g==='SELECT')s+=' = '+cut(c.selectedOptions[0]&&c.selectedOptions[0].text,40);
   else if(role==='textbox'&&c.value)s+=' = '+(c.type==='password'?'***':cut(c.value,80));
   if(c.checked||c.getAttribute('aria-checked')==='true')s+=' [checked]';if(c.matches(':disabled'))s+=' [disabled]';
   out.push(s);continue}
  if(g==='IFRAME'){flush();out.push('iframe '+name(c));continue}
  if(h){flush();out.push('#'.repeat(+h[1])+' '+cut(c.innerText,150));if(!c.querySelector('a,button'))continue}
  const block=!/^inline/.test(getComputedStyle(c).display);if(block)flush();walk(c);if(block)flush()}};
 if(document.body)walk(document.body);flush();if(f&&out.length<3)return'';if(out.length>2e4)out.push('… cut short: the page has more');return out.join('\n')};
const until=(ms,f,what)=>new Promise((ok,no)=>{const end=performance.now()+ms;const t=()=>{try{const v=f();if(v!==undefined)return ok(v);if(performance.now()>end)return no(Error('timeout waiting for '+what()));next(t)}catch(x){no(x)}};t()});
const one=t=>{const a=find(t);if(a.length>1)throw Error('strict mode: '+a.length+' elements match '+t);return a[0]};
const select=(t,v,ms)=>until(ms,()=>{const e=one(t);if(!e||!shown(e)||e.matches(':disabled'))return;const o=[...e.options].find(o=>o.value===v||o.text===v);if(!o)return;o.selected=true;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return 1},()=>'option '+v+' in '+t);
const checked=(t,ms)=>until(ms,()=>{const e=one(t);return e?!!e.checked:undefined},()=>t);
const wait=(t,want,ms)=>until(ms,()=>[...find(t)].some(shown)===want?1:undefined,()=>t+(want?' to appear':' to go away'));
const api={act,snap,landed,find,select,checked,wait};Object.defineProperty(window,'__rc',{value:api})})()