(() => {
  'use strict';
  const data=window.vhhPreparation;
  if (!data) return;
  const el=id=>document.getElementById(id);
  const target=data.target;
  const frameworks=new Map(data.frameworks.map(f=>[f.id,f]));
  const link=(file,label)=>{
    const a=document.createElement('a');
    a.href='vhh-inputs/'+encodeURIComponent(file); a.download=''; a.textContent=label+' ↓'; return a;
  };
  const pressed=(selector,active)=>document.querySelectorAll(selector).forEach(b=>b.setAttribute('aria-pressed',String(b===active)));
  const seedColor='#b34b22',siteColor='#80519b',frameColor='#427c99',sampleColor='#237c69';
  let currentFrame, sampleMarks=[];
  // A fixed projection of the same coordinates remains available without WebGL.
  function projectTraces(host, parts,marks) {
    const canvas=document.createElement('canvas'); host.replaceChildren(canvas);
    canvas.width=850;canvas.height=480;canvas.setAttribute('aria-label','输入坐标的静态投影');
    const ctx=canvas.getContext('2d'), atoms=[];
    for(const part of parts) {
      const colors=new Map(target.regions.flatMap(r=>r.residues.map(i=>[i,r.color])));
      const sites=new Set(target.sites.map(r=>r.resi));
      for(const line of part.pdb.split('\n')) {
        if (!line.startsWith('ATOM')) continue;
        const resi=Number(line.slice(22,26)),name=line.slice(12,16).trim(),isTarget=part===target;
        const hit=isTarget&&marks.find(a=>a.resi===resi&&a.atom===name);
        if(name!=='CA'&&!hit) continue;
        atoms.push({x:Number(line.slice(30,38)),y:Number(line.slice(38,46)),chain:part.chain,resi,name,
          color:hit?hit.color:isTarget?(sites.has(resi)?siteColor:colors.get(resi)||'#8595a2'):frameColor,hit});
      }
    }
    if (!atoms.length) return;
    const xs=atoms.map(a=>a.x),ys=atoms.map(a=>a.y);
    const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
    const scale=Math.min(760/Math.max(1,x1-x0),380/Math.max(1,y1-y0));
    let prev;
    for(const a of atoms) {
      a.px=425+(a.x-(x0+x1)/2)*scale;a.py=225-(a.y-(y0+y1)/2)*scale;
      if(a.name!=='CA') continue;
      if(prev && prev.chain===a.chain && prev.resi+1===a.resi) {
        ctx.strokeStyle=a.color;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(prev.px,prev.py);ctx.lineTo(a.px,a.py);ctx.stroke();
      } prev=a;
    }
    for(const a of atoms.filter(a=>a.hit)){ctx.fillStyle=a.color;ctx.beginPath();ctx.arc(a.px,a.py,6,0,2*Math.PI);ctx.fill()}
    ctx.fillStyle='#506277';ctx.font='17px sans-serif';ctx.fillText('静态坐标投影',16,454);
  }
  const scenes={};
  function scene(key,parts,extra=[]) {
    const host=el('view-'+key);
    if(!(key in scenes)){
      try{scenes[key]=window.$3Dmol.createViewer(host,{backgroundColor:'#fbfcfe',antialias:true})}catch{scenes[key]=null}
      if(scenes[key])new ResizeObserver(()=>{scenes[key].resize();scenes[key].render()}).observe(host);
    }
    const viewer=scenes[key],marks=[...target.seeds.map(a=>({...a,color:seedColor})),...extra.map(a=>({...a,color:sampleColor}))];
    if(!viewer){projectTraces(host,parts,marks);return}
    viewer.removeAllModels();viewer.removeAllLabels();
    for(const part of parts) {
      const model=viewer.addModel(part.pdb,'pdb');
      if(part!==target){model.setStyle({},{cartoon:{color:frameColor}});continue}
      model.setStyle({},{cartoon:{color:'#8d9ba6'}});
      for(const r of target.regions) model.setStyle({resi:r.residues},{cartoon:{color:r.color}});
      model.setStyle({resi:target.sites.map(r=>r.resi)},{cartoon:{color:siteColor},stick:{color:siteColor,radius:.17}});
      for(const a of marks){
        model.setStyle({resi:a.resi},{stick:{color:a.color,radius:.19}},true);
        model.setStyle({resi:a.resi,atom:a.atom},{sphere:{color:a.color,radius:.67}},true);
        if(key==='target'){
          const atom=model.selectedAtoms({resi:a.resi,atom:a.atom})[0];
          if(atom)viewer.addLabel(a.label,{position:atom,fontSize:11,fontColor:a.color,backgroundColor:'white',backgroundOpacity:.87,showBackground:true,inFront:true});
        }
      }
    }
    viewer.zoomTo(); viewer.setSlab(-220,220);viewer.render();
  }
  function showFrame(id) {
    currentFrame=frameworks.get(id);
    if(!currentFrame)return;
    const f=currentFrame;
    const choice=Array.from(document.querySelectorAll('[data-framework]')).find(b=>b.dataset.framework===id);
    pressed('[data-framework]',choice);
    el('sample-framework').value=id;el('input-framework').value=id;
    el('frame-title').textContent=f.name;
    const tab=document.createElement('table');
    for(const [i,row] of [['区域','输入占位（label）','生成长度'],...f.cdr.map(c=>[c.name,c.at,(c.low===c.high?c.low:c.low+'–'+c.high)+' aa'])].entries()){
      const tr=tab.insertRow();for(const value of row){const c=document.createElement(i?'td':'th');c.textContent=value;tr.append(c)}
    }
    el('frame-cdr').replaceChildren(tab);
    el('frame-seq').replaceChildren(...f.seq.split(/(\[CDR\d+\])/g).map(v=>{
      if(!v.startsWith('['))return document.createTextNode(v);
      const m=document.createElement('mark');m.textContent=v;return m;
    }));
    el('frame-links').replaceChildren(link(f.file,'框架坐标 CIF'),link(f.template,'官方来源模板 CIF.zst'));
    el('input-check').textContent='输入文件已核对 '+f.counts[0]+' 个靶点主链原子、'+f.counts[1]+' 个框架主链原子和 '+f.cdr.length+' 个 CDR 占位。框架折叠条件 C_CATH 为 '+f.cath+'。';
    el('input-link').replaceChildren(link(f.combo,'当前 Annotated CIF'));
    el('sample-rep').replaceChildren(...f.samples.map((r,i)=>new Option('rep'+r.rep,String(i))));
    showSample(false);
    scene('frame',[f]);scene('input',[target,f]);
  }
  function showSample(view){
    const sample=currentFrame.samples[Number(el('sample-rep').value)];
    el('sample-atoms').textContent=sample?sample.atoms.map(a=>a.label+'-'+a.atom).join('、'):'无采样记录';
    el('sample-view').disabled=!sample;
    sampleMarks=view&&sample?sample.atoms:[];
    scene('target',[target],sampleMarks);
    const legend=el('legend-target');
    if(!legend.dataset.base)legend.dataset.base=legend.innerHTML;
    legend.innerHTML=legend.dataset.base;
    if(sampleMarks.length) {
      const text=document.createElement('span'),swatch=document.createElement('i'),clear=document.createElement('button');
      swatch.style.background=sampleColor;text.append(swatch,'本次采样热点');clear.textContent='只看输入';clear.onclick=()=>showSample(false);legend.append(text,clear);
      el('vhh-1').scrollIntoView({block:'start'});
    }
  }
  document.querySelectorAll('[data-framework]').forEach(b=>b.onclick=()=>showFrame(b.dataset.framework));
  for(const id of ['sample-framework','input-framework'])el(id).onchange=e=>showFrame(e.target.value);
  el('sample-rep').onchange=()=>showSample(false);el('sample-view').onclick=()=>showSample(true);
  document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.reset;
    scene(k,k==='frame'?[currentFrame]:k==='input'?[target,currentFrame]:[target],k==='target'?sampleMarks:[]);
  });
  let config;
  function showConfig(button){
    config=data.configs[Number(button.dataset.config)];pressed('[data-config]',button);
    el('config-kind').textContent=config.kind;el('config-desc').textContent=config.description;
    el('config-code').textContent=config.text;el('config-code').scrollTop=0;
    el('config-download').href=link(config.name,'').href;el('copy-feedback').textContent='';
  }
  document.querySelectorAll('[data-config]').forEach(b=>b.onclick=()=>showConfig(b));
  el('config-copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(config.text);el('copy-feedback').textContent='已复制'}
    catch{const sel=window.getSelection(),range=document.createRange();range.selectNodeContents(el('config-code'));sel.removeAllRanges();sel.addRange(range);el('copy-feedback').textContent=document.execCommand('copy')?'已复制':'已选中原文，可手动复制'}
  };
  showConfig(document.querySelector('[data-config]'));showFrame(data.frameworks[0].id);
})();
