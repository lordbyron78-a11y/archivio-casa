'use strict';
/* ===== Dati ===== */
const CATS = {
  libro:{n:'Libro',i:'📚',f:['autore','isbn']},
  fumetto:{n:'Fumetto / manga',i:'🦸',f:['autore','numero']},
  film:{n:'Film',i:'🎬',f:['formato','anno']},
  musica:{n:'Musica',i:'💿',f:['artista','formato']},
  videogioco:{n:'Videogioco',i:'🎮',f:['piattaforma','anno']},
  gioco_tavolo:{n:'Gioco da tavolo / puzzle',i:'🎲',f:['giocatori']},
  utensile:{n:'Attrezzo / utensile',i:'🔧',f:['marca']},
  elettronica:{n:'Elettronica / cavi',i:'🔌',f:['marca','modello']},
  cucina:{n:'Cucina / stoviglie',i:'🍽️',f:[]},
  vestiti:{n:'Vestiti / scarpe',i:'👕',f:['taglia','stagione']},
  tessile:{n:'Biancheria / tessili',i:'🛏️',f:[]},
  giocattolo:{n:'Giocattolo',i:'🧸',f:['eta']},
  decorazione:{n:'Decorazioni / addobbi',i:'🎄',f:['occasione']},
  documento:{n:'Documento / garanzia',i:'📄',f:['scadenza']},
  foto:{n:'Foto / ricordi',i:'🖼️',f:['anno']},
  hobby:{n:'Hobby / sport',i:'⚽',f:[]},
  medicina:{n:'Medicinali / kit',i:'💊',f:['scadenza']},
  ricambi:{n:'Ricambi / viti',i:'🔩',f:[]},
  altro:{n:'Altro',i:'📦',f:[]}
};
const FIELD_LABEL={autore:'Autore',isbn:'ISBN',numero:'Numero',formato:'Formato',anno:'Anno',artista:'Artista',piattaforma:'Piattaforma',giocatori:'Giocatori',marca:'Marca',modello:'Modello',taglia:'Taglia',stagione:'Stagione',eta:'Età',occasione:'Occasione',scadenza:'Scadenza (AAAA-MM-GG)'};
const NODE_TYPES={luogo:{n:'Luogo',i:'🏠'},contenitore:{n:'Contenitore',i:'🧰'}};
const DAY=864e5;
let db={nodes:[],items:[],settings:{theme:'auto',geminiKey:''},v:1};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const node=id=>db.nodes.find(n=>n.id===id);
const kids=id=>db.nodes.filter(n=>(n.parent||null)===(id||null)).sort((a,b)=>a.name.localeCompare(b.name,'it'));
const itemsOf=id=>db.items.filter(i=>i.node===id);
function path(id){const p=[];let n=node(id);while(n){p.unshift(n);n=node(n.parent)}return p}
function pathStr(id){return path(id).map(n=>n.name).join(' › ')}
function descendants(id){let out=[];for(const k of kids(id)){out.push(k.id,...descendants(k.id))}return out}
function countAll(id){const ids=[id,...descendants(id)];return db.items.filter(i=>ids.includes(i.node)).length}

/* ===== Persistenza (IndexedDB) ===== */
const IDB={
  open(){return new Promise((res,rej)=>{const r=indexedDB.open('archivio',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})},
  async get(k){const d=await this.open();return new Promise(res=>{const q=d.transaction('kv').objectStore('kv').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>res(null)})},
  async set(k,v){const d=await this.open();return new Promise((res,rej)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error)})}
};
let saveT;
function save(){db.updated=Date.now();clearTimeout(saveT);saveT=setTimeout(()=>IDB.set('db',db).catch(()=>toast('Salvataggio non riuscito')),150)}
async function load(){const d=await IDB.get('db');if(d){db=Object.assign(db,d);db.settings=Object.assign({theme:'auto',geminiKey:''},d.settings)}}

/* ===== UI base ===== */
function toast(m){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>t.hidden=true,2600)}
function openSheet(html,onClose){const s=$('#sheet');s.innerHTML='<div class="in">'+html+'</div>';s.hidden=false;s._close=onClose;s.onclick=e=>{if(e.target===s)closeSheet()}}
function closeSheet(){const s=$('#sheet');s.hidden=true;s.innerHTML='';if(s._close){const f=s._close;s._close=null;f()}}
function applyTheme(){const t=db.settings.theme;if(t==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.setAttribute('data-theme',t)}
function ask(title,fields,okLabel='Salva'){ // form modale -> Promise(values|null)
  return new Promise(res=>{
    const h=fields.map(f=>{
      if(f.type==='select')return`<label>${esc(f.label)}</label><select name="${f.name}">${f.options.map(o=>`<option value="${esc(o[0])}" ${o[0]==f.value?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
      return`<label>${esc(f.label)}</label><input name="${f.name}" value="${esc(f.value||'')}" ${f.ph?`placeholder="${esc(f.ph)}"`:''} ${f.type?`type="${f.type}"`:''}>`}).join('');
    openSheet(`<h3>${esc(title)}</h3>${h}<div class="btns"><button class="btn" id="fx">Annulla</button><button class="btn pri" id="fo">${esc(okLabel)}</button></div>`,()=>res(null));
    const s=$('#sheet');s.querySelector('input,select')?.focus();
    s.querySelector('#fx').onclick=()=>closeSheet();
    s.querySelector('#fo').onclick=()=>{const v={};s.querySelectorAll('[name]').forEach(e=>v[e.name]=e.value.trim());s._close=null;closeSheet();res(v)};
  });
}
function nodeOptions(excl){const ex=excl?[excl,...descendants(excl)]:[];const out=[['','— nessuno (livello principale) —']];const walk=(p,d)=>{for(const k of kids(p)){if(ex.includes(k.id))continue;out.push([k.id,'  '.repeat(d)+NODE_TYPES[k.type].i+' '+k.name]);walk(k.id,d+1)}};walk(null,0);return out}

/* ===== Suggerimenti proattivi ===== */
function suggestions(){
  const S=[];const now=Date.now();
  const unk0=db.items.filter(i=>!i.node||!node(i.node)).length;
  if(!db.nodes.length){const r=[{ico:'🏠',t:'Crea il primo luogo',d:'Ad esempio «Casa» o «Cantina», poi aggiungi scatole e librerie.',act:'newplace'}];if(unk0)r.unshift({ico:'📥',t:`${unk0} oggetti da sistemare`,d:'Crea un contenitore e spostali dentro.',act:'inbox'});return r}
  if(!db.nodes.some(n=>n.type==='contenitore'))S.push({ico:'🧰',t:'Aggiungi il primo contenitore',d:'Una scatola, una libreria, un armadio: entra in un luogo e premi «+ Contenitore».',act:'go',id:db.nodes[0].id});
  for(const n of db.nodes.filter(n=>n.type==='contenitore')){
    const c=countAll(n.id);const where=pathStr(n.id);
    if(!n.parent)S.push({ico:'📍',t:`«${n.name}» non ha un luogo`,d:'Spostala in Casa, Cantina o dove si trova.',act:'move',id:n.id});
    if(c===0)S.push({ico:'📷',t:`«${n.name}» è vuoto`,d:'Scansiona i codici o fotografa il contenuto per riempirlo.',act:'go',id:n.id});
    else{
      if(!n.photo)S.push({ico:'🖼️',t:`Foto d'insieme per «${n.name}»`,d:'Aiuta a riconoscerla a colpo d\'occhio.',act:'go',id:n.id});
      if(!n.printed)S.push({ico:'🏷️',t:`Stampa l'etichetta di «${n.name}»`,d:`${c} oggetti dentro. QR o elenco, scegli tu.`,act:'label',id:n.id});
      const last=n.checked||n.created||0;
      if(now-last>180*DAY)S.push({ico:'🔁',t:`Ricontrolla «${n.name}»`,d:`Ultimo controllo ${last?Math.round((now-last)/DAY)+' giorni fa':'mai'}. Il contenuto è ancora quello?`,act:'go',id:n.id});
    }
  }
  const seen={};
  for(const i of db.items){
    const k=(i.fields?.isbn||i.barcode||'').trim()||('t:'+i.title.toLowerCase());
    (seen[k]=seen[k]||[]).push(i);
  }
  for(const k in seen)if(seen[k].length>1&&!k.startsWith('t:')||(seen[k].length>1&&k.startsWith('t:')))S.push({ico:'👯',t:`Possibile doppione: «${seen[k][0].title}»`,d:seen[k].map(i=>pathStr(i.node)||'senza posizione').join(' · '),act:'search',q:seen[k][0].title});
  for(const i of db.items){
    const sc=i.fields?.scadenza;if(!sc)continue;const d=new Date(sc);if(isNaN(d))continue;const diff=(d-now)/DAY;
    if(diff<30)S.push({ico:'⏰',t:`«${i.title}» ${diff<0?'è scaduto':'scade presto'} (${sc})`,d:pathStr(i.node),act:'go',id:i.node});
  }
  if(unk0)S.unshift({ico:'📥',t:`${unk0} oggetti da sistemare`,d:'Non sono ancora in nessun contenitore: toccami per spostarli.',act:'inbox'});
  return S.slice(0,8);
}
function runSuggestion(s){
  if(s.act==='newplace')return addNode(null,'luogo');
  if(s.act==='go')return location.hash='n='+s.id;
  if(s.act==='move')return moveNode(s.id);
  if(s.act==='label')return labelSheet(s.id);
  if(s.act==='inbox'){state.q='';render();return setTimeout(()=>document.getElementById('inbox')?.scrollIntoView({behavior:'smooth'}),60)}
  if(s.act==='search'){state.q=s.q;return render()}
}

/* ===== Viste ===== */
const state={q:''};
function route(){const h=location.hash.slice(1);if(h.startsWith('n='))return{n:h.slice(2)};return{n:null}}
function render(){
  const {n}=route();const cur=n&&node(n);const v=$('#view');
  $('#back').hidden=!cur;
  $('#title').textContent=cur?cur.name:'Archivio Casa';
  document.title=cur?cur.name+' · Archivio Casa':'Archivio Casa';
  if(n&&!cur){location.hash='';return}
  v.innerHTML=cur?nodeView(cur):homeView();
  bind(v,cur);
}
function homeView(){
  let h=`<input id="search" type="search" placeholder="🔍 Cerca un oggetto o una scatola…" value="${esc(state.q)}">`;
  if(state.q)return h+searchResults(state.q);
  const S=suggestions();
  h+=`<div class="btns"><button class="btn pri" data-a="scan">📷 Scansiona</button><button class="btn" data-a="photo">🤖 Foto → oggetti</button></div>`;
  if(S.length){h+='<h2>Cosa fare ora</h2>'+S.map((s,i)=>`<div class="card sugg row" data-s="${i}"><div class="ico">${s.ico}</div><div class="tx"><b>${esc(s.t)}</b><small>${esc(s.d)}</small></div></div>`).join('')}
  const loose=looseItems();
  if(loose.length)h+=`<h2 id="inbox">📥 Da sistemare (${loose.length})</h2><div class="mut" style="margin:0 4px 8px">Oggetti non ancora in un contenitore. Spunta quelli da spostare.</div>`+loose.map(i=>`<div class="card row"><input type="checkbox" data-loose="${i.id}" style="width:24px;min-height:24px;flex:none"><div class="tx" data-item="${i.id}"><b>${esc(i.title)}${i.qty>1?' ×'+i.qty:''}</b><small>${esc((CATS[i.cat]||CATS.altro).n)}</small></div></div>`).join('')+`<div class="btns"><button class="btn pri" data-a="moveloose">↪ Sposta selezionati</button><button class="btn" data-a="selall">Seleziona tutti</button></div>`;
  const top=kids(null);
  h+='<h2>Luoghi e contenitori</h2>';
  h+=top.length?top.map(nodeRow).join(''):'<div class="empty">Ancora nulla. Parti dal primo luogo.</div>';
  h+=`<div class="btns"><button class="btn" data-a="newplace">+ Luogo</button><button class="btn" data-a="newcont">+ Contenitore</button></div>`;
  if(db.items.length)h+=`<div class="btns"><button class="btn" data-a="inventory">🖨 Elenco completo / stampa / Excel</button></div>`;
  h+=`<div class="mut" style="text-align:center;margin-top:18px">${db.nodes.length} luoghi/contenitori · ${db.items.length} oggetti</div>`;
  home.S=S;return h;
}
const home={S:[]};
function nodeRow(n){
  const c=countAll(n.id),k=kids(n.id).length;
  return`<div class="card row" data-go="${n.id}"><div class="ico">${NODE_TYPES[n.type].i}</div><div class="tx"><b>${esc(n.name)}</b><small>${k?k+' sotto-elementi · ':''}${c} oggetti${n.parent?' · '+esc(pathStr(n.parent)):''}</small></div><span>›</span></div>`;
}
function itemRow(i,showPath){
  const c=CATS[i.cat]||CATS.altro;
  return`<div class="card row" data-item="${i.id}">${i.cover?`<img class="cv" src="${esc(i.cover)}" alt="">`:`<div class="ico">${c.i}</div>`}<div class="tx"><b>${esc(i.title)}${i.qty>1?' ×'+i.qty:''}</b><small>${esc(c.n)}${i.fields?.autore?' · '+esc(i.fields.autore):''}${showPath?' · 📍 '+esc(pathStr(i.node)||'senza posizione'):''}</small></div></div>`;
}
function searchResults(q){
  const t=q.toLowerCase();
  const ns=db.nodes.filter(n=>n.name.toLowerCase().includes(t));
  const is=db.items.filter(i=>(i.title+' '+Object.values(i.fields||{}).join(' ')+' '+(CATS[i.cat]?.n||'')).toLowerCase().includes(t));
  let h='';
  if(ns.length)h+='<h2>Luoghi e contenitori</h2>'+ns.map(nodeRow).join('');
  if(is.length)h+='<h2>Oggetti</h2>'+is.map(i=>itemRow(i,true)).join('');
  return h||'<div class="empty">Nessun risultato.</div>';
}
function nodeView(n){
  const crumbs=['<a data-go="">Archivio</a>',...path(n.id).slice(0,-1).map(p=>`<a data-go="${p.id}">${esc(p.name)}</a>`)].join(' › ');
  const ks=kids(n.id),its=itemsOf(n.id);
  const last=n.checked?Math.round((Date.now()-n.checked)/DAY):null;
  let h=`<div class="crumbs">${crumbs}</div>`;
  if(n.photo)h+=`<img class="photo" src="${n.photo}" alt="">`;
  if(n.note)h+=`<div class="card">${esc(n.note)}</div>`;
  h+=`<div class="mut" style="margin:0 4px 8px">${NODE_TYPES[n.type].n} · ${countAll(n.id)} oggetti in totale${last!==null?` · controllata ${last===0?'oggi':last+' giorni fa'}`:''}</div>`;
  if(n.type==='contenitore'||true)h+=`<div class="btns"><button class="btn pri" data-a="scan">📷 Scansiona</button><button class="btn" data-a="photo">🤖 Foto → oggetti</button><button class="btn" data-a="additem">+ Oggetto</button></div>`;
  if(ks.length)h+='<h2>Contiene</h2>'+ks.map(nodeRow).join('');
  h+=`<div class="btns"><button class="btn" data-a="newcont">+ Contenitore qui</button>${n.type==='luogo'?'<button class="btn" data-a="newplace">+ Sotto-luogo</button>':''}</div>`;
  h+='<h2>Oggetti</h2>'+(its.length?its.map(i=>itemRow(i)).join(''):'<div class="empty">Vuoto. Scansiona o fotografa per riempirlo.</div>');
  h+=`<h2>Gestione</h2><div class="btns"><button class="btn" data-a="label">🏷️ Etichetta</button><button class="btn" data-a="checked">✅ Contenuto controllato</button><button class="btn" data-a="nphoto">🖼️ Foto d'insieme</button><button class="btn" data-a="move">↪ Sposta</button><button class="btn" data-a="rename">✏️ Modifica</button><button class="btn danger" data-a="delnode">🗑 Elimina</button></div>`;
  return h;
}
function bind(v,cur){
  const s=$('#search');if(s)s.oninput=e=>{state.q=e.target.value;const pos=e.target.selectionStart;render();const s2=$('#search');s2.focus();s2.setSelectionRange(pos,pos)};
  v.querySelectorAll('[data-go]').forEach(e=>e.onclick=()=>{state.q='';location.hash=e.dataset.go?'n='+e.dataset.go:''});
  v.querySelectorAll('[data-item]').forEach(e=>e.onclick=()=>itemSheet(e.dataset.item));
  v.querySelectorAll('[data-s]').forEach(e=>e.onclick=()=>runSuggestion(home.S[+e.dataset.s]));
  v.querySelectorAll('[data-a]').forEach(e=>e.onclick=()=>action(e.dataset.a,cur));
}
function action(a,cur){
  const id=cur?.id||null;
  ({
    scan:()=>scanner(id),
    photo:()=>photoFlow(id),
    additem:()=>editItem({node:id}),
    newplace:()=>addNode(id,'luogo'),
    newcont:()=>addNode(id,'contenitore'),
    label:()=>labelSheet(id),
    inventory:()=>labelSheet(null),
    selall:()=>document.querySelectorAll('[data-loose]').forEach(c=>c.checked=true),
    moveloose:()=>moveLoose(),
    checked:()=>{cur.checked=Date.now();save();toast('Contenuto segnato come controllato');render()},
    nphoto:()=>nodePhoto(cur),
    move:()=>moveNode(id),
    rename:()=>renameNode(cur),
    delnode:()=>delNode(cur)
  })[a]?.();
}

/* ===== Luoghi / contenitori ===== */
async function addNode(parent,type){
  if(type==='contenitore'&&!parent&&!db.nodes.length)toast('Meglio creare prima un luogo (es. Casa)');
  const v=await ask(type==='luogo'?'Nuovo luogo':'Nuovo contenitore',[
    {name:'name',label:'Nome',ph:type==='luogo'?'es. Cantina':'es. Scatola 1 – Videogiochi'},
    {name:'parent',label:'Si trova in',type:'select',options:nodeOptions(),value:parent||''}]);
  if(!v||!v.name)return;
  const n={id:uid(),name:v.name,type,parent:v.parent||null,created:Date.now(),checked:null,printed:false,note:''};
  db.nodes.push(n);save();location.hash='n='+n.id;toast('Creato');
}
async function renameNode(n){
  const v=await ask('Modifica',[{name:'name',label:'Nome',value:n.name},{name:'note',label:'Note',value:n.note}]);
  if(!v||!v.name)return;n.name=v.name;n.note=v.note;save();render();
}
async function moveNode(id){
  const n=node(id);const v=await ask('Sposta «'+n.name+'»',[{name:'parent',label:'Nuova posizione',type:'select',options:nodeOptions(id),value:n.parent||''}],'Sposta');
  if(!v)return;n.parent=v.parent||null;n.checked=Date.now();save();toast('Spostata in: '+(pathStr(n.parent)||'livello principale'));render();
}
function delNode(n){
  const c=countAll(n.id);
  openSheet(`<h3>Eliminare «${esc(n.name)}»?</h3><p>${c?`Contiene ${c} oggetti e ${descendants(n.id).length} sotto-elementi: verranno eliminati.`:'È vuoto.'}</p><div class="btns"><button class="btn" id="x">Annulla</button><button class="btn danger" id="y">Elimina</button></div>`);
  $('#x').onclick=closeSheet;
  $('#y').onclick=()=>{const ids=[n.id,...descendants(n.id)];db.items=db.items.filter(i=>!ids.includes(i.node));db.nodes=db.nodes.filter(x=>!ids.includes(x.id));save();closeSheet();location.hash=n.parent?'n='+n.parent:'';render()};
}
async function nodePhoto(n){
  const f=await pickImage();if(!f)return;n.photo=await resizeImage(f,480,.75).then(r=>r.dataUrl);save();render();
}

/* ===== Oggetti ===== */
function itemSheet(id){
  const i=db.items.find(x=>x.id===id);const c=CATS[i.cat]||CATS.altro;
  const f=Object.entries(i.fields||{}).filter(([,v])=>v).map(([k,v])=>`<div><span class="mut">${esc(FIELD_LABEL[k]||k)}:</span> ${esc(v)}</div>`).join('');
  openSheet(`<h3>${c.i} ${esc(i.title)}</h3>${i.cover?`<img class="cv" style="width:90px;border-radius:6px" src="${esc(i.cover)}" alt="">`:''}<div class="mut">${esc(c.n)} · ×${i.qty||1}</div>${f}<div style="margin-top:6px">📍 ${esc(pathStr(i.node)||'senza posizione')}</div><div class="btns"><button class="btn" id="e">✏️ Modifica</button><button class="btn" id="m">↪ Sposta</button><button class="btn danger" id="d">🗑 Elimina</button></div>`);
  $('#e').onclick=()=>{closeSheet();editItem(i)};
  $('#m').onclick=async()=>{closeSheet();const v=await ask('Sposta «'+i.title+'»',[{name:'node',label:'Contenitore',type:'select',options:nodeOptions().map((o,k)=>k?o:['','— nessuno —']),value:i.node||''}],'Sposta');if(v){i.node=v.node||null;save();render();toast('Spostato')}};
  $('#d').onclick=()=>{db.items=db.items.filter(x=>x!==i);save();closeSheet();render()};
}
async function editItem(i){
  const isNew=!i.id;const cat=i.cat||'altro';
  const draw=c=>{
    const flds=(CATS[c]||CATS.altro).f.map(k=>`<label>${FIELD_LABEL[k]}</label><input name="f_${k}" value="${esc(i.fields?.[k]||'')}">`).join('');
    $('#sheet .in').innerHTML=`<h3>${isNew?'Nuovo oggetto':'Modifica'}</h3><label>Titolo / nome</label><input name="title" value="${esc(i.title||'')}"><label>Categoria</label><select name="cat">${Object.entries(CATS).map(([k,v])=>`<option value="${k}" ${k==c?'selected':''}>${v.i} ${v.n}</option>`).join('')}</select>${flds}<label>Quantità</label><input name="qty" type="number" min="1" value="${i.qty||1}"><label>Contenitore</label><select name="node">${nodeOptions().map(o=>`<option value="${esc(o[0])}" ${o[0]==(i.node||'')?'selected':''}>${esc(o[1])}</option>`).join('')}</select><div class="btns"><button class="btn" id="x">Annulla</button><button class="btn pri" id="ok">Salva</button></div>`;
    $('#sheet select[name=cat]').onchange=e=>{snap();draw(e.target.value)};
    $('#x').onclick=closeSheet;$('#ok').onclick=()=>{snap();if(!i.title){toast('Serve un titolo');return}
      if(isNew){i.id=uid();i.added=Date.now();db.items.push(i)}i.verified=Date.now();save();closeSheet();render();toast('Salvato')};
  };
  const snap=()=>{const g=n=>$('#sheet [name='+n+']');i.title=g('title').value.trim();i.cat=g('cat').value;i.qty=Math.max(1,+g('qty').value||1);i.node=g('node').value||null;i.fields=i.fields||{};
    document.querySelectorAll('#sheet [name^=f_]').forEach(e=>i.fields[e.name.slice(2)]=e.value.trim())};
  openSheet('');draw(cat);
}


/* ===== Destinazione oggetti (scan / foto / spostamento) ===== */
function destOptions(){return[['','📥 Da sistemare (decido dopo)'],...nodeOptions().slice(1)]}
function destFields(sel){
  const v=(sel!==undefined&&sel!==null?sel:db.settings.lastDest)||'';
  return`<label>Dove li metto?</label><select id="dst">${destOptions().map(o=>`<option value="${esc(o[0])}" ${o[0]==v&&node(o[0])||o[0]===''&&!node(v)?'selected':''}>${esc(o[1])}</option>`).join('')}</select><label>…oppure crea un nuovo contenitore (scrivi il nome; sarà dentro il posto scelto sopra)</label><input id="dn" placeholder="es. Scatola 2 – Libri">`;
}
function resolveDest(){
  const sel=$('#dst'),nm=$('#dn');if(!sel)return null;
  const name=nm?nm.value.trim():'';
  if(name){
    const parent=node(sel.value)?sel.value:null;
    const n={id:uid(),name,type:'contenitore',parent,created:Date.now(),checked:null,printed:false,note:''};
    db.nodes.push(n);save();
    sel.innerHTML=destOptions().map(o=>`<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
    sel.value=n.id;nm.value='';toast('Creato «'+name+'»');
  }
  const d=sel.value||null;db.settings.lastDest=d||'';save();return d;
}
function moveLoose(){
  const ids=[...document.querySelectorAll('[data-loose]:checked')].map(c=>c.dataset.loose);
  if(!ids.length){toast('Spunta almeno un oggetto');return}
  openSheet(`<h3>Sposta ${ids.length} oggett${ids.length>1?'i':'o'}</h3>${destFields('')}<div class="btns"><button class="btn" id="x">Annulla</button><button class="btn pri" id="ok">Sposta</button></div>`);
  $('#x').onclick=closeSheet;
  $('#ok').onclick=()=>{const d=resolveDest();if(!d){toast('Scegli un contenitore o scrivine il nome');return}
    db.items.forEach(i=>{if(ids.includes(i.id))i.node=d});save();closeSheet();render();toast('Spostati in: '+pathStr(d))};
}
/* ===== Lettura codici ===== */
let stream=null;
function stopCam(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}}
let zx=null;
function zxReader(){
  if(zx||!window.ZXing)return zx;
  const Z=ZXing,h=new Map();
  h.set(Z.DecodeHintType.POSSIBLE_FORMATS,[Z.BarcodeFormat.EAN_13,Z.BarcodeFormat.EAN_8,Z.BarcodeFormat.UPC_A,Z.BarcodeFormat.UPC_E,Z.BarcodeFormat.CODE_128,Z.BarcodeFormat.QR_CODE]);
  h.set(Z.DecodeHintType.TRY_HARDER,true);
  zx=new Z.MultiFormatReader();zx.setHints(h);return zx;
}
function decodeCanvas(c){
  const r=zxReader();if(!r)return null;
  try{return r.decode(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.HTMLCanvasElementLuminanceSource(c)))).getText()}catch(e){return null}
}
function drawTo(src,sw,sh,sx,sy,cw,ch,outW){const c=document.createElement('canvas');const k=Math.min(1,outW/cw);c.width=Math.round(cw*k);c.height=Math.round(ch*k);c.getContext('2d').drawImage(src,sx,sy,cw,ch,0,0,c.width,c.height);return c}
function decodeSource(src,w,h){ // prova: immagine intera, fascia centrale, fascia più stretta
  const tries=[[0,0,w,h,1280],[0,h*.25,w,h*.5,1600],[w*.1,h*.35,w*.8,h*.3,1600],[0,0,w,h,800]];
  for(const [x,y,cw,ch,o] of tries){const t=decodeCanvas(drawTo(src,w,h,x,y,cw,ch,o));if(t)return t}
  return null;
}
function decodeImageFile(file){return new Promise(res=>{const img=new Image();const u=URL.createObjectURL(file);img.onload=()=>{const t=decodeSource(img,img.naturalWidth,img.naturalHeight);URL.revokeObjectURL(u);res(t)};img.onerror=()=>res(null);img.src=u})}

function scanner(nodeId){
  let on=true,busy=false,last='',lastAt=0,added=0,det=null;
  if('BarcodeDetector' in window){try{det=new BarcodeDetector({formats:['ean_13','ean_8','upc_a','upc_e','qr_code','code_128']})}catch(e){}}
  openSheet(`<h3>Scansiona</h3><video id="vid" playsinline muted></video>
  <div id="sres" class="mut" style="margin:8px 0">Avvicina il codice a barre (15–20 cm), fermo e ben illuminato.</div>
  <div id="sform"></div>
  ${destFields(nodeId)}
  <label>Il codice non si legge? Scrivi il numero sotto le barre</label>
  <div style="display:flex;gap:8px"><input id="man" inputmode="numeric" placeholder="es. 9788804668237"><button class="btn" id="mgo">Cerca</button></div>
  <div class="btns"><button class="btn" id="pho">📸 Foto del codice</button><button class="btn pri" id="end">Fine (0 aggiunti)</button></div>`,()=>{on=false;stopCam();if(added)render()});
  const res=$('#sres');
  $('#end').onclick=closeSheet;
  $('#mgo').onclick=()=>{const v=$('#man').value.replace(/\s/g,'');if(v&&!busy){$('#man').value='';onCode(v)}};
  $('#pho').onclick=async()=>{if(busy)return;const f=await pickImage();if(!f)return;res.textContent='Leggo la foto…';const t=await decodeImageFile(f);if(t)onCode(t);else res.textContent='Nessun codice letto nella foto: avvicinati, metti a fuoco, oppure scrivi il numero.'};
  navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false}).then(async s=>{
    stream=s;const v=$('#vid');v.srcObject=s;await v.play();
    try{await s.getVideoTracks()[0].applyConstraints({advanced:[{focusMode:'continuous'}]})}catch(e){}
    const cv=document.createElement('canvas');
    const tick=async()=>{
      if(!on)return;
      if(!busy&&v.videoWidth){
        let val=null;
        try{if(det){const r=await det.detect(v);if(r[0])val=r[0].rawValue}}catch(e){}
        if(!val)val=decodeSource(v,v.videoWidth,v.videoHeight);
        if(val&&(val!==last||Date.now()-lastAt>4000)){last=val;lastAt=Date.now();await onCode(val)}
      }
      setTimeout(tick,250);
    };tick();
  }).catch(()=>{res.textContent='Fotocamera non disponibile (permessi?). Puoi usare «Foto del codice» o scrivere il numero.'});

  function addFound(info,val,dup){
    const d=resolveDest();
    db.items.push({id:uid(),node:d,barcode:val,added:Date.now(),verified:Date.now(),qty:1,...info,fields:{...(info.fields||{})}});
    save();added++;navigator.vibrate?.(80);
    $('#end').textContent=`Fine (${added} aggiunti)`;
    res.innerHTML=`✅ <b>${esc(info.title)}</b> → ${esc(d?pathStr(d):'Da sistemare')}${dup?' <span class="pill">già presente</span>':''}`;
  }
  async function onCode(val){
    busy=true;
    const m=val.match(/#n=([a-z0-9]+)/);
    if(m&&node(m[1])){closeSheet();location.hash='n='+m[1];toast('Aperto: '+node(m[1]).name);return}
    res.textContent='Letto: '+val+' · cerco…';navigator.vibrate?.(40);
    const known=(db.codes||{})[val];
    const dup=db.items.find(i=>i.barcode===val||i.fields?.isbn===val);
    const info=known||await lookup(val);
    if(!on)return;
    if(info){addFound(info,val,dup);busy=false;return}
    notFound(val);
  }
  function notFound(val){
    res.innerHTML=`Codice <b>${esc(val)}</b> non presente nelle banche dati gratuite. Succede spesso con DVD e giochi italiani.`;
    $('#sform').innerHTML=`<div class="card"><b>Dimmelo una volta sola: lo ricorderò.</b><label>Titolo</label><input id="nt"><label>Categoria</label><select id="nc">${Object.entries(CATS).map(([k,v])=>`<option value="${k}">${v.i} ${v.n}</option>`).join('')}</select><div class="btns">${db.settings.geminiKey?'<button class="btn" id="nai">🤖 Leggi dalla foto</button>':''}<button class="btn" id="nsk">Salta</button><button class="btn pri" id="nsv">Salva</button></div></div>`;
    const done=()=>{$('#sform').innerHTML='';busy=false};
    $('#nsk').onclick=done;
    $('#nsv').onclick=()=>{const t=$('#nt').value.trim();if(!t){toast('Scrivi un titolo');return}
      const info={title:t,cat:$('#nc').value,fields:/^97[89]\d{10}$/.test(val)?{isbn:val}:{}};
      db.codes=db.codes||{};db.codes[val]=info;addFound(info,val,false);done()};
    const ai=$('#nai');if(ai)ai.onclick=async()=>{const f=await pickImage();if(!f)return;ai.disabled=true;ai.textContent='Leggo…';
      try{const a=await identifyPhoto(f);if(a[0]){$('#nt').value=a[0].title;$('#nc').value=a[0].cat}else toast('Nessun titolo riconosciuto')}catch(e){toast(e.message)}ai.disabled=false;ai.textContent='🤖 Leggi dalla foto'};
  }
}
async function fetchJ(u,ms=6000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});return r.ok?await r.json():null}catch(e){return null}finally{clearTimeout(t)}}
async function lookup(code){
  if(/^(97[89]\d{10}|\d{9}[\dX])$/.test(code)){
    const [o,g]=await Promise.all([
      fetchJ(`https://openlibrary.org/api/books?bibkeys=ISBN:${code}&format=json&jscmd=data`),
      fetchJ(`https://www.googleapis.com/books/v1/volumes?q=isbn:${code}`)]);
    const b=o?.['ISBN:'+code];
    if(b)return{title:b.title+(b.subtitle?': '+b.subtitle:''),cat:'libro',fields:{autore:(b.authors||[]).map(a=>a.name).join(', '),isbn:code},cover:b.cover?.medium||''};
    const v=g?.items?.[0]?.volumeInfo;
    if(v)return{title:v.title+(v.subtitle?': '+v.subtitle:''),cat:'libro',fields:{autore:(v.authors||[]).join(', '),isbn:code,anno:(v.publishedDate||'').slice(0,4)},cover:(v.imageLinks?.thumbnail||'').replace('http:','https:')};
  }
  const u=await fetchJ(`https://api.upcitemdb.com/prod/trial/lookup?upc=${code}`);
  const p=u?.items?.[0];
  if(p){const t=(p.title||'').toLowerCase();const cat=/blu-?ray|dvd|film/.test(t)?'film':/ps[2-5]|xbox|nintendo|switch|playstation/.test(t)?'videogioco':/\bcd\b|vinyl|\blp\b/.test(t)?'musica':'altro';
    return{title:p.title,cat,fields:{marca:p.brand||''},cover:(p.images?.[0]||'').replace('http:','https:')}}
  return null;
}

/* ===== Foto -> oggetti (IA) ===== */
function pickImage(){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept='image/*';i.setAttribute('capture','environment');i.onchange=()=>res(i.files[0]||null);i.oncancel=()=>res(null);i.click()})}
function resizeImage(file,max,q){return new Promise((res,rej)=>{const img=new Image();const u=URL.createObjectURL(file);img.onload=()=>{const k=Math.min(1,max/Math.max(img.width,img.height));const c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);const d=c.toDataURL('image/jpeg',q);res({dataUrl:d,b64:d.split(',')[1]})};img.onerror=rej;img.src=u})}
let aiCtl=null;
const APP_VERSION='v9';
let AI_TO=18000;
async function pickModels(key){
  let list=[];
  try{
    const c=new AbortController();const t=setTimeout(()=>c.abort(),5000);
    const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${key}`,{signal:c.signal});clearTimeout(t);
    if(r.ok){const j=await r.json();
      list=(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')&&/\/gemini-[\d.]+-flash(-lite)?$/.test(m.name)).map(m=>m.name.replace('models/',''));
      const ver=n=>parseFloat(n.match(/gemini-([\d.]+)/)[1]);
      list.sort((a,b)=>ver(b)-ver(a));
    }
  }catch(e){}
  const lites=list.filter(n=>n.endsWith('-lite')),fl=list.filter(n=>!n.endsWith('-lite'));
  const ord=[];for(let i=0;i<Math.max(lites.length,fl.length)&&i<3;i++){if(lites[i])ord.push(lites[i]);if(fl[i])ord.push(fl[i])}
  const saved=db.settings.geminiModel;
  return [...new Set([...(saved&&list.includes(saved)?[saved]:[]),...ord,'gemini-flash-lite-latest','gemini-flash-latest'])];
}
async function callModel(m,key,parts,ctl){
  const t0=Date.now();
  const mk=th=>JSON.stringify({contents:[{parts}],generationConfig:{responseMimeType:'application/json',temperature:.2,maxOutputTokens:2048,...(th?{thinkingConfig:{thinkingBudget:0}}:{})}});
  const url=`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${key}`;
  const go=async th=>{
    const c=new AbortController();const to=setTimeout(()=>c.abort(),AI_TO);const rel=()=>c.abort();ctl.signal.addEventListener('abort',rel);
    try{return await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:mk(th),signal:c.signal})}
    catch(e){throw{model:m,status:0,msg:ctl.signal.aborted?'annullato':'nessuna risposta in '+Math.round(AI_TO/1000)+'s'}}
    finally{clearTimeout(to);ctl.signal.removeEventListener('abort',rel)}
  };
  let r=await go(true);
  if(r.status===400){let msg='';try{msg=(await r.clone().json()).error?.message||''}catch(e){}if(/think/i.test(msg))r=await go(false)}
  if(!r.ok){let msg='';try{msg=(await r.json()).error?.message||''}catch(e){}throw{model:m,status:r.status,msg}}
  const j=await r.json();const txt=j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join('');
  if(!txt)throw{model:m,status:0,msg:'risposta vuota'};
  return{text:txt,model:m,ms:Date.now()-t0};
}
async function gemini(parts,info){
  const key=encodeURIComponent(db.settings.geminiKey);const t0=Date.now();
  const models=await pickModels(key);
  const ctl=new AbortController();aiCtl=ctl;
  let errs=[];
  for(let i=0;i<models.length&&Date.now()-t0<38000;i+=2){
    const pair=models.slice(i,i+2);
    try{
      // le due richieste partono insieme: vince la prima che risponde
      const res=await Promise.any(pair.map(m=>callModel(m,key,parts,ctl)));
      ctl.abort();db.settings.geminiModel=res.model;save();
      if(info)info.model=res.model,info.ms=res.ms;
      return res.text;
    }catch(agg){
      if(ctl.signal.aborted&&ctl.cancelled)throw new Error('Annullato');
      errs=errs.concat(agg.errors||[agg]);
      if((agg.errors||[agg]).some(e=>e.status===401||e.status===403||(e.status===400&&/API key/i.test(e.msg))))break;
    }
  }
  const e=errs.filter(x=>x.msg!=='annullato');
  const key401=e.find(x=>x.status===403||x.status===401||(x.status===400&&/API key/i.test(x.msg)));
  const det=e.map(x=>`${x.model}: ${x.status||'rete'}${x.msg?' ('+x.msg.slice(0,60)+')':''}`).join(' · ');
  throw new Error(key401?'Chiave non valida o non abilitata. '+det:'Google non ha risposto in tempo. '+det);
}
async function identifyPhoto(file){
  const {b64}=await resizeImage(file,896,.7);
  const prompt=`Sei un assistente che cataloga oggetti domestici. Nella foto possono esserci uno o più oggetti (es. una mensola di libri, una scatola di videogiochi). Elenca ogni oggetto distinguibile, leggendo titoli e testi su dorsi o copertine. Rispondi SOLO con un array JSON di oggetti con campi: "title", "cat" (una chiave tra: ${Object.keys(CATS).join(', ')}), "autore" (se noto, altrimenti ""), "piattaforma" (solo videogiochi, altrimenti ""). Non inventare: se un testo non è leggibile, descrivi l'oggetto in modo generico.`;
  const txt=await gemini([{text:prompt},{inline_data:{mime_type:'image/jpeg',data:b64}}]);
  let arr=JSON.parse(txt);if(!Array.isArray(arr))arr=[arr];
  return arr.filter(x=>x&&x.title).map(x=>({title:String(x.title),cat:CATS[x.cat]?x.cat:'altro',autore:x.autore||'',piattaforma:x.piattaforma||''}));
}
async function photoFlow(nodeId){
  if(!db.settings.geminiKey){
    openSheet(`<h3>Serve una chiave gratuita</h3><p>Il riconoscimento da foto usa Google Gemini, gratis nel piano base. Apri <b>aistudio.google.com/apikey</b>, accedi con un account Google, crea la chiave e incollala in Impostazioni.</p><div class="btns"><button class="btn pri" id="s">Vai alle Impostazioni</button></div>`);
    $('#s').onclick=()=>{closeSheet();settings()};return;
  }
  const f=await pickImage();if(!f)return;
  openSheet('<h3>Analizzo la foto…</h3><div class="empty">Al massimo 40 secondi.</div><div class="btns"><button class="btn" id="c">Annulla</button></div>',()=>{if(aiCtl){aiCtl.cancelled=true;aiCtl.abort()}});
  $('#c').onclick=closeSheet;
  try{
    const arr=await identifyPhoto(f);
    if(!$('#sheet').innerHTML)return;
    if(!arr.length)throw new Error('Non ho riconosciuto oggetti. Riprova con più luce o più vicino.');
    $('#sheet')._close=null;
    openSheet(`<h3>Ho trovato ${arr.length} oggetti</h3><div class="mut">Togli la spunta a quelli sbagliati.</div>${arr.map((x,k)=>`<label class="chk"><input type="checkbox" data-k="${k}" checked><span>${CATS[x.cat].i} <b>${esc(x.title)}</b>${x.autore?' – '+esc(x.autore):''}</span></label>`).join('')}${destFields(nodeId)}<div class="btns"><button class="btn" id="x">Annulla</button><button class="btn pri" id="ok">Aggiungi</button></div>`);
    $('#x').onclick=closeSheet;
    $('#ok').onclick=()=>{const dest=resolveDest();let n=0;document.querySelectorAll('#sheet [data-k]:checked').forEach(c=>{const x=arr[+c.dataset.k];const fields={};if(x.autore)fields.autore=x.autore;if(x.piattaforma)fields.piattaforma=x.piattaforma;db.items.push({id:uid(),node:dest,title:x.title,cat:x.cat,qty:1,fields,added:Date.now(),verified:Date.now()});n++});save();closeSheet();render();toast(n+' oggetti aggiunti'+(dest?' in '+pathStr(dest):' in «Da sistemare»'))};
  }catch(e){if(e.message==='Annullato')return;$('#sheet')._close=null;openSheet(`<h3>Non è andata</h3><p>${esc(e.message||e)}</p><div class="btns"><button class="btn pri" id="x">Chiudi</button></div>`);$('#x').onclick=closeSheet}
}

/* ===== Etichette ed elenchi ===== */
function qrSvg(text){const q=qrcode(0,'M');q.addData(text);q.make();return q.createSvgTag({scalable:true,margin:0})}
function nodeUrl(id){return location.origin+location.pathname+'#n='+id}
function treeData(id){return{node:node(id),items:itemsOf(id),kids:kids(id).map(k=>treeData(k.id))}}
function roots(id){return id?[treeData(id)]:kids(null).map(k=>treeData(k.id))}
function looseItems(){return db.items.filter(i=>!i.node||!node(i.node))}
function plain(i){return i.title+(i.qty>1?' ×'+i.qty:'')+(i.fields?.autore?' — '+i.fields.autore:'')}
function treeCount(t){return countAll(t.node.id)}
function listHtml(t,d){
  let h=`<div class="blk" style="margin-left:${d*16}px"><div class="bh">${NODE_TYPES[t.node.type].i} ${esc(t.node.name)} <span>(${treeCount(t)} oggetti)</span></div>`;
  if(t.items.length)h+='<ul>'+t.items.map(i=>`<li>☐ ${esc(plain(i))}</li>`).join('')+'</ul>';
  h+='</div>';for(const k of t.kids)h+=listHtml(k,d+1);return h;
}
function textTree(t,d){let s='  '.repeat(d)+t.node.name+' ('+treeCount(t)+')\n';for(const i of t.items)s+='  '.repeat(d+1)+'- '+plain(i)+'\n';for(const k of t.kids)s+=textTree(k,d+1);return s}
function fullText(id){
  let s=(id?'Contenuto di '+pathStr(id):'Inventario completo')+' — '+new Date().toLocaleDateString('it-IT')+'\n\n';
  s+=roots(id).map(t=>textTree(t,0)).join('\n');
  if(!id&&looseItems().length)s+='\nDa sistemare\n'+looseItems().map(i=>'  - '+plain(i)).join('\n')+'\n';
  return s;
}
function csvFor(id){
  const ids=id?[id,...descendants(id)]:null;
  const its=id?db.items.filter(i=>ids.includes(i.node)):db.items;
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const rows=[['Posizione','Categoria','Titolo','Quantità','Autore','ISBN/Codice','Scadenza'].map(q).join(';')];
  for(const i of its)rows.push([pathStr(i.node)||'Da sistemare',CATS[i.cat]?.n||'',i.title,i.qty||1,i.fields?.autore||'',i.fields?.isbn||i.barcode||'',i.fields?.scadenza||''].map(q).join(';'));
  return '﻿'+rows.join('\r\n');
}
function printHtml(html){$('#printArea').innerHTML=html;setTimeout(()=>window.print(),150)}
function labelSheet(id){
  const n=id?node(id):null;const title=n?n.name:'Tutto l\'archivio';
  const total=n?countAll(id):db.items.length;
  openSheet(`<h3>${n?'Etichetta ed elenco':'Elenco completo'} · ${esc(title)}</h3><div class="mut">${total} oggetti${n&&kids(id).length?' · '+kids(id).length+' sotto-elementi inclusi negli elenchi':''}. La stampa si apre dal telefono: stampante o «Salva come PDF».</div>
  <div class="btns" style="flex-direction:column">
  ${n?`<button class="btn pri" id="l1">🏷️ Etichetta QR piccola (solo nome)</button><button class="btn pri" id="l2">🏷️ Etichetta QR + contenuto</button>`:''}
  <button class="btn pri" id="l3">📄 Elenco completo da stampare (A4)</button>
  <button class="btn" id="l4">📋 Copia l'elenco come testo</button>
  <button class="btn" id="l5">⬇ Scarica tabella (.csv per Excel)</button></div>`);
  const date=new Date().toLocaleDateString('it-IT');
  if(n){
    $('#l1').onclick=()=>{n.printed=true;save();printHtml(`<div class="lab small">${qrSvg(nodeUrl(id))}<div><h4>${esc(n.name)}</h4><div class="sub">${esc(pathStr(n.parent)||'')}</div></div></div>`)};
    $('#l2').onclick=()=>{
      const lines=[];
      const walk=(nid,d)=>{
        for(const i of itemsOf(nid))lines.push(`<li style="padding-left:${d*10}px">${esc(plain(i))}</li>`);
        for(const k of kids(nid)){lines.push(`<li style="padding-left:${d*10}px"><b>${NODE_TYPES[k.type].i} ${esc(k.name)}</b> (${countAll(k.id)})</li>`);walk(k.id,d+1)}
      };walk(id,0);
      const MAX=48;const shown=lines.slice(0,MAX);
      n.printed=true;save();
      printHtml(`<div class="lab">${qrSvg(nodeUrl(id))}<div style="flex:1"><h4>${esc(n.name)}</h4><div class="sub">${esc(pathStr(n.parent)||'')} · ${countAll(id)} oggetti · ${date}</div><ol>${shown.join('')||'<li>(vuoto)</li>'}</ol>${lines.length>MAX?`<div class="sub">…e altri ${lines.length-MAX} (vedi elenco completo)</div>`:''}</div></div>`);
    };
  }
  $('#l3').onclick=()=>{
    const body=roots(id).map(t=>listHtml(t,0)).join('')+((!id&&looseItems().length)?`<div class="blk"><div class="bh">📥 Da sistemare <span>(${looseItems().length})</span></div><ul>${looseItems().map(i=>`<li>☐ ${esc(plain(i))}</li>`).join('')}</ul></div>`:'');
    printHtml(`<div class="doc"><div class="dh">${n?qrSvg(nodeUrl(id)):''}<div><h1>${n?esc(pathStr(id)):'Inventario completo'}</h1><div class="sub">${total} oggetti · stampato il ${date}</div></div></div>${body||'<p>Nessun oggetto.</p>'}</div>`);
  };
  $('#l4').onclick=()=>{const t=fullText(id);(navigator.clipboard?.writeText(t)||Promise.reject()).then(()=>toast('Elenco copiato: incollalo dove vuoi')).catch(()=>toast('Copia non riuscita: usa il file .csv'))};
  $('#l5').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csvFor(id)],{type:'text/csv;charset=utf-8'}));a.download=(n?n.name.replace(/[^\w-]+/g,'_'):'inventario')+'.csv';a.click();toast('File scaricato')};
}

/* ===== Impostazioni / backup ===== */
function settings(){
  const t=db.settings.theme;
  openSheet(`<h3>Impostazioni</h3><label>Tema</label><select id="th"><option value="auto" ${t=='auto'?'selected':''}>Automatico</option><option value="light" ${t=='light'?'selected':''}>Chiaro</option><option value="dark" ${t=='dark'?'selected':''}>Scuro</option></select><label>Chiave Gemini (riconoscimento da foto, gratuita)</label><input id="gk" type="password" value="${esc(db.settings.geminiKey)}" placeholder="incolla qui la chiave"><div class="btns"><button class="btn" id="tg">⚡ Prova Gemini</button></div><div id="tgr" class="mut"></div><h2>Backup</h2><div class="btns"><button class="btn" id="ex">⬇ Esporta</button><button class="btn" id="im">⬆ Importa</button></div><div class="btns"><button class="btn pri" id="ok">Salva</button></div><div class="btns"><button class="btn" id="rl">🔄 Ricarica app (aggiorna)</button></div><div class="mut" style="text-align:center">${db.nodes.length} contenitori · ${db.items.length} oggetti · ${APP_VERSION}</div>`);
  $('#rl').onclick=async()=>{try{const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()));const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}catch(e){}location.reload()};
  $('#ok').onclick=()=>{db.settings.theme=$('#th').value;db.settings.geminiKey=$('#gk').value.trim();save();applyTheme();closeSheet();toast('Salvato')};
  $('#tg').onclick=async()=>{const k=$('#gk').value.trim();if(!k){$('#tgr').textContent='Incolla prima la chiave.';return}db.settings.geminiKey=k;const r=$('#tgr');r.textContent='Provo…';const inf={};const t=Date.now();try{await gemini([{text:'Rispondi solo con il JSON {"ok":true}'}],inf);r.textContent='✅ Funziona: '+inf.model+' in '+(inf.ms/1000).toFixed(1)+' s'}catch(e){r.textContent='❌ '+e.message+' ('+((Date.now()-t)/1000).toFixed(0)+' s)'}};
  $('#ex').onclick=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:'application/json'}));a.download='archivio-casa-'+new Date().toISOString().slice(0,10)+'.json';a.click()};
  $('#im').onclick=()=>{const i=document.createElement('input');i.type='file';i.accept='.json';i.onchange=async()=>{try{const d=JSON.parse(await i.files[0].text());if(!Array.isArray(d.nodes)||!Array.isArray(d.items))throw 0;db=Object.assign(db,d);db.settings=Object.assign({theme:'auto',geminiKey:''},d.settings);save();applyTheme();closeSheet();render();toast('Importato')}catch(e){toast('File non valido')}};i.click()};
}

/* ===== Avvio ===== */
$('#back').onclick=()=>{const c=node(route().n);state.q='';location.hash=c&&c.parent?'n='+c.parent:''};
$('#settingsBtn').onclick=settings;
window.addEventListener('hashchange',()=>{closeSheet();render()});
load().then(()=>{applyTheme();render()});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
