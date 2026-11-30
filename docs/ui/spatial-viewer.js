/* Receives project coordinates, the current color scale and selection from the page. */
window.makeSpatialViewer=function(element, api){
  let viewer=null, model=null, oldKey=null, surface=null, meshKey='', frame=[], projected=[], focus=null, flatAxes=null;
  const lib=window.$3Dmol;
  try{viewer=lib.createViewer(element,{backgroundColor:'#f9fbfd',antialias:true});viewer.setProjection('orthographic');viewer.enableFog(false)}
  catch{viewer=null;element.replaceChildren()}
  const visible=i=>document.querySelector('#sp-layers input[data-group="'+i+'"]')?.checked;
  function projectedDraw(){
    const state=api.state(), width=element.clientWidth||600,height=element.clientHeight||420,k=devicePixelRatio||1;
    let canvas=element.querySelector('canvas');
    if(!canvas){
      canvas=document.createElement('canvas');element.append(canvas);
      const note=document.createElement('span');note.className='sp-picker-note';note.textContent='实验坐标投影 · 当前设备未启用 WebGL';element.append(note);
      canvas.onclick=e=>{const box=canvas.getBoundingClientRect(),x=e.clientX-box.left,y=e.clientY-box.top;const p=projected.findLast(p=>p.u&&Math.hypot(x-p.x,y-p.y)<=Math.max(3,p.r));if(p)api.pick(p.u,false)};
    }
    if(oldKey!==state.key){
      frame=state.pdb.trim().split('\n').filter(l=>l.startsWith('ATOM')||l.startsWith('HETATM')).map(l=>({
        chain:l[21],name:l.slice(12,16).trim(),u:+l.slice(22,26),x:+l.slice(30,38),y:+l.slice(38,46),z:+l.slice(46,54),het:l.startsWith('HETATM')
      })).sort((a,b)=>a.z-b.z);
      oldKey=state.key;focus=null;
    }
    canvas.width=width*k;canvas.height=height*k;const ctx=canvas.getContext('2d');ctx.scale(k,k);
    const dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
    const coords=flatAxes?frame.map(p=>{
      const v=[p.x,p.y,p.z];
      return {...p,x:dot(v,flatAxes[0]),y:dot(v,flatAxes[1]),z:dot(v,flatAxes[2])};
    }).sort((a,b)=>a.z-b.z):frame;
    const x=coords.map(a=>a.x),y=coords.map(a=>a.y),cx=focus?.x??((Math.max(...x)+Math.min(...x))/2),cy=focus?.y??((Math.max(...y)+Math.min(...y))/2);
    const scale=focus?Math.min(width,height)/55:Math.min((width-22)/(Math.max(...x)-Math.min(...x)+8),(height-22)/(Math.max(...y)-Math.min(...y)+8));
    const px=v=>width/2+(v-cx)*scale,py=v=>height/2-(v-cy)*scale;projected=[];
    for(const p of coords){
      const t=p.chain===state.target,gi=state.groups.findIndex(g=>g.chains.includes(p.chain));
      if((!t&&!visible(gi))||(!p.het&&api.rep()==='cartoon'&&p.name!=='CA'))continue;
      const rad=(p.het?1.2:api.rep()==='cartoon'?2:1.65)*scale;
      ctx.fillStyle=t?api.color(p.u):state.groups[gi]?.color||'#8894a0';ctx.beginPath();ctx.arc(px(p.x),py(p.y),rad,0,2*Math.PI);ctx.fill();
      projected.push({u:t?p.u:null,x:px(p.x),y:py(p.y),r:rad});
    }
    const chosen=api.selection(),a=coords.find(p=>p.chain===state.target&&p.u===chosen&&p.name===(api.atom()||'CA'));
    if(a){ctx.fillStyle='#172b42';ctx.fillText(a.u,px(a.x),py(a.y)-5)}
    const center=api.witness()&&api.center();
    if(center){ctx.strokeStyle='#c1612e';ctx.lineWidth=2;ctx.beginPath();ctx.arc(px(center.coords[0]),py(center.coords[1]),scale*api.radius(),0,2*Math.PI);ctx.stroke()}
  }
  function reset(){
    if(viewer){viewer.zoomTo({});viewer.zoom(1.32);viewer.setSlab(-230,230);viewer.render()}else{focus=null;flatAxes=null;projectedDraw()}
  }
  function draw(recolor=true,zoom=false){
    const state=api.state(),changed=oldKey!==state.key,chosen=api.selection();
    if(!viewer){
      if(zoom){focus=frame.find(a=>a.chain===state.target&&a.u===chosen&&a.name==='CA')||null}
      projectedDraw();return;
    }
    if(changed){
      viewer.removeAllSurfaces();surface=null;meshKey='';viewer.removeAllModels();model=viewer.addModel(state.pdb,'pdb');oldKey=state.key;
      model.setClickable({chain:state.target},true,a=>api.pick(a.resi,false));
    }
    const sel={chain:state.target},rep=api.rep(),colorfunc=a=>parseInt(api.color(a.resi).slice(1),16);
    if(recolor||changed){
      model.setStyle({},{});
      if(rep==='surface'){
        model.setStyle(sel,{clicksphere:{scale:1}});
        const signature=state.key+'|'+Object.keys(state.residues).map(u=>api.color(Number(u))).join('');
        if(surface===null || meshKey!==signature){
          if(surface!==null)viewer.removeSurface(surface);
          const original=lib.syncSurface;lib.setSyncSurface(true);
          try{surface=viewer.addSurface(lib.SurfaceType.SES,{colorfunc},sel,sel).surfid;meshKey=signature}
          finally{lib.setSyncSurface(original)}
        }
      }else{
        if(surface!==null){viewer.removeSurface(surface);surface=null;meshKey=''}
        model.setStyle(sel,rep==='cartoon'?{cartoon:{colorfunc}}:{sphere:{scale:1,colorfunc}});
      }
      state.groups.forEach((g,i)=>{
        if(!visible(i))return;const group={chain:g.chains},first=model.selectedAtoms(group)[0];
        model.setStyle(group,first?.hetflag?{stick:{radius:.3,color:g.color}}:{cartoon:{color:g.color}});
      });
    }
    viewer.removeAllShapes();viewer.removeAllLabels();
    const selected=model.selectedAtoms({chain:state.target,resi:chosen??-1});
    if(selected.length){
      const a=selected.find(a=>a.atom===(api.atom()||'CA'))||selected[0];
      viewer.addLabel((api.atom()?api.atom()+' · ':'')+a.resn+' '+chosen,{position:a,inFront:true,fontSize:13,fontColor:'#193652',backgroundColor:'#ffffff',backgroundOpacity:.9});
      if(zoom){viewer.zoomTo({chain:state.target,resi:chosen});viewer.zoom(.33)}
    }
    if(changed&&(!zoom||!selected.length)){viewer.zoomTo({});viewer.zoom(1.32)}
    const point=api.witness()&&api.center();
    if(point){const [x,y,z]=point.coords;
      viewer.addSphere({center:{x,y,z},radius:api.radius(),color:'#db894c',opacity:.25});
      viewer.addSphere({center:{x,y,z},radius:.45,color:'#a44722'});
    }
    viewer.setSlab(-230,230);viewer.resize();viewer.render();
  }
  new ResizeObserver(()=>{if(viewer){viewer.resize();viewer.render()}else if(oldKey)projectedDraw()}).observe(element);
  function orient(sites,normal){
    if(!normal||!sites.length){reset();return}
    const [x,y,z]=normal;
    if(viewer){
      const q=z<-.999999?[1,0,0,0]:[y,-x,0,1+z],n=Math.hypot(...q);
      viewer.setView(viewer.getView().slice(0,4).concat(q.map(v=>v/n)));
      viewer.zoomTo({chain:api.state().target,resi:sites});viewer.zoom(.73);
      viewer.setSlab(-230,230);viewer.render();return;
    }
    const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    const horiz=cross(Math.abs(y)>.92?[1,0,0]:[0,1,0],normal),h=horiz.map(n=>n/Math.hypot(...horiz));
    flatAxes=[h,cross(normal,h),normal];
    const atoms=frame.filter(a=>a.chain===api.state().target&&a.name==='CA'&&sites.includes(a.u));
    if(atoms.length){
      const mid=['x','y','z'].map(k=>atoms.reduce((sum,a)=>sum+a[k],0)/atoms.length);
      focus={x:mid.reduce((sum,v,i)=>sum+v*h[i],0),y:mid.reduce((sum,v,i)=>sum+v*flatAxes[1][i],0)};
    }
    projectedDraw();
  }
  return {draw,reset,orient};
};
