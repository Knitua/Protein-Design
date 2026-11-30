(() => {
 const d=window.stageResult,el=id=>document.getElementById('wf-'+id);
 const guide=document.getElementById('generation-workflow');
 if(guide){
  function openTerm(hash){
   const term=document.getElementById(hash.slice(1));
   if(!term || !guide.contains(term) || !term.matches('.wf-guide-terms > div'))return;
   const details=term.closest('details');
   if(details)details.open=true;
   term.focus({preventScroll:true});
   term.scrollIntoView({block:'center'});
  }
  guide.addEventListener('click',e=>{
   const link=e.target.closest('.wf-map-area');
   if(link)openTerm(link.hash);
  });
  window.addEventListener('hashchange',()=>openTerm(location.hash));
  if(location.hash)openTerm(location.hash);
 }
 let page=0,rows=[],active='',viewer,serial=0;
 function options(select,values,all){select.append(new Option(all,''));for(const x of values)select.append(new Option(x,x))}
 options(el('framework'),[...new Set(d.rows.map(r=>r.framework))].sort(),'全部框架');
 const states=[...new Set(d.rows.map(r=>r.state).filter(Boolean))];
 options(el('state'),states,'全部状态');el('state-box').hidden=states.length<2;
 options(el('sort'),(d.sort||[]).map(x=>x[0]),'原表顺序');el('sort-box').hidden=!d.sort?.length;
 function slice(){
  const q=el('search').value.trim().toLowerCase(),f=el('framework').value,s=el('state').value;
  rows=d.rows.filter(r=>(!f||r.framework===f)&&(!s||r.state===s)&&r.candidate.toLowerCase().includes(q));
  const sort=(d.sort||[]).find(x=>x[0]===el('sort').value);
  if(sort)rows.sort((a,b)=>{const x=a[sort[1]],y=b[sort[1]];if(x===''||x==null)return Number(y!==''&&y!=null);if(y===''||y==null)return -1;return (Number(x)-Number(y))*sort[2]});
  page=0;draw();
 }
 function draw(){
  const block=document.createDocumentFragment();
  for(const r of rows.slice(page*20,(page+1)*20)){
   const tr=document.createElement('tr');
   for(const [k,label,kind] of d.cols){
    const td=tr.insertCell(),v=r[k];
    if(kind==='file'&&v){const a=document.createElement('a');a.href=v.startsWith('https://')?v:'workflow-files/'+v+(v.endsWith('.cif')?'.gz':'');a.textContent=label+' ↓';a.download='';td.append(a)}
    else if(kind==='view'&&v){const b=document.createElement('button');b.textContent='叠合';b.onclick=()=>preview(r,true);td.append(b)}
    else td.textContent=v===''||v==null?'—':v;
   }block.append(tr)
  }
  el('rows').replaceChildren(block);el('range').textContent=rows.length?(page*20+1)+'–'+Math.min(rows.length,(page+1)*20)+' / '+rows.length+' 条':'没有匹配的候选';
  el('prev').disabled=page===0;el('next').disabled=(page+1)*20>=rows.length;
 }
 async function preview(r,go){
  const n=++serial,host=el('canvas');active=r.candidate;el('model').textContent=active;
  if(go)el('preview').scrollIntoView({block:'start'});
  const scene=await new Promise(resolve=>{const s=document.createElement('script');s.src='workflow-files/'+r.view;s.onload=()=>{const scene=window.stagePose;resolve(scene);s.remove()};s.onerror=()=>{resolve(null);s.remove()};document.head.append(s)});
  if(n!==serial)return;
  if(!scene||scene.id!==r.candidate){el('model').textContent=active+' · 预览加载失败';return}
  try{viewer ||= window.$3Dmol.createViewer(host,{backgroundColor:'#fbfcfe'})}catch{host.textContent='此设备无法绘制三维结构，可从候选表下载原始 CIF。';return}
  viewer.removeAllModels();
  function trace(key,ch,color){
   if(!el(key).checked)return;
   const pts=scene[key];let lines=[];
   for(let i=0;i<pts.length;i++){const [n,x,y,z]=pts[i];
    lines.push('ATOM  '+String(i+1).padStart(5)+'  CA  ALA '+ch+String(n).padStart(4)+'    '+[x,y,z].map(v=>v.toFixed(3).padStart(8)).join('')+'  1.00  0.00           C');
   }
   for(let i=1;i<pts.length;i++){if(pts[i][0]===pts[i-1][0]+1)lines.push('CONECT'+String(i).padStart(5)+String(i+1).padStart(5))}
   const m=viewer.addModel(lines.join('\n')+'\nEND','pdb');m.setStyle({},{stick:{color,radius:key==='target'?.26:.48}});
  }
  trace('target','A','#c4ccd2');trace('design','D','#356e9d');trace('fold','H','#b76537');
  viewer.zoomTo(el('design').checked||el('fold').checked?{chain:['D','H']}:{});viewer.zoom(.83);viewer.setSlab(-240,240);viewer.render()
 }
 for(const k of ['framework','state','sort'])el(k).onchange=slice;
 el('search').oninput=slice;el('prev').onclick=()=>{page--;draw()};el('next').onclick=()=>{page++;draw()};slice();
 if(d.scenes&&d.rows.length){const repaint=()=>preview(d.rows.find(r=>r.candidate===active)||d.rows[0],false);
  for(const k of ['target','design','fold'])el(k).onchange=repaint;el('reset').onclick=repaint;
  new ResizeObserver(()=>{if(viewer){viewer.resize();viewer.render()}}).observe(el('canvas'));repaint()}
})();
