'use strict';
const $=s=>document.getElementById(s),root=$('root');
const colors={'海蓝':['#103e4a','#12677d','#84c9c9'],'苔绿':['#15453e','#367862','#b9d7a5'],'朱砂':['#70382f','#b85434','#efbf8c']};
const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[a]));
const cash=v=>'¥'+(v/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const field=(label,html)=>'<label class="field"><span>'+label+'</span>'+html+'</label>';
const opt=(opts,v)=>opts.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('');
const pill=(s,cls='')=>'<span class="pill '+cls+'">'+esc(s)+'</span>';
const form=$('sheet'),modal=$('modal'),note=$('notice');
let db,page,active=0,art,work={code:'J1',line:'0.85',depth:'1.2',width:'38'},prompt='月光下的远山与海浪，海蓝釉面';
let checking=0,toastTimer,uid=0,submit,refNote='',modelInfo='',previewMode=false,filter='',query='',filterScope='';
const change=(id,fn)=>$(id).onchange=fn,click=(id,fn)=>$(id).onclick=fn;
function alertUser(message){clearTimeout(toastTimer);note.hidden=false;note.textContent=message;toastTimer=setTimeout(()=>note.hidden=true,4300)}
async function api(name,data){
 const opts=data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{};
 const r=await fetch('/api/'+name,opts),j=await r.json();
 if(!r.ok)throw Error(j.error||'请求失败');return j
}
function openDialog(title,html,label,fn){
 $('sheetTitle').textContent=title;$('fields').innerHTML=html;$('confirm').textContent=label;$('warning').textContent='';
 submit=fn;modal.showModal()
}
click('close',()=>modal.close());click('cancel',()=>modal.close());
form.onsubmit=async e=>{
 e.preventDefault();if($('confirm').disabled)return;
 $('confirm').disabled=true;$('warning').textContent='';
 try{await submit(Object.fromEntries(new FormData(form)));modal.close()}
 catch(err){$('warning').textContent=err.message}
 finally{$('confirm').disabled=false}
};
function target(pageName){
 if(location.hash==='#'+pageName)show();else location.hash=pageName
}
async function refresh(){
 db=await api('catalog');
 $('total').textContent=db.assets.length;
 $('pending').textContent=db.orders.filter(o=>!['已分成','已退款'].includes(o.stage)).length;
 if(!art)art={...db.assets.find(a=>a.id===1)}
}
function head(title,subtitle,number,cmd=''){
 return '<div class="top"><div><div class="toplabel">0'+number+' &nbsp; / &nbsp; '+subtitle+'</div><h1>'+title+'</h1></div>'+cmd+'</div>'
}
function show(){
 page=location.hash.slice(1)||'design';if(!['design','library','orders','checks'].includes(page))page='design';
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+page));
 ({design:studio,library,orders,checks})[page]();window.scrollTo(0,0)
}
const series=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
function engraving(a,wood){
 const n=a.folds,turn=360/n;
 if(a.family==='波心'){
  let d=series(9,i=>'<path d="M-194 '+(66+i*14)+'Q-85 '+(-59+i*10)+' 6 '+(21+i*14)+'T189 '+(7+i*14)+'" fill="none" stroke-width="'+(i===0?5:2.5)+'"/>');
  d+='<path d="M-179 69L-88 -60L-43 -21L-5 -78L68 -2L97 -47L193 57V178H-187Z" opacity=".55" stroke-width="3" fill="none"/>';
  d+='<circle cx="54" cy="-75" r="33" stroke="none"/>';
  d+=series(n,j=>'<path d="M-43 '+(-123+j*6)+'Q-60 '+(-126+j*6)+' -91 '+(-115+j*6)+'" stroke-width="1.2" fill="none"/>');
  return d+series(n*4,k=>'<path d="M0 -141v'+(k%4===0?'10':'5')+'" transform="rotate('+(k*90/n)+')"/>')
 }
 const shape={
  '花轮':'<path d="M0 0 Q-52 -78 0 -132 Q52 -78 0 0Z" fill-opacity=".10" stroke-width="2.7"/><path d="M0 -40V-115M0 -66L-11 -77 M0 -87L9 -95" stroke-width="2"/><circle cy="-136" r="2.7"/>',
  '星轨':'<path d="M-6 -47L0 -130L6 -47L0 -16Z" stroke-width="2" fill-opacity=".6"/><circle cy="-139" r="3.2"/>',
  '回纹':'<path d="M0 -24L-13 -73L0 -130L16 -88L-4 -78L0 -107L28 -70L0 -24Z" stroke-width="3" fill="none"/>'
 }[a.family];
 return series(n,i=>'<g transform="rotate('+(turn*i)+')">'+shape+'</g>')+'<circle r="20" stroke-width="4" fill="none"/><circle r="11" stroke="none"/>'
}
function renderPiece(a,wood=false){
 const n='f'+(++uid),fill=k=>'url(#'+n+k+')',ref=k=>'id="'+n+k+'"';
 const [lo,mid,hi]=colors[a.hue],gold=wood?['#552919','#a86337','#eab77a']:['#804218','#db9443','#fff1ab'];
 const stops=(x,y,z)=>'<stop stop-color="'+x+'"/><stop offset=".46" stop-color="'+y+'"/><stop offset="1" stop-color="'+z+'"/>';
 const metal=[gold[0],gold[2],gold[1],gold[2],gold[0],gold[1]].map((x,i)=>'<stop offset="'+(i/5)+'" stop-color="'+x+'"/>').join('');
 const chain=wood?'':series(16,i=>[-1,1].map(d=>'<ellipse cx="'+(360+d*(6+i*8))+'" cy="'+(132-i*13)+'" rx="5" ry="10" fill="none" stroke="'+fill('edge')+'" stroke-width="3.6" transform="rotate('+(-d*31)+' '+(360+d*(6+i*8))+' '+(132-i*13)+')"/>').join(''))+
 '<ellipse cx="360" cy="120" rx="15" ry="24" fill="none" stroke="'+fill('edge')+'" stroke-width="8"/><path d="M347 130h26l10 37h-46Z" fill="'+fill('edge')+'"/>';
 const grooves=wood?series(80,i=>'<path d="M-185 '+(-157+i*4)+'q80 -18 182 0t205 -4" stroke="#5c321e" stroke-opacity="'+(.05+.09*(i%4)/4)+'" fill="none" stroke-width="'+(i%3+1)+'"/>'):'';
 return '<svg viewBox="0 0 720 555" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(a.family)+'纹样样品"><defs>'+
 '<radialGradient '+ref('room')+' cx="23%" cy="13%" r="106%">'+stops('#315f57','#1d4743','#0b2427')+'</radialGradient>'+
 '<linearGradient '+ref('edge')+' x1="0" y1="0" x2="1" y2=".7">'+metal+'</linearGradient>'+
 '<linearGradient '+ref('face')+' x2="1" y2="1">'+stops(wood?'#e0aa74':hi,wood?'#ba7a4a':mid,wood?'#784121':lo)+'</linearGradient>'+
 '<linearGradient '+ref('shine')+' x1="0" y1="0" x2=".75" y2="1"><stop stop-color="white" stop-opacity=".52"/><stop offset=".51" stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="white" stop-opacity=".1"/></linearGradient>'+
 '<radialGradient '+ref('shadow')+'><stop offset=".46" stop-color="#06151a" stop-opacity=".9"/><stop offset="1" stop-color="#051616" stop-opacity="0"/></radialGradient>'+
 '<clipPath '+ref('trim')+'><circle r="145"/></clipPath></defs>'+
 '<path d="M0 0H720V555H0Z" fill="'+fill('room')+'"/>'+
 series(26,i=>'<path d="M'+(-400+i*19)+' 555Q'+(-30+i*22)+' '+(452-i*6)+' '+(122+i*19)+' 0M'+(299+i*19)+' 555Q'+(651+i*8)+' 352 824 '+(38+i*15)+'" fill="none" stroke="#cfdfa3" stroke-width=".9" opacity=".065"/>')+
 '<ellipse cx="394" cy="346" rx="239" ry="211" fill="'+fill('shadow')+'"/>'+
 '<g transform="rotate(-12 360 289)">'+chain+'<g transform="translate(360 '+(wood?'280':'299')+') rotate(12) skewX(-4) scale(1 .966)">'+
 '<circle r="172" cx="4" cy="8" fill="'+gold[0]+'"/><circle r="173" fill="'+fill('edge')+'"/><circle r="164" fill="'+gold[0]+'"/><circle r="161" fill="'+fill('face')+'"/><circle r="153" fill="none" stroke="'+fill('edge')+'" stroke-width="3"/>'+
 '<g clip-path="'+fill('trim')+'">'+grooves+'<g transform="translate(1 2)" stroke-width="2" stroke="#342414" fill="#342414" opacity=".61">'+engraving(a,wood)+'</g><g fill="'+(wood?lo:gold[2])+'" stroke="'+(wood?mid:gold[2])+'" stroke-width="2">'+engraving(a,wood)+'</g></g>'+
 '<circle r="165" fill="'+fill('shine')+'"/>'+
 series(72,i=>'<circle r="'+(i%6===0?1.66:.74)+'" cy="-168" transform="rotate('+5*i+')" fill="'+gold[0]+'"/>')+'</g></g></svg>'
}
function flags(list,active,attr,colorsOnly=false){
 return list.map(s=>'<button class="chip '+(active===s?'on':'')+'" data-'+attr+'="'+esc(s)+'" aria-pressed="'+(active===s)+'">'+(colorsOnly?'<i class="swatch" style="background:'+colors[s][1]+'"></i>':'')+esc(s)+'</button>').join('')
}
function dryChange(changes){
 art={...art,...changes};delete art.id;art.title=art.family+' · '+art.hue;art.source='岸作自制参数纹样';art.scope='改编与商业生产'
}
const price=(code=work.code)=>cash(db.cells[code].unit_cents);
function studio(){
 const c=db.cells[work.code],wood=c.sector==='木作';
 root.innerHTML=head('纹样设计台','Design studio',1,'<span class="fine">01 &nbsp; 设计 &nbsp; › &nbsp; 02 &nbsp; 授权 &nbsp; › &nbsp; 03 &nbsp; 预订 &nbsp; › &nbsp; 04 &nbsp; 派单</span>')+
 '<div class="work"><div class="stack">'+
 '<div class="stage"><div class="stamp"><span>SHORELAB &nbsp; / &nbsp; '+(wood?'WOOD':'METAL')+'</span><span>'+(art.id?'M / '+String(art.id).padStart(3,'0'):'STUDY &nbsp; / &nbsp; 01')+'</span></div><div id="hero">'+renderPiece(art,wood)+'</div><div class="engrave"><strong>'+esc(art.title)+'</strong><button id="export">↓ &nbsp; 导出样图</button></div></div>'+
 '<div class="band"><div><small>演示材质</small><b>'+(wood?'胡桃木 · 纹盘':'鎏金 · 圆坠')+'</b></div><div><small>单件参考价</small><b>'+price()+'</b></div><div><small>模拟工期</small><b>'+c.days+' 天</b></div></div>'+
 '<div class="line"><h3>同色系变体</h3><small>选一个继续调整</small></div><div class="shapes">'+db.families.map(f=>'<button class="thumb '+(f===art.family?'on':'')+'" data-family="'+f+'">'+renderPiece({...art,family:f},wood)+'<span>'+f+'</span></button>').join('')+'</div></div>'+
 '<aside class="panel"><section><div class="line"><h3>灵感与纹样</h3>'+pill('本地近邻匹配')+'</div>'+
 '<div class="row"><input class="grow" aria-label="灵感描述" maxlength="140" id="idea" value="'+esc(prompt)+'"><button id="generate" class="primary">生成变体</button></div>'+
 '<details><summary class="mini">用参考图匹配釉色</summary><div class="stack">'+field('只在浏览器采样，不上传文件','<input type="file" id="photo" accept="image/png,image/jpeg,image/webp">')+'</div></details>'+
 (refNote||modelInfo?'<p class="mini">'+esc(refNote||modelInfo)+'</p>':'')+
 '<div class="group">'+flags(db.families,art.family,'family')+'</div>'+
 '<div class="group">'+flags(db.colors,art.hue,'hue',true)+'</div>'+
 '<div class="row"><label class="mini" for="folds">纹样密度</label><input type="range" class="grow" min="4" max="18" value="'+art.folds+'" id="folds"><b id="foldnum" class="serial">'+art.folds+'</b></div></section>'+
 '<section><div class="line"><h3>工艺与尺寸</h3><small>单位 mm</small></div>'+
 '<select id="cell" aria-label="选择工艺">'+Object.values(db.cells).map(w=>'<option value="'+w.code+'" '+(work.code===w.code?'selected':'')+'>'+w.sector+'  ·  '+w.process+'　/　'+w.cell+'</option>').join('')+'</select>'+
 '<div class="fields">'+[['line','线宽'],['depth','加工深度'],['width','外径']].map(([k,v])=>field(v,'<input id="d'+k+'" type="number" step=".01" min=".01" max="1000" value="'+esc(work[k])+'">')).join('')+'</div>'+
 '<div id="assessment" aria-live="polite"></div></section>'+
 '<section><div class="line"><span class="mini">'+(art.id?'已入库 · '+esc(art.scope):'新版本 · 需登记来源')+'</span><small>'+esc(c.quality)+'</small></div>'+
 '<div class="actions"><button id="save" class="quiet">'+(art.id?'另存纹样':'授权入库')+'</button><button id="buy" class="primary" disabled>模拟预订 →</button></div>'+
 '<p class="mini">样图供比较纹样和用色。规则检验使用录入的尺寸，不依据图片推算。这里只能登记自制或已有许可的样品。</p></section></aside></div>';
 $('idea').oninput=e=>prompt=e.target.value;
 click('generate',async()=>{
   const button=$('generate');button.disabled=true;
   try{
    const r=await api('idea',{prompt});
    if(page!=='design')return;
    dryChange({family:r.family,hue:r.hue,folds:r.folds});refNote='';
    modelInfo=r.matches.length?'最相近的样本「'+r.matches[0].example+'」，相似度 '+Math.round(100*r.matches[0].similarity)+'%。可继续调整。':'没有匹配样本，使用默认方案。';
    studio()
   }catch(e){button.disabled=false;alertUser(e.message)}
 });
 $('idea').onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)$('generate').click()};
 root.querySelectorAll('[data-family],[data-hue]').forEach(btn=>btn.onclick=()=>{
   dryChange(btn.dataset.family?{family:btn.dataset.family}:{hue:btn.dataset.hue});modelInfo=refNote='';studio()
 });
 const slider=$('folds');
 slider.oninput=()=>{$('foldnum').textContent=slider.value;$('hero').innerHTML=renderPiece({...art,folds:Number(slider.value)},wood)};
 slider.onchange=()=>{dryChange({folds:Number(slider.value)});studio()};
 change('cell',e=>{
   const code=e.target.value,cell=db.cells[code];work={code,line:cell.line_min,depth:String(Math.min(1.4,Number(cell.depth_max))),width:cell.sector==='木作'?'105':'38'};studio()
 });
 for(let k of ['line','depth','width'])$('d'+k).oninput=e=>{work[k]=e.target.value;review()};
 change('photo',async e=>{
  const file=e.target.files[0];if(!file)return;
  if(file.size>6*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){alertUser('请选择 6 MB 以内的 PNG、JPEG 或 WebP 图片');return}
  try{
    const bitmap=await createImageBitmap(file,{resizeWidth:32,resizeHeight:32}),canvas=document.createElement('canvas');
    canvas.width=canvas.height=32;const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);bitmap.close();
    const data=ctx.getImageData(0,0,32,32).data,center=[0,0,0];let count=0;
    for(let k=0;k<data.length;k+=4){if(data[k+3]<180)continue;for(let i=0;i<3;i++)center[i]+=data[k+i];count++}
    if(!count)throw Error();
    const dist=name=>Math.hypot(...center.map((n,j)=>n/count-parseInt(colors[name][1].slice(1+2*j,3+2*j),16)));
    const hue=[...db.colors].sort((a,b)=>dist(a)-dist(b))[0];
    if(page!=='design')return;
    dryChange({hue});refNote='参考图已在本地取色，最近的样色是「'+hue+'」。未保存图片。';modelInfo='';studio()
  }catch{alertUser('图像无法识别，或没有足够的不透明像素')}
 });
 click('export',()=>{
  const a=document.createElement('a'),content=$('hero').querySelector('svg').outerHTML;
  a.href=URL.createObjectURL(new Blob([content],{type:'image/svg+xml;charset=utf-8'}));a.download='shorelab-motif.svg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 });
 click('save',saveAsset);click('buy',buy);
 review()
}
async function review(){
 let token=++checking;
 $('buy').disabled=true;
 try{
  const r=await api('check',{spec:work});
  if(token!==checking||page!=='design')return;
  const ok=r.ok,c=r.cell;
  $('assessment').innerHTML=ok?'<div class="notice"><b>✓　尺寸通过初检</b><p>线宽 ≥ '+c.line_min+'，深度 ≤ '+c.depth_max+'，外径 ≤ '+c.width_max+'。派单前仍需复核。</p></div>':
  '<div class="blocker"><b>需调整 '+r.issues.length+' 项</b>'+r.issues.map(o=>'<p>'+esc(o.finding)+'，'+esc(o.fix)+'</p>').join('')+'</div>';
  $('buy').disabled=!ok||!art.id||art.scope==='仅展示';
  if(ok&&art.scope==='仅展示')$('assessment').innerHTML+='<div class="hint">本纹样仅展示，不允许生产。</div>'
 }catch(e){if(token===checking&&page==='design')$('assessment').innerHTML='<div class="blocker">'+esc(e.message)+'</div>'}
}
function saveAsset(){
 const token=crypto.randomUUID();
 openDialog('登记新纹样',field('纹样名','<input name="title" maxlength="32" required value="'+esc(art.title)+'">')+
 field('授权来源','<input name="source" required maxlength="120" placeholder="例如 自制演示纹样 05">')+
 field('使用范围','<select name="scope" required><option value="">请选择范围</option>'+opt(db.scopes)+'</select>')+
 '<p class="mini">只写虚构的来源编号，不填写个人信息。登记内容会随订单留存。</p>','登记入库',
 async values=>{
   const r=await api('save',{token,...values,family:art.family,hue:art.hue,folds:art.folds});
   art=r;await refresh();studio();alertUser('已保存 '+r.title+' · M'+String(r.id).padStart(3,'0'))
 })
}
function buy(){
 const token=crypto.randomUUID();
 openDialog('新建模拟预订','<div class="notice">'+esc(art.title)+' · '+esc(db.cells[work.code].process)+' · '+price()+' / 件</div>'+
 field('共创模式','<select name="mode" id="mode">'+opt(art.scope==='商业生产'?[db.modes[0]]:db.modes)+'</select>')+
 '<div id="personal" hidden>'+field('定制说明','<input name="notes" id="notes" maxlength="64" placeholder="仅使用虚构要求">')+'</div>'+
 field('预订数量','<input id="amount" type="number" min="1" max="30" step="1" name="qty" required value="1">')+
 '<p id="cost"></p><p class="mini">联名限量版每个纹样最多 12 件，每单 1 件。此操作只写本机模拟账本，不收款。</p>','建立模拟订单',async v=>{
   const o=await api('order',{token,...v,qty:Number(v.qty),asset:art.id,spec:work});
   active=o.id;await refresh();target('orders');alertUser('预订已记录，请制作工艺单')
 });
 const calc=()=>{$('cost').textContent='模拟合计　'+cash(Number($('amount').value)*db.cells[work.code].unit_cents)};
 change('mode',e=>{
   const v=e.target.value;$('personal').hidden=v!=='参与定制';$('notes').required=v==='参与定制';
   $('amount').max=v==='联名限量'?'1':'30';$('amount').readOnly=v==='联名限量';if($('amount').readOnly)$('amount').value='1';calc()
 });
 $('amount').oninput=calc;calc()
}
function library(){
 root.innerHTML=head('纹样与授权','Pattern archive',2,'<button class="primary" id="back">回到设计台</button>')+
 '<div class="tools"><input id="q" aria-label="检索纹样" placeholder="检索名称、颜色、来源或编号" value="'+esc(query)+'"><select id="scope" aria-label="授权筛选"><option value="">全部使用范围</option>'+opt(db.scopes,filterScope)+'</select><div id="filters" class="group">'+flags(['全部',...db.families],filter||'全部','family')+'</div></div><div class="cards" id="cards"></div>';
 function cards(){
  const found=db.assets.filter(a=>(!filterScope||a.scope===filterScope)&&(!filter||a.family===filter)&&[a.title,a.family,a.hue,a.source,'M'+String(a.id).padStart(3,'0')].join(' ').toLowerCase().includes(query.toLowerCase().trim()));
  $('cards').innerHTML=found.map(a=>'<article class="card">'+renderPiece(a)+'<div class="stack"><div class="line"><h3>'+esc(a.title)+'</h3>'+pill(a.scope,a.scope==='仅展示'?'warn':'')+'</div><p class="wrap">M'+String(a.id).padStart(3,'0')+' · '+esc(a.family)+' · '+esc(a.hue)+' · '+a.folds+' 档<br>来源　'+esc(a.source)+'</p><button class="quiet" data-open="'+a.id+'">在设计台打开 ↗</button></div></article>').join('')||'<div class="empty">没有符合筛选条件的纹样</div>';
  $('cards').querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>{
   art={...db.assets.find(a=>a.id===Number(b.dataset.open))};refNote=modelInfo='';target('design')
  })
 }
 $('q').oninput=e=>{query=e.target.value;cards()};
 change('scope',e=>{filterScope=e.target.value;cards()});
 $('filters').querySelectorAll('button').forEach(b=>b.onclick=()=>{filter=b.dataset.family==='全部'?'':b.dataset.family;library()});
 click('back',()=>target('design'));cards()
}
function checks(){
 const cases=db.cases,cells=Object.values(db.cells),good=cases.filter(x=>x.pass).length;
 root.innerHTML=head('工艺核验','Capability matrix',4,pill(good+' / '+cases.length+' 样例与预期一致',good===cases.length?'':'warn'))+
 '<div class="stack"><div class="panel stack"><h3>设备能力表</h3><p>这些阈值都是虚构的演示参数，用来展示设备能力如何影响决策。改动 workcells.csv 并重启服务即可更新数据。</p><div class="gridscroll"><table><thead><tr><th>设备</th><th>工艺</th><th>最小线宽</th><th>最大加工深度</th><th>最大外径</th><th>演示工期</th><th>质检要求</th></tr></thead><tbody>'+
 cells.map(c=>'<tr>'+[c.code+' · '+c.cell,c.process,c.line_min+' mm',c.depth_max+' mm',c.width_max+' mm',c.days+' 天',c.quality].map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+
 '</tbody></table></div></div><div class="panel stack"><h3>12 组独立输入与预期</h3><p>规则按含边界值比较。每条记录都可以带回设计台，查看建议并调整参数。</p><div class="gridscroll"><table><thead><tr><th>编号</th><th>工艺</th><th>线宽 / 深度 / 外径（mm）</th><th>预期</th><th>实测</th><th>比对</th><th>操作</th></tr></thead><tbody>'+
 cases.map((r,i)=>'<tr><td>'+esc(r.case)+'</td><td>'+esc(db.cells[r.code].process)+'</td><td>'+esc([r.line,r.depth,r.width].join(' / '))+'</td><td>'+resultLabel(r.expected)+'</td><td>'+resultLabel(r.actual)+'</td><td>'+pill(r.pass?'一致':'不符',r.pass?'':'warn')+'</td><td><button class="link" data-case="'+i+'">带入设计台</button></td></tr>').join('')+
 '</tbody></table></div></div></div>';
 root.querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>{
  const {code,line,depth,width}=cases[b.dataset.case];work={code,line,depth,width};target('design')
 })
}
function resultLabel(x){return esc(x.split('+').map(v=>({line:'线宽',width:'外径',depth:'深度',ok:'通过'})[v]||v).join('、'))}
const idOf=o=>'SL-'+String(o.id).padStart(4,'0');
const table=list=>'<dl>'+list.filter(x=>x).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd>').join('')+'</dl>';
function orders(){
 root.innerHTML=head('生产单与台账','Order ledger',3,'<button class="quiet" id="reload">刷新台账</button>');
 click('reload',async()=>{await refresh();orders()});
 if(db.orders.length===0){
   root.insertAdjacentHTML('beforeend','<div class="empty"><h2>暂无模拟订单</h2><p>选择具备生产许可的纹样，核对设备参数，再从设计台模拟预订。</p><button class="primary" id="newOrder">去设计台</button></div>');
   click('newOrder',()=>target('design'));return
 }
 const o=db.orders.find(x=>x.id===active)||db.orders[0],a=o.asset,s=o.check.spec,c=o.check.cell;
 const phase=o.resume||o.stage;
 const steps=db.stages;
 let acts=db.actions[o.stage]?[db.actions[o.stage][0],'提出争议']:[];
 if(o.stage==='争议冻结')acts=['恢复履约','全额退款'];
 if(['已预订','工艺单就绪'].includes(o.stage))acts.push('全额退款');
 if(o.stage==='生产中')acts.push('质检退回');
 const shell='<div class="split"><div class="dock">'+db.orders.map(x=>
 '<button class="order '+(x.id===o.id?'on':'')+'" data-order="'+x.id+'"><span class="line"><b>'+idOf(x)+'</b>'+pill(x.stage,x.stage==='争议冻结'?'warn':'')+'</span><span class="wrap">'+esc(x.asset.title)+' × '+x.qty+'</span><span class="mini">'+esc(x.mode)+' · '+cash(x.cents)+'</span></button>').join('')+
 '</div><article class="panel"><section><div class="line"><h2>'+idOf(o)+'</h2>'+pill(o.stage,o.stage==='争议冻结'||o.stage==='已退款'?'warn':'')+'</div>'+
 '<div class="lead">'+renderPiece(a,c.sector==='木作')+'<div class="stack"><h3>'+esc(a.title)+' · '+esc(o.mode)+'</h3><p>'+esc(c.process)+' × '+o.qty+' &nbsp; / &nbsp; 模拟金额 <strong>'+cash(o.cents)+'</strong><br>预计交期 '+esc(o.due)+'</p></div></div>'+
 '<div class="steps">'+steps.map((v,i)=>'<div class="step '+(i<=steps.indexOf(phase)?'ok':'')+'">'+(v==='工艺单就绪'?'已制单':v)+'</div>').join('')+'</div>'+
 (acts.length?'<div class="actions">'+acts.map((v,j)=>'<button class="'+(j?'quiet':'primary')+(v==='全额退款'?' risk':'')+'" data-act="'+v+'">'+v+(j?'':' →')+'</button>').join('')+'</div>':'')+
 (o.stage==='争议冻结'?'<div class="blocker">履约暂停。处理争议后才可继续。</div>':'')+
 '</section><section><div class="line"><h3>工艺与授权快照</h3><span class="fine">'+esc(o.sheet||'未制单')+'</span></div>'+
 table([['纹样来源',a.source],['使用范围',a.scope],['纹样配置',a.family+' / '+a.hue+' / '+a.folds+' 档'],['线宽 / 深度',s.line+' / '+s.depth+' mm'],['外径',s.width+' mm'],['设备',o.assignment||'待派单 · 推荐 '+c.cell],['质检项',c.quality],o.notes&&['定制说明',o.notes],o.edition&&['收藏编号',o.edition],o.shipment&&['模拟单号',o.shipment]])+
 '</section>'+(o.shares?'<section><h3>分成明细</h3>'+table(Object.entries(o.shares).map(([name,n])=>[name,cash(n)]))+'<p>总计 '+cash(Object.values(o.shares).reduce((x,y)=>x+y,0))+' · 仅模拟记账</p></section>':'')+
 (o.refund_cents?'<section><h3>已模拟退款 '+cash(o.refund_cents)+'</h3><p>此单已终结，不参与分成。</p></section>':'')+
 '<section><h3>操作记录</h3><div class="timeline">'+[...o.log].reverse().map(e=>'<div><time>'+new Date(e.at).toLocaleString('zh-CN',{hour12:false})+'</time><div class="wrap"><b>'+esc(e.action)+'</b>　'+esc(e.stage)+(e.memo?'<p>'+esc(e.memo)+'</p>':'')+'</div></div>').join('')+'</div></section></article></div>';
 root.insertAdjacentHTML('beforeend',shell);
 root.querySelectorAll('[data-order]').forEach(b=>b.onclick=()=>{active=Number(b.dataset.order);orders()});
 root.querySelectorAll('[data-act]').forEach(b=>b.onclick=()=>move(o,b.dataset.act))
}
function move(o,action){
 const token=crypto.randomUUID(),cell=o.check.cell;
 const reason={'派单':'模拟复核意见','提出争议':'争议原因','质检退回':'返工说明','恢复履约':'处理意见','全额退款':'退款原因'}[action];
 let html='<p>'+idOf(o)+' · '+esc(o.asset.title)+' × '+o.qty+' · '+cash(o.cents)+'</p>';
 if(action==='派单'){
  html+='<div class="notice">拟派至 '+esc(cell.cell)+'，'+esc(cell.process)+'。线宽 '+esc(o.check.spec.line)+' mm，深度 '+esc(o.check.spec.depth)+' mm，外径 '+esc(o.check.spec.width)+' mm。</div><label class="check"><input type="checkbox" name="review" required>已完成模拟工艺复核</label>'
 }
 if(action==='质检通过')html+='<label class="check"><input type="checkbox" name="qc" required>模拟核对已通过，'+esc(cell.quality)+'</label>';
 if(reason)html+=field(reason,'<input name="memo" maxlength="90" required placeholder="请输入虚构的演示说明">');
 if(action==='模拟分成'||action==='全额退款')html+='<div class="blocker">此步骤会终结本地演示订单，不产生任何实际收付款。</div>';
 openDialog(action,html,'确认'+action,async data=>{
   await api('move',{token,id:o.id,version:o.version,action,memo:data.memo,review:data.review==='on',qc:data.qc==='on'});
   active=o.id;await refresh();orders();alertUser('已记录 · '+action)
 })
}
window.addEventListener('hashchange',show);
window.addEventListener('unhandledrejection',e=>alertUser(e.reason?.message||'请检查本地服务'));
refresh().then(show).catch(e=>{root.textContent='无法连接。请用 app.py 启动本地服务。 '+e.message})

