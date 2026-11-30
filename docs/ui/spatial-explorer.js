(() => {
'use strict';
const d=window.spatialWorkspace, $=key=>document.getElementById('sp-'+key);
const states=d.states, rs=d.radii, seq=d.sequence, positions=Array.from(seq,(_,i)=>i+1);
const registered=states.map(s=>new Set(s.registered));
const common=positions.filter(u=>states.every(s=>s.residues[u]));
const palette={hit:'#3479a6',no:'#d3dce5',missing:'#d6ad72',outside:'#f4f6f8',both:'#397b78',first:'#346bad',second:'#ba733e',neither:'#c5ced9',na:'#eceef2',irregular:'#955e99'};
const statusNames={complete:'标准重原子齐全',partial:'缺部分原子',unverified:'完整性待核',missing_coordinates:'已登记无坐标',outside_construct:'构建体外'};
const crossNames=['两者均可及','仅 '+states[0].name+' 可及','仅 '+states[1].name+' 可及','两者均未达','无法比较'];
const crossColors=[palette.both,palette.first,palette.second,palette.neither,palette.na];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct=(n,m)=>m?(100*n/m).toFixed(1)+'%':'NA';
const option=(value,label)=>new Option(label,value);
const key=(color,label)=>'<span><i style="background:'+color+'"></i>'+esc(label)+'</span>';
const stat=(label,val,detail)=>'<div class="sp-stat"><span>'+esc(label)+'</span><strong>'+esc(val)+'</strong><small>'+esc(detail)+'</small></div>';
const bands=['none',...rs.map((r,i)=>i===rs.length-1?'>='+r:'['+r+','+rs[i+1]+')'),'nonmonotone'];
const bandLabel=b=>b==='nonmonotone'?'非单调':b==='none'?'各档未达':b.replace('>=','≥');
const binColor=i=>i===0?palette.no:i===bands.length-1?palette.irregular:ramp(i/(rs.length));
function ramp(f){
  const lo=[225,237,243],hi=[32,88,132];
  return '#'+lo.map((x,i)=>Math.round(x+(hi[i]-x)*f).toString(16).padStart(2,'0')).join('');
}
let ci=0,j=Math.max(0,rs.indexOf(d.defaultRadius)),chosen=null,atomName=null,page=0,highlightPos=null;
const state=()=>states[ci], residue=u=>state().residues[u];
const coord=u=>residue(u)?.status || (registered[ci].has(u)?'missing_coordinates':'outside_construct');
function cross(u,k=j){
  const [a,b]=states.map(s=>s.residues[u]);
  if(!a||!b)return 4;
  return a.counts[k]?(b.counts[k]?0:1):(b.counts[k]?2:3);
}
function bandFromMask(mask){
  if(!mask)return 'none';
  const k=Math.floor(Math.log2(mask));
  return mask===(1<<(k+1))-1?bands[k+1]:'nonmonotone';
}
function color(u){
  const a=residue(u); if(!a)return palette.na;
  switch($('metric').value){
    case 'max':return binColor(bands.indexOf(a.band));
    case 'fraction':return ramp(a.counts[j]/a.atoms.length);
    case 'cross':return crossColors[cross(u)];
    default:return a.counts[j]?palette.hit:palette.no;
  }
}
function center(){
  const atoms=residue(chosen)?.atoms||[];
  const a=atomName?atoms.find(a=>a[0]===atomName):atoms.find(a=>a[4][j]);
  return a&&a[4][j]?{atom:a[0],coords:a[4][j]}:null;
}
function legend(){
  const m=$('metric').value;
  const entries=m==='cross'?crossNames.map((s,i)=>[crossColors[i],s]):
    m==='max'?bands.map((b,i)=>[binColor(i),bandLabel(b)]):
    m==='fraction'?[0,.25,.5,.75,1].map(f=>[ramp(f),f*100+'%']):
    [[palette.hit,'可及'],[palette.no,'该尺度未触及']];
  $('legend').innerHTML=entries.map(v=>key(...v)).join('');
}
function topStats(){
  const overview=$('metric').value==='max';
  const scaleStat=overview?stat('实测探针半径',rs.length+' 档',rs.join('、')+' Å'):stat('当前查看的半径',rs[j]+' Å','网格间距 '+d.step+' Å');
  $('stats').innerHTML=scaleStat+states.map(s=>{
    const observed=Object.values(s.residues);
    if(overview)return stat(s.name+' · 有坐标位点',observed.length+' 个',s.description);
    const hits=observed.filter(site=>site.counts[j]>0).length;
    return stat(s.name+' · 当前尺度可及比例',pct(hits,observed.length),hits+' / '+observed.length+' 个有坐标位点');
  }).join('');
  const cat=[0,0,0,0]; common.forEach(u=>cat[cross(u)]++);
  $('cross').innerHTML=cat.map((n,i)=>stat(crossNames[i],n+' 个',pct(n,common.length))).join('');
  const unshared=states.map(s=>Object.keys(s.residues).length-common.length);
  $('cross-note').textContent=rs[j]+' Å · 共同有坐标 '+common.length+' 位。全序列有 '+(seq.length-common.length)+' 位无法比较，其中仅 '+states[0].name+' 有坐标 '+unshared[0]+' 位，仅 '+states[1].name+' 有坐标 '+unshared[1]+' 位，两者均无坐标 '+(seq.length-common.length-unshared[0]-unshared[1])+' 位。';
}
function heatRange(){const x=state().registered;return $('range').value==='full'?[1,seq.length]:[x[0],x[x.length-1]]}
function heat(){
  const cv=$('heat'),w=cv.clientWidth,h=192,k=window.devicePixelRatio||1;if(!w)return;
  cv.width=Math.round(w*k);cv.height=Math.round(h*k);
  const ctx=cv.getContext('2d');ctx.scale(k,k);ctx.font='12px system-ui';const [lo,hi]=heatRange(),x=58,r=w-16,cell=(r-x)/(hi-lo+1);
  ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);
  rs.forEach((radius,i)=>{
    const y=12+i*24;
    ctx.fillStyle='#47596b';ctx.textAlign='right';ctx.fillText(radius+' Å',48,y+14);
    for(let u=lo;u<=hi;u++){
      const a=residue(u);ctx.fillStyle=a?(a.counts[i]?palette.hit:palette.no):(registered[ci].has(u)?palette.missing:palette.outside);
      ctx.fillRect(x+(u-lo)*cell,y,cell+.25,17);
    }
    if(i===j){ctx.fillStyle='#234a70';ctx.fillRect(4,y+3,3,12)}
  });
  ctx.textAlign='center';ctx.fillStyle='#506078';
  [lo,Math.floor((lo+hi)/2),hi].forEach((u,i)=>{ctx.textAlign=['left','center','right'][i];ctx.fillText(u,x+(u-lo)*cell,176)});
  if(chosen!==null&&chosen>=lo&&chosen<=hi){ctx.strokeStyle='#8d3916';ctx.lineWidth=1.5;ctx.strokeRect(x+(chosen-lo)*cell-1,12+j*24-2,Math.max(cell+2,4),21)}
}
function hitAt(e){
  const cv=$('heat'),rect=cv.getBoundingClientRect(),[lo,hi]=heatRange(),x=e.clientX-rect.left-58,y=e.clientY-rect.top-12;
  if(x<0||x>=rect.width-74||y<0||y>=rs.length*24||y%24>17)return null;
  return [lo+Math.floor(x/(rect.width-74)*(hi-lo+1)),Math.floor(y/24)];
}
function heatText(u,k){
  const a=residue(u);$('hover').textContent=seq[u-1]+u+' · '+rs[k]+' Å · '+(a?(a.counts[k]?'可及':'该尺度未触及')+' · '+a.counts[k]+' / '+a.atoms.length+' 个原子可及':statusNames[coord(u)]);
}
const svg=(content,label)=>'<svg viewBox="0 0 440 202" role="img" aria-label="'+label+'">'+content+'</svg>';
const txt=(x,y,s,anchor='middle')=>'<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="11" fill="#52647a">'+esc(s)+'</text>';
const line=(x1,y1,x2,y2)=>'<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="#e0e6ee"/>';
function profile(){
  const shared=$('denom').value==='common',colors=[palette.first,palette.second],x=r=>46+(r-rs[0])/(rs.at(-1)-rs[0])*368,y=f=>163-f*140;
  let html='';[0,.25,.5,.75,1].forEach(v=>{html+=line(46,y(v),415,y(v))+txt(39,y(v)+4,(v*100)+'%','end')});
  rs.forEach(r=>html+=txt(x(r),183,r));html+=txt(410,199,'R / Å');
  states.forEach((s,si)=>{
    const set=shared?common:Object.keys(s.residues),vals=rs.map((_,i)=>set.filter(u=>s.residues[u].counts[i]>0).length);
    if(!set.length)return;
    html+='<polyline fill="none" stroke="'+colors[si]+'" stroke-width="2.5" points="'+vals.map((n,i)=>x(rs[i])+','+y(n/set.length)).join(' ')+'"/>';
    vals.forEach((n,i)=>{html+='<circle data-radius="'+i+'" cx="'+x(rs[i])+'" cy="'+y(n/set.length)+'" r="'+(j===i?5:3.6)+'" fill="'+colors[si]+'"><title>'+esc(s.name)+' · '+rs[i]+' Å · '+n+' / '+set.length+' · '+pct(n,set.length)+'</title></circle>'});
  });
  $('profile').innerHTML=svg(html,'可及残基比例随探针半径变化');$('profile-key').innerHTML=states.map((s,i)=>key(colors[i],s.name+' · n = '+(shared?common.length:Object.keys(s.residues).length))).join('');
}
function histogram(){
  const items=Object.values(state().residues),counts=bands.map(b=>items.filter(a=>a.band===b).length);
  const max=Math.max(...counts,1),step=395/counts.length;
  let html=line(35,159,432,159)+txt(34,15,'残基数','start');
  counts.forEach((n,i)=>{
    const x=35+step*(i+.5),height=115*n/max,b=bands[i],label=i===0?'未达':i===bands.length-1?'非单调':i===rs.length?'≥'+rs.at(-1):rs[i-1]+'–'+rs[i];
    html+='<rect x="'+(x-step*.34)+'" y="'+(159-height)+'" width="'+step*.68+'" height="'+height+'" rx="2" fill="'+binColor(i)+'"><title>'+bandLabel(b)+' · '+n+' / '+items.length+'</title></rect>'+txt(x,153-height,n)+txt(x,177,label);
  });
  $('hist').innerHTML=svg(html,'有坐标残基的最大可及探针半径分布');
  $('hist-note').textContent=state().name+' · '+items.length+' 个有坐标位点。横轴为实测半径区间（Å），达到最大档时只给下界。';
}
let filtered=[];
const pageSize=25;
function rows(){
  const filter=$('filter').value,q=$('search').value.trim().toUpperCase();
  filtered=positions.filter(u=>{
    const a=residue(u);if(q && !(String(u)===q || seq[u-1]+u===q || seq[u-1]===q || a?.comp===q))return false;
    switch(filter){case 'all':return true;case 'observed':return !!a;case 'yes':return !!a?.counts[j];case 'no':return !!a&&!a.counts[j];case 'unmatched':return cross(u)===4;default:return coord(u)===filter}
  });
  function score(u){
    const a=residue(u);if(!a)return -2;
    switch($('sort').value){case 'count':return a.counts[j];case 'fraction':return a.counts[j]/a.atoms.length;case 'maximum':return a.counts.reduce((last,n,k)=>n?rs[k]:last,-1);default:return 0}
  }
  if($('sort').value==='reverse')filtered.reverse();
  else if($('sort').value!=='position')filtered.sort((a,b)=>score(b)-score(a)||a-b);
  page=Math.min(page,Math.max(0,Math.ceil(filtered.length/pageSize)-1));
  const slice=filtered.slice(page*pageSize,(page+1)*pageSize);
  $('rows').innerHTML=slice.map(u=>{
    const a=residue(u),items=[a?.comp||'—',statusNames[coord(u)],a?(a.counts[j]?'可及':'该尺度未触及'):'NA',a?a.counts[j]+' / '+a.atoms.length:'NA',a?pct(a.counts[j],a.atoms.length):'NA',a?bandLabel(a.band):'NA',crossNames[cross(u)]];
    return '<tr data-u="'+u+'" class="'+(chosen===u?'selected':'')+'"><td><button class="sp-pos">'+seq[u-1]+u+'</button></td>'+items.map(s=>'<td>'+esc(s)+'</td>').join('')+'</tr>';
  }).join('')||'<tr><td colspan="8">没有符合条件的残基</td></tr>';
  $('page-info').textContent=filtered.length?'第 '+(page*pageSize+1)+'–'+(page*pageSize+slice.length)+' 条，共 '+filtered.length+' 条':'0 条';
  $('prev').disabled=page===0;$('next').disabled=(page+1)*pageSize>=filtered.length;
}
function selectionInfo(){
  const u=chosen,a=residue(u),found=center();
  $('position').value=u??'';
  $('picked').textContent=u?seq[u-1]+u+' · '+(a?(a.counts[j]?'可及':'该尺度未触及')+' · '+a.counts[j]+'/'+a.atoms.length+' 原子':statusNames[coord(u)])+($('witness').checked&&a?(found?' · 探针中心对应 '+found.atom:' · 当前选择无可及探针中心'):''):'';
  $('atom-scroll').hidden=!a;
  $('atom-caption').textContent=!u?'在三维结构、热图或残基表中选择位点后查看。':state().name+' · '+seq[u-1]+u+' · '+statusNames[coord(u)]+(a?.missing.length?'（缺 '+a.missing.join('、')+'）':'')+(a?' · '+rs[j]+' Å。点击原子查看其探针位置。':'。');
  $('atoms').innerHTML=a?a.atoms.map(at=>'<tr class="'+(atomName===at[0]?'selected':'')+'"><td><button data-atom="'+esc(at[0])+'">'+esc(at[0])+'</button></td><td>'+esc(at[1])+'</td><td>'+at[2].toFixed(2)+'</td><td>'+((at[3]&(1<<j))?'可及':'该尺度未触及')+'</td><td>'+bandLabel(bandFromMask(at[3]))+'</td></tr>').join(''):'';
}
function pick(u,zoom=true,style=false){
  if(!Number.isInteger(u)||u<1||u>seq.length)return;
  chosen=u;atomName=null;highlightPos=u;
  const index=filtered.indexOf(u);if(index>=0)page=Math.floor(index/pageSize);
  refresh(style,zoom);
}
const view=window.makeSpatialViewer($('view'),{state,residue,color,center,pick,selection:()=>chosen,atom:()=>atomName,radius:()=>rs[j],rep:()=>$('rep').value,witness:()=>$('witness').checked});
function refresh(style=true,zoom=false){
  topStats();legend();heat();profile();histogram();rows();selectionInfo();view.draw(style,zoom);
}
function environment(){
  const s=state();$('context-title').textContent=s.name+' · '+s.target+' 链';
  $('context').textContent=s.components||s.description+'。统计 '+s.target+' 链。';
  if(/^https?:\/\//.test(s.source||'')){const a=document.createElement('a');a.href=s.source;a.target='_blank';a.rel='noreferrer';a.textContent='实验条目 ↗';$('context-title').append(' · ',a)}
  $('layers').replaceChildren(Object.assign(document.createElement('legend'),{textContent:'环境组分'}));
  s.groups.forEach((g,i)=>{const lab=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=true;input.dataset.group=i;
    input.onchange=()=>view.draw(true,false);lab.append(input,document.createTextNode(' '+g.name+'（'+g.chains.join('、')+'）'));$('layers').append(lab)});
}
function setRadius(k){j=k;$('radius').value=String(j);page=0}
states.forEach((s,i)=>$('state').add(option(i,s.name+' · '+s.description)));
rs.forEach((r,i)=>$('radius').add(option(i,r+' Å')));$('radius').value=String(j);$('position').max=seq.length;
$('heat-key').innerHTML=[[palette.hit,'可及'],[palette.no,'该尺度未触及'],[palette.missing,'已登记无坐标'],[palette.outside,'构建体外']].map(v=>key(...v)).join('');
$('state').onchange=()=>{ci=Number($('state').value);atomName=null;page=0;environment();refresh(true,!!chosen)};
$('radius').onchange=()=>{setRadius(Number($('radius').value));refresh()};
$('metric').onchange=()=>{topStats();legend();view.draw(true,false)};
$('rep').onchange=()=>view.draw(true,false);
$('witness').onchange=()=>{selectionInfo();view.draw(false,false)};
$('range').onchange=heat;$('denom').onchange=profile;
for(const name of ['search','filter','sort'])$(name).addEventListener(name==='search'?'input':'change',()=>{page=0;rows()});
$('prev').onclick=()=>{page--;rows()};$('next').onclick=()=>{page++;rows()};
$('rows').onclick=e=>{const tr=e.target.closest('tr[data-u]');if(tr)pick(+tr.dataset.u)};
$('atoms').onclick=e=>{const b=e.target.closest('[data-atom]');if(b){atomName=b.dataset.atom;$('witness').checked=true;selectionInfo();view.draw(false,false)}};
$('locate').onclick=()=>{const input=$('position');if(input.value&&input.checkValidity())pick(Number(input.value));else input.reportValidity()};
$('position').onkeydown=e=>{if(e.key==='Enter')$('locate').click()};
$('clear').onclick=()=>{chosen=null;atomName=null;highlightPos=null;$('hover').textContent='点击热图联动三维结构，或在上方输入位点编号。';refresh(false);view.reset()};
$('reset').onclick=()=>view.reset();
$('heat').onmousemove=e=>{const v=hitAt(e);if(v)heatText(...v)};
$('heat').onclick=e=>{const v=hitAt(e);if(v){setRadius(v[1]);heatText(...v);pick(v[0],true,true)}};
$('heat').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(e.key))return;e.preventDefault();
  const [lo,hi]=heatRange();highlightPos=Math.max(lo,Math.min(hi,(highlightPos??chosen??lo)+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)));
  if(e.key==='ArrowUp'||e.key==='ArrowDown')setRadius(Math.max(0,Math.min(rs.length-1,j+(e.key==='ArrowUp'?-1:1))));
  heatText(highlightPos,j);if(e.key==='Enter')pick(highlightPos);else refresh();
};
$('profile').onclick=e=>{if(e.target.dataset.radius!==undefined){setRadius(+e.target.dataset.radius);refresh()}};
$('params').textContent='本项目采用 '+rs.join('、')+' Å 球形探针，网格间距 '+d.step+' Å，接触容差 '+(Math.sqrt(3)*d.step).toFixed(3)+' Å。原子半径、结构文件摘要和软件版本见计算参数。';
$('downloads').innerHTML=[['residues.csv','逐残基（全长 × 全半径）'],['atoms.csv','逐原子与探针中心'],['summary.csv','两环境统计'],['parameters.json','计算参数'],...states.map(s=>[s.key+'_context.pdb',s.name+' 环境坐标（PDB）'])].map(([f,label])=>'<a download href="interfaces/analysis/spatial_multiscale/'+encodeURIComponent(f)+'">'+esc(label)+' ↓</a>').join('');
environment();refresh();new ResizeObserver(()=>heat()).observe($('heat').parentElement);
})();
