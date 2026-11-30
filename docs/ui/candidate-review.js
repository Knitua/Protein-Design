(() => {
  const d=window.candidateReview, el=id=>document.getElementById('cr-'+id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const candidates=d.candidates,byId=new Map(candidates.map(c=>[c.id,c])),records=d.records||{};
  const tag=u=>(records[u]?.aa||'')+String(u);
  const comparison=d.tables?.comparison, residueTable=d.tables?.residues;
  const environments=['primary','alternate'].map((key,index)=>({
    key,name:d.environmentLabels?.[index]||(index===0?'主结构环境':'对照结构环境')
  }));
  const radius=d.probeRadius==null?'':d.probeRadius+' Å';
  const radii=d.probeRadii||[], multi=radii.length>0;
  const fields=[
    {key:'auth',label:'auth 序号'},
    {key:'rsasa',label:'rSASA',percent:true},
    {key:'native',label:'原始糖遮蔽',percent:true},
    {key:'augmented',label:'补充模型遮蔽',percent:true},
    ...environments.map(e=>({...e,label:e.name+(multi?' · 可接近的探针半径 / Å':' · 探针可及性'+(radius?'（'+radius+'）':'')),
      previous:e.name+' · '+radius,probe:true}))
  ];
  function projectCell(table,id,label){
    const index=table?.columns?.indexOf(label)??-1;
    return index<0?undefined:table.rows?.[id]?.[index];
  }
  function extraColumns(table,reserved){
    return (table?.columns||[]).filter(label=>!reserved.includes(label));
  }
  const extraResidues=extraColumns(residueTable,fields.flatMap(f=>[f.label,f.previous]));
  const extraComparisons=extraColumns(comparison,environments.map(e=>e.name));
  function cell(u,field){
    const r=records[u],value=r?.[field.key];
    if(field.probe&&multi){
      const flags=r?.probeProfile?.[field.key]||[];
      const measured=radii.filter((_,i)=>typeof flags[i]==='boolean');
      if(!measured.length)return r?.missingReasons?.[field.key]||'待核对';
      const seen=radii.filter((_,i)=>flags[i]===true);
      const partial=measured.length<radii.length?'（已测 '+measured.join('、')+'）':'';
      return (seen.length?seen.join('、'):'各实测尺度均未触及')+partial;
    }
    if(field.probe&&typeof value==='boolean')return value?'可及':'未达判据';
    if(field.percent&&Number.isFinite(value))return (100*value).toFixed(1)+'%';
    if(!field.probe&&!field.percent&&value!=null&&value!=='')return value;
    const supplied=r?.missingReasons?.[field.key]??projectCell(residueTable,u,field.previous||field.label);
    return supplied==null||supplied===''||supplied==='—'?'待核对':supplied;
  }
  function reach(candidate,env){
    const field=fields.find(f=>f.key===env.key);
    const statuses=candidate.footprint.map(u=>cell(u,field));
    const measured=statuses.filter(v=>v==='可及'||v==='未达判据');
    if(measured.length)return measured.filter(v=>v==='可及').length+' / '+measured.length;
    if(statuses.length&&statuses.every(v=>v===statuses[0]))return statuses[0];
    return '待核对';
  }
  const source=(name,url)=>/^https?:\/\//.test(url)?'<a href="'+esc(url)+'" target="_blank" rel="noreferrer">'+esc(name)+' ↗</a>':'';
  const memberships=new Map();
  for(const c of candidates)for(const u of c.footprint){
    if(!memberships.has(u))memberships.set(u,[]);memberships.get(u).push(c);
  }
  const additional=new Set(d.additionalIds||[]);
  const overlay=d.comparisonView;
  const overlaySites=new Map();
  for(const region of overlay?.regions||[])for(const u of region.sites)overlaySites.set(u,region);
  const chooseHash=()=>{
    const hash=location.hash.slice(1);
    return byId.get(hash)||byId.get(d.previousIds?.[hash])||candidates[0];
  };
  let current=chooseHash(),site=null;
  const sharedColor='#643d63',seedColor='#d38727',neutral='#cbd4df';
  const coords={target:d.chain,key:d.instance,pdb:d.pdb,residues:records,groups:[]};
  const scope=()=>el('scope').value==='all';
  function shade(u){
    const cs=memberships.get(u)||[];
    if(el('scope').value==='comparison')return overlaySites.get(u)?.color||neutral;
    if(scope())return cs.length>1?sharedColor:cs[0]?.color||neutral;
    if(current.anchors.includes(u))return seedColor;
    return cs.includes(current)?current.color:neutral;
  }
  function locate(u,zoom){
    site=u;
    const cs=memberships.get(u)||[];
    el('location').textContent=u?(records[u]?tag(u):'UniProt '+u)+' · '+(cs.length?cs.map(c=>c.id).join(' / ')+' 面':'其余受体'):'';
    for(const row of el('table').tBodies[0].rows)row.classList.toggle('selected',Number(row.dataset.u)===u);
    view.draw(false,zoom);
  }
  const view=window.makeSpatialViewer(el('view'),{state:()=>coords,color:shade,selection:()=>site,atom:()=>null,
    witness:()=>false,rep:()=>el('format').value,pick:u=>locate(u,false)});
  function legend(){
    const items=el('scope').value==='comparison'?overlay.regions.map(r=>[r.color,r.label+'（'+r.sites.length+'）']):scope()?[...candidates.map(c=>[c.color,c.id+' 面']),[sharedColor,'足迹重叠']]:[[current.color,'候选区域'],...(current.anchors.length?[[seedColor,'定位种子']]:[])];
    el('legend').innerHTML=items.map(([c,s])=>'<span><i style="background:'+esc(c)+'"></i>'+esc(s)+'</span>').join('')+'<span><i style="background:'+neutral+'"></i>其余受体</span>';
  }
  function compare(){
    const singleEnvs=multi?[]:environments;
    el('compare').tHead.innerHTML='<tr>'+['候选','方向','证据来源','定位种子',...singleEnvs.map(e=>e.name),...extraComparisons].map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr>';
    el('compare').tBodies[0].innerHTML=candidates.map(c=>'<tr data-id="'+esc(c.id)+'"><td><button>'+esc(c.id)+'</button></td>'+[c.role,c.basis,c.anchors.map(tag).join(' / ')||'待定',...singleEnvs.map(e=>reach(c,e)),...extraComparisons.map(label=>projectCell(comparison,c.id,label)??'待核对')].map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>').join('');
    showAdditional();
  }
  function showProfile(c){
    if(!multi)return;
    el('profiles').hidden=false;
    el('profile-title').textContent=c.id+' 面 · 不同探针半径下的空间可及性';
    const table=el('profile');
    table.tHead.innerHTML='<tr><th scope="col">结构环境</th>'+radii.map(r=>'<th scope="col">'+esc(r)+' Å</th>').join('')+'</tr>';
    table.tBodies[0].innerHTML=environments.map((env,index)=>{
      const label=[env.name,d.environmentDescriptions?.[index]].filter(Boolean).join(' · ');
      const cells=radii.map((_,i)=>{
        const flags=c.footprint.map(u=>records[u]?.probeProfile?.[env.key]?.[i]).filter(v=>typeof v==='boolean');
        return '<td>'+(flags.length?flags.filter(Boolean).length+' / '+flags.length:'无可评价位点')+'</td>';
      });
      return '<tr><th scope="row">'+esc(label)+'</th>'+cells.join('')+'</tr>';
    }).join('');
  }
  function showAdditional(){
    const shown=id=>el('more').open||!additional.has(id);
    for(const row of el('compare').tBodies[0].rows)row.hidden=!shown(row.dataset.id);
    el('overlap').textContent=(d.overlaps||[]).filter(o=>shown(o.first)&&shown(o.second)).map(o=>o.first+' 与 '+o.second+' 的已列区域共享 '+o.sites.length+' 位（'+o.sites.map(tag).join('、')+'）。').join(' ');
  }
  function activate(c,writeHash){
    if(writeHash&&el('scope').value==='comparison')el('scope').value='current';
    current=c;site=null;
    if(writeHash&&location.hash!=='#'+c.id)location.hash=c.id;
    if(additional.has(c.id))el('more').open=true;
    for(const b of document.querySelectorAll('#cr-tabs button,#cr-more-tabs button'))b.setAttribute('aria-pressed',String(b.dataset.id===c.id));
    for(const r of el('compare').tBodies[0].rows)r.classList.toggle('selected',r.dataset.id===c.id);
    el('kind').textContent=[c.group,c.domain].filter(Boolean).join(' · ');el('title').textContent=c.id+'　'+c.name;
    for(const field of ['reason','support','limit'])el(field).textContent=c[field]||'待项目填写';
    el('seeds').innerHTML=c.anchors.map(u=>'<button data-u="'+u+'">'+tag(u)+'</button>').join('')+'<span>'+esc(c.anchorNote||(c.anchors.length?'':'待项目填写'))+'</span>';
    el('links').innerHTML=(c.source||[]).map(k=>source(...d.sources[k])).join('');
    el('res-title').textContent=c.id+' 面 · 逐残基证据';
    showProfile(c);
    const sites=[...c.anchors,...c.footprint.filter(u=>!c.anchors.includes(u))];
    el('table').tBodies[0].innerHTML=sites.map(u=>{
      return '<tr data-u="'+u+'"><td><button data-u="'+u+'">'+tag(u)+'</button></td>'+[c.anchors.includes(u)?'定位种子':'区域位点',...fields.map(f=>cell(u,f)),...extraResidues.map(label=>projectCell(residueTable,u,label)??'待核对')].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>';
    }).join('');
    el('location').textContent='';legend();view.draw(true,false);
    orient();
  }
  el('intro').textContent=d.intro;el('intro').append(' ');el('intro').insertAdjacentHTML('beforeend',source('赛题',d.official));
  el('probe').textContent=comparison?.note||(multi?'':[radius,'外部探针 · 可及位点 / 有评价数据的位点'].filter(Boolean).join(' '));
  el('res-note').textContent=residueTable?.note||'rSASA 与糖链遮蔽率以百分比显示';
  el('coordinates').textContent=d.structureLabel||[d.instance,d.chain&&d.chain+' 链'].filter(Boolean).join(' · ');
  el('count').textContent=candidates.length+' 个待讨论区域';
  const tab=c=>'<button type="button" data-id="'+esc(c.id)+'" style="--patch:'+esc(c.color)+'" title="'+esc(c.name)+'"><span class="cr-letter">'+esc(c.id)+'</span>'+esc(c.short||c.name)+'</button>';
  el('tabs').innerHTML=candidates.filter(c=>!additional.has(c.id)).map(tab).join('');
  const more=candidates.filter(c=>additional.has(c.id));
  el('more').hidden=!more.length;el('more').querySelector('summary').textContent=(d.additionalTitle||'更多候选')+'（'+more.length+'）';
  el('more-tabs').innerHTML=more.map(tab).join('');
  el('more').ontoggle=showAdditional;
  el('more-tabs').onclick=el('tabs').onclick=e=>{const b=e.target.closest('button');if(b)activate(byId.get(b.dataset.id),true)};
  el('compare').onclick=e=>{const tr=e.target.closest('tr[data-id]');if(tr)activate(byId.get(tr.dataset.id),true)};
  for(const key of ['table','seeds'])el(key).onclick=e=>{const b=e.target.closest('button[data-u]');if(b)locate(Number(b.dataset.u),false)};
  if(overlay){
    el('scope').add(new Option(overlay.title,'comparison'));
    if(overlay.previousHash&&location.hash.slice(1)===overlay.previousHash)el('scope').value='comparison';
  }
  function orient(){
    if(el('scope').value==='comparison'){
      view.orient([...overlaySites.keys()],byId.get(overlay.focusId)?.normal);
    }else if(scope())view.reset();else view.orient(current.footprint,current.normal);
  }
  el('scope').onchange=()=>{legend();view.draw(true,false);orient()};
  el('format').onchange=()=>view.draw(true,false);
  el('face').onclick=()=>view.orient(current.footprint,current.normal);el('whole').onclick=()=>view.reset();
  for(const [id,k] of [['discussion','discussion'],['history','historical'],['question','question'],['comparison','comparison'],['method','method']])el(id).textContent=d[k];
  el('discussion').parentElement.hidden=!(d.discussion||d.historical);
  el('table').tHead.innerHTML='<tr>'+['UniProt','用途',...fields.map(f=>f.label),...extraResidues].map(s=>'<th>'+esc(s)+'</th>').join('')+'</tr>';
  el('files').innerHTML=(d.hasEvidenceCSV?'<a download href="interfaces/analysis/candidate_review/residue_evidence.csv">逐位证据 CSV ↓</a>':'')+'<a download href="interfaces/analysis/candidate_review/candidates.json">候选与来源 JSON ↓</a>';
  compare();activate(current,false);window.addEventListener('hashchange',()=>{const c=chooseHash();if(current!==c)activate(c,false)});
})();
