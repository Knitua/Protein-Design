(() => {
  const d=window.targetChoice;
  if(!d)return;
  const el=document.getElementById('choice-view'), button=document.getElementById('choice-partner'), legend=document.getElementById('choice-legend');
  const includes=r=>d.ranges.some(([a,b,u])=>r.range[0]<=u+b-a && r.range[1]>=u);
  const regions=d.regions.filter(includes);
  const partners=d.partners.filter(p=>p.chains.every(c=>c!==d.chain));
  const viewer=(()=>{try{return $3Dmol.createViewer(el,{backgroundColor:'#fbfcfe',antialias:true})}catch{return null}})();
  if(!viewer){el.replaceChildren();const img=document.createElement('img');img.src=d.poster;img.alt='该实验复合物的静态视图';el.append(img);button.checked=true;button.disabled=true;document.getElementById('choice-home').disabled=true}
  const model=viewer?.addModel(d.pdb,'pdb');
  function render(reset=false){
    legend.replaceChildren();
    for(const layer of [...regions,...(button.checked?partners:[])]){
      const span=document.createElement('span'),dot=document.createElement('i');dot.style.backgroundColor=layer.color;span.append(dot,layer.label);legend.append(span);
    }
    if(!viewer)return;
    model.setStyle({},{});
    model.setStyle({chain:d.chain},{cartoon:{color:'#8996a3'}});
    for(const r of regions){
      const ids=[];
      for(const [a,b,u] of d.ranges)for(let i=a;i<=b;i++)if(i-a+u>=r.range[0]&&i-a+u<=r.range[1])ids.push(i);
      model.setStyle({chain:d.chain,resi:ids},{cartoon:{color:r.color}});
    }
    if(button.checked)for(const p of partners)model.setStyle({chain:p.chains},{cartoon:{color:p.color}});
    if(reset){viewer.zoomTo(button.checked?{}:{chain:d.chain});if(d.quaternion)viewer.setView(viewer.getView().slice(0,4).concat(d.quaternion));viewer.setSlab(-240,240)}
    viewer.render();
  }
  button.addEventListener('change',()=>render(true));document.getElementById('choice-home').onclick=()=>render(true);
  new ResizeObserver(()=>{if(viewer){viewer.resize();viewer.render()}}).observe(el);render(true);
})();
