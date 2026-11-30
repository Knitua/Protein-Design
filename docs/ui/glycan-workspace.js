(() => {
  const d=window.glycanWorkspace;if(!d)return;
  const id=s=>document.getElementById('gx-'+s);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=(v,n=2)=>v==null?'—':Number(v).toFixed(n);
  const option=(v,t)=>'<option value="'+esc(v)+'">'+esc(t)+'</option>';
  const swatch=(s,c)=>'<span><i style="background:'+c+'"></i>'+esc(s)+'</span>';
  const color={native:'#248370',supp:'#b16c29',external:'#77869c',alt:'#759bc5',unknown:'#c2cad6',protein:'#acb9c9',selection:'#713e8b'};
  const all=d.sites.map(r=>Number(r.site)),known=d.sites.filter(r=>Number(r.distinct_pdb_count)>0);
  const scenarios=d.scenarios, accepted=scenarios.filter(r=>r.atoms);
  const siteName=u=>d.sites.find(r=>Number(r.site)===Number(u))?.sequon[0]+String(u);
  const view=id('view');let viewer=null,mode='site',site=0,state='original',picked=0,buffer=0,envelope=false;
  try{viewer=$3Dmol.createViewer(view,{backgroundColor:'#fbfcfe',antialias:true});viewer.setProjection('orthographic')}catch{view.replaceChildren()}
  const model=viewer?.addModel(d.receptor,'pdb'), coords=new Map();
  for(const line of d.receptor.split('\n'))if(line.startsWith('ATOM')&&line.slice(12,16).trim()==='CA'){
    coords.set(+line.slice(22,26),[30,38,46].map(i=>Number(line.slice(i,i+8))));
  }
  const sourceById=new Map(d.scenarios.map(row=>[row.id,row]));
  const chosen=new Map(Object.entries(d.augmented?.selected||{}).map(([u,key])=>[Number(u),sourceById.get(key)]));
  const original={delta:d.nativeDelta,total:d.nativeTotal,volumes:d.nativeVolume};
  const stateData=()=>state==='augmented'?d.augmented:original;
  const rowBySite=new Map(d.sites.map(row=>[Number(row.site),row]));
  const inModel=u=>state==='augmented'&&chosen.has(u);
  const knownAt=u=>Number(rowBySite.get(u)?.distinct_pdb_count)>0;
  function readSite(u){
    if(d.native[u])return 'native';
    if(inModel(u))return 'supp';
    return state==='augmented'&&knownAt(u)?'external':'unknown';
  }
  function alternatives(){
    if(state!=='augmented'||mode!=='volume'||!site||!(d.native[site]||chosen.has(site)))return [];
    return accepted.filter(r=>r.site===site&&r.id!==chosen.get(site)?.id);
  }
  const title=()=>state==='augmented'?'糖链补充结构':'原始实验结构';
  const nativeCount=Object.keys(d.native).length;
  const asList=items=>'<dl>'+items.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
  id('primary-col').textContent=d.pdb+' 原始糖链';
  id('reference').textContent='主靶点 · '+d.pdb+' / '+d.chain+' ↗';
  id('site').innerHTML=option(0,'全受体')+all.map(u=>option(u,siteName(u))).join('');
  id('buffer').innerHTML=d.buffers.map(b=>option(b,b===0?'0 Å · 范德华体积':b+' Å · 探针中心排斥体积')).join('');
  id('residue').max=d.length;
  document.querySelector('[data-state=augmented]').disabled=!d.augmented;
  if(!d.augmented)document.querySelector('[data-state=augmented]').title='尚无经整体检查的补充结构';
  id('method').innerHTML=asList([
    ['糖基化位点（Glycosylation Sites）','整合 UniProt 糖基化注释与 PDB 实验糖链结构，统一采用 UniProt 残基编号。'],
    ['糖链结构补充（Glycan Grafting）','以 '+d.pdb+' 为主体结构，通过局部结构对齐补充其他实验结构中的糖链，并检查连接几何和空间碰撞。不同来源的糖链构象独立保存。'],
    ['表面遮蔽（Glycan Shielding）','比较同一受体构象在无糖链和有糖链条件下的残基 SASA，以可及面积的下降比例表示遮蔽率。水探针半径为 '+d.probe+' Å。'],
    ['空间占据（Glycan Exclusion Volume）','根据糖链原子的范德华半径构建三维占据区域，支持单构象及多构象包络展示。']
  ])+'<p>实验糖链结构仅代表已解析部分，不代表完整的生理糖链构象。</p>';
  const parameters=[
    ['实验连接','受体 Asn ND2 与首糖 C1 均须有实验坐标，并有共价连接记录。同一 UniProt 位点只计一次。'],
    ['局部检查','用 Asn 的 CG、OD1、ND2 进行局部对齐，取前后各 '+d.settings.fit_window+' 位的共有主链原子复核。局部 RMSD ≤ '+d.settings.max_local_rmsd_A+' Å，ND2–C1 键长 '+d.settings.bond_range_A.join('–')+' Å，最大范德华重叠 ≤ '+d.settings.max_overlap_A+' Å。首糖与共价相连 Asn 的原子对从碰撞统计中排除。'],
    ['密度支持','按该糖各残基可查到的最低 RSCC 记录实验密度支持。低于 '+d.settings.density_review_rscc+' 或缺少记录时标记待复核。这里列出的阈值是本项目的筛查设置。'],
    ['面积与体积','ΔA = 无糖 SASA − 当前结构 SASA；遮蔽率 = ΔA / 无糖 SASA。每个原子采样 '+d.samples+' 个方向。分母为零时比值为 NA，缺少坐标时面积和比值均为 NA。以 '+d.grid+' Å 网格计算糖原子球并集，探针半径为零时报告范德华体积。']
  ];
  if(d.augmented)parameters.splice(3,0,['整体组装','保留主结构原始糖，每个补充位点仅取一个通过单点几何检查的构象。优先覆盖相容的位点，同位点优先选择有 RSCC 记录、最低 RSCC 较高的构象，再比较局部 RMSD。组装后重新检查各条糖与受体以及不同糖链之间的原子对。超过重叠阈值的原有原子对 '+d.augmented.inheritedClashes+' 个，新增 '+d.augmented.newClashes+' 个。两套结构分别计算面积和体积。']);
  id('parameters').innerHTML=asList(parameters);
  const links=[
    ['glycans/evidence/'+d.files.sites,'位点证据'],['glycans/evidence/'+d.files.records,'逐链实验连接'],['glycans/evidence/'+d.files.inventory,'检索结构清单'],
    ['glycans/geometry.csv','单点质量检查'],['glycans/shielding.csv','备选构象逐残基遮蔽'],['glycans/scenarios.json','糖坐标、计算参数与体积']
  ];
  if(d.augmented)links.unshift(['glycans/original.pdb','原始受体与糖链 PDB'],['glycans/augmented.pdb','糖链补充模型 PDB'],['glycans/state_shielding.csv','两套结构逐残基遮蔽'],['glycans/assembly_contacts.csv','整体碰撞检查']);
  id('files').innerHTML=links.map(([path,name])=>'<a download href="'+esc(path)+'">'+esc(name)+' ↓</a>').join('');
  function menus(){
    id('site').value=site;
    id('buffer-label').hidden=mode!=='volume';
    id('lookup').hidden=mode!=='shield';
    id('buffer').value=buffer;
    const hasAlternatives=alternatives().length>0;
    if(!hasAlternatives)envelope=false;
    id('envelope-label').hidden=!hasAlternatives;
    id('envelope').checked=envelope;
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
    document.querySelectorAll('[data-state]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.state===state)));
    id('title').textContent=d.pdb+' · '+title();
    id('description').textContent=state==='original'?'受体及其在主结构中直接解析的糖链。':'保留原始糖链，补入其他实验结构的糖链坐标。当前显示的是多来源组装模型。';
  }
  function selectSite(u){
    site=u;picked=u;envelope=false;
    id('residue').value=u||'';
    menus();populate();render(true);
  }
  function sequence(){
    const width=1040,pad=32,x=u=>pad+(u-1)/(d.length-1)*(width-2*pad);
    let markup='<line x1="'+pad+'" y1="74" x2="'+(width-pad)+'" y2="74" stroke="#dfe5ed" stroke-width="10"/>';
    const occupied=[];
    all.forEach(u=>{
      const px=x(u),row=occupied.findIndex(last=>px-last>46),lane=row<0?occupied.length:row;
      occupied[lane]=px;const y=54-lane*16;
      markup+='<g role="button" tabindex="0" data-site="'+u+'" aria-label="'+esc(siteName(u))+'"><title>'+esc(siteName(u))+'</title><rect x="'+(px-6)+'" y="'+(y-11)+'" width="12" height="'+(85-y)+'" fill="transparent"/><path d="M'+px+' '+(y+2)+'V74" stroke="'+color[readSite(u)]+'"/><circle cx="'+px+'" cy="74" r="'+(u===site?6:4)+'" fill="'+color[readSite(u)]+'" stroke="'+(u===site?color.selection:'white')+'"/><text x="'+px+'" y="'+y+'" text-anchor="middle" font-size="11" fill="#324561">'+esc(siteName(u))+'</text></g>';
    });
    markup+='<text x="'+pad+'" y="98" font-size="12">1</text><text x="'+(width-pad)+'" y="98" text-anchor="end" font-size="12">'+d.length+'</text>';
    id('track').innerHTML='<svg viewBox="0 0 '+width+' 104" aria-label="UniProt 全长">'+markup+'</svg>';
  }
  function sourceStatus(row){
    const u=Number(row.site);
    if(d.native[u])return '实验解析 · '+d.pdb;
    if(inModel(u)){
      const r=chosen.get(u);return '模型补充 · '+r.pdb+'（'+r.count+' 个单糖）';
    }
    if(!knownAt(u))return '仅有注释，未见糖坐标';
    if(state==='original')return '原始结构未解析糖链';
    return '有实验证据，未纳入模型';
  }
  function populate(){
    sequence();
    id('key').innerHTML=swatch('主结构原始糖',color.native)+(state==='augmented'
      ? swatch('模型补充糖',color.supp)+swatch('有实验糖坐标，未纳入',color.external)+swatch('仅有注释',color.unknown)
      : swatch('主结构未见糖坐标',color.unknown));
    id('counts').textContent='UniProt 注释 '+all.length+' 个位点，其中 '+known.length+' 个有实验糖链证据。'+title()+'含糖坐标的位点为 '+(nativeCount+(state==='augmented'?chosen.size:0))+' / '+all.length+'。';
    id('model-col').textContent=title()+'中的来源';
    id('rows').innerHTML=d.sites.map(row=>{
      const u=Number(row.site),sugar=row.native_monosaccharides?row.native_monosaccharides+' 个单糖':'—';
      return '<tr data-position="'+u+'" class="'+(site===u?'selected':'')+'"><td><button data-site="'+u+'">'+esc(siteName(u))+'</button></td><td>'+esc(sugar)+'</td><td>'+esc(row.representative_sources||'—')+'</td><td>'+esc(sourceStatus(row))+'</td></tr>';
    }).join('');
    const records=d.records.filter(row=>!site||Number(row.site)===site);
    id('evidence-title').textContent=(site?siteName(site)+' · ':'')+'逐链记录与备选构象（'+records.length+'）';
    id('records').innerHTML=records.map(row=>{
      const u=Number(row.site),r=scenarios.find(s=>s.pdb===row.pdb&&s.label===row.label_asym_id&&s.site===u);
      let status='仅作实验参照';
      if(row.pdb===d.pdb&&row.label_asym_id===d.chain)status='主结构原始糖';
      else if(r){
        const label=r.id===chosen.get(u)?.id?'补充模型采用':(r.atoms?'备选构象':r.status);
        status='<details><summary>'+esc(label)+'</summary><p>局部 RMSD '+num(r.rmsd)+' Å · 键长 '+num(r.bond)+' Å · 最大重叠 '+num(r.overlap)+' Å<br>最低糖 RSCC '+num(r.rscc,3)+'（'+r.rsccCount+' / '+r.count+' 个单糖）'+(r.rscc==null||r.rscc<d.settings.density_review_rscc?' · 密度待复核':'')+'</p>';
        if(r.atoms)status+='<a download href="glycans/models/'+encodeURIComponent(r.id)+'.pdb">单点构象 PDB ↓</a> · ';
        const rid=r.pdb.toLowerCase();
        status+='<a href="https://files.rcsb.org/pub/pdb/validation_reports/'+encodeURIComponent(rid.slice(1,3))+'/'+encodeURIComponent(rid)+'/'+encodeURIComponent(rid)+'_full_validation.pdf">验证报告</a></details>';
      }
      return '<tr><td><a href="https://www.rcsb.org/structure/'+encodeURIComponent(row.pdb)+'">'+esc(row.pdb)+'</a></td><td>'+esc(row.auth_chain+' / '+row.auth_seq_id+(row.ins_code||''))+'</td><td>'+esc(row.label_asym_id+' / '+row.label_seq_id)+'</td><td>'+esc(siteName(u))+'</td><td>'+esc(row.composition)+'</td><td>'+status+'</td></tr>';
    }).join('')||'<tr><td colspan="6">本轮未见该位点相连的实验糖坐标。</td></tr>';
  }
  function layers(){
    const sets=Object.entries(d.native).map(([u,atoms])=>({u:Number(u),ats:atoms,col:color.native}));
    if(state==='augmented')for(const [u,r] of chosen)sets.push({u,ats:r.atoms,col:color.supp});
    if(envelope)for(const r of alternatives())sets.push({u:site,ats:r.atoms,col:color.alt,alternative:true});
    return sets;
  }
  function shade(u){
    const b=d.bare[u];if(b==null||b===0)return '#b2bcc8';
    const f=Math.min(1,Math.max(0,(stateData().delta[u]||0)/b));
    return '#'+[228-99*f,234-183*f,240-162*f].map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  }
  function status(){
    const values=stateData();
    let html='';
    if(site){
      const row=rowBySite.get(site);
      html='<h3>'+esc(siteName(site))+'</h3><p>'+esc(sourceStatus(row))+'。</p>';
    }
    if(mode==='shield')html+='<h3>受体遮蔽面积</h3><p><strong>'+num(values.total)+' Å²</strong></p><p>颜色越深，该残基的遮蔽率越高。</p>';
    if(mode==='volume'){
      if(envelope)html+='<p>蓝色为该位点备选构象的空间包络，仅供叠加比较。关闭叠加可查看当前结构的体积。</p>';
      else html+='<h3>'+(buffer?'探针中心排斥体积':'糖原子占据体积')+'</h3><p><strong>'+num(values.volumes[d.buffers.indexOf(buffer)],0)+' Å³</strong></p>';
    }
    id('reading').innerHTML=html;
    if(!picked)id('resvalue').textContent='';
    else{
      const bare=d.bare[picked],delta=values.delta[picked]||0;
      id('resvalue').textContent=bare==null?'缺少受体坐标':'ΔSASA '+num(delta)+' Å² · 遮蔽率 '+(bare?num(100*delta/bare,1)+'%':'NA');
    }
    const surfaceLegend=swatch('低遮蔽','#e4eaf0')+swatch('高遮蔽','#81334e')+swatch('无比值','#b2bcc8');
    id('legend').innerHTML=(mode==='shield'?surfaceLegend:swatch('受体',color.protein))+swatch('原始糖',color.native)+(state==='augmented'?swatch('补充糖',color.supp):'')+(envelope?swatch('备选构象包络',color.alt):'');
  }
  let glyModels=[];
  function sugarPdb(atoms){
    const ids=new Map();
    return atoms.map(([name,el,comp,auth,x,y,z],i)=>{
      const k=comp+':'+auth;if(!ids.has(k))ids.set(k,ids.size+1);
      return 'HETATM'+String(i+1).padStart(5)+' '+(' '+name).padEnd(4)+' '+comp.padStart(3)+' S'+String(ids.get(k)).padStart(4)+'    '+[x,y,z].map(v=>v.toFixed(3).padStart(8)).join('')+'  1.00  0.00          '+el.padStart(2);
    }).join('\n')+'\nEND\n';
  }
  function flat(sets){
    let canvas=view.querySelector('canvas');if(!canvas){canvas=document.createElement('canvas');view.append(canvas)}
    const w=canvas.width=view.clientWidth||600,h=canvas.height=view.clientHeight||400,ctx=canvas.getContext('2d');
    const points=[...coords].map(([u,[x,y,z]])=>({u,x,y,z,r:1.6,col:mode==='shield'?shade(u):mode==='site'&&(d.native[u]||inModel(u)||u===site)?color[readSite(u)]:color.protein}));
    for(const set of sets)for(const a of set.ats)points.push({x:a[4],y:a[5],z:a[6],r:mode==='volume'?a[7]+buffer:.85,col:set.col});
    const center=coords.get(picked||site);
    const px=points.map(p=>p.x),py=points.map(p=>p.y),cx=center?.[0]??(Math.max(...px)+Math.min(...px))/2,cy=center?.[1]??(Math.max(...py)+Math.min(...py))/2;
    const scale=center?Math.min(w,h)/34:Math.min(w/(Math.max(...px)-Math.min(...px)+12),h/(Math.max(...py)-Math.min(...py)+12));
    ctx.clearRect(0,0,w,h);
    for(const p of points.sort((a,b)=>a.z-b.z)){ctx.fillStyle=p.col;ctx.beginPath();ctx.arc(w/2+(p.x-cx)*scale,h/2-(p.y-cy)*scale,Math.max(1,p.r*scale),0,Math.PI*2);ctx.fill()}
    ctx.fillStyle='#38475e';ctx.fillText('静态投影'+(center?' · UniProt '+(picked||site):''),10,18);
  }
  function render(frame=false){
    const sets=layers();status();
    if(!viewer){flat(sets);return}
    for(const m of glyModels)viewer.removeModel(m);glyModels=[];viewer.removeAllLabels();viewer.removeAllShapes();
    if(mode==='shield')model.setStyle({},{sphere:{scale:1,colorfunc:a=>parseInt(shade(a.resi).slice(1),16)}});
    else model.setStyle({},{cartoon:{color:color.protein}});
    if(mode==='site')for(const u of all.filter(u=>d.native[u]||inModel(u)||u===site))model.setStyle({resi:u},{cartoon:{color:color[readSite(u)]},stick:{color:color[readSite(u)],radius:.24}});
    for(const set of sets){
      if(mode==='volume'){
        for(const a of set.ats)viewer.addSphere({center:{x:a[4],y:a[5],z:a[6]},radius:a[7]+buffer,color:set.col,opacity:set.alternative?.21:.52});
      }else{
        const gm=viewer.addModel(sugarPdb(set.ats),'pdb');glyModels.push(gm);gm.setStyle({},{stick:{color:set.col,radius:.29},sphere:{color:set.col,scale:.19}});
      }
    }
    const u=picked||site,anchor=coords.get(u);
    if(anchor)viewer.addLabel((all.includes(u)?siteName(u):'UniProt '+u),{position:{x:anchor[0],y:anchor[1],z:anchor[2]},inFront:true,backgroundColor:'white',fontColor:color.selection,fontSize:13});
    if(frame){
      if(anchor){viewer.zoomTo({model:model,resi:u});viewer.zoom(.36)}
      else {viewer.zoomTo({model:model});if(d.orientation)viewer.setView(viewer.getView().slice(0,4).concat(d.orientation));viewer.zoom(1.48)}
      viewer.setSlab(-220,220);
    }
    viewer.render();
  }
  id('site').onchange=e=>selectSite(Number(e.target.value));
  document.querySelector('.gx-states').onclick=e=>{
    const button=e.target.closest('[data-state]');
    if(!button||button.disabled||button.dataset.state===state)return;
    state=button.dataset.state;envelope=false;
    menus();populate();render();
  };
  id('envelope').onchange=e=>{envelope=e.target.checked;render()};
  id('buffer').onchange=e=>{buffer=Number(e.target.value);render()};
  id('reset').onclick=()=>{picked=0;site=0;envelope=false;id('residue').value='';menus();populate();render(true)};
  id('residue').onchange=e=>{if(e.target.reportValidity()){picked=e.target.valueAsNumber||0;render(true)}};
  model?.setClickable({},true,a=>{if(mode==='shield'){picked=a.resi;id('residue').value=picked;render()}else if(all.includes(a.resi))selectSite(a.resi)});
  document.querySelector('.gx-tabs').onclick=e=>{const b=e.target.closest('[data-mode]');if(b){mode=b.dataset.mode;menus();render()}};
  for(const el of [id('track'),id('rows')])el.onclick=e=>{const a=e.target.closest('[data-site]');if(a)selectSite(+a.dataset.site)};
  id('track').onkeydown=e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset.site){e.preventDefault();selectSite(+e.target.dataset.site)}};
  new ResizeObserver(()=>{if(viewer){viewer.resize();viewer.render()}else flat(layers())}).observe(view);
  menus();populate();render(true);
})();
