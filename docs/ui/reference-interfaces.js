'use strict';
(function () {
  const bundle=window.referenceInterfaces;
  if(!bundle){
    function outline(){
      const items=[...document.querySelectorAll('.ep-child')];
      const active=items.find(a=>a.hash===location.hash)||items[0];
      items.forEach(a=>a.toggleAttribute('aria-current',a===active));
      active.setAttribute('aria-current','page');
      document.getElementById('selection-review').hidden=active.dataset.module!=='hotspot';
      document.getElementById('ep-title').textContent=active.dataset.name;
      document.getElementById('ep-sub').textContent=active.dataset.en;
      document.getElementById('ep-study').hidden=true;
      const panel=document.getElementById('module-empty');panel.hidden=false;
      panel.innerHTML='<dl><dt>主要目的</dt><dd></dd><dt>预期输出</dt><dd></dd></dl>';
      const cells=panel.querySelectorAll('dd');cells[0].textContent=active.dataset.purpose;cells[1].textContent=active.dataset.output;
    }
    outline();window.addEventListener('hashchange',outline);return;
  }
  const {config,refs,meshes}=bundle;
  const el=id=>document.getElementById(id);
  const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const select=(opts,value)=>opts.map(([v,n])=>'<option value="'+h(v)+'"'+(String(v)===String(value)?' selected':'')+'>'+h(n)+'</option>').join('');
  const table=(heads,rows)=>'<table class="ref-tab"><thead><tr>'+heads.map(x=>'<th scope="col">'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const checkbox=(name,label,checked)=>'<label><input type="checkbox" data-opt="'+h(name)+'" '+(checked?'checked':'')+'> '+h(label)+'</label>';
  const swatch=(name,color)=>'<i class="ref-swatch" style="--tone:'+h(color)+'"></i>'+h(name);
  const keys=config.defaultKeys.slice(), entries=()=>keys.map(k=>refs[k]);
  const colors={target:'#b9c2ca',targetSugar:'#379879',binderSugar:'#92c9a4',unknown:'#bb9454',overlap:'#984665',pick:'#e5ad21'};
  let cut=config.defaultThreshold,site=null,pair='0-1';
  const hit=r=>r?.hits?.[cut.toFixed(1)];
  const setOf=r=>Object.values(r.rows).filter(hit).map(x=>x.u);
  const siteButton=u=>'<button type="button" class="site-link" data-u="'+u+'" aria-pressed="'+(site===u)+'">'+h(config.seq[u-1]+u)+'</button>';
  const situs=(r,u)=>!r.rows[u]?'构建体外':!r.rows[u].seen?'登记但缺坐标':hit(r.rows[u])?'接触':'有坐标 · 无接触';
  const options=entries().map(()=>({mode:'complex',binder:true,gly:true,proteinSurface:false,labels:false,sugarRoles:{target:true,binder:true,unknown:true}}));
  const layers=keys.map((_,i)=>({on:true,gly:i===0,target:false}));
  const joined={mode:'surface',overlap:true,labels:false,sugarRoles:{target:true,binder:true,unknown:true}};
  const views=[],cache=new Map();
  let focusIndex=0,focusView=null,paintingFocus=false;
  function vectors(a){const v=[];for(let i=0;i<a.length;i+=3)v.push({x:a[i],y:a[i+1],z:a[i+2]});return v}
  function meshFor(r){
    if(cache.has(r.id))return cache.get(r.id);
    const mesh=meshes[r.id],vs=vectors(mesh.v),ns=vectors(mesh.n),patches=new Map();
    for(let i=0;i<mesh.f.length;i+=3){
      const ids=mesh.f.slice(i,i+3),[a,b,c]=ids.map(j=>mesh.u[j]);
      const u=b===c?b:a;
      if(!patches.has(u))patches.set(u,{ids:new Map(),vertexArr:[],normalArr:[],faceArr:[]});
      const part=patches.get(u);
      for(const j of ids){
        if(!part.ids.has(j)){
          part.ids.set(j,part.vertexArr.length);part.vertexArr.push(vs[j]);part.normalArr.push(ns[j]);
        }
        part.faceArr.push(part.ids.get(j));
      }
    }
    for(const part of patches.values())delete part.ids;
    cache.set(r.id,patches);return patches;
  }
  function drawSurface(viewer,r,palette,revealBackbones){
    // Each contact patch is independently pickable. Batch neutral faces in a single mesh.
    const baseStyle={color:colors.target,opacity:revealBackbones ? 0.14 : 1};
    let base={vertexArr:[],normalArr:[],faceArr:[],...baseStyle};
    for(const [u,patch] of meshFor(r)){
      if(palette.has(u)){
        viewer.addCustom({...patch,color:palette.get(u),opacity:revealBackbones ? 0.42 : 1,clickable:true,callback:()=>pick(u)});
      }else{
        if(base.vertexArr.length+patch.vertexArr.length>=64000){
          viewer.addCustom(base);base={vertexArr:[],normalArr:[],faceArr:[],...baseStyle};
        }
        const offset=base.vertexArr.length;
        for(const j of patch.faceArr)base.faceArr.push(offset+j);
        base.vertexArr.push(...patch.vertexArr);base.normalArr.push(...patch.normalArr);
      }
    }
    if(base.faceArr.length)viewer.addCustom(base);
  }
  function faceInterface(viewer,m,r,complex){
    const centre=atoms=>atoms.reduce((p,a)=>[p[0]+a.x/atoms.length,p[1]+a.y/atoms.length,p[2]+a.z/atoms.length],[0,0,0]);
    const domain=Object.values(r.rows).filter(x=>x.seen&&x.u>=config.domain[0]&&x.u<=config.domain[1]).map(x=>x.l);
    const contactIds=setOf(r).map(u=>r.rows[u].l);
    const targetAtoms=m.selectedAtoms({chain:r.target,atom:'CA',resi:domain});
    const contactAtoms=m.selectedAtoms({chain:r.target,atom:'CA',resi:contactIds});
    if(!targetAtoms.length||!contactAtoms.length)return;
    const a=centre(targetAtoms),b=centre(contactAtoms);
    let [x,y,z]=b.map((v,i)=>v-a[i]);
    if(complex){if(Math.abs(y)<Math.hypot(x,z)){[x,y,z]=[-z,0,x]}else{[x,y,z]=[0,-z,y]}}
    const norm=Math.hypot(x,y,z)||1;x/=norm;y/=norm;z/=norm;
    const q=[y,-x,0,1+z],len=Math.hypot(...q);
    viewer.setView(viewer.getView().slice(0,4).concat(len?q.map(v=>v/len):[1,0,0,0]));
  }
  function sugarStyle(r,ch,filled=false){
    const role=r.sugars[ch].role,color=role==='target'?colors.targetSugar:role==='binder'?colors.binderSugar:colors.unknown;
    return filled&&role!=='binder'?{sphere:{scale:.83,color}}:{stick:{radius:.22,color}};
  }
  function supports3D(){
    const probe=document.createElement('canvas');
    try{
      const context=probe.getContext('webgl2')||probe.getContext('webgl');
      if(!context)return false;
      context.getExtension('WEBGL_lose_context')?.loseContext();return true;
    }catch{return false}
  }
  const hasWebGL=supports3D();
  function createView(host){
    let viewer;
    try {
      if(!hasWebGL)throw Error('WebGL unavailable');
      viewer=window.$3Dmol.createViewer(host,{backgroundColor:'#ffffff',antialias:true});
      viewer.setProjection('orthographic');viewer.enableFog(false);
    }catch {viewer=null;host.replaceChildren();const note=document.createElement('span');note.className='preview-note';note.textContent='三维渲染不可用 · 实验坐标投影';host.append(note)}
    const v={host,viewer,models:new Map(),started:false,pending:null};
    new ResizeObserver(()=>{
      if(!host.clientWidth || !host.clientHeight)return;
      viewer?.resize();
      if(v.pending)draw3d(v,v.pending.index,v.pending.frame);
      else viewer?.render();
    }).observe(host);
    return v;
  }
  function model(v,r){
    if(!v.models.has(r.key)){
      const m=v.viewer.addModel(r.pdb,'pdb');m.setStyle({},{});v.models.set(r.key,m);
      const map=new Map(Object.values(r.rows).map(row=>[row.l,row.u]));
      m.setClickable({chain:r.target},true,a=>{if(map.has(a.resi))pick(map.get(a.resi))});
    }
    return v.models.get(r.key);
  }
  function fallback(v,rs,palette,pose,index){
    let canvas=v.host.querySelector('canvas');
    if(!canvas){canvas=document.createElement('canvas');v.host.prepend(canvas)}
    canvas.width=600;canvas.height=360;const ctx=canvas.getContext('2d');
    ctx.fillStyle='white';ctx.fillRect(0,0,600,360);const dots=[];
    rs.forEach((r,i)=>{
      const layered=index===-1, idx=layered?i:index, opts=options[idx];
      const sugarsOn=layered?layers[idx].gly:opts.gly;
      const targetOn=!layered||i===0||layers[i].target;
      const binderOn=pose&&(layered?layers[i].on:opts.binder);
      const uByL=new Map(Object.values(r.rows).map(x=>[x.l,x.u]));
      for(const l of r.pdb.split('\n')){
        if(l.length<54)continue;
        const ch=l[21],n=Number(l.slice(22,26)),at=l.slice(12,16).trim();
        let color,rad=2;
        if(ch===r.target&&at==='CA'&&targetOn){
          const u=uByL.get(n);color=i===0?(palette.get(u)||colors.target):r.color;
          if(layered && i>0)rad=3;
          if(u===site){color=colors.pick;rad=6}
        }else if(r.binders.includes(ch)&&at==='CA'&&binderOn){color=r.color;rad=2.7}
        else if(r.sugars[ch]&&sugarsOn&&(layered?joined:opts).sugarRoles[r.sugars[ch].role]){color=sugarStyle(r,ch).stick.color;rad=1}
        if(color)dots.push([+l.slice(30,38),+l.slice(38,46),+l.slice(46,54),color,rad]);
      }
    });
    if(!dots.length)return;
    const xs=dots.map(p=>p[0]),ys=dots.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys),scale=Math.min(540/(b-a||1),315/(d-c||1));
    for(const [x,y,,color,r] of dots.sort((p,q)=>p[2]-q[2])){ctx.beginPath();ctx.fillStyle=color;ctx.arc(300+(x-(a+b)/2)*scale,180-(y-(c+d)/2)*scale,r,0,2*Math.PI);ctx.fill()}
  }
  function draw3d(v,index,frame=false){
    frame=frame || !!v.pending?.frame;
    if(!v.host.clientWidth || !v.host.clientHeight){
      v.pending={index,frame};
      return;
    }
    v.pending=null;
    const over=index===-1,rs=over?entries():[entries()[index]],r=rs[0],v3=v.viewer;
    const opts=over?joined:options[index],surface=over?opts.mode==='surface':(opts.proteinSurface||opts.mode==='surface');
    const pose=over?opts.mode==='pose':opts.binder;
    const palette=new Map(),counts=new Map();
    rs.forEach((x,i)=>{if(over&&!layers[i].on)return;for(const u of setOf(x)){counts.set(u,(counts.get(u)||0)+1);palette.set(u,x.color)}});
    if(over&&joined.overlap)for(const [u,n] of counts)if(n>1)palette.set(u,colors.overlap);
    if(site)palette.set(site,colors.pick);
    if(!v3){fallback(v,rs,palette,pose,index);return}
    v3.removeAllLabels();v3.removeAllShapes();
    for(const m of v.models.values())m.setStyle({},{});
    rs.forEach((x,i)=>{
      const m=model(v,x),target={chain:x.target};
      if(!over||i===0||layers[i].target){
        if(surface&&i===0){
          drawSurface(v3,x,palette,over && layers.some(layer=>layer.target));
        }else{
          m.setStyle(target,{cartoon:{color:over && i>0?x.color:colors.target}});
          if(!over&&opts.mode==='interface')m.setStyle({chain:x.target,resi:setOf(x).map(u=>x.rows[u].l)},{cartoon:{color:x.color},stick:{color:x.color,radius:.19}});
        }
      }
      if(pose&&(!over||layers[i].on))m.setStyle({chain:x.binders},{cartoon:{color:x.color}});
      if(over?layers[i].gly:opts.gly)for(const [ch,sugar] of Object.entries(x.sugars)){
        if(opts.sugarRoles[sugar.role])m.setStyle({chain:ch},sugarStyle(x,ch,surface));
      }
      const selected=x.rows[site];
      if(selected?.seen && (!over||i===0)){
        m.setStyle({chain:x.target,resi:selected.l},{stick:{color:colors.pick,radius:.33},sphere:{color:colors.pick,scale:.48}});
        const atom=m.selectedAtoms({chain:x.target,resi:selected.l,atom:'CA'})[0];
        if(atom)v3.addLabel(config.seq[site-1]+site,{position:atom,fontSize:12,backgroundColor:'#ffffff',fontColor:'#382807',backgroundOpacity:.9,inFront:true});
        if(selected.gc && opts.sugarRoles.target && (over?layers[i].gly:opts.gly)){
          m.setStyle({chain:selected.gc,resi:selected.gn},{stick:{radius:.32,color:'#116641'}},true);
        }
      }
      if(opts.labels&&(!over||i===0))for(const u of setOf(x)){
        if(u===site)continue;
        const atom=m.selectedAtoms({chain:x.target,resi:x.rows[u].l,atom:'CA'})[0];if(atom)v3.addLabel(String(u),{position:atom,fontSize:10,backgroundOpacity:.65,inFront:true});
      }
    });
    if(frame||!v.started){
      const m=model(v,r),selected=r.rows[site],ids=over?[...palette.keys()]:setOf(r);
      if(selected?.seen){v3.zoomTo({model:m,chain:r.target,resi:selected.l});v3.zoom(.36)}
      else if(over||opts.mode!=='complex'){v3.zoomTo({model:m,chain:r.target,resi:ids.filter(u=>r.rows[u]?.seen).map(u=>r.rows[u].l)});v3.zoom(.84)}
      else {v3.zoomTo({model:m});v3.zoom(1.55)}
      if(!site)faceInterface(v3,m,r,over?opts.mode==='pose':opts.mode==='complex');
      v3.setSlab(-155,155);
      v.started=true;
    }
    v3.render();
  }
  function mirrorCamera(target,pose){
    if(!target || paintingFocus || !el('ref-focus').offsetWidth)return;
    const current=target.getView();
    if(pose.every((value,i)=>value===current[i]))return;
    paintingFocus=true;
    try{target.setView(pose,true)}finally{paintingFocus=false}
  }
  function paintFocus(){
    if(!focusView || !el('ref-focus').offsetWidth)return;
    const source=views[focusIndex].viewer,viewer=focusView.viewer;
    paintingFocus=true;
    try{
      if(viewer && !focusView.models.has(keys[focusIndex])){
        viewer.removeAllModels();
        focusView.models.clear();
        focusView.started=false;
      }
      draw3d(focusView,focusIndex);
      if(viewer && source)viewer.setView(source.getView(),true);
    }finally{paintingFocus=false}
  }
  function showFocus(){
    if(!focusView){
      focusView=createView(el('ref-focus-view'));
      views.slice(0,keys.length).forEach((v,i)=>v.viewer?.setViewChangeCallback(pose=>{
        if(i===focusIndex)mirrorCamera(focusView.viewer,pose);
      }));
      focusView.viewer?.setViewChangeCallback(pose=>mirrorCamera(views[focusIndex].viewer,pose));
    }
    const r=entries()[focusIndex];
    el('ref-focus-view').setAttribute('aria-label',r.id+' · '+r.name+' 三维大图');
    el('ref-focus-controls').innerHTML=referenceControls(focusIndex);
    paintFocus();
  }
  function paintReference(i,frame=false){
    draw3d(views[i],i,frame);
    if(i===focusIndex)paintFocus();
  }
  function paintAll(frame){
    views.forEach((v,i)=>draw3d(v,i===keys.length?-1:i,frame));
    paintFocus();
  }
  function referenceControls(i){
    const r=entries()[i],choices=config.choices[r.id];
    const opt=options[i];
    return '<div class="ref-tools"><select aria-label="'+h(r.id)+' 视图" data-mode="'+i+'">'+select([['complex','复合物'],['interface','结合界面'],['surface','表位表面']],opt.mode)+'</select>'+
      (choices?'<select aria-label="坐标实例" data-variant="'+i+'">'+select(choices.map(k=>[k,refs[k].assembly]),r.key)+'</select>':'<span>'+h(r.assembly)+'</span>')+'</div>'+
      '<div class="ref-checks" data-card="'+i+'">'+checkbox('binder','抗体',opt.binder)+checkbox('gly','糖链',opt.gly)+checkbox('proteinSurface','表面',opt.proteinSurface)+checkbox('labels','编号',opt.labels)+'</div>';
  }
  function syncControls(i){
    const root=el('reference-complex');
    root.querySelectorAll('[data-mode="'+i+'"]').forEach(t=>{t.value=options[i].mode});
    root.querySelectorAll('[data-variant="'+i+'"]').forEach(t=>{t.value=keys[i]});
    root.querySelectorAll('[data-card="'+i+'"] [data-opt]').forEach(t=>{t.checked=options[i][t.dataset.opt]});
  }
  function card(i){
    const r=entries()[i];
    return '<article class="ref-card" style="--tone:'+r.color+'"><header><strong>'+h(r.id)+'</strong><span>'+h(r.name)+'</span><p>'+h(r.kind)+' · '+h(r.method==='X-RAY DIFFRACTION'?'X-ray':r.method)+' · '+r.resolution.toFixed(2)+' Å</p></header><div class="ref-viewport" id="ref-view-'+i+'" aria-label="'+h(r.id)+' 三维结构"></div>'+
      referenceControls(i)+'<p class="why">'+h(r.why)+'</p>'+
      '<details><summary>链编号与糖基化</summary><div id="chain-'+i+'"></div></details></article>';
  }
  function sugarSwitches(i,roles){
    const labels={target:'受体糖',binder:'抗体糖',unknown:'归属未定'};
    const tones={target:colors.targetSugar,binder:colors.binderSugar,unknown:colors.unknown};
    return '<div class="sugar-key">'+roles.map(role=>'<label><input type="checkbox" data-sugar-view="'+i+'" data-role="'+role+'" '+((i<0?joined:options[i]).sugarRoles[role]?'checked':'')+'>'+swatch(labels[role],tones[role])+'</label>').join('')+'</div>';
  }
  function metadata(i){
    const r=entries()[i],sg=Object.values(r.sugars);
    const note=el('ref-view-'+i).closest('article').querySelector('.why');
    note.textContent=[r.why,r.instanceNote].filter(Boolean).join('。');
    const list=sg.filter(x=>x.role==='target').map(x=>'N'+x.anchor),ab=sg.filter(x=>x.role==='binder'),un=sg.filter(x=>x.role==='unknown');
    el('chain-'+i).innerHTML=table(['分子','label 链','auth 链'],r.chains.map(c=>[h(c.role),h(c.label),h(c.auth)]))+'<p>受体已确认糖位点 '+(list.join('、')||'无共价记录')+'；抗体已确认 '+ab.length+' 个。'+(un.length?'另有 '+un.length+' 个糖类链标识归属未定。':'')+'</p>'+
      sugarSwitches(i,[...new Set(sg.map(s=>s.role))])+'<p>其他非蛋白组分 '+(r.other.map(h).join('、')||'无')+'</p><a href="https://www.rcsb.org/structure/'+r.id+'" target="_blank" rel="noreferrer">RCSB PDB ↗</a>';
  }
  function describeOverlay(){
    const reference=entries()[0].id;
    el('layer-hint').textContent=joined.mode==='surface'
      ? '颜色标出各结合伙伴在 '+reference+' 受体上的表位。勾选受体骨架后，参考表面变为半透明。'
      : '颜色区分结合伙伴。勾选受体骨架，可查看同一结构中与它配对的受体。';
  }
  function setup(){
    el('ep-sub').textContent=config.target+' · Reference Complex & Epitope Analysis';
    el('ref-cut').innerHTML=select(config.thresholds.map(n=>[n,n+' Å']),cut);
    el('seq-window').innerHTML=select([
      ['domain','对齐候选区 '+config.domain.join('–')],
      ['full','全长 1–'+config.seq.length]
    ],'full');
    el('ref-cards').innerHTML=entries().map((_,i)=>card(i)).join('');
    el('ref-focus-choices').innerHTML=entries().map((r,i)=>
      '<label class="ref-focus-choice" style="--tone:'+h(r.color)+'"><input type="radio" name="focus-reference" value="'+i+'" '+(i===focusIndex?'checked':'')+'><span>'+swatch(r.id,r.color)+' · '+h(r.name)+'</span></label>'
    ).join('');
    entries().forEach((r,i)=>{views.push(createView(el('ref-view-'+i)));metadata(i)});
    views.push(createView(el('overlay-view')));
    el('overlay-layers').innerHTML=entries().map((r,i)=>'<div data-layer="'+i+'"><label><input type="checkbox" data-opt="on" checked>'+swatch(r.id+' · '+r.name+' '+r.kind,r.color)+'</label>'+checkbox('gly',r.id+' 糖链',i===0)+(i?checkbox('target',r.id+' 受体骨架',false):'')+'</div>').join('')+
      '<label><input id="show-overlap" type="checkbox" checked>'+swatch('表位重叠',colors.overlap)+'</label><label><input id="overlay-label" type="checkbox">残基编号</label>'+sugarSwitches(-1,['target','binder','unknown']);
    describeOverlay();update(false);paintAll(true);
    const plot=el('seq-plot');
    const redrawEndpoints=()=>plot.querySelectorAll('.seq-data-row .seq-track').forEach(drawCoverageEndpoints);
    if(window.ResizeObserver){
      let lastWidth=0;
      new ResizeObserver(([entry])=>{
        if(entry.contentRect.width!==lastWidth){lastWidth=entry.contentRect.width;redrawEndpoints()}
      }).observe(plot);
    }else window.addEventListener('resize',redrawEndpoints);
  }
  function sequenceRuns(positions){
    const runs=[];
    for(const u of positions){
      const last=runs[runs.length-1];
      if(last && u===last[1]+1)last[1]=u;
      else runs.push([u,u]);
    }
    return runs;
  }
  function sequenceBars(positions,kind,lo,hi){
    const length=hi-lo+1;
    return sequenceRuns(positions).filter(([start,end])=>start<=hi && end>=lo).map(([start,end])=>{
      const left=Math.max(start,lo),right=Math.min(end,hi);
      const style='left:'+100*(left-lo)/length+'%;width:'+100*(right-left+1)/length+'%';
      return '<i class="'+kind+'" data-start="'+start+'" data-end="'+end+'" data-label-side="'+(kind==='contact'?'above':'below')+'" style="'+style+'"></i>';
    }).join('');
  }
  function renderSequence(){
    const mode=el('seq-window').value;
    const [lo,hi]=mode==='domain'?config.domain:[1,config.seq.length];
    const fit=entries()[0].fit;
    const notes={
      domain:'拟合前选定的参考区域为 '+config.domain.join('–')+'。其中 '+fit.range+' 在各结构都有 Cα 坐标，实际用于叠合的是这 '+fit.n+' 对位点。',
      full:config.accession+' 全长共 '+config.seq.length+' 个氨基酸，可查看实验构建体在全序列中的位置。'
    };
    el('seq-window-note').textContent=notes[mode];
    const detail=mode==='domain';
    el('seq-detail-key').hidden=!detail;
    const n=hi-lo+1;
    const referenceBar='<div class="seq-ref-row"><b>UniProt</b><div class="seq-canonical" role="img" aria-label="'+h(config.accession)+'，当前范围 '+lo+'–'+hi+'" title="'+h(config.accession)+' · '+lo+'–'+hi+'"></div></div>';
    el('seq-plot').innerHTML=referenceBar+entries().map(r=>{
      const rows=Object.values(r.rows).sort((a,b)=>a.u-b.u);
      const seen=rows.filter(x=>x.seen).map(x=>x.u);
      const missing=rows.filter(x=>!x.seen).map(x=>x.u);
      const contacts=rows.filter(hit).map(x=>x.u);
      const ticks=contacts.filter(u=>u>=lo&&u<=hi).map(u=>'<rect role="button" tabindex="0" aria-label="'+r.id+' '+config.seq[u-1]+u+'" data-u="'+u+'" x="'+(u-lo)+'" width="1" height="22" fill="transparent"><title>'+r.id+' · '+config.seq[u-1]+u+'</title></rect>').join('');
      const picked=site>=lo&&site<=hi?'<rect x="'+(site-lo)+'" width="1" height="22" fill="'+colors.pick+'" pointer-events="none"/>':'';
      return '<div class="seq-ref-row'+(detail?' seq-data-row':'')+'" data-show-continuations data-lo="'+lo+'" data-hi="'+hi+'" style="--tone:'+h(r.color)+'"><b class="seq-row-name">'+h(r.id)+'</b>'+
        (detail?'<svg class="seq-guides above" aria-hidden="true"></svg>':'')+'<div class="seq-track">'+
        sequenceBars(seen,'observed',lo,hi)+sequenceBars(missing,'gap',lo,hi)+sequenceBars(contacts,'contact',lo,hi)+
        '<svg class="site-picks" viewBox="0 0 '+n+' 22" preserveAspectRatio="none">'+ticks+picked+'</svg></div>'+
        (detail?'<svg class="seq-guides below" aria-hidden="true"></svg>':'')+'</div>';
    }).join('')+'<div class="seq-ref-row"><span>位点</span><div style="display:flex;justify-content:space-between"><span>'+lo+'</span><span>'+Math.round((lo+hi)/2)+'</span><span>'+hi+'</span></div></div>';
    if(detail)el('seq-plot').querySelectorAll('.seq-track').forEach(drawCoverageEndpoints);
  }
  function pairData(a,b){
    const A=new Set(setOf(a)),B=new Set(setOf(b)),all=[...new Set([...A,...B])].sort((x,y)=>x-y);
    const joint=all.filter(u=>a.rows[u]?.seen&&b.rows[u]?.seen),both=all.filter(u=>A.has(u)&&B.has(u));
    return {all,joint,both,a:joint.filter(u=>!B.has(u)),b:joint.filter(u=>!A.has(u)),unknown:all.filter(u=>!joint.includes(u))};
  }
  function compare(){
    const rs=entries(),joint=el('matrix-mode').value==='joint';
    el('ref-matrix').innerHTML=table(['Jaccard',...rs.map(r=>r.id)],rs.map((a,i)=>[a.id,...rs.map((b,j)=>{const d=pairData(a,b),n=(joint?d.joint:d.all).length,val=n?(d.both.length/n).toFixed(3):'—';return i===j?val:'<button class="site-link" data-pair="'+Math.min(i,j)+'-'+Math.max(i,j)+'">'+val+'</button>'})]));
    const pairs=[];rs.forEach((r,i)=>rs.slice(i+1).forEach((s,j)=>pairs.push([i+'-'+(i+1+j),r.id+' × '+s.id])));
    el('pair-choice').innerHTML=select(pairs,pair);
    const [i,j]=pair.split('-').map(Number),d=pairData(rs[i],rs[j]);
    el('pair-sets').innerHTML=[['共同接触',d.both],[rs[i].id+' 独有',d.a],[rs[j].id+' 独有',d.b],['另一结构不可评价',d.unknown]].map(([k,us])=>'<p><strong>'+h(k)+'</strong>　'+(us.map(siteButton).join(' ')||'无')+'</p>').join('');
  }
  function dataset(){
    const rs=entries();
    el('formula-cut').textContent=cut.toFixed(1)+' Å';
    el('glycan-summary').innerHTML=table(['结构','受体上有糖连接记录的位点（UniProt）','其他糖坐标'],rs.map(r=>{
      const sugars=Object.values(r.sugars);
      const anchors=[...new Set(sugars.filter(s=>s.role==='target' && Number.isInteger(s.anchor)).map(s=>s.anchor))].sort((a,b)=>a-b);
      const other=[];
      const binder=sugars.filter(s=>s.role==='binder').length;
      const unknown=sugars.filter(s=>s.role==='unknown').length;
      if(binder)other.push('抗体上的糖 · '+binder+' 个链标识');
      if(unknown)other.push('归属未定 · '+unknown+' 个链标识');
      return [h(r.id),anchors.map(u=>h(config.seq[u-1]+u)).join('、')||'未确认',other.join('，')||'—'];
    }));
    el('fit-title').textContent=[config.domainName,'对齐统计'].filter(Boolean).join(' ');
    el('fit-table').innerHTML=table(['结构','Cα','RMSD / Å'],rs.map(r=>[r.id,r.fit.n,r.fit.rmsd.toFixed(2)]))+'<p class="why">共同覆盖 '+rs[0].fit.range+' · 对齐区覆盖率 '+(rs[0].fit.coverage*100).toFixed(1)+'%</p>';
    el('interface-summary').innerHTML=table(['参考结构','接触残基','受体埋藏面积 / Å²'],rs.map(r=>[swatch(r.id,r.color),setOf(r).length,r.bsa.toFixed(1)]));
    const lines=rs.flatMap(r=>setOf(r).map(u=>{const x=r.rows[u],a=hit(x);return [r.id,siteButton(u),h(x.a+x.ins),x.l,x.d.toFixed(2),a[0],h(a[1].join('、')),x.sasa.toFixed(1),x.g==null?'未确认':x.g.toFixed(2)]}));
    el('res-details').innerHTML=table(['结构','UniProt','auth 序号','label 序号','最近 / Å','接触原子对数','抗体接触残基（auth）','ΔSASA / Å²','受体糖 / Å'],lines);
  }
  function downloads(){
    const link=(path,label)=>'<a download href="interfaces/'+h(path)+'">'+h(label)+' ↓</a>';
    const groups=[['原始 mmCIF',entries().map(r=>link('references/'+r.id+'.cif',r.id))],
      ['对齐 mmCIF',entries().map(r=>link(r.aligned,r.id+' · '+r.assembly)).concat(link('aligned/alignment_transforms.json','变换矩阵'))],
      ['界面表',entries().map(r=>link('analysis/Epitope_'+r.key+'.csv',r.id)).concat(link('analysis/Epitope_Comparison.csv','表位比较'))],
      ['注释与映射',[link('mapping/residue_mapping.tsv','逐残基映射'),link('mapping/reference_metadata.json','参考元数据'),link('analysis/Glycosylation_Sites.csv','糖基化位点'),link('analysis/Alignment_Metrics.csv','对齐统计'),link('visualization/viewer_config.json','视图设置')]]];
    el('ref-downloads').innerHTML=groups.map(([k,ls])=>'<div class="ref-download-group"><strong>'+k+'</strong>'+ls.join('')+'</div>').join('');
    el('ref-methods').innerHTML=config.notes.map(n=>'<p>'+h(n)+'</p>').join('')+
     '<p>采用条目实体、参考比对区段和聚合物序列表映射到 '+h(config.accession)+'，逐位核对标准序列及条目记录的差异。以指定对齐区中共有的 Cα 做 Kabsch 刚体叠合，变换作用于整个选定实例。</p>'+
     '<p>在每个原始实例内计算蛋白重原子间距离，按当前阈值计入接触，交集及独有位点以 UniProt 编号比较。独有位点要求另一结构也有坐标。Jaccard 为交集数除以并集数。文件按阈值分别列出结果，坐标缺失以空值记录。</p>'+
     (config.areaMethod?'<p>'+h(config.areaMethod)+'</p>':'')+'<p>表面着色使用平滑的范德华表面近似。实验糖归属依据糖类化学组分与共价连接记录。糖基化位点表另列已知注释和各结构的坐标状态。</p>'+
     '<p>'+entries().map(r=>'<a target="_blank" rel="noreferrer" href="https://www.rcsb.org/structure/'+r.id+'">'+r.id+' 原始记录 ↗</a>').join('')+'<a href="https://www.uniprot.org/uniprotkb/'+encodeURIComponent(config.accession.split('-')[0])+'/entry" target="_blank" rel="noreferrer">UniProt ↗</a></p>';
  }
  function selected(){
    const panel=el('picked');
    el('site-clear').disabled=site===null;
    el('site-jump').hidden=site===null;
    el('table-jump').hidden=!site;
    if(site)el('table-jump').textContent='在三维中查看 '+config.seq[site-1]+site+' ↑';
    if(!site){panel.textContent='点击彩色表面、序列轨道或残基表中的位点，查看各复合物的接触情况。';return}
    panel.innerHTML='<strong>'+h(config.accession)+' · '+config.seq[site-1]+site+'</strong>'+(config.glySites?.includes(site)?'　UniProt 已注释糖基化位点':'')+' <button type="button" id="picked-clear">清除定位</button>'+
     entries().map(r=>{const x=r.rows[site];return '<p>'+swatch(r.id,r.color)+'　'+situs(r,site)+(x?'　auth '+h(r.chains[0].auth+':'+x.a+x.ins)+' / label '+h(r.target+':'+x.l):'')+(x?.seen?'　抗体 '+x.d.toFixed(2)+' Å　'+(x.g!=null?'最近受体糖 N'+x.gu+' · '+x.g.toFixed(2)+' Å':'缺少可确认归属的糖坐标'):'')+'</p>'}).join('');
  }
  function update(repaint=true){dataset();compare();renderSequence();selected();downloads();if(repaint)paintAll(false)}
  function pick(u){
    u=Number(u);if(!Number.isInteger(u)||u<1||u>config.seq.length)return;
    site=u;el('site-input').value=u;update(false);paintAll(true);
  }
  function clearSite(){
    site=null;
    el('site-input').value='';
    update(false);
    paintAll(true);
  }
  function locate(){
    const input=el('site-input');
    if(!input.reportValidity())return;
    if(input.value==='')clearSite();
    else pick(input.valueAsNumber);
  }
  function route(){
    const key=location.hash.slice(1), module=['ep-files','ep-sequence'].includes(key)?'interface-contact':key;
    const link=[...document.querySelectorAll('.ep-child')].find(a=>a.dataset.module===module)||document.querySelector('.ep-child');
    const reserved=link?.dataset.pending==='true';
    el('selection-review').hidden=module!=='hotspot';
    const panels=[...document.querySelectorAll('[data-result-module]')];
    const detail=panels.find(p=>p.dataset.resultModule===module);
    panels.forEach(p=>p.hidden=p!==detail);
    el('ep-study').hidden=reserved||!!detail;el('module-empty').hidden=!reserved;
    if(panels.length){
      const contacts=module==='interface-contact';
      el('reference-complex').hidden=contacts;
      el('ep-files').hidden=!contacts;
      el('ep-sequence').hidden=!contacts;
    }
    el('ep-title').textContent=(reserved||panels.length)?link.dataset.name:'参考复合物与表位分析';
    el('ep-sub').textContent=config.target+' · '+((reserved||panels.length)?link.dataset.en:'Reference Complex & Epitope Analysis');
    if(reserved)el('module-empty').innerHTML='<dl><dt>主要目的</dt><dd>'+h(link.dataset.purpose)+'</dd><dt>预期输出</dt><dd>'+h(link.dataset.output)+'</dd></dl>';
    document.querySelectorAll('.ep-child').forEach(a=>{if(a===link)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
    if(el('ref-focus').offsetWidth)showFocus();
    if(reserved||detail||key==='interface-contact'&&panels.length)requestAnimationFrame(()=>window.scrollTo(0,0));
    else if(key==='interface-contact')requestAnimationFrame(()=>el(key).scrollIntoView());
    else if(key==='reference-complex')window.scrollTo(0,0);
  }
  setup();route();window.addEventListener('hashchange',route);
  el('site-input').max=config.seq.length;
  el('epitope').addEventListener('click',e=>{
    const u=e.target.closest('[data-u]')?.dataset.u;if(u)pick(u);
    const p=e.target.closest('[data-pair]')?.dataset.pair;if(p){pair=p;compare()}
    if(e.target.id==='site-go')locate();
    if(['site-clear','picked-clear','overlay-home'].includes(e.target.id))clearSite();
  });
  el('site-input').addEventListener('input',e=>{
    if(site!==null && e.target.value==='' && !e.target.validity.badInput)clearSite();
  });
  el('epitope').addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.id==='site-input')locate();
    if(['Enter',' '].includes(e.key)&&e.target.tagName.toLowerCase()==='rect'&&e.target.dataset.u){e.preventDefault();pick(e.target.dataset.u)}
  });
  el('epitope').addEventListener('change',e=>{
    const t=e.target,d=t.dataset;
    if(t.name==='focus-reference'){focusIndex=Number(t.value);showFocus()}
    if(d.sugarView!==undefined){const i=Number(d.sugarView);(i<0?joined:options[i]).sugarRoles[d.role]=t.checked;if(i<0)draw3d(views.at(-1),-1);else paintReference(i)}
    if(t.id==='ref-cut'){cut=Number(t.value);update()}
    if(t.id==='seq-window')renderSequence();
    if(t.id==='matrix-mode')compare();
    if(t.id==='pair-choice'){pair=t.value;compare()}
    if(t.id==='overlay-mode'){joined.mode=t.value;describeOverlay();draw3d(views.at(-1),-1,true)}
    if(t.id==='show-overlap'||t.id==='overlay-label'){joined[t.id==='show-overlap'?'overlap':'labels']=t.checked;draw3d(views.at(-1),-1)}
    if(d.variant!==undefined){const i=Number(d.variant);keys[i]=t.value;syncControls(i);metadata(i);update(false);paintAll(true)}
    if(d.mode!==undefined){
      const i=Number(d.mode),opt=options[i];opt.mode=t.value;opt.binder=t.value!=='surface';opt.proteinSurface=t.value==='surface';
      syncControls(i);paintReference(i,true);
    }
    if(d.opt&&t.closest('[data-card]')){const i=Number(t.closest('[data-card]').dataset.card);options[i][d.opt]=t.checked;if(d.opt==='proteinSurface'&&!t.checked&&options[i].mode==='surface')options[i].mode='interface';syncControls(i);paintReference(i)}
    if(d.opt&&t.closest('[data-layer]')){layers[Number(t.closest('[data-layer]').dataset.layer)][d.opt]=t.checked;draw3d(views.at(-1),-1)}
  });
})();
