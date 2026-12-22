import {updates,suggest} from './freshness.js';
import {preferred} from './binding.mjs';
import {isTrial,actor,render,sideFor,rowBy,stampFor,cameraFor,sideKey,description,label,bounds} from './render.js';
import {unavailableReason,meta,types,emptyFilter,filterCount,search,facets,models,heavy,markers,scopeKeys,weapons,weaponsOf,explain} from './find.js';
import {icon,btn,idAttr,sel,on,time,$,$$,esc,active,seq,options,toast,motion} from './ui.js';
import {poster,stopPreview,refreshPosters,wirePreviews} from './previews.js';
import {me,selected,change,refresh,ref,matches,unavailable,setItem,removeEntry} from './profile.js';
import {Studio,readyPose,precise,fullName} from './player.js';
import {overlays} from './panels.js';
import {present} from './stacks.js';
import {routeFor,materialRoute} from './routes.js';
const db=window.AWB, lib=db.rows, projects=lib.filter(r=>r.inProject||r.kind==='project');
const boot=new URLSearchParams(location.hash.slice(1));
const qs=t=>esc(t),projectOrder=[...new Set(projects.map(r=>r.pack))];
const state={
 f:emptyFilter(),view:boot.get('open')==='focus'?'focus':'gallery',workspace:'library',mode:'list',
 current:lib[0].id,results:[],lastLib:null,projectFilter:{person:'hero',weapon:'重锤',q:''},
 scroll:0,compareBack:null,studio:null,drawer:'',dialogFocus:null,mark:null,lastNoteId:null,project:'m3',
};

const shell='<div id="site"><nav class="site-nav"><div class="frame nav-in"><button class="brand" aria-label="AnimationWB 动作库" data-act="library"><img width="30" height="30" alt="" src="/icon.svg"><span>Animation<strong>WB</strong></span></button>'+
 '<div class="sections">'+btn('library','','动作库','nav-item')+btn('projects','','项目动作','nav-item')+'</div>'+
 '<div class="nav-end">'+btn('guide','book','制作指南','nav-link','','制作指南')+btn('mine','stack','我的清单','nav-link','','我的清单')+'</div></div></nav>'+
 '<div class="frame" id="freshness" role="status" hidden></div><main class="frame" id="page"></main><div id="selection"></div><div id="mark-tip"></div></div><dialog id="dialog"></dialog><div id="toast" role="status" aria-live="polite"></div>';
document.body.innerHTML=shell;
const base=$('#page'),header=$('.site-nav'),dlg=$('#dialog');
const at=(r)=>state.results.find(q=>q.r.id===r.id);
const checkState=updates(state,lib);
function toggleNav(){
 checkState();
 const lib=state.workspace==='library';$$('.sections button').forEach((n,i)=>n.setAttribute('aria-current',i===(lib?0:1)?'page':'false'));
 document.body.dataset.mode=state.mode;document.body.dataset.view=state.view;document.body.dataset.wb=state.workspace;
 document.title='AnimationWB · '+(lib?'动作库':'雾港信号')
}
function star(id){return btn('star','bookmark','','tool flagbtn',idAttr(id)+on(me.stars.includes(id)),me.stars.includes(id)?'取消收藏 '+rowBy(id)?.name:'收藏 '+rowBy(id)?.name)}
function pick(id){return btn('pick',me.picked.includes(id)?'check':'add','','tool pickbtn',idAttr(id)+on(me.picked.includes(id)),(me.picked.includes(id)?'取消选择 ':'挑选 ')+rowBy(id)?.name)}
function badges(){
 $$('.pickbtn,.flagbtn').forEach(el=>{
   const is=el.dataset.act==='pick',id=el.dataset.id,yes=(is?me.picked:me.stars).includes(id);
   const hint=(is?(yes?'取消选择 ':'挑选 '):(yes?'取消收藏 ':'收藏 '))+rowBy(id)?.name;
   el.setAttribute('aria-pressed',yes);el.title=hint;el.setAttribute('aria-label',hint);
   if(is){el.innerHTML=icon(yes?'check':'add');el.closest('.motion-card')?.classList.toggle('chosen',yes)}
 });
 const count=$('[data-act="mine"]');count.classList.toggle('filled',!!(me.picked.length+me.stars.length+me.notes.length+me.lists.length));
}
function summary(){
 const s=$('#selection'),show=state.workspace==='library'&&state.mode==='list'&&state.view==='gallery'&&me.picked.length;
 const mine=$('[data-act="mine"]');
 const hint=me.picked.length?'我的清单，已选 '+me.picked.length+' 个':'我的清单';
 mine.setAttribute('aria-label',hint);mine.title=hint;
 s.hidden=!show;document.body.classList.toggle('selecting',!!show);
 if(!show){s.innerHTML='';return}
 const refs=me.picked.filter(id=>!unavailable(id)),many=refs.length>1;
 const stack=refs.slice(0,3).map(id=>poster(rowBy(id),'tiny','',selected(id))).join('');
 s.innerHTML='<div class="shelf"><button class="picked-shelf" data-act="selection"><span class="minis">'+stack+'</span>已选 '+me.picked.length+' 个'+icon('down',14)+'</button><i></i>'+
  (many?btn('compare-chosen','comp','对照','shelf-btn'):'')+btn('save-list','save','存清单','shelf-btn')+btn('handoff','go','给项目','shelf-primary')+btn('clear-picked','x','','tool shelf-btn','','清空挑选')+'</div>';
 refreshPosters()
}
function searchbox(placeholder,value,key='query'){
 return '<label class="search">'+icon('search',19)+'<input type="search" autocomplete="off" data-key="'+key+'" value="'+esc(value)+'" aria-label="'+esc(placeholder)+'" placeholder="'+esc(placeholder)+'"><button class="tool clear" data-act="clear-query" title="清空搜索" type="button" '+(!value?'hidden':'')+'>'+icon('x',16)+'</button></label>'
}
function filterBar(){
 let f=state.f,c=filterCount(f);
 const wd=f.weapon.length===1?f.weapon[0]:f.weapon.length?'武器 '+f.weapon.length:'武器';
 return '<section class="library-tools"><div class="toolbar">'+searchbox('搜索动作、武器或特征',f.q)+
    '<div class="filter-tools">'+btn('weapon','',wd,'sub drop short'+(f.weapon.length?' tinted':''))+
    btn('model-filter','',models[f.model]||'模型','sub drop short'+(f.model?' tinted':''))+
    btn('filters','filter','筛选'+(c?' '+c:''),'sub'+(c?' tinted':''),'','筛选')+'</div><div class="flex"></div>'+
    btn('fav','bookmark','已收藏','fav sub',on(f.fav),'只看已收藏')+
    '<div class="switch" aria-label="查看方式">'+btn('gallery','tiles','画廊','',on(state.view==='gallery'),'画廊')+btn('focus','side','逐个看','',on(state.view==='focus'),'逐个看')+'</div></div>'+
    '<div class="slicers"><div class="categories scroller">'+[...types,'重武器'].map(t=>btn('type','',t,'category','data-type="'+t+'"'+on(f.type===t))).join('')+'</div>'+
    '<div class="card-count"></div></div></section>'
}
function duration(r,m){
 const t=meta(m?.side||sideFor(r))?.duration||r.duration;return t?t.toFixed(2)+' 秒':''
}
function targetChoice(q){
 let r=q.r,s={...q.side};
 if(state.f.model&&r.models.includes(state.f.model))s.model=state.f.q.includes('试套')?state.f.model:preferred(r,state.f.model);
 return s
}
function usedSide(id){
 if(state.studio?.ready&&state.studio.p.sides[0].id===id)return {...state.studio.p.sides[0]};
 const q=at(rowBy(id));
 return q?targetChoice(q):sideFor(rowBy(id))
}
function card(q){
 const {r,moment}=q;
 const side=targetChoice(q),title=label(side);
 const badge=isTrial(r,side.model)?'<span class="status-tag transfer">试套</span>':state.f.model&&!r.models.includes(state.f.model)?'<span class="status-tag">原'+(r.kind==='proxy'?'骨架 · 仅供参考':'模型')+'</span>':r.kind==='proxy'?'<span class="status-tag">骨架 · 仅供参考</span>':r.kind==='project'?'<span class="status-tag from-project">雾港信号</span>':'';
 const momentStr=moment?'<span class="result-jump">'+icon('focus',13)+esc(moment.label)+' '+time(moment.at)+' 秒</span>':'';
 return '<article class="motion-card'+(me.picked.includes(r.id)?' chosen':'')+'" data-motion="'+r.id+'">'+
  '<button class="open-card" data-act="open" data-id="'+r.id+'" aria-label="查看 '+esc(title)+'">'+poster(r,'',badge+'<span class="length">'+(momentStr||duration(r,q))+'</span>',side)+
  '<span class="card-name">'+esc(title)+'</span></button><div class="card-quick">'+star(r.id)+pick(r.id)+'</div></article>'
}
function dimCard(q){
 const {r,moment}=q;
 return '<button data-act="open" class="row-item" data-id="'+r.id+'" aria-pressed="'+(state.current===r.id)+'" aria-label="查看 '+esc(label(targetChoice(q)))+'">'+poster(r,'micro','',targetChoice(q))+
 '<span class="split-copy"><strong>'+esc(label(targetChoice(q)))+'</strong><small>'+esc(moment?moment.label+' '+time(moment.at)+' 秒':isTrial(r,targetChoice(q).model)?'试套 · '+models[targetChoice(q).model]:r.source+' · '+(r.kind==='proxy'?'骨架参考':duration(r,q)))+'</small></span></button>'
}
function results(){
 state.results=search(lib,state.f,me.stars);
 if(state.f.fav)state.results=state.results.filter(q=>!unavailable(q.r.id,'stars')).map(q=>{
   const pinned=selected(q.r.id,'stars');
   if(!state.f.q&&!state.f.model&&!state.f.weapon.length)return {...q,side:pinned};
   return q
 });
 return state.results
}
function empty(){
 const f=state.f,reason=unavailableReason(f.q);
 if(f.q&&!f.fav&&!reason&&suggest(f.q))return suggest(f.q);
 if(reason&&!f.fav)return '<div class="empty">'+icon('search',32)+'<h3>已收录，暂时无法播放</h3><p>'+esc(reason)+'</p>'+btn('clear-filter','','返回动作库','sub')+'</div>';
 return '<div class="empty">'+icon(f.fav?'bookmark':'search',32)+'<h3>'+(f.fav&&!me.stars.length?'还没有收藏的动作':'没有找到合适的动作')+'</h3><p>'+(f.fav&&!me.stars.length?'点动作名旁的书签，稍后可以回来接着看。':'换个关键词，或减少筛选条件。')+'</p>'+btn('clear-filter','',f.fav&&!me.stars.length?'浏览动作库':'清除条件','sub')+'</div>'
}
function endPlayer(){
 state.studio?.destroy();state.studio=null;state.mark=null;$('#mark-tip').innerHTML='';stopPreview()
}
const actions={
 projectSelect:r=>'<div class="phone-title"><select aria-label="选择项目动作" data-key="project-motion">'+projectOrder.filter(key=>projectRows().some(t=>t.pack===key)).map(k=>'<optgroup label="'+esc(k)+'">'+options(projectRows().filter(t=>t.pack===k).map(t=>[t.id,t.name]),r.id)+'</optgroup>').join('')+'</select>'+icon('down',14)+'</div>',
 projectAction:id=>goProject(id),
 saveButton:star,pickButton:pick,busy:()=>dlg.open,marking:()=>state.mark!==null,markingSide:()=>state.mark,
 finishPoint:i=>{state.mark=null;$('#mark-tip').innerHTML='';panels.note(i,true)},
 isProject:()=>state.workspace==='project',canBack:()=>state.mode==='viewer'&&!state.compareBack,
 modify:(s,old)=>{
  if(state.mode==='project'&&rowBy(s.id).steps){
    state.projectFilter.weapon=weapons[Math.floor(s.step/8)];$('.project-rail').innerHTML=projectMenu();scrollRail()
  }
  if(old.sides[0].model!==s.model){
    const original=s.model===rowBy(s.id).family;
    if(original&&state.studio.p.originalCamera)old.camera=state.studio.p.originalCamera;
    if(!original){
     old.originalCamera={...old.camera};
     old.camera={...old.camera,x:0,y:0,zoom:1}
    }
    if(isTrial(rowBy(s.id),s.model))toast('已切换模型试套，原动作未变。')
  }
  old.sides=[s];old.point=null;old.play=false;
  start(old)
 }
};
function start(pose){
 const host=$('#work');if(!host)return;
 const cinema=document.body.classList.contains('cinema');endPlayer();
 state.current=pose.sides[0].id;
 if(state.mode==='project')state.project=state.current;
 state.studio=new Studio(host,pose,actions);checkState();
 if(cinema)state.studio.full();
 const rows=$$('.row-item,.project-row');rows.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===state.current)));
 badges()
}
function projectedHit(q,auto=true,fromTap=false){
 let side={...q.side},r=q.r;
 if(state.workspace==='library'&&state.f.model&&r.models.includes(state.f.model))side.model=state.f.q.includes('试套')?state.f.model:preferred(r,state.f.model);
 let pose=readyPose([side],q.moment?.at||0,auto&&!q.moment);
 if(!q.moment&&!auto)pose.time=(meta(side)?.duration||r.duration||0)*r.pose;
 if(q.moment)pose.match=q.moment;
 return pose
}
function renderLibrary(pose,restoreScroll=false,partial=false,retain=false){
 const res=results(),f=state.f;
 if(state.mode!=='list'||!partial){
   endPlayer();state.workspace='library';state.mode='list';state.compareBack=null;toggleNav();
   base.innerHTML=filterBar()+'<section id="results" class="'+state.view+'"></section>'
 }
 $$('.category',base).forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.type===f.type)));
 $('.card-count').innerHTML='<span>'+res.length+' 个动作</span>'+((filterCount(f)||f.fav||f.q||f.type!=='全部'||f.sort!=='order')?btn('clear-filter','','重置','flat'):'');
 const out=$('#results');stopPreview();
 if(!res.length){endPlayer();out.innerHTML=empty()}
 else if(state.view==='gallery'){state.showTo=present(out,res,card,{anchor:restoreScroll?state.current:''})}
 else{
   const prev=$('.rail',out);
   if(!prev)out.innerHTML='<aside class="rail"></aside><div id="work"></div>';
   let wanted=pose?res.find(q=>q.r.id===pose.sides?.[0].id):retain&&res.find(q=>q.r.id===state.current);
   const q=wanted||res[0];state.current=q.r.id;
   state.showTo=present($('.rail',out),res,dimCard,{anchor:wanted?q.r.id:'',horizontal:innerWidth<=720});
   if(pose&&wanted&&pose.sides.length===1)start(pose);
   else if(!state.studio||!retain||state.studio.p.sides[0].id!==q.r.id)start(projectedHit(q,!f.q));
   if(wanted)scrollRail()
 }
 badges();summary();refreshPosters();checkState();
 if(restoreScroll)restoreGrid()
}
function railPos(){
 if(state.mode==='list'&&state.view==='gallery'){
   state.scroll=scrollY;
   const current=$('.motion-card[data-motion="'+state.current+'"]')?.getBoundingClientRect();
   if(!current||current.bottom<=70||current.top>=innerHeight){
     const visible=$$('.motion-card').find(t=>t.getBoundingClientRect().bottom>76);
     state.libraryId=visible?.dataset.motion||state.results[0]?.r.id;
      if(state.libraryId)state.current=state.libraryId
   }
  }
 if($('.rail'))state.railTop=[$('.rail').scrollTop,$('.rail').scrollLeft]
}
function scrollRail(){
 const current=$('.rail .row-item[aria-pressed="true"],.project-rail .project-row[aria-pressed="true"]');
 if(current){const box=current.closest('.rail,.project-sections');if(box&&current.offsetWidth){const bx=box.getBoundingClientRect(),t=current.getBoundingClientRect();if(t.top<bx.top)box.scrollTop+=t.top-bx.top;else if(t.bottom>bx.bottom)box.scrollTop+=t.bottom-bx.bottom;if(t.left<bx.left)box.scrollLeft+=t.left-bx.left;else if(t.right>bx.right)box.scrollLeft+=t.right-bx.right}}
}
function restoreGrid(){
 if(state.view==='gallery')requestAnimationFrame(()=>{
   const focus=$('[data-act="open"][data-id="'+state.current+'"]');
   scrollTo({top:state.scroll||0,behavior:'instant'});
   if(focus){const r=focus.getBoundingClientRect();if(r.top>=innerHeight||r.bottom<=64)focus.scrollIntoView({block:'center'});focus.focus({preventScroll:true})}
 });
 else if($('.rail')&&state.railTop){$('.rail').scrollTo({top:state.railTop[0],left:state.railTop[1],behavior:'instant'});scrollRail()}
}
function projectRows(all=false){
 const f=state.projectFilter,who=f.person,weapon=f.weapon;
 const list=projects.filter(r=>(all||!r.extra||r.projectLead||r.id===state.current)&&r.family===who&&(!weapon||weaponsOf(r).includes(weapon)));
 return list.sort((a,b)=>projectOrder.indexOf(a.pack)-projectOrder.indexOf(b.pack))
}
function projectMenu(){
 const f=state.projectFilter;
 const entries=projectRows();
 const people=[...new Set(projects.map(r=>r.family))].map(name=>[name,models[name]]);
 return '<div class="project-tabs"><div class="switch">'+people.map(([name,txt])=>btn('person','',txt,'','data-person="'+name+'"'+on(f.person===name))).join('')+'</div>'+
  (f.person==='hero'?'<div class="weapons">'+[...new Set(projects.map(r=>r.weapon))].map(w=>btn('pweapon','',w,'','data-weapon="'+w+'"'+on(f.weapon===w))).join('')+'</div>':'')+'</div>'+
  '<div class="project-sections">'+projectOrder.filter(g=>entries.some(r=>r.pack===g)).map(g=>'<div class="group"><h3>'+esc(g)+'</h3>'+
    entries.filter(r=>r.pack===g).map(r=>'<button data-act="project-row" class="project-row" data-id="'+r.id+'" aria-pressed="'+(state.current===r.id)+'">'+
      poster(r,'micro','',r.steps?sideFor(r,{step:Math.max(0,weapons.indexOf(f.weapon))*8}):null)+'<span>'+esc(r.name)+'</span></button>').join('')+'</div>').join('')+'</div>'
}
function project(pose,keep=false){
 state.galleryReturn=null;state.workspace='project';state.mode='project';state.compareBack=null;
 let row=pose?rowBy(pose.sides[0].id):rowBy(state.project)||projects[0];
 if(!row.inProject&&row.kind!=='project')row=projects[0];
 let side=pose?.sides[0]||sideFor(row),p=pose||readyPose([side],0,true);
 if(!keep)state.projectFilter={person:row.family,weapon:row.family==='guard'?'':row.steps?weapons[Math.floor(side.step/8)]:row.weapon};
 state.current=row.id;state.project=row.id;endPlayer();toggleNav();
 base.innerHTML='<div class="project-title"><h1>'+icon('sword',21)+'雾港信号</h1><div id="project-right"></div></div><section class="focus project"><aside class="project-rail">'+projectMenu()+'</aside><div id="work"></div></section>';
 syncProject();start(p);scrollTo(0,0);requestAnimationFrame(scrollRail);summary();refreshPosters()
}
function syncProject(){
 const el=$('#project-right');if(!el)return;
 const count=me.notes.filter(n=>n.project==='雾港信号').length;
 el.innerHTML=btn('motion-picker','search','全部动作','neutral all-motions','','查找全部动作')+btn('project-notes','comment','我的意见'+(count?' '+count:''),'neutral')
}
function rowPose(r){
 const w=state.projectFilter.weapon;
 return readyPose([sideFor(r,{step:r.steps?Math.max(0,weapons.indexOf(w))*8:0})])
}
function goProject(id){
 const r=rowBy(id)||projectRows()[0];if(!r)return;
 state.current=r.id;$('.project-rail').innerHTML=projectMenu();start(rowPose(r));refreshPosters();scrollRail()
}
function saveReturn(){
 if(state.mode==='list'||state.mode==='project'){
    railPos();state.galleryReturn=state.mode==='project'?{mode:'project',pose:state.studio?.snapshot()}:{mode:'list',pose:state.studio?.snapshot(),id:state.current,view:state.view}
 }
}
function viewer(pose,remember=true){
 if(remember)saveReturn();
 endPlayer();state.mode='viewer';toggleNav();
 base.innerHTML='<div class="fullview"><div id="work"></div></div>';
 start(pose);summary();scrollTo(0,0)
}
function openCard(id){
 const q=at(rowBy(id));if(!q)return;
 state.current=id;
 const p=projectedHit(q,true,true);
 if(state.view==='focus'&&state.mode==='list')start(p);
 else viewer(p)
}
function back(){
 const keep=state.galleryReturn;state.galleryReturn=null;state.compareBack=null;
 if(keep?.mode==='project')return project(keep.pose);
 if(keep?.mode==='list')state.workspace='library';if(keep?.view)state.view=keep.view;
 if(keep?.id)state.current=keep.id;
 renderLibrary(keep?.pose,true,false,true)
}
function compare(sides,extra={}){
 const before=state.studio?.snapshot();
 if(!state.compareBack)state.compareBack={pose:before,mode:state.mode};
 if(state.mode!=='viewer')saveReturn();
 let p=readyPose(sides,before?.time||0,false,before?.camera||cameraFor(sides[0]));
 p.align='auto';p.grid=before?.grid||false;p.rate=before?.rate||1;
 Object.assign(p,extra);viewer(p,false)
}
function stopCompare(){
 const old=state.compareBack;state.compareBack=null;
 if(old?.mode==='note'&&old.pose)return jumpPose(old.pose);
 if(old?.mode==='viewer'&&old.pose)return viewer(old.pose,false);
 back()
}
function jumpPose(pose,focus=null){
 state.compareBack=null;
 if(rowBy(pose.sides[0].id).kind==='project'&&pose.sides.length===1)project(pose);
 else{
   if(pose.sides.length===2)state.compareBack=focus?{mode:'note',pose:focus}:{mode:'list'};
   viewer(pose)
 }
}
function go(type){
 const prev=state.mode;if(prev==='project'&&type==='project')return;
 if(type==='project'){
   if(state.workspace==='library'){state.libraryId=state.mode==='viewer'?state.galleryReturn?.id:state.current;state.hasLibrary=true}
   if(prev==='list')railPos();if(state.workspace==='project'&&state.mode==='viewer'&&state.galleryReturn?.mode==='project'){back();return}
   if(state.workspace==='library'&&prev==='list'&&state.view==='focus')state.lastLib=state.studio?.snapshot();
   project(state.lastProject);return
 }
 if(state.workspace==='project'&&state.mode==='project')state.lastProject=state.studio?.snapshot();
 if(state.workspace==='library'&&state.mode==='viewer'){back();return}
 if(state.workspace==='library'&&state.mode==='list')return;
 state.current=state.libraryId||state.results[0]?.r.id||lib[0].id;
  renderLibrary(state.lastLib,!!state.hasLibrary,false,true)
}
function updateLibrary(q,partial=false){
 Object.assign(state.f,q);state.lastLib=null;state.scroll=0;state.railTop=null;
 renderLibrary(null,false,partial);if(!partial)scrollTo(0,0)
}
function mark(i){
 state.mark=i;const which=state.studio.dual?(i?'参考':'主看'):'画面';
 $('#mark-tip').innerHTML='<div>点「'+which+'」标记位置'+btn('cancel-mark','x','取消','dark-link')+'</div>'
}
function clearMark(){const i=state.mark;state.mark=null;$('#mark-tip').innerHTML='';if(i!==null&&state.studio?.ready)panels.note(i,true)}
document.addEventListener('click',e=>{if(state.mark!==null&&!e.target.closest('.stage,[data-act=cancel-mark]')){e.preventDefault();e.stopImmediatePropagation();clearMark()}},true);
function alterFilter(next){state.f=next;updateLibrary({})}
function target(r,override){
 if(!r)return;
 if(state.workspace==='project'&&r.kind==='project')project(readyPose([override||sideFor(r)]));
 else{state.compareBack=null;viewer(readyPose([override||sideFor(r)]))}
}
function pickProject(hit){
   project(projectedHit(hit));requestAnimationFrame(()=>$('[data-act="project-row"][aria-pressed="true"]')?.focus({preventScroll:true}))
}
const panels=overlays({state,lib,projectLibrary:projects,projectRows,pickProject,usedSide,project,go,viewer,target,compare,jumpPose,updateLibrary,alterFilter,searchbox,mark,clearMark,summary});
function prevNext(d){
 if(!state.studio||state.studio.dual||state.mode==='project')return;
 let i=state.results.findIndex(q=>q.r.id===state.current);if(i<0)return;
 const q=state.results[i+d];if(!q)return;
  if(state.mode==='list')state.showTo?.(q.r.id);
 if(state.mode==='viewer'){start(projectedHit(q));return}
 openCard(q.r.id);scrollRail()
}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-act]');if(!el||el.disabled)return;
 const {act,id}=el.dataset;
 if(el.closest('#dialog'))return;
 if(act==='library'||act==='projects'){go(act==='library'?'library':'project');return}
 if(act==='star'||act==='pick'){
    const k=act==='star'?'stars':'picked',add=!me[k].includes(id);
    el.disabled=true;await setItem(k,id,add,usedSide(id));el.disabled=false;
    return
 }
 if(act==='clear-picked'){
    const old=[...me.picked];
    await change(b=>{b.picked=b.picked.filter(id=>!old.includes(id));for(const id of old)if(b.selections?.picked)delete b.selections.picked[id]});
    return
 }
 if(act==='motion-picker'){panels.handle('motion-picker');return}
 if(act==='open'){openCard(id);return}
 if(act==='project-row'){if(id!==state.current)goProject(id);return}
 if(act==='person'||act==='pweapon'){
   const f=state.projectFilter;
   if(act==='person'){if(f.person===el.dataset.person)return;f.person=el.dataset.person;f.weapon=f.person==='hero'?'重锤':''}else {if(f.weapon===el.dataset.weapon)return;f.weapon=el.dataset.weapon}
   if(act==='pweapon'&&state.current==='step'&&state.studio?.ready){
    const x=state.studio,s=x.p.sides[0];x.pause();actions.modify({...s,step:weapons.indexOf(f.weapon)*8+s.step%8},x.snapshot());return
   }
   goProject();return
 }
 if(act==='clear-query'){updateLibrary({q:''});$('[data-key="query"]').focus();return}
 if(act==='clear-filter'){state.f=emptyFilter();updateLibrary({});return}
 if(act==='type'){updateLibrary({type:el.dataset.type},true);return}
 if(act==='fav'){updateLibrary({fav:!state.f.fav});return}
 if(act==='gallery'||act==='focus'){
   if(state.view===act)return;
   if(state.view==='focus'&&state.studio?.ready)state.lastLib=state.studio.snapshot();
   railPos();state.view=act;const last=state.lastLib;
   renderLibrary(act==='focus'&&last?.sides[0]?.id===state.current?last:null,act==='gallery',false,true);return
 }
 if(act==='return'){back();return}
 if(act==='leave-compare'){stopCompare();return}
 if(act==='cancel-mark'){clearMark();return}
 if(act==='retry'){const x=state.studio;start(x.snapshot());return}
 if(['boards','weapon','model-filter','filters','mine','guide','guide-context','selection','compare','compare-chosen','save-list','handoff','swap-ref','project-notes','time','sync','extra','annotate'].includes(act)){
   panels.handle(act,el);return
 }
});
document.addEventListener('input',e=>{
 if(e.target.dataset.key!=='query'||e.isComposing)return;
 $('.clear',e.target.parentElement).hidden=!e.target.value;updateLibrary({q:e.target.value},true)
});
document.addEventListener('compositionend',e=>{if(e.target.dataset.key==='query')updateLibrary({q:e.target.value},true)});
document.addEventListener('keydown',e=>{
 if(dlg.open||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.key==='Escape'){
    if(state.mark!==null){clearMark();return}
    if(document.body.classList.contains('cinema')){state.studio.full();return}
    if(state.compareBack){stopCompare();return}
    if(state.mode==='viewer'){back();return}
 }
 if(state.mark!==null)return;
 if(e.target.matches('input,textarea,select,[contenteditable]')){
    if(e.key==='Enter'&&e.target.dataset.key==='query'&&state.results.length){e.preventDefault();openCard(state.results[0].r.id)}
    return
 }
 if(e.key==='/'&&$('[data-key="query"]')){e.preventDefault();$('[data-key="query"]').focus();return}
 if(!state.studio?.ready)return;
 if(e.code==='Space'&&!e.target.closest('button:focus-visible')){e.preventDefault();state.studio.toggle()}
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();state.studio.step(e.key==='ArrowLeft'?-1:1)}
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();prevNext(e.key==='ArrowUp'?-1:1)}
 if(e.key==='f'||e.key==='F')state.studio.full()
});
let lastStars=JSON.stringify(me.stars);
window.addEventListener('profile',()=>{const stars=JSON.stringify(me.stars),refilter=stars!==lastStars&&state.mode==='list'&&state.f.fav;lastStars=stars;if(refilter)renderLibrary(null,false,true,true);else{badges();summary();syncProject()}});
window.addEventListener('focus',()=>refresh());
document.addEventListener('visibilitychange',()=>{if(document.hidden){stopPreview();state.studio?.pause()}else refresh()});
wirePreviews();
function bootApp(){
 const route=boot.get('open');
 if(route==='clip'){
   try{
     const {original,pair}=materialRoute(boot);
     state.current=original.sides[0].id;
     if(pair){saveReturn();state.compareBack={mode:'viewer',pose:original};viewer(pair,false)}
     else viewer(original)
   }catch{
     state.mode='missing';
     base.innerHTML='<section class="empty">'+icon('search',30)+'<h3>找不到这一版动作</h3><p>请核对动作、模型和播放位置。</p>'+btn('library','','返回动作库','primary')+'</section>'
   }
 }else if(route==='third'||route==='project'||boot.has('asset')||boot.has('preset')){
    try{project(routeFor(boot))}catch{
      base.innerHTML='<section class="empty">'+icon('sword',30)+'<h3>找不到这一版动作</h3><p>请核对项目、版本和播放位置。</p>'+btn('browse-project','','查看当前动作','primary')+'</section>';
      state.mode='missing';
      $('[data-act="browse-project"]').addEventListener('click',()=>project())
    }
  }
 else if(route==='note'){
    const n=me.notes.find(t=>t.id===boot.get('note'));
    if(precise(n?.pose))jumpPose(n.pose);
    else{renderLibrary();panels.handle('mine');toast('原版本有变化，无法准确还原。')}
 }else{
    if(boot.get('q'))state.f.q=boot.get('q');
    if(boot.get('id')&&rowBy(boot.get('id'))){
       state.current=boot.get('id');
       if(rowBy(state.current).extra)state.f.q=state.current
     }
    renderLibrary(null,false,false,true);
    if(route==='guide')panels.handle('guide')
 }
}
bootApp();
