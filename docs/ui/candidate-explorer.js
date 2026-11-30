(() => {
'use strict';
const d=window.generatedIndex, el=id=>document.getElementById('ce-'+id);
const rows=d.rows, frameworks=[...new Set(rows.map(r=>r.framework))];
const numbers=new Map(d.numbering.map(([u,local,aa,auth])=>[u,{local,aa,auth}]));
const TC=d.targetChain, HC=d.binderChain, ep=new Set(d.sites), seed=new Set(d.seeds);
const C={target:'#abbcca',fr:'#294d73',cdr1:'#da984f',cdr2:'#8569aa',cdr3:'#bd595f',patch:'#8770b2',seed:'#d38b32',hot:'#b95359',actual:'#359089',selected:'#f2bb45'};
const shades=[C.fr,C.cdr1,C.cdr2,C.cdr3],regions=['Framework','CDR1','CDR2','CDR3'];
const modeNames={complex:'复合物',cdr:'CDR 结构',interface:'界面',surface:'表位表面'};
let active=null,scene=null,viewer=null,model=null,mode='complex',generation=0,selection=null,pairIndex=0;
let galleryPage=0,tablePage=0,framework='',surfaces=0;
let layers={target:true,binder:true,patch:true,seed:true,hot:true,actual:true,distance:true};
const groupOf=n=>scene.parts.find(([a,b])=>a<=n&&n<=b)?.[2]??0;
const percent=v=>v==null?'—':(100*v).toFixed(1)+'%';
const uniform=rows.slice().sort((a,b)=>a.rep-b.rep||frameworks.indexOf(a.framework)-frameworks.indexOf(b.framework));
function button(text,click,cls){
 const b=document.createElement('button');b.type='button';b.textContent=text;if(cls)b.className=cls;b.onclick=click;return b;
}
function cell(tr,text){const td=tr.insertCell();td.textContent=text;return td}
function fillFrameworks(id){const select=el(id);select.add(new Option('全部框架',''));for(const f of frameworks)select.add(new Option(f,f))}
function setFramework(value){
 framework=value;el('filter').value=value;el('tfilter').value=value;galleryPage=tablePage=0;gallery();inventory();
 if(value&&active?.framework!==value){const first=uniform.find(r=>r.framework===value);if(first)load(first,false)}
}
function gallery(){
 const filtered=uniform.filter(r=>!framework||framework===r.framework),max=Math.ceil(filtered.length/4);
 galleryPage=Math.max(0,Math.min(max-1,galleryPage));el('cards').replaceChildren();
 for(const r of filtered.slice(galleryPage*4,galleryPage*4+4)){
  const b=button('',()=>load(r,true),'ce-card');b.dataset.candidate=r.candidate;b.setAttribute('aria-pressed',String(r===active));b.title=r.candidate;
  const photo=new Image();photo.src='candidate-data/thumbs/'+encodeURIComponent(r.candidate)+'.webp';photo.alt=r.framework+' rep'+r.rep+' 生成复合物';photo.width=330;photo.height=185;
  const info=document.createElement('span');const name=document.createElement('strong');name.textContent=r.framework;
  const rep=document.createElement('small');rep.textContent='rep'+r.rep+' · '+r.length+' aa';info.append(name,rep);b.append(photo,info);el('cards').append(b);
 }
 el('gpage').textContent=(galleryPage+1)+' / '+max;el('gprev').disabled=galleryPage===0;el('gnext').disabled=galleryPage+1>=max;
}
function inventory(){
 const q=el('search').value.trim().toLowerCase(),sort=el('sort').value;
 const list=uniform.filter(r=>(!framework||r.framework===framework)&&(r.candidate+' '+r.framework).toLowerCase().includes(q));
 if(sort)list.sort((a,b)=>(b[sort]??-1)-(a[sort]??-1));
 tablePage=Math.max(0,Math.min(tablePage,Math.ceil(list.length/20)-1));
 const body=el('rows');body.replaceChildren();
 for(const r of list.slice(tablePage*20,tablePage*20+20)){
  const tr=body.insertRow();tr.dataset.candidate=r.candidate;tr.classList.toggle('ce-current',r===active);tr.onclick=()=>load(r,true);
  for(const value of [r.candidate,r.framework,r.length,r.cdr,r.contacts,r.overlap+' / '+d.sites.length,percent(r.precision)])cell(tr,value);
  const actions=tr.insertCell();const b=button('查看',e=>{e.stopPropagation();load(r,true)});b.setAttribute('aria-label','查看 '+r.candidate);
  const a=document.createElement('a');a.textContent='CIF ↓';a.download='';a.href='workflow-files/'+r.gen+'.gz';a.onclick=e=>e.stopPropagation();actions.append(b,a);
 }
 el('tpage').textContent=list.length?(tablePage*20+1)+'–'+Math.min(list.length,(tablePage+1)*20)+' / '+list.length:'没有匹配的候选';
 el('tprev').disabled=tablePage===0;el('tnext').disabled=(tablePage+1)*20>=list.length;
}
async function readModel(id){
 const data=await new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src='candidate-data/models/'+encodeURIComponent(id)+'.js';
  s.onload=()=>{const result=s.modelData;s.remove();result?.id===id?resolve(result):reject(Error('候选编号不匹配'))};
  s.onerror=()=>{s.remove();reject(Error('候选坐标文件无法读取'))};document.head.append(s);
 });
 const bytes=Uint8Array.from(atob(data.pdb),c=>c.charCodeAt(0));
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 data.pdb=await new Response(stream).text();return data;
}
async function load(r,go){
 const token=++generation;
 active=r;scene=null;selection=null;pairIndex=0;
 el('name').textContent=r.framework+' · rep'+r.rep;el('name').title=r.candidate;el('cif').href='workflow-files/'+r.gen+'.gz';
 el('detail').setAttribute('aria-busy','true');el('pick').textContent='正在读取候选坐标…';
 el('detail').classList.remove('ce-error');
 el('fallback').hidden=true;el('detail').dataset.ready='';
 const inGallery=uniform.filter(x=>!framework||x.framework===framework);
 const pos=inGallery.indexOf(r);if(pos>=0)galleryPage=Math.floor(pos/4);
 gallery();inventory();
 if(go)el('detail').scrollIntoView({block:'start'});
 try{
  const result=await readModel(r.candidate);if(token!==generation)return;
  scene=result;scene.tset=new Set(scene.targetContacts);scene.hotset=new Set(scene.hotspots.map(x=>x[0]));
  details();sequence();tracks();pairTable();controls();
  if(!viewer){
   viewer=window.$3Dmol.createViewer(el('canvas'),{backgroundColor:'#fafcfe',antialias:true,preserveDrawingBuffer:true});
   viewer.setProjection('orthographic');
   new ResizeObserver(()=>{viewer.resize();viewer.render()}).observe(el('canvas'));
  }
  viewer.removeAllModels();model=viewer.addModel(scene.pdb,'pdb');
  model.setClickable({},true,atom=>locate(atom.chain,atom.resi,false));
  paint(true);el('detail').dataset.ready=r.candidate;
 }catch(e){
  if(token!==generation)return;
  if(viewer){viewer.removeAllModels();viewer.removeAllSurfaces();viewer.removeAllLabels();viewer.removeAllShapes();viewer.render()}
  const fallback=el('fallback');fallback.replaceChildren();
  const img=new Image();img.src='candidate-data/thumbs/'+encodeURIComponent(r.candidate)+'.webp';img.alt='当前候选静态结构';fallback.append(img);
  const note=document.createElement('p');note.textContent='三维预览不可用，可下载此候选的生成 CIF。';fallback.append(note);fallback.hidden=false;
  el('pick').textContent=e.message;console.error(e);
  el('detail').classList.add('ce-error');
 }finally{if(token===generation)el('detail').setAttribute('aria-busy','false')}
}
function facts(values){
 const node=el('facts');node.replaceChildren();
 for(const [key,val] of values){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=val;node.append(dt,dd)}
}
function details(){
 facts([['VHH 长度',active.length+' aa'],['CDR1 / 2 / 3',active.cdr],['靶点 / VHH 接触残基',active.contacts+' / '+active.binderContacts],
 ['表位覆盖',active.overlap+' / '+d.sites.length+' · '+percent(active.coverage)],['接触中属于表位',active.overlap+' / '+active.contacts+' · '+percent(active.precision)],['采样热点原子接触',active.hotHits+' / '+active.hotTotal]]);
 el('patch').textContent=d.patch+' · '+d.accession+' '+d.numbering[0][0]+'–'+d.numbering.at(-1)[0];
 const body=el('contrib');body.replaceChildren();for(const g of [1,2,3,0]){const tr=body.insertRow();cell(tr,regions[g]);scene.contribution[g].forEach(x=>cell(tr,x))}
}
function sequence(){
 const seq=el('seq'),strip=el('strip');seq.replaceChildren();strip.replaceChildren();let fr=0;
 for(const [a,b,g] of scene.parts){
  const name=g?regions[g]:'FR'+(++fr),bar=button(name,()=>focusRegion(a,b,name));bar.style.flexGrow=b-a+1;bar.style.setProperty('--region',shades[g]);bar.title=name+' · H '+a+'–'+b;strip.append(bar);
 }
 for(let i=1;i<=scene.sequence.length;i++){
  const g=groupOf(i),b=button(scene.sequence[i-1],()=>locate(HC,i,true),'ce-aa');
  b.dataset.hpos=i;b.title=scene.sequence[i-1]+i+' · '+regions[g];b.setAttribute('aria-label','VHH '+b.title);
  b.style.setProperty('--region',shades[g]);seq.append(b);
 }
}
function tracks(){
 const host=el('tracks');host.replaceChildren();const patch=new Set(d.sites);
 const refrow=document.createElement('div');refrow.className='ce-trackrow';
 const reftitle=document.createElement('strong');reftitle.textContent='UniProt 标尺';
 const reftrack=document.createElement('div');reftrack.className='ce-reftrack';
 for(const [n,,aa] of d.numbering){
  const b=button('',()=>locate(TC,n,true));b.dataset.tpos=n;b.title=aa+n;b.setAttribute('aria-label','靶点 '+aa+n);
  reftrack.append(b);
 }
 refrow.append(reftitle,reftrack);host.append(refrow);
 for(const [label,sites,color] of [['目标表位',d.sites,C.patch],['输入种子',d.seeds,C.seed],['实际采样热点',[...scene.hotset],C.hot],['实际接触',scene.targetContacts,C.actual]]){
  const row=document.createElement('div');row.className='ce-trackrow';
  const name=document.createElement('strong');name.textContent=label;
  const track=document.createElement('div');track.className='ce-track';
  for(const n of sites){const i=positionIndex.get(n);
   const b=button('',()=>locate(TC,n,true));b.style.left=(i+.5)/numbers.size*100+'%';b.style.background=color;b.dataset.tpos=n;
   b.title=label+' · '+numbers.get(n).aa+n;b.setAttribute('aria-label',b.title);track.append(b)}
  row.append(name,track);host.append(row);
 }
 const key=document.createElement('div');key.className='ce-trackkey';key.textContent='UniProt '+d.numbering[0][0]+'–'+d.numbering.at(-1)[0]+'　·　实际接触 '+scene.targetContacts.filter(x=>patch.has(x)).length+' 个目标表位残基';host.append(key);
 const hs=document.createElement('div');hs.className='ce-hotdetails';
 for(const [n,at,dist,hit] of scene.hotspots){
  const tag=button(numbers.get(n).aa+n+' '+at+' · '+dist.toFixed(2)+' Å'+(hit?' 接触':' 超出阈值'),()=>locate(TC,n,true));tag.title='该热点原子到 VHH 的最近重原子距离';hs.append(tag)}
 host.append(hs);
 const audit=el('audit');audit.replaceChildren();
 for(const [tag,u,at] of [...d.seeds.map(n=>['输入种子',n,d.seedAtoms?.[n]||'—']),...scene.hotspots.map(([n,a])=>['实际采样',n,a])]){
  const {aa,local,auth}=numbers.get(u),tr=audit.insertRow();
  cell(tr,tag);tr.insertCell().append(button(aa+u,()=>locate(TC,u,true)));
  for(const value of [TC+':'+auth,TC+':'+local,TC+':'+local,at])cell(tr,value);
 }
}
function pairTable(){
 const body=el('pairs'),sel=el('atom-pair');body.replaceChildren();sel.replaceChildren();
 for(const [index,[u,n,ta,ha,dist]] of scene.pairs.entries()){
  const t=numbers.get(u).aa+u,h=scene.sequence[n-1]+n;
  const tr=body.insertRow();tr.dataset.pair=index;
  tr.insertCell().append(button(t+' · '+ta,()=>locate(TC,u,true)));
  tr.insertCell().append(button(h+' · '+ha,()=>locate(HC,n,true)));
  cell(tr,dist.toFixed(2)+' Å');
  tr.insertCell().append(button('定位',()=>showPair(index,true)));
  sel.add(new Option(t+' / '+h+' · '+dist.toFixed(2)+' Å',index));
 }
}
const positionIndex=new Map(d.numbering.map(([u],i)=>[u,i]));
function controls(){
 const box=el('layers');box.replaceChildren();el('pairctl').hidden=mode!=='interface'||!scene.pairs.length;
 const toggles=mode==='surface'?[['patch','目标表位'],['seed','输入种子'],['hot','实际采样热点'],['actual','实际接触']]:[['target','靶点'],['binder','VHH'],...(mode==='interface'?[['distance','原子距离']]:[])];
 for(const [key,label] of toggles){const wrap=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.checked=layers[key];cb.dataset.layer=key;
  cb.onchange=()=>{layers[key]=cb.checked;paint(false)};wrap.append(cb,document.createTextNode(label));box.append(wrap)}
 const colors=mode==='surface'?[['靶点',C.target],['表位',C.patch],['种子',C.seed],['采样',C.hot],['接触',C.actual]]:mode==='complex'?[['靶点',C.target],['VHH',C.fr]]:[['靶点',C.target],...regions.map((r,i)=>[r,shades[i]])];
 el('legend').replaceChildren(...colors.map(([label,color])=>{const s=document.createElement('span');s.style.setProperty('--region',color);s.textContent=label;return s}));
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
}
function selectMode(next){
 mode=next;selection=null;layers.target=layers.binder=true;
 if(scene){controls();paint(true);mark()}
}
function commonFrame(){
 if(!model)return;
 const focus=mode==='cdr'?{chain:HC}:mode==='interface'&&scene.pairs.length?{or:[{chain:TC,resi:scene.targetContacts},{chain:HC,resi:scene.binderContacts}]}:mode==='surface'?{chain:TC}:{};
 viewer.zoomTo(focus);viewer.zoom(mode==='surface'?.86:mode==='interface'?.91:1.06);viewer.setSlab(-220,220);
}
function paint(reframe){
 if(!model||!scene)return;
 ++surfaces;viewer.removeAllSurfaces();viewer.removeAllLabels();viewer.removeAllShapes();model.setStyle({},{});
 const cartoon=color=>({cartoon:{color,thickness:mode==='interface'?.21:.36,opacity:mode==='interface'?.32:1}});
 const tab=el('canvas');tab.dataset.mode=mode;tab.dataset.candidate=active.candidate;
 if(mode==='surface'){
  const color=a=>{
   const n=a.resi;
   if(layers.hot&&scene.hotset.has(n))return C.hot;
   if(layers.seed&&seed.has(n))return C.seed;
   if(layers.patch&&ep.has(n))return C.patch;
   if(layers.actual&&scene.tset.has(n))return C.actual;
   return C.target;
  };
  model.setStyle({chain:TC},{sphere:{scale:.97,colorfunc:color}});
  const ticket=surfaces;tab.dataset.surface='loading';
  const surface=viewer.addSurface($3Dmol.SurfaceType.VDW,{colorfunc:color,opacity:1},{chain:TC},{chain:TC});
  Promise.resolve(surface).then(()=>{if(ticket===surfaces){tab.dataset.surface='ready';viewer.render()}}).catch(()=>{if(ticket===surfaces)tab.dataset.surface='error'});
 }else{
  tab.dataset.surface='';
  if(layers.target)model.setStyle({chain:TC},cartoon(C.target));
  if(layers.binder){
   model.setStyle({chain:HC},cartoon(C.fr));
   if(mode!=='complex')for(const [a,b,g] of scene.parts.filter(x=>x[2]))model.setStyle({chain:HC,resi:range(a,b)},cartoon(shades[g]));
  }
  if(mode==='interface'){
   if(layers.target)viewer.addStyle({chain:TC,resi:scene.targetContacts},{stick:{color:'#72a69f',radius:.15}});
   if(layers.binder)for(const g of [0,1,2,3])viewer.addStyle({chain:HC,resi:scene.binderContacts.filter(n=>groupOf(n)===g)},{stick:{color:shades[g],radius:.17}});
  }
 }
 if(reframe)commonFrame();
 ornaments();viewer.render();mark();
}
function range(a,b){return Array.from({length:b-a+1},(_,i)=>a+i)}
function atom(chain,n,name='CA'){return model.selectedAtoms({chain,resi:n,atom:name})[0]}
function label(text,at){viewer.addLabel(text,{position:at,fontSize:12,fontColor:'#23364a',backgroundColor:'#ffffff',backgroundOpacity:.94,borderColor:'#b9c7d3',borderThickness:1,inFront:true,showBackground:true})}
function ornaments(){
 if(!viewer||!model)return;
 viewer.removeAllShapes();viewer.removeAllLabels();
 const pair=(mode==='interface'&&layers.distance&&layers.target&&layers.binder)?scene.pairs[pairIndex]:null;
 if(pair){
  const [u,n,ta,ha,dist]=pair,a=atom(TC,u,ta),b=atom(HC,n,ha);
  if(a&&b){viewer.addCylinder({start:a,end:b,radius:.11,color:'#b97419',fromCap:1,toCap:1});
   for(const center of [a,b])viewer.addSphere({center,radius:.3,color:'#e7a53e'});
   label(dist.toFixed(2)+' Å',{x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2})}
 }
 if(selection){
  const {chain,n}=selection,point=atom(chain,n);
  if(point){viewer.addSphere({center:point,radius:.82,color:C.selected});
   label((chain===TC?numbers.get(n).aa:scene.sequence[n-1])+n+' · '+chain,point)}
 }
}
function mark(){
 const sel=selection;
 document.querySelectorAll('#ce-seq [aria-pressed=true],#ce-tracks [aria-pressed=true]').forEach(b=>b.setAttribute('aria-pressed','false'));
 if(sel){const attr=sel.chain===TC?'tpos':'hpos';document.querySelectorAll('[data-'+attr+'="'+sel.n+'"]').forEach(b=>b.setAttribute('aria-pressed','true'))}
 for(const tr of el('pairs').rows){
  const pair=scene.pairs[Number(tr.dataset.pair)];tr.classList.toggle('ce-current',!!sel&&(sel.chain===TC?pair[0]:pair[1])===sel.n);
 }
 el('pick').textContent=sel?(sel.chain===TC?'靶点 · UniProt '+numbers.get(sel.n).aa+sel.n+' · 生成 CIF '+TC+':'+numbers.get(sel.n).local:'VHH · '+HC+':'+sel.n+' · '+scene.sequence[sel.n-1]+' · '+regions[groupOf(sel.n)]):'点击结构或序列中的残基定位';
}
function locate(chain,n,zoom){
 if(!scene||!model)return;
 if(chain===HC&&mode==='surface')selectMode('cdr');
 const layer=chain===TC?'target':'binder';
 if(mode!=='surface'&&!layers[layer]){layers[layer]=true;controls();paint(false)}
 selection={chain,n};ornaments();mark();
 if(zoom){viewer.zoomTo({chain,resi:range(n-3,n+3)});viewer.zoom(.73);viewer.setSlab(-220,220)}
 viewer.render();
}
function focusRegion(a,b,name){
 if(!scene||!model)return;
 selectMode('cdr');if(!model)return;viewer.zoomTo({chain:HC,resi:range(a,b)});viewer.zoom(.82);viewer.render();
 el('pick').textContent='VHH · '+name+' · '+HC+':'+a+'–'+b;
}
function showPair(index,go){
 if(!scene||!model)return;
 pairIndex=index;selectMode('interface');el('atom-pair').value=index;layers.distance=true;controls();
 const [u,n]=scene.pairs[index];selection={chain:TC,n:u};
 viewer.zoomTo({or:[{chain:TC,resi:range(u-2,u+2)},{chain:HC,resi:range(n-2,n+2)}]});viewer.zoom(.85);ornaments();mark();viewer.render();
 if(go)el('detail').scrollIntoView({block:'start'});
}
for(const id of ['filter','tfilter']){fillFrameworks(id);el(id).onchange=e=>setFramework(e.target.value)}
el('search').oninput=el('sort').onchange=()=>{tablePage=0;inventory()};
el('gprev').onclick=()=>{galleryPage--;gallery()};el('gnext').onclick=()=>{galleryPage++;gallery()};
el('tprev').onclick=()=>{tablePage--;inventory()};el('tnext').onclick=()=>{tablePage++;inventory()};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>selectMode(b.dataset.mode));
el('reset').onclick=()=>{if(viewer&&scene){commonFrame();viewer.render()}};
el('clear').onclick=()=>{selection=null;if(scene&&viewer){ornaments();mark();viewer.render()}};
el('atom-pair').onchange=e=>showPair(Number(e.target.value),false);
function revealGuideTerm(hash){
 const term=document.getElementById(hash.slice(1));
 if(!term||!el('guide-terms').contains(term)||!term.matches('.wf-guide-terms > div'))return;
 el('methods').open=true;
 el('guide-terms').open=true;
 term.focus({preventScroll:true});
 term.scrollIntoView({block:'center'});
}
document.getElementById('generation-workflow').addEventListener('click',event=>{
 const link=event.target.closest('.wf-map-area');
 if(link&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey)revealGuideTerm(link.hash);
});
window.addEventListener('hashchange',()=>revealGuideTerm(location.hash));
if(location.hash)revealGuideTerm(location.hash);
document.querySelector('a[href="#ce-methods"]').onclick=()=>{el('methods').open=true};
load(uniform[0],false);
})();
