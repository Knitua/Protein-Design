'use strict';
(() => {
  const data=window.fullTargetResults, bundle=window.referenceInterfaces;
  if(!data||!bundle)return;
  const base=bundle.refs[data.primary], seq=bundle.config.seq, areas=data.atoms, values=data.values;
  const palette={neutral:'#b9c4d0',missing:'#9aa8b6',reachable:'#007d83',blocked:'#b8c0cb',sugar:'#267457',seed:'#f1af34',picked:'#b13c82'};
  const patchColors=['#3b78b4','#8555a0','#cf744a','#41856e'];
  const groups=Object.entries(data.decisions), app=document.querySelector('#epitope');
  const stage=document.createElement('div');stage.className='ft-stage';
  const scenes={...data.scenes,[data.primary]:base};
  const scales={
    relative_sasa:['相对 SASA（rSASA）',1,'','#edf1f5','#204981'],
    residue_sasa_A2:['残基 SASA',null,'Å²','#edf1f5','#204981'],
    backbone_sasa_A2:['主链 SASA',null,'Å²','#edf1f5','#204981'],
    sidechain_sasa_A2:['侧链 SASA',null,'Å²','#edf1f5','#204981'],
    atomic:['原子 SASA',Math.max(...Object.values(areas).flatMap(a=>Object.values(a))),'Å²','#edf1f5','#204981'],
    shield_fraction:['糖链遮蔽率',1,'','#e8edf1','#a63744'],
    glycan_distance_A:['最近受体糖距离',null,'Å','#ab3848','#e5eaf0']
  };
  for(const [k,arr] of Object.entries(scales))if(arr[1]===null)arr[1]=Math.max(1,...Object.values(values).map(r=>r[k]??0));
  const states=new Map(), displayAtoms=new Map();
  let panel=null,s=null,mode='',scene=null,lookup=null,v=null,m=null,oldScene=null,attempted=false,frame2d=[];
  const $=sel=>panel.querySelector(sel);
  const fmt=(v,n=2)=>v==null?'无数据':Number(v).toFixed(n);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const name=k=>data.states[k]?.name||k;
  let sasaSurface=null;
  let reportedSite;
  function menu(key,label,opts,current){
    const choices=opts.map(([val,txt])=>'<option value="'+esc(val)+'" '+(String(val)===String(current)?'selected':'')+'>'+esc(txt)+'</option>').join('');
    return '<label>'+esc(label)+'<select data-field="'+key+'">'+choices+'</select></label>';
  }
  function swatch(label,col){return '<span><i style="background:'+col+'"></i>'+esc(label)+'</span>'}
  function controls(){
    let html='';
    if(mode==='sasa'){
      html=menu('metric','着色指标',Object.entries(scales).slice(0,5).map(([k,a])=>[k,a[0]]),s.metric);
      if(!attempted||v)html+=menu('representation','结构表示',[['surface','分子表面（SES）'],['cartoon','带状骨架（Cartoon）'],['spheres','空间填充（Space-filling）']],s.representation);
    }
    if(mode==='glycosylation'){
      html=menu('metric','受体表面着色',['shield_fraction','glycan_distance_A'].map(k=>[k,scales[k][0]]),s.metric);
      html+=menu('buffer','糖链图层',[['off','隐藏'],['sticks','实验糖链'],...data.buffers.map(b=>[b,'排斥区域 · '+b+' Å 缓冲'])],s.buffer);
    }
    if(mode==='spatial-accessibility'){
      html=menu('state','实验环境',[data.primary,...Object.keys(scenes).filter(k=>k!==data.primary)].map(k=>[k,name(k)+' · '+(data.states[k]?.description||k)]),s.state);
    }
    if(mode==='hotspot')html=menu('patch','显示表位',[['all','全部候选表位'],...groups.map(([k,g])=>[k,k+' 面 · '+g.name])],s.patch);
    $('.ft-controls').innerHTML=html;
    if(mode==='hotspot'){
      $('.ft-candidates').innerHTML=groups.filter(([k])=>s.patch==='all'||s.patch===k).map(([k,g])=>'<h4>'+esc(k)+' 面 · 本轮候选</h4><p class="ft-caption">'+esc(g.name)+'</p><div class="ft-chips">'+g.candidate_hotspots.map(u=>'<button type="button" class="ft-chip" data-residue="'+u+'">'+esc(seq[u-1]+u)+'</button>').join('')+'</div>').join('');
    }
  }
  function legend(){
    let html='';
    if(mode==='sasa'||mode==='glycosylation'){
      const [label,max,unit,low,high]=scales[s.metric],isFrac=s.metric==='shield_fraction';
      html='<span>'+label+'</span><span>0 <i class="ft-ramp" style="background:linear-gradient(90deg,'+low+','+high+')"></i> '+(isFrac?'100%':s.metric==='relative_sasa'?'≥1':fmt(max,1)+' '+unit)+'</span>';
      if(mode==='glycosylation'){html+=swatch('不可评估',palette.missing);if(s.buffer!=='off')html+=swatch(s.buffer==='sticks'?'受体糖':'糖链排斥区域',palette.sugar)}
    }else if(mode==='spatial-accessibility'){
      html=swatch('可接近',palette.reachable)+swatch('未达到判据',palette.blocked)+swatch('已解析糖',palette.sugar);
      for(const g of data.states[s.state]?.partnerGroups||[])html+=swatch(g.name,g.color);
    }else{
      groups.forEach(([k],i)=>{if(s.patch==='all'||s.patch===k)html+=swatch(k+' 面',patchColors[i%patchColors.length])});
      html+=swatch('本轮候选热点',palette.seed);
    }
    if(mode==='sasa'){
      if(s.cutoff!=null)html+=swatch('低于 rSASA 阈值或无比值','#e4e8ed');
      if(v && s.representation==='cartoon'&&s.metric==='atomic')html+='<span>骨架按 Cα 的原子 SASA 着色</span>';
    }
    if(s.u)html+=swatch('当前定位',palette.picked);
    $('.ft-legend').innerHTML=html;
  }
  function interpolate(low,high,f){
    const a=parseInt(low.slice(1),16),b=parseInt(high.slice(1),16);let n=0;f=Math.max(0,Math.min(1,f));
    for(const bit of [16,8,0])n|=Math.round(((a>>bit)&255)*(1-f)+((b>>bit)&255)*f)<<bit;
    return '#'+n.toString(16).padStart(6,'0');
  }
  function targetColor(u,atom){
    if(u===s.u)return palette.picked;
    if(mode==='spatial-accessibility'){
      const reach=data.spatial[s.state]?.[u];
      return reach===undefined?palette.missing:reach?palette.reachable:palette.blocked;
    }
    if(mode==='hotspot'){
      let col=palette.neutral;
      for(const [i,[k,g]] of groups.entries()){
        if(s.patch!=='all'&&s.patch!==k)continue;
        if(g.candidate_hotspots.includes(u))return palette.seed;
        if(g.footprint.includes(u))col=patchColors[i%patchColors.length];
      }
      return col;
    }
    if(mode==='sasa' && s.cutoff!=null && (values[u]?.relative_sasa??-1)<s.cutoff)return '#e4e8ed';
    const val=s.metric==='atomic'?areas[u]?.[atom]:values[u]?.[s.metric];
    if(val==null)return palette.missing;
    const [,max,,lo,hi]=scales[s.metric];return interpolate(lo,hi,val/max);
  }
  function info(){
    $('.ft-search input').value=s.u||'';$('.ft-search input').max=seq.length;
    $('.ft-search [data-action=clear]').disabled=!s.u;
    panel.querySelectorAll('[data-residue]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.residue===s.u)));
    let text='';
    if(s.u){
      const u=s.u,r=values[u],measure=k=>r?.[k];
      const observed=mode==='spatial-accessibility'?u in data.spatial[s.state]:!!r;
      text=seq[u-1]+u+' · ';
      if(!observed)text+='这一实验结构缺少该位点的可用坐标';
      else if(mode==='sasa'){
        if(s.metric==='atomic'){
          const entries=Object.entries(areas[u]||{});text+=entries.map(([a,val])=>a+' '+fmt(val,1)).join('，')+' Å²';
        }else{text+=scales[s.metric][0]+' '+fmt(measure(s.metric))+' '+scales[s.metric][2]}
      }else if(mode==='glycosylation'){
        text+=(data.anchors.includes(u)?'有受体糖连接记录 · ':'')+'最近受体糖 '+fmt(measure('glycan_distance_A'))+' Å · 遮蔽率 '+(measure('shield_fraction')==null?'不可评估':fmt(100*measure('shield_fraction'),1)+'%');
      }else if(mode==='spatial-accessibility'){text+=name(s.state)+' '+(data.spatial[s.state][u]?'可接近':'未达到探针接近判据')}
      else{
        const roles=groups.flatMap(([k,g])=>g.footprint.includes(u)?[k+' 面'+(g.candidate_hotspots.includes(u)?'本轮候选热点':'接触残基')]:[]);
        if(data.history.some(entry=>entry.sites.includes(u)))roles.push('既有批次位点');
        text+=roles.join(' · ')||'未列入当前参考表位';
      }
    }
    if(mode==='sasa' && s.u && !values[s.u]){
      const row=data.sasa.rows[s.u-1];
      text=seq[s.u-1]+s.u+' · '+(row.status==='outside_construct'?'构建体外':'构建体内无坐标')+' · SASA 无数据';
    }
    $('.ft-readout').textContent=text;
    if(mode==='sasa' && reportedSite!==s.u){
      reportedSite=s.u;
      document.getElementById('sasa-explorer').dispatchEvent(new CustomEvent('sasa-selection',{detail:s.u}));
    }
  }
  function sugars(){return scene.glycanChains||Object.keys(scene.sugars||{}).filter(k=>scene.sugars[k].role==='target')}
  function viewState(){return mode==='spatial-accessibility'?s.state:data.primary}
  function atomsOf(key){
    if(!displayAtoms.has(key)){
      const lines=scenes[key].pdb.split('\n').filter(l=>/^ATOM  |^HETATM/.test(l));
      displayAtoms.set(key,lines.map(l=>({chain:l[21],resi:Number(l.slice(22,26)),atom:l.slice(12,16).trim(),x:Number(l.slice(30,38)),y:Number(l.slice(38,46)),z:Number(l.slice(46,54)),element:l.slice(76,78).trim()})));
    }
    return displayAtoms.get(key);
  }
  function project(){
    let c=stage.querySelector('canvas');if(!c){c=document.createElement('canvas');stage.append(c);const note=document.createElement('span');note.className='ft-fallback-note';note.textContent='实验坐标投影';stage.append(note)}
    const width=stage.clientWidth||540,height=stage.clientHeight||330,dpr=window.devicePixelRatio||1;
    c.width=width*dpr;c.height=height*dpr;const ctx=c.getContext('2d');ctx.scale(dpr,dpr);ctx.fillStyle='#f8fafd';ctx.fillRect(0,0,width,height);
    const pts=[],gly=new Set(sugars()),partners=data.states[viewState()]?.partnerGroups||[];
    for(const a of atomsOf(viewState())){
      const u=lookup.get(a.resi),isTarget=a.chain===scene.target;let col,rad=1.7;
      if(isTarget)col=targetColor(u,a.atom);
      else if(gly.has(a.chain)&&(mode==='spatial-accessibility'||(mode==='glycosylation'&&s.buffer!=='off'))){
        col=palette.sugar;rad=mode==='glycosylation'&&s.buffer!=='sticks'?({O:1.52,N:1.55,C:1.7}[a.element]||1.7)+Number(s.buffer):1.6;
      }else if(mode==='spatial-accessibility'&&a.atom==='CA'){col=partners.find(g=>g.chains.includes(a.chain))?.color;rad=2.2}
      if(col)pts.push({x:a.x,y:a.y,z:a.z,col,rad,u:isTarget?u:null});
    }
    const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
    const scale=Math.min((width-25)/(xmax-xmin+9),(height-18)/(ymax-ymin+9));frame2d=pts.sort((a,b)=>a.z-b.z);
    for(const p of frame2d){p.px=width/2+(p.x-(xmin+xmax)/2)*scale;p.py=height/2-(p.y-(ymin+ymax)/2)*scale;p.r=p.rad*scale;ctx.beginPath();ctx.fillStyle=p.col;ctx.arc(p.px,p.py,p.r,0,Math.PI*2);ctx.fill()}
  }
  function drawSasaSurface(sel,colorfunc){
    const style={colorfunc};
    if(sasaSurface!==null){v.setSurfaceMaterialStyle(sasaSurface,style);return}
    // This offline page creates the mesh once per surface view and recolors it on selection.
    const lib=window.$3Dmol,previous=lib.syncSurface;
    lib.setSyncSurface(true);
    try{sasaSurface=v.addSurface(lib.SurfaceType.SES,style,sel,sel).surfid}
    finally{lib.setSyncSurface(previous)}
  }
  function draw(frame=false){
    const key=viewState();scene=scenes[key];lookup=new Map(Object.entries(scene.rows).map(([u,r])=>[r.l,Number(u)]));
    info();legend();
    if(!attempted){
      attempted=true;
      try{v=window.$3Dmol.createViewer(stage,{backgroundColor:'#f8fafd',antialias:true});v.setProjection('orthographic');v.enableFog(false)}
      catch{v=null;stage.replaceChildren();if(mode==='sasa')controls()}
    }
    if(!v){project();return}
    if(sasaSurface!==null && (mode!=='sasa'||s.representation!=='surface'||oldScene!==key)){
      v.removeSurface(sasaSurface);sasaSurface=null;
    }
    if(oldScene!==key){
      v.removeAllModels();m=v.addModel(scene.pdb,'pdb');oldScene=key;frame=true;
      m.setClickable({chain:scene.target},true,a=>{const pos=lookup.get(a.resi);if(pos)choose(pos)});
    }
    v.removeAllShapes();v.removeAllLabels();m.setStyle({},{});
    const sel={chain:scene.target};
    const colorfunc=a=>parseInt(targetColor(lookup.get(a.resi),a.atom).slice(1),16);
    if(mode==='sasa'&&s.representation==='cartoon'){
      m.setStyle(sel,{cartoon:{colorfunc:a=>parseInt(targetColor(lookup.get(a.resi),'CA').slice(1),16)}});
    }else if(mode==='sasa'&&s.representation==='surface'){
      m.setStyle(sel,{clicksphere:{scale:1}});
      drawSasaSurface(sel,colorfunc);
    }else{
      m.setStyle(sel,{sphere:{scale:1,colorfunc}});
    }
    if(mode==='spatial-accessibility'){
      m.setStyle({chain:sugars()},{stick:{color:palette.sugar,radius:.29}});
      for(const g of data.states[key]?.partnerGroups||[])m.setStyle({chain:g.chains},{cartoon:{color:g.color}});
    }
    if(mode==='glycosylation'&&s.buffer!=='off'){
      if(s.buffer==='sticks')m.setStyle({chain:sugars()},{stick:{color:palette.sugar,radius:.4}});
      else for(const a of data.spheres)v.addSphere({center:a,radius:a.radius+Number(s.buffer),color:palette.sugar,opacity:.45});
    }
    const row=scene.rows[s.u],atom=row&&m.selectedAtoms({chain:scene.target,resi:row.l,atom:'CA'})[0];
    if(atom)v.addLabel(seq[s.u-1]+s.u,{position:atom,inFront:true,fontSize:13,backgroundColor:'#fff',fontColor:palette.picked});
    v.resize();
    if(frame){
      if(atom){v.zoomTo({chain:scene.target,resi:row.l});v.zoom(.36)}
      else{
        v.setView(v.getView().slice(0,4).concat([0,0,0,1]));
        v.zoomTo(mode==='spatial-accessibility'?{}:sel);
        if(mode!=='hotspot')v.zoom(1.2);
        if(mode==='hotspot'){
          const sites=groups.filter(([k])=>s.patch==='all'||k===s.patch).flatMap(([,g])=>g.footprint).filter(u=>scene.rows[u]);
          if(sites.length){
            const patch={chain:scene.target,resi:sites.map(u=>scene.rows[u].l)};
            const center=arr=>arr.reduce((p,a)=>p.map((n,i)=>n+[a.x,a.y,a.z][i]/arr.length),[0,0,0]);
            const all=m.selectedAtoms({...sel,atom:'CA'}),target=m.selectedAtoms({...patch,atom:'CA'});
            if(all.length&&target.length){
              const origin=center(all),dir=center(target).map((n,i)=>n-origin[i]),len=Math.hypot(...dir);
              if(len){const [x,y,z]=dir.map(n=>n/len),q=[y,-x,0,1+z],mag=Math.hypot(...q);if(mag)v.setView(v.getView().slice(0,4).concat(q.map(n=>n/mag)))}
            }
            v.zoomTo(patch);v.zoom(.78);
          }
        }
      }
      v.setSlab(-220,220);
    }
    v.render();
  }
  function choose(u){
    if(!Number.isInteger(u)||u<1||u>seq.length)return;
    s.u=u;draw(true);
  }
  function activate(){
    const next=location.hash.slice(1),section=Array.from(document.querySelectorAll('[data-result-module]')).find(el=>el.dataset.resultModule===next);
    if(!section){panel=null;return}
    panel=section.querySelector('.ft-work');if(!panel)return;mode=next;
    if(!states.has(mode))states.set(mode,{u:null,state:data.primary,patch:'all',metric:mode==='glycosylation'?'shield_fraction':'relative_sasa',buffer:'sticks',representation:'surface'});
    s=states.get(mode);$('.ft-canvas').append(stage);controls();draw(true);
  }
  app.addEventListener('click',e=>{
    if(!panel||!panel.contains(e.target))return;
    const chip=e.target.closest('[data-residue]'),act=e.target.closest('[data-action]')?.dataset.action;
    if(act==='formulas'){
      const method=panel.closest('[data-result-module]').querySelector('.sa-method');
      method.focus({preventScroll:true});method.scrollIntoView({block:'start'});return;
    }
    if(chip)choose(Number(chip.dataset.residue));
    else if(act==='pick'){const input=$('.ft-search input');if(input.reportValidity())choose(input.valueAsNumber)}
    else if(act==='clear'||act==='reset'){s.u=null;draw(true)}
    else if(!v&&e.target.tagName==='CANVAS'){
      const rect=e.target.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
      for(let i=frame2d.length-1;i>=0;i--){const p=frame2d[i];if(Math.hypot(x-p.px,y-p.py)<=p.r){if(p.u)choose(p.u);break}}
    }
  });
  app.addEventListener('sasa-cutoff',e=>{
    if(mode==='sasa'&&panel&&s.cutoff!==e.detail){s.cutoff=e.detail;draw()}
  });
  app.addEventListener('sasa-locate',e=>{if(mode==='sasa'&&panel)choose(e.detail)});
  app.addEventListener('keydown',e=>{if(e.key==='Enter'&&panel?.contains(e.target)&&e.target.matches('.ft-search input')&&e.target.reportValidity())choose(e.target.valueAsNumber)});
  app.addEventListener('input',e=>{if(panel?.contains(e.target)&&e.target.matches('.ft-search input')&&s.u&&!e.target.value&&!e.target.validity.badInput){s.u=null;draw(true)}});
  app.addEventListener('change',e=>{
    const k=e.target.dataset.field;if(!k||!panel?.contains(e.target))return;
    s[k]=e.target.value;if(k==='patch')s.u=null;controls();draw(k==='state'||k==='patch');
  });
  const observer=new ResizeObserver(()=>{if(!panel||!stage.clientWidth)return;if(v){v.resize();v.render()}else if(attempted)project()});observer.observe(stage);
  window.addEventListener('hashchange',activate);activate();
})();
