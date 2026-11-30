'use strict';
(() => {
  const root=document.getElementById('sasa-explorer'), data=window.fullTargetResults;
  if(!root || !data?.sasa)return;
  const $=id=>root.querySelector('#sa-'+id);
  const escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const labels={complete:'标准重原子齐全',partial:'部分原子缺失',unchecked:'原子完整性未核对',missing_coordinates:'构建体内无坐标',outside_construct:'构建体外'};
  const gradeNames=['高度埋藏','部分埋藏','中度暴露','高度暴露'];
  const tones=['#cdd9e3','#9eb7ce','#5c87ad','#245782'];
  const bounds=[.05,.25,.50], size=25;
  const rows=data.sasa.rows.map(r=>({...r,...data.values[r.u]}));
  const byU=new Map(rows.map(r=>[r.u,r]));
  const measured=rows.filter(r=>Number.isFinite(r.relative_sasa));
  const max=Math.max(1,...measured.map(r=>r.relative_sasa));
  const upper=Math.ceil(max*4)/4;
  const construct=rows.filter(r=>r.status!=='outside_construct');
  const columns=[['u','UniProt 位点'],['comp','实验残基'],['status','坐标状态'],['residue_sasa_A2','残基 / Å²'],['backbone_sasa_A2','主链 / Å²'],['sidechain_sasa_A2','侧链 / Å²'],['relative_sasa','rSASA']];
  let selected=null,hover=null,page=0,sort='u',direction=1,bin=null,filtered=[],sequenceLayout=null;
  const value=(n,d=2)=>Number.isFinite(n)?n.toFixed(d):'—';
  const ratio=n=>measured.length?(100*n/measured.length).toFixed(1)+'%':'—';
  const grade=n=>Number.isFinite(n)?bounds.filter(b=>n>=b).length:-1;
  const binOf=n=>Math.floor(n*10+1e-10);
  const binText=i=>(i/10).toFixed(1)+'–'+((i+1)/10).toFixed(1);
  const cutoff=()=>Number($('cut').value);
  const pick=u=>root.dispatchEvent(new CustomEvent('sasa-locate',{bubbles:true,detail:u}));
  function statText(r){
    if(!r)return '';
    const site=r.aa+r.u+(r.comp?' · '+r.comp:'');
    if(r.residue_sasa_A2==null)return site+' · '+labels[r.status]+' · SASA 无数据';
    return site+' · 残基 SASA '+value(r.residue_sasa_A2)+' Å² · rSASA '+value(r.relative_sasa,4)+' · '+labels[r.status];
  }
  function seqChart(){
    const svg=$('seq-chart'),width=svg.clientWidth;
    if(!width)return;
    const left=44,right=15,top=12,bottom=137,plot=width-left-right;
    const span=$('window').value==='construct'&&construct.length?construct:rows;
    const lo=span[0].u, hi=span[span.length-1].u,step=plot/(hi-lo+1);
    const x=u=>left+(u-lo)*step,y=n=>bottom-n/upper*(bottom-top);
    sequenceLayout={lo,hi,left,step};
    const marks=[];
    // Coordinate status is a band, including positions without a numeric SASA.
    for(let i=0;i<span.length;){
      const start=span[i],state=start.status;let j=i+1;
      while(j<span.length&&span[j].status===state)j++;
      if(state==='missing_coordinates'||state==='outside_construct'){
        marks.push('<rect x="'+x(start.u)+'" y="'+top+'" width="'+step*(j-i)+'" height="'+(bottom-top)+'" fill="'+(state==='missing_coordinates'?'url(#sa-hatch)':'#eef1f4')+'"/>');
      }
      i=j;
    }
    for(let i=0;i<=4;i++){
      const n=i*upper/4,cy=y(n);marks.push('<line class="sa-grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+cy+'" y2="'+cy+'"/><text x="'+(left-6)+'" y="'+(cy+4)+'" text-anchor="end">'+value(n,2)+'</text>');
    }
    for(const r of span){
      const n=r.relative_sasa;if(!Number.isFinite(n))continue;
      const zero=n===0,muted=$('apply-cut').checked&&n<cutoff();
      marks.push('<rect x="'+x(r.u)+'" y="'+(zero?bottom-1:y(n))+'" width="'+Math.max(.24,step*.84)+'" height="'+(zero?2:bottom-y(n))+'" fill="'+(muted?'#cdd5dd':zero?'#37485c':r.status==='partial'?'#ae7155':'#6288ae')+'"/>');
    }
    const cy=y(cutoff());
    marks.push('<line x1="'+left+'" x2="'+(width-right)+'" y1="'+cy+'" y2="'+cy+'" stroke="#bc6b26" stroke-dasharray="5 4"/><text x="'+(width-right-2)+'" y="'+Math.max(11,cy-4)+'" text-anchor="end" fill="#885520">阈值 '+value(cutoff())+'</text>');
    if(selected!=null&&selected>=lo&&selected<=hi){
      const cx=x(selected)+step/2;marks.push('<line x1="'+cx+'" x2="'+cx+'" y1="'+top+'" y2="'+bottom+'" stroke="#a43376" stroke-width="2"/><circle cx="'+cx+'" cy="'+(byU.get(selected).relative_sasa!=null?y(byU.get(selected).relative_sasa):bottom)+'" r="3" fill="#a43376"/>');
    }
    const tickCount=width<480?3:5;
    for(let i=0;i<tickCount;i++){
      const n=Math.round(lo+i*(hi-lo)/(tickCount-1));marks.push('<text x="'+(x(n)+step/2)+'" y="157" text-anchor="'+(i===0?'start':i===tickCount-1?'end':'middle')+'">'+n+'</text>');
    }
    svg.setAttribute('viewBox','0 0 '+width+' 180');
    svg.innerHTML='<defs><pattern id="sa-hatch" patternUnits="userSpaceOnUse" width="4" height="4"><path d="M-1 1L1 -1M0 4L4 0M3 5L5 3" stroke="#b28961"/></pattern></defs>'+marks.join('')+'<text x="'+(left+plot/2)+'" y="177" text-anchor="middle">UniProt 位点</text>';
  }
  function histogram(){
    const svg=$('hist'),width=svg.clientWidth;if(!width)return;
    const nBins=Math.max(10,...measured.map(r=>binOf(r.relative_sasa)+1)), counts=Array(nBins).fill(0);
    measured.forEach(r=>counts[binOf(r.relative_sasa)]++);
    const high=Math.max(1,...counts),left=33,right=10,bottom=153,plot=width-left-right,w=plot/nBins;
    const marks=[];
    for(let j=0;j<=3;j++){
      const n=Math.round(high*j/3),cy=bottom-(bottom-18)*n/high;
      marks.push('<line class="sa-grid" x1="'+left+'" x2="'+(width-right)+'" y1="'+cy+'" y2="'+cy+'"/><text x="'+(left-4)+'" y="'+(cy+4)+'" text-anchor="end">'+n+'</text>');
    }
    counts.forEach((count,i)=>{
      const height=(bottom-18)*count/high,txt=binText(i)+'，'+count+' 个残基，'+ratio(count);
      marks.push('<g tabindex="0" role="button" aria-label="'+txt+'" aria-pressed="'+(bin===i)+'" data-bin="'+i+'"><title>'+txt+'</title><rect x="'+(left+i*w+1)+'" y="7" width="'+Math.max(1,w-2)+'" height="'+(bottom-7)+'" fill="transparent"/><rect x="'+(left+i*w+2)+'" y="'+(bottom-height)+'" width="'+Math.max(1,w-4)+'" height="'+height+'" rx="2" fill="'+(bin===i?'#274b74':'#7297bc')+'"/><text x="'+(left+(i+.5)*w)+'" y="'+(bottom-height-4)+'" text-anchor="middle">'+count+'</text></g>');
      if(i%Math.max(1,Math.ceil(nBins/(width<390?5:10)))===0)marks.push('<text x="'+(left+i*w)+'" y="171" text-anchor="middle">'+(i/10).toFixed(1)+'</text>');
    });
    marks.push('<text x="'+(width-right)+'" y="171" text-anchor="end">'+(nBins/10).toFixed(1)+'</text>');
    svg.setAttribute('viewBox','0 0 '+width+' 180');svg.innerHTML=marks.join('');
    $('denominator').textContent='统计 '+measured.length+' 个有 rSASA 的残基（含零值）。横轴为 rSASA（左闭右开），纵轴为残基数。点击柱子可筛选，再点取消。';
  }
  function classes(){
    const counts=[0,0,0,0];measured.forEach(r=>counts[grade(r.relative_sasa)]++);
    $('classes').innerHTML=gradeNames.map((name,i)=>{
      const range=i===3?'≥ '+value(bounds[2]):'['+value(i?bounds[i-1]:0)+', '+value(bounds[i])+')';
      return '<button type="button" data-grade="'+i+'" aria-pressed="'+($('grade').value===String(i))+'"><i style="background:'+tones[i]+'"></i><strong>'+name+'</strong><span>'+range+'</span><b>'+counts[i]+' 个 · '+ratio(counts[i])+'</b></button>';
    }).join('');
  }
  function filterRows(){
    const query=$('search').value.toUpperCase().trim(),status=$('status').value,g=$('grade').value;
    filtered=rows.filter(r=>{
      if(query && ![String(r.u),r.aa,r.comp,r.aa+r.u,r.comp&&r.comp+r.u].includes(query))return false;
      if(status && (status==='zero'?r.residue_sasa_A2!==0:r.status!==status))return false;
      if(g && grade(r.relative_sasa)!==Number(g))return false;
      if(bin!==null && (!Number.isFinite(r.relative_sasa)||binOf(r.relative_sasa)!==bin))return false;
      return !$('apply-cut').checked || (Number.isFinite(r.relative_sasa)&&r.relative_sasa>=cutoff());
    });
    filtered.sort((a,b)=>{
      let x=a[sort],y=b[sort];
      if(x==null||x==='')return y==null||y===''?a.u-b.u:1;
      if(y==null||y==='')return -1;
      return direction*(typeof x==='number'?x-y:String(x).localeCompare(String(y)))||a.u-b.u;
    });
    page=0;table();classes();histogram();seqChart();
    root.dispatchEvent(new CustomEvent('sasa-cutoff',{bubbles:true,detail:$('apply-cut').checked?cutoff():null}));
  }
  function table(){
    const t=$('residues');
    t.tHead.innerHTML='<tr>'+columns.map(([k,label])=>'<th scope="col" aria-sort="'+(k!==sort?'none':direction===1?'ascending':'descending')+'"><button data-sort="'+k+'">'+label+(k===sort?(direction===1?' ↑':' ↓'):'')+'</button></th>').join('')+'</tr>';
    t.tBodies[0].innerHTML=filtered.slice(page*size,(page+1)*size).map(r=>
      '<tr data-site="'+r.u+'"'+(r.u===selected?' class="sa-picked"':'')+'><th scope="row"><button data-site="'+r.u+'" aria-pressed="'+(r.u===selected)+'">'+escape(r.aa+r.u)+'</button></th><td>'+escape(r.comp||'—')+'</td><td>'+labels[r.status]+'</td>'+columns.slice(3).map(([k])=>'<td>'+value(r[k],k==='relative_sasa'?4:2)+'</td>').join('')+'</tr>'
    ).join('')||'<tr><td colspan="7">没有符合当前筛选条件的残基。</td></tr>';
    $('count').textContent=filtered.length+' / '+rows.length+' 个位点'+(bin===null?'':' · rSASA '+binText(bin));
    const pages=Math.ceil(filtered.length/size);
    $('page').textContent=pages?'第 '+(page+1)+' / '+pages+' 页':'0 / 0 页';
    $('prev').disabled=!page;$('next').disabled=page+1>=pages;
    $('find').hidden=!selected||filtered.slice(page*size,(page+1)*size).some(r=>r.u===selected);
  }
  function detail(){
    const r=byU.get(selected);$('site').textContent=r?r.aa+r.u:'';
    if(!r){$('detail-note').textContent='在残基表、分布图或三维结构中选择残基，查看其重原子组成与面积。';$('atom-table').replaceChildren();return}
    const atoms=data.atoms[r.u]||{},notes=[statText(r)];
    if(r.comp){notes.push('实有 '+Object.keys(atoms).length+' 个重原子');if(r.missing.length)notes.push('缺 '+r.missing.join('、'));const ref=data.sasa.maxima[r.comp];if(ref)notes.push('rSASA = '+value(r.residue_sasa_A2)+' / '+ref+' = '+value(r.relative_sasa,4)+'（'+r.comp+' 的 Amax 为 '+ref+' Å²）')}
    $('detail-note').textContent=notes.join(' · ');
    const info=data.sasa.atomInfo[r.comp]||{};
    $('atom-table').innerHTML=r.comp?'<table><thead><tr><th>原子</th><th>元素</th><th>归属</th><th>原子 SASA / Å²</th></tr></thead><tbody>'+Object.entries(atoms).map(([atom,n])=>'<tr><th scope="row">'+escape(atom)+'</th><td>'+escape(info[atom]?.[0])+'</td><td>'+(info[atom]?.[1]?'主链':'侧链')+'</td><td>'+value(n,5)+'</td></tr>').join('')+'</tbody></table>':'';
  }
  function showSelection(u){
    selected=u;const index=filtered.findIndex(r=>r.u===u);if(index>=0)page=Math.floor(index/size);
    $('hover').textContent=statText(byU.get(u))||'悬停查看数值，点击位点可定位到三维结构和原子明细。';
    table();detail();seqChart();
  }
  function resetFilters(){
    $('search').value='';$('status').value='';$('grade').value='';$('apply-cut').checked=false;$('cut').value='0.25';$('cut-value').textContent=value(cutoff());bin=null;filterRows();
  }
  function probePointer(e){
    const g=sequenceLayout;if(!g)return;
    const x=e.clientX-$('seq-chart').getBoundingClientRect().left;
    if(x<g.left||x>g.left+(g.hi-g.lo+1)*g.step){hover=null;return}
    hover=Math.min(g.hi,g.lo+Math.floor((x-g.left)/g.step));$('hover').textContent=statText(byU.get(hover));
  }
  $('seq-chart').addEventListener('pointermove',probePointer);
  $('seq-chart').addEventListener('click',e=>{probePointer(e);if(hover!=null)pick(hover)});
  $('seq-chart').addEventListener('keydown',e=>{
    if(!sequenceLayout)return;
    const {lo,hi}=sequenceLayout;
    if(e.key==='Enter'){pick(hover??selected??lo);return}
    if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();hover=e.key==='Home'?lo:e.key==='End'?hi:Math.min(hi,Math.max(lo,(hover??selected??lo)+(e.key==='ArrowLeft'?-1:1)));
    $('hover').textContent=statText(byU.get(hover));
  });
  function toggleBin(i){bin=bin===i?null:i;filterRows()}
  root.addEventListener('click',e=>{
    const t=e.target.closest('[data-sort],[data-site],[data-bin],[data-grade],button');if(!t)return;
    if(t.dataset.site)pick(+t.dataset.site);
    else if(t.dataset.sort){direction=sort===t.dataset.sort?-direction:1;sort=t.dataset.sort;filterRows()}
    else if(t.dataset.bin!=null)toggleBin(+t.dataset.bin);
    else if(t.dataset.grade!=null){$('grade').value=$('grade').value===t.dataset.grade?'':t.dataset.grade;filterRows()}
    else if(t.id==='sa-prev' || t.id==='sa-next'){page+=t.id==='sa-prev'?-1:1;table()}
    else if(t.id==='sa-reset-filters')resetFilters();
    else if(t.id==='sa-find'){if(!filtered.some(r=>r.u===selected))resetFilters();showSelection(selected)}
  });
  $('hist').addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.dataset.bin!=null){e.preventDefault();toggleBin(+e.target.dataset.bin)}});
  $('grade').innerHTML+=[...gradeNames].map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('');
  $('bounds').innerHTML=bounds.map((n,i)=>'<label>分界 '+(i+1)+' <input type="number" min="0.01" step=".01" value="'+n+'"></label>').join('');
  $('bounds').addEventListener('change',()=>{
    const vals=[...$('bounds').querySelectorAll('input')].map(x=>x.valueAsNumber);
    if(!vals.every(Number.isFinite)||!(vals[0]>0&&vals[0]<vals[1]&&vals[1]<vals[2])){$('bound-error').textContent='三个边界须为递增正数，当前统计沿用上次有效值。';return}
    $('bound-error').textContent='';bounds.splice(0,3,...vals);filterRows();
  });
  $('cut').max=Math.ceil(max*100)/100;
  $('cut').addEventListener('input',()=>{$('cut-value').textContent=value(cutoff());filterRows()});
  $('window').addEventListener('change',()=>{hover=null;seqChart()});
  $('search').addEventListener('input',filterRows);
  for(const id of ['grade','apply-cut','status'])$(id).addEventListener('change',filterRows);
  root.addEventListener('sasa-selection',e=>showSelection(e.detail));
  const totalStatus=k=>rows.filter(r=>r.status===k).length;
  $('quality').textContent='构建体外 '+totalStatus('outside_construct')+' 位，构建体内无坐标 '+totalStatus('missing_coordinates')+' 位。按实验残基类型核对标准重原子，部分缺失 '+totalStatus('partial')+' 位'+(totalStatus('unchecked')?'，完整性未核对 '+totalStatus('unchecked')+' 位':'')+'。有坐标且残基 SASA 为零的有 '+rows.filter(r=>r.residue_sasa_A2===0).length+' 位。';
  filterRows();detail();
  new ResizeObserver(()=>{seqChart();histogram()}).observe(root);
})();
