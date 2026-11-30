'use strict';
const byId = id => document.getElementById(id);
function enableSidebar() {
  const root = document.documentElement;
  const sidebar = byId('sidebar');
  const toggle = byId('toggle-sidebar');
  const content = document.querySelector('.workspace-main');
  const narrow = window.matchMedia('(max-width: 760px)');
  const storageKey = 'protein-workspace-view.sidebar:' + location.pathname;
  let desktopOpen = true;
  let mobileOpen = false;
  try { desktopOpen = localStorage.getItem(storageKey) !== 'closed'; } catch { /* Storage is optional on local files. */ }

  function sync() {
    const open = narrow.matches ? mobileOpen : desktopOpen;
    const label = open ? '收起侧栏' : '展开侧栏';
    root.dataset.sidebar = desktopOpen ? 'open' : 'closed';
    root.dataset.drawer = mobileOpen && narrow.matches ? 'open' : 'closed';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    content.inert = narrow.matches && open;
    if (content.inert) {
      sidebar.setAttribute('role','dialog');
      sidebar.setAttribute('aria-modal','true');
    } else {
      sidebar.removeAttribute('role');
      sidebar.removeAttribute('aria-modal');
    }
  }

  function closeDrawer() {
    mobileOpen = false;
    sync();
    toggle.focus({preventScroll:true});
  }

  toggle.addEventListener('click', () => {
    if (narrow.matches) {
      mobileOpen = !mobileOpen;
    } else {
      desktopOpen = !desktopOpen;
      try { localStorage.setItem(storageKey, desktopOpen ? 'open' : 'closed'); } catch { /* Session state still works. */ }
    }
    sync();
    if (mobileOpen) byId('close-sidebar').focus();
  });
  byId('close-sidebar').addEventListener('click', closeDrawer);
  byId('drawer-backdrop').addEventListener('click', closeDrawer);
  sidebar.addEventListener('click', event => {
    if (mobileOpen && event.target.closest('a')) closeDrawer();
  });
  sidebar.addEventListener('keydown', event => {
    if (!mobileOpen) return;
    if (event.key === 'Escape') closeDrawer();
    if (event.key !== 'Tab') return;
    const links = sidebar.querySelectorAll('button, a[href]');
    const first = links[0], last = links[links.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault(); first.focus();
    }
  });
  narrow.addEventListener('change', () => { mobileOpen = false; sync(); });
  sync();

  const nav = Array.from(sidebar.querySelectorAll('nav a[href^="#"]:not(.workspace-name)'));
  if (nav.length < 2) return;
  const sections = nav.map(link => byId(link.hash.slice(1)));
  function markSection() {
    const top = byId('toggle-sidebar').closest('header').getBoundingClientRect().bottom + 25;
    let active = 0;
    for (let i = 1; i < sections.length; i++) {
      if (sections[i].getBoundingClientRect().top > top) break;
      active = i;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
        && window.scrollY > 0) {
      const chosen = nav.findIndex(link => link.hash === location.hash);
      active = chosen > 0 && sections[chosen].getBoundingClientRect().top >= top - 30 ? chosen : nav.length - 1;
    }
    nav.forEach((link,i) => {
      if (i === active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
  }
  let queued = false;
  function onScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; markSection(); });
  }
  window.addEventListener('scroll', onScroll, {passive:true});
  window.addEventListener('hashchange', onScroll);
  window.addEventListener('resize', onScroll);
  markSection();
}
enableSidebar();
function drawCoverageEndpoints(track) {
  const width = track.getBoundingClientRect().width;
  if (!width) return;
  const row = track.closest('.seq-data-row');
  const lo = Number(row.dataset.lo), hi = Number(row.dataset.hi);
  const unit = width / (hi - lo + 1);
  const upper = [], lower = [];
  for (const bar of track.querySelectorAll(':scope > [data-start][data-end]')) {
    const start = Number(bar.dataset.start), end = Number(bar.dataset.end);
    const left = (start - lo) * unit, right = (end - lo + 1) * unit;
    const kind = bar.className, labels = kind === 'gap' || bar.dataset.labelSide === 'below' ? lower : upper;
    const close = (String(start).length + String(end).length) * 3.5 + 10;
    bar.toggleAttribute('data-clipped-left', start < lo);
    bar.toggleAttribute('data-clipped-right', end > hi);
    if (start === end) {
      labels.push({text:String(start), anchors:[(left+right)/2], kind});
    } else if (start >= lo && end <= hi && right - left < close) {
      labels.push({text:start+'–'+end, anchors:[left,right], kind});
    } else {
      if (start >= lo) labels.push({text:String(start), anchors:[left], kind});
      else if (row.hasAttribute('data-show-continuations')) labels.push({text:'←'+start, anchors:[0], kind});
      if (end <= hi) labels.push({text:String(end), anchors:[right], kind});
      else if (row.hasAttribute('data-show-continuations')) labels.push({text:end+'→', anchors:[width], kind});
    }
  }

  function paint(svg, labels, above) {
    const ns = 'http://www.w3.org/2000/svg';
    const leaders = document.createElementNS(ns,'g');
    svg.replaceChildren(leaders);
    const laneEnds = [];
    labels.sort((a,b) => a.anchors[0]-b.anchors[0]);
    for (const label of labels) {
      const text = document.createElementNS(ns,'text');
      text.textContent = label.text;
      text.setAttribute('class', 'endpoint-'+label.kind);
      svg.append(text);
      const boxWidth = text.getComputedTextLength() + 4;
      const anchorCenter = (label.anchors[0] + label.anchors[label.anchors.length-1])/2;
      const idealLeft = Math.max(0, Math.min(width-boxWidth, anchorCenter-boxWidth/2));
      let lane = 0, left = idealLeft;
      while (lane < laneEnds.length) {
        left = Math.max(idealLeft, laneEnds[lane]+5);
        if (left + boxWidth <= width && left - idealLeft <= 12) break;
        lane++;
      }
      if (lane === laneEnds.length) left = idealLeft;
      laneEnds[lane] = left + boxWidth;
      Object.assign(label,{node:text, x:left+boxWidth/2, lane});
    }
    const height = labels.length ? laneEnds.length*15+5 : 0;
    svg.style.height = height+'px';
    for (const {node,x,lane,anchors,kind} of labels) {
      const distance = 7 + lane*15;
      const elbowY = above ? height-distance : distance;
      node.setAttribute('x', x);
      node.setAttribute('y', above ? elbowY-2 : elbowY+10);
      const path = document.createElementNS(ns,'path');
      path.setAttribute('class','endpoint-'+kind);
      path.setAttribute('d',anchors.map(anchor =>
        'M '+anchor+' '+(above?height:0)+' L '+anchor+' '+(above?height-2:2)+' L '+x+' '+elbowY
      ).join(' '));
      leaders.append(path);
    }
  }
  paint(row.querySelector('.above'), upper, true);
  paint(row.querySelector('.below'), lower, false);
}

function observeCoverageTracks(container) {
  const tracks = container.querySelectorAll('.seq-data-row .seq-track');
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(entries => entries.forEach(({target}) => drawCoverageEndpoints(target)));
    tracks.forEach(track => observer.observe(track));
  } else {
    window.addEventListener('resize', () => tracks.forEach(drawCoverageEndpoints));
  }
}

function enableCoverage(selectModel) {
  const widget = byId('seq-coverage');
  if (!widget) return () => {};
  const rows = document.querySelectorAll('[data-coverage-row]');
  const choice = byId('seq-choice');
  const panels = Array.from(widget.querySelectorAll('[data-coverage-panel]'));
  let activeIndex = -1;
  let scale = 'full';
  observeCoverageTracks(widget);

  function showChain(panel, name) {
    panel.querySelectorAll('[data-chain-panel]').forEach(el => {
      el.hidden = el.dataset.chainPanel !== name;
      el.querySelectorAll('[data-scale]').forEach(chart => {chart.hidden = chart.dataset.scale !== scale;});
    });
    panel.querySelectorAll('[data-pick-chain]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pickChain === name)));
    panel.querySelectorAll('[data-chain-panel]:not([hidden]) [data-scale]:not([hidden]) .seq-data-row .seq-track')
      .forEach(drawCoverageEndpoints);
  }
  rows.forEach(row => row.addEventListener('click', () => {
    const index = Number(row.dataset.coverageRow);
    if (index !== activeIndex) selectModel(index);
  }));
  choice.addEventListener('change', () => selectModel(Number(choice.value)));
  widget.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const panel = panels[activeIndex];
    if (button.dataset.pickChain) showChain(panel, button.dataset.pickChain);
    if (button.dataset.pickScale) {
      scale = button.dataset.pickScale;
      widget.querySelectorAll('[data-pick-scale]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pickScale === scale)));
      showChain(panel,panel.querySelector('[data-chain-panel]:not([hidden])').dataset.chainPanel);
    }
  });
  return index => {
    if (index === activeIndex) return;
    activeIndex = index;
    choice.value = String(index);
    panels.forEach((panel,i) => {panel.hidden = i !== index;});
    rows.forEach((row,i) => {
      row.classList.toggle('selected', i === index);
      row.querySelector('button').setAttribute('aria-pressed', String(i === index));
    });
    const panel = panels[index];
    showChain(panel,panel.querySelector('[data-chain-panel]').dataset.chainPanel);
  };
}
function enableModels(data) {
  if (!data.models.length) return;
  const canvas = byId('mol'), slider = byId('ref-opacity');
  let viewer, model, ghost, envelope, current, home;
  let focused = false, localFrame = false, pendingFrame = 0;
  try {
    const probe = document.createElement('canvas');
    const context = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!context) throw new Error('WebGL context unavailable');
    context.getExtension('WEBGL_lose_context')?.loseContext();
    viewer = window.$3Dmol.createViewer(canvas, {backgroundColor:'#ffffff', antialias:true});
    viewer.setProjection('orthographic');
  } catch {
    viewer = null;
    canvas.hidden = true;
  }

  function transformedBackbone(align) {
    const result = [];
    for (const line of data.coords[align.reference].split('\n')) {
      if (!line.startsWith('ATOM  ')) { result.push(line); continue; }
      if (!['N','CA','C','O'].includes(line.slice(12,16).trim())) continue;
      const pos = [30,38,46].map(i => Number(line.slice(i,i+8)));
      const xyz = align.matrix.map(row => (row[0]*pos[0]+row[1]*pos[1]+row[2]*pos[2]+row[3]).toFixed(3).padStart(8));
      result.push(line.slice(0,30)+xyz.join('')+line.slice(54));
    }
    return result.join('\n');
  }

  function addEnvelope(align) {
    const mesh = data.surfaces[align.reference];
    if (!mesh) return null;
    function mapVectors(flat, translate) {
      const out = [];
      for (let i=0; i<flat.length; i+=3) {
        const xyz = align.matrix.map(r => r[0]*flat[i]+r[1]*flat[i+1]+r[2]*flat[i+2]+(translate?r[3]:0));
        out.push(new window.$3Dmol.Vector3(...xyz));
      }
      return out;
    }
    return viewer.addCustom({
      vertexArr:mapVectors(mesh.vertices,true), normalArr:mapVectors(mesh.normals,false),
      faceArr:mesh.faces, color:'#9A9FAB', opacity:.1
    });
  }

  function styleOverlay() {
    const fraction = Number(slider.value)/100;
    byId('ref-value').textContent = slider.value+'%';
    if (viewer && ghost) {
      if (fraction === 0) ghost.hide();
      else {
        ghost.show();
        ghost.setStyle({}, {cartoon:{color:'#969DA9',opacity:fraction,thickness:.28}});
      }
      if (envelope) envelope.updateStyle({hidden:fraction===0,opacity:.24*fraction});
      viewer.render();
    } else if (!viewer && current.overlayPoster) {
      byId('aligned-poster').style.opacity = String(fraction);
    }
  }

  function reset() {
    if (!viewer) return;
    viewer.setView(home);
    const target = localFrame || !ghost ? {model:model.getID()} : {};
    if (focused) Object.assign(target,{model:model.getID(),chain:current.focus});
    viewer.zoomTo(target);
    viewer.zoom((ghost && !localFrame && !focused) ? 1.22 : (current.zoom || 1.15));
    viewer.render();
    byId('frame').textContent = localFrame ? '全长取景' : '放大局部';
    byId('pick').textContent = '';
  }

  function selection(layer) {
    const sel = {chain:layer.chains.filter(c => !focused || current.focus.includes(c))};
    if (layer.range) sel.resi = Array.from({length:layer.range[1]-layer.range[0]+1}, (_,i)=>layer.range[0]+i);
    return sel;
  }

  function applyLayers() {
    const active = current.layers.filter(l => !focused || l.chains.some(c=>current.focus.includes(c)));
    const legend = byId('legend');
    legend.replaceChildren();
    const seen = new Set();
    if (viewer) model.setStyle({},{});
    for (const layer of active) {
      const sel = selection(layer);
      if (viewer) {
        const style = {cartoon:{color:layer.color,thickness:.32}};
        if (layer.motif) style.stick = {color:layer.color,radius:.22};
        model.setStyle(sel,style);
      }
      if (seen.has(layer.label)) continue;
      seen.add(layer.label);
      const clickable = Boolean(viewer && layer.motif);
      const entry = document.createElement(clickable?'button':'span');
      const chip = document.createElement('i');
      chip.style.backgroundColor = layer.color;
      entry.append(chip,document.createTextNode(layer.label));
      if (layer.canonicalRange) {
        const range = layer.canonicalRange.join('–');
        entry.title = 'UniProt '+range;
        const small = document.createElement('small'); small.textContent=range;
        entry.append(small);
      }
      if (clickable) {
        entry.type='button';
        entry.title+=' · 放大';
        entry.addEventListener('click',()=>{
          const zoomSel = {...sel, chain:[sel.chain[0]], model:model.getID()};
          viewer.zoomTo(zoomSel); viewer.zoom(.68); viewer.render();
          byId('pick').textContent=layer.label+' · '+sel.chain[0]+' 链 · UniProt '+layer.canonicalRange.join('–');
        });
      }
      legend.append(entry);
    }
    if (!viewer) return;
    model.setClickable({},false);
    model.setClickable(focused?{chain:current.focus}:{},true, atom=>{
      const mapping = current.mapping?.[atom.chain]?.find(([start,end]) => atom.resi>=start && atom.resi<=end);
      const canonical = mapping ? ' · UniProt '+(mapping[2]+atom.resi-mapping[0]) : '';
      byId('pick').textContent=atom.chain+' 链 · '+atom.resn+' · 作者编号 '+atom.resi+(atom.icode?.trim()||'')+canonical;
    });
    viewer.render();
  }

  function select(index) {
    showCoverage(index);
    current=data.models[index]; focused=false;localFrame=false;ghost=null;envelope=null;
    cancelAnimationFrame(pendingFrame);
    document.querySelectorAll('[data-index]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    byId('focus').setAttribute('aria-pressed','false');byId('focus').textContent='只看靶点';
    byId('model-title').textContent=current.title;byId('model-note').textContent=current.note;
    byId('pdb').href=current.pdb;byId('record').href=current.source;byId('poster').src=current.poster;
    byId('pick').textContent='';
    const align=current.alignment;
    const note=byId('fit-note');
    note.hidden=!align;
    if (align) note.textContent='按 '+align.chain+' 链的'+align.anchor+'对齐 · UniProt '+align.range.join('–')+' · '+align.pairs+' 对 Cα · RMSD '+align.rmsd.toFixed(2)+' Å。灰色为全长参考，图例为本页可见编号范围。';
    if (viewer) {
      try {
        viewer.removeAllShapes(); viewer.removeAllModels();
        model=viewer.addModel(data.coords[current.id],'pdb',{keepH:false});
        if (align) {
          ghost=viewer.addModel(transformedBackbone(align),'pdb',{keepH:false});
          envelope=addEnvelope(align);
        }
        home=viewer.getView().slice();
        home.splice(4,4,...(current.quaternion || [0,0,0,1]));
        if (ghost) styleOverlay();
        reset();
      } catch {
        viewer=null;canvas.hidden=true;
      }
    }
    applyLayers();
    byId('poster').hidden=Boolean(viewer);
    const alignedPoster=byId('aligned-poster');
    alignedPoster.hidden=Boolean(viewer || !current.overlayPoster);
    if (!alignedPoster.hidden) { alignedPoster.src=current.overlayPoster;styleOverlay(); }
    byId('overlay-controls').hidden=!align || (!viewer && !current.overlayPoster);
    byId('reset').hidden=!viewer;
    byId('frame').hidden=!viewer;
    byId('focus').hidden=!viewer || !current.focus.length;
    byId('mode').textContent=viewer?'拖动旋转 · 滚轮缩放 · 点选残基':'静态坐标预览 · WebGL 未启用';
  }
  slider.addEventListener('input',()=>{
    byId('ref-value').textContent=slider.value+'%';
    cancelAnimationFrame(pendingFrame);
    pendingFrame=requestAnimationFrame(styleOverlay);
  });
  byId('frame').addEventListener('click',()=>{
    localFrame=!localFrame;
    if (focused) { focused=false;byId('focus').setAttribute('aria-pressed','false');byId('focus').textContent='只看靶点';applyLayers(); }
    reset();
  });
  byId('focus').addEventListener('click',()=>{
    focused=!focused;byId('focus').setAttribute('aria-pressed',String(focused));
    byId('focus').textContent=focused?'显示全部链':'只看靶点';
    byId('pick').textContent='';applyLayers();
  });
  document.querySelectorAll('[data-index]').forEach((b,i)=>b.addEventListener('click',()=>select(i)));
  document.querySelectorAll('[data-show-model]').forEach(a=>a.addEventListener('click',()=>select(Number(a.dataset.showModel))));
  byId('reset').addEventListener('click',reset);
  const showCoverage = enableCoverage(select);
  select(0);
  if (window.ResizeObserver) new ResizeObserver(()=>{if(viewer)viewer.resize();}).observe(canvas.parentElement);
}
if (window.structureWorkspace) enableModels(window.structureWorkspace);
const box=byId('lightbox');
document.querySelectorAll('.figure-link,.figure-link-inline').forEach(link=>link.addEventListener('click',event=>{
  if (!box.showModal) return;
  event.preventDefault(); const img=box.querySelector('img');
  img.src=link.href; img.alt=link.dataset.caption || link.querySelector('img').alt;
  box.querySelector('strong').textContent=img.alt;byId('full-image').href=link.href;
  box.showModal();
}));
byId('close').addEventListener('click',()=>box.close());
box.addEventListener('click',event=>{if(event.target===box) box.close();});
