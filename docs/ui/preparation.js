'use strict';
(function () {
  const data = window.targetPreparation;
  if (!data) return;
  const system = byId('number-system'), number = byId('site-number');
  const facts = byId('site-values'), status = byId('site-status');
  function lookup() {
    const query = number.value.trim();
    const row = query && data.rows.find(r => String(r[system.value]) === query);
    facts.replaceChildren();
    const detail = byId('site-detail');
    detail.hidden = !row;
    byId('site-result-table').hidden = !row;
    for (const button of document.querySelectorAll('[data-site]'))
      button.setAttribute('aria-pressed',String(Boolean(row && Number(button.dataset.site) === row.u)));
    if (!row) {
      status.textContent = query ? '当前编号体系中没有对应位点。' : '请输入残基编号。';
      detail.textContent = '';
      return;
    }
    status.textContent = 'UniProt '+row.u+'（'+data.accession+'，'+row.aa+'）';
    let state = '原结构有坐标，位于裁剪范围之外。';
    if (!row.label) state = '此位点在原始实验构建体之外。';
    else if (!row.observed) state = '缺失残基。构建体含此位点，实验结构中没有它的原子坐标。';
    else if (row.cropLabel) state = '此位点有实验坐标，已保留在生成片段中。';
    if (row.sourceAA && row.sourceAA !== row.aa)
      state += '实验残基为 '+row.sourceAA+'，标准序列为 '+row.aa+'。';
    if (row.refold && row.refoldAA && row.refoldAA !== row.aa)
      state += '复折叠序列在此处使用 '+row.refoldAA+'。';
    detail.textContent = state;
    function position(chain, id) {
      if (!id) return '—';
      return chain ? chain+':'+id : id;
    }
    const names = data.fileLabels;
    const entries = [
      [names.source+' · auth_seq_id',position(row.authChain,row.auth)],
      [names.source+' · label_seq_id',position(row.labelChain,row.label)],
      [names.crop+' · auth_seq_id',position(row.cropAuthChain,row.cropAuth)],
      [names.crop+' · label_seq_id',position(row.cropChain,row.cropLabel)],
      [names.refold+' · 序号',row.refold || '—']
    ];
    for (const [label,value] of entries) {
      const tr = document.createElement('tr');
      const name = document.createElement('th');
      const cell = document.createElement('td');
      name.scope='row'; name.textContent=label; cell.textContent=value;
      tr.append(name,cell); facts.append(tr);
    }
  }
  function showSite(u) { system.value='u';number.value=String(u);lookup(); }
  for (const button of document.querySelectorAll('[data-site]'))
    button.addEventListener('click',()=>showSite(button.dataset.site));
  number.addEventListener('input',lookup);system.addEventListener('change',lookup);lookup();
  observeCoverageTracks(byId('prep-chart'));
  byId('prep-chart').querySelectorAll('.seq-data-row .seq-track').forEach(drawCoverageEndpoints);

  const slider=byId('context-strength'),canvas=byId('prep-canvas'),reset=byId('prep-reset');
  const poster=byId('context-poster');
  let viewer,context,crop,home,scheduled=0;
  function paint() {
    const fraction=Number(slider.value)/100;
    byId('context-value').textContent=slider.value+'%';
    if (poster) poster.style.opacity=String(fraction);
    if (!viewer) return;
    if (!fraction) context.hide();
    else {
      context.show();
      const opacity=.83*fraction;
      context.setStyle({hetflag:false},{cartoon:{color:'#abb6c4',opacity,thickness:.26}});
      context.setStyle({hetflag:true},{stick:{color:'#b3bdc8',opacity,radius:.14}});
    }
    viewer.render();
  }
  slider.addEventListener('input',()=>{
    cancelAnimationFrame(scheduled);scheduled=requestAnimationFrame(paint);
  });
  try {
    const probe=document.createElement('canvas');
    const gl=probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) throw Error('WebGL unavailable');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    viewer=window.$3Dmol.createViewer(canvas,{backgroundColor:'#ffffff',antialias:true});
    viewer.setProjection('orthographic');
    context=viewer.addModel(data.source,'cif',{doAssembly:false});
    crop=viewer.addModel(data.crop,'cif',{doAssembly:false});
    const retained=data.rows.filter(r=>r.cropLabel);
    const sourcePositions=retained.map(r=>Number(r.auth));
    const selected={chain:data.chain,resi:sourcePositions,hetflag:false};
    if (crop.selectedAtoms({atom:'CA'}).length!==retained.length ||
        context.selectedAtoms({...selected,atom:'CA'}).length!==retained.length)
      throw Error('Coordinate mapping mismatch');
    context.removeAtoms(context.selectedAtoms(selected));
    crop.setStyle({},{cartoon:{color:'#4a759a',thickness:.34}});
    for (const region of data.regions) {
      const [lo,hi]=region.range;
      const positions=retained.filter(r=>r.u>=lo && r.u<=hi).map(r=>Number(r.cropAuth));
      if (positions.length) crop.setStyle({resi:positions},{cartoon:{color:region.color,thickness:.34}});
    }
    crop.setClickable({},true,atom=>{
      const row=retained.find(r=>r.cropAuth===String(atom.resi));
      if(row) showSite(row.u);
    });
    const orient=viewer.getView();
    orient.splice(4,4,...data.quaternion);viewer.setView(orient);viewer.zoomTo({});viewer.zoom(canvas.clientWidth>480 ? 1.55 : 1.25);
    home=viewer.getView().slice();
    byId('prep-mode').textContent='拖动旋转 · 滚轮缩放';
    reset.addEventListener('click',()=>{viewer.setView(home);viewer.render();});
    if (window.ResizeObserver) new ResizeObserver(()=>{viewer.resize();viewer.render();}).observe(canvas);
    for (const image of byId('prep-scene').querySelectorAll('img')) image.hidden=true;
    canvas.dataset.ready='true';
  } catch (error) {
    console.warn('Structure preview:',error.message);
    viewer=null;canvas.hidden=true;reset.hidden=true;
    byId('prep-mode').textContent=poster?'固定视角 · 拖动滑块对照':'三维预览不可用，可下载 CIF 查看';
  }
  paint();
})();
