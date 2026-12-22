import {currentGroup} from './binding.mjs';
import {choice,isTrial,rowBy,sideFor,sceneSpec,cameraFor,stampFor,description,label,bounds} from './render.js';
import {models,eventName,meta,facets,markers,search,emptyFilter,scopeKeys,explain} from './find.js';
import {icon,esc,btn,on,idAttr,time,seq,sel,$,$$,options,dateTime,compact,toast} from './ui.js';
import {me,change,ref,selected as stored,holdSide,matches,compatible,unavailable,setItem,removeEntry,refresh} from './profile.js';
import {poster,stopPreview,refreshPosters} from './previews.js';
import {fullName,readyPose,precise,primaryName,notePair} from './player.js';
import {plates,showBoards} from './plates.js';
import {guide,contactStep} from './guide.js';
import {picker,present} from './stacks.js';
import {earlier,bindEarlier} from './prior.js';
import {projectNote,picks,identify} from './transfer.js';
export function overlays(app){
 const {lib,state}=app, dlg=$('#dialog'), p=()=>state.studio,s=()=>p()?.p.sides[0];
 bindEarlier(dlg);
 const val=k=>$('[data-key="'+k+'"]',dlg)?.value;
 let kind='',focus=null,working={},tab='picked',from=null,q='',intent={},sideIdx=0,filter,activeNote=null,noteMemo='',savedPose=null;
 const attr=(id)=>'data-id="'+esc(id)+'"';
 const end=(action,title,more='',a='',ic='')=>'<footer class="foot">'+more+btn(action,ic,title,'primary',a)+'</footer>';
 const message=(t)=>{const n=$('.message',dlg);n.hidden=false;n.textContent=t};
 function modal(name,title,content,size='',opt={}){
   if(!dlg.open){focus=document.activeElement;stopPreview();p()?.pause()}
   kind=name;state.drawer=kind;
   dlg.className=size;
   dlg.innerHTML='<div class="dialog-inner"><header class="dialog-head"><h2 id="panel-label">'+esc(title)+'</h2>'+btn('close','x','','tool plain','','关闭')+'</header>'+
     '<div class="message" role="status" hidden></div><div class="dialog-content">'+content+'</div></div>';
   dlg.setAttribute('aria-labelledby','panel-label');if(!dlg.open)dlg.showModal();
   $('.dialog-content',dlg).scrollTop=0;document.body.classList.add('lock-scroll');refreshPosters();
   const wanted=opt.focus?$(opt.focus,dlg):$('[autofocus]',dlg);
   (wanted||$('[data-act="close"]',dlg)).focus({preventScroll:true})
 }
 function close(){
   if(dlg.open)dlg.close();kind='';state.drawer='';document.body.classList.remove('lock-scroll');
   if(focus?.isConnected)focus.focus({preventScroll:true});focus=null;
   dlg.innerHTML='';refreshPosters()
 }
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
 let off=false;
 dlg.addEventListener('pointerdown',e=>{off=e.target===dlg});
 dlg.addEventListener('click',e=>{if(e.target===dlg&&off)close()});
 function chips(key,values,labels=null){
  return '<div class="chips">'+values.map(t=>btn('facet','',labels?.[t]||t,'chip','data-key="'+key+'" data-val="'+t+'"'+on(filter[key].includes(t)))).join('')+'</div>'
 }
 function modelChoices(){
  const choices=['',...Object.keys(models).filter(k=>lib.some(r=>r.family===k))];
  return '<div class="model-choices">'+choices.map(key=>{
    const r=lib.find(r=>r.family===key);
    return '<button type="button" data-act="choose-model" data-model="'+key+'" '+on(filter.model===key)+'>'+(r?poster(r,'small-pic'):'<span class="small-pic any-model">'+icon('tiles',24)+'</span>')+
    '<span>'+(models[key]||'全部模型')+'</span></button>'
  }).join('')+'</div><label class="checkline"><input type="checkbox" data-key="fitOnly" '+(filter.fitOnly?'checked ':'')+(filter.model?'':'disabled')+'>只看原模型或可试套的动作</label>'
 }
 function drawFilters(type){
    const all=type==='filters',model=type==='model-filter';
    let html='';
    for(const k of model?[]:all?Object.keys(scopeKeys):['weapon']){
      html+='<section class="facet">'+(all?'<h3>'+scopeKeys[k]+'</h3>':'')+chips(k,facets(lib,k))+'</section>'
    }
    if(model||all)html+='<section class="facet">'+(all?'<h3>目标模型</h3>':'')+modelChoices()+'</section>';
    if(all)html+='<section class="facet sort"><b>排序</b>'+sel('sort',[['order','默认顺序'],['name','名称'],['time','短动作优先']],filter.sort,'排序方式')+'</section>';
    const n=search(lib,filter,me.stars).length;
    modal(type,all?'筛选动作':model?'选择目标模型':'武器与道具',html+end('apply-filter','查看 '+n+' 个动作',btn('reset-filter','replay','重置','plain')),all?'filter-modal':'medium')
 }
 function keepFilter(){let n=$('.dialog-content',dlg);const y=n?.scrollTop||0;drawFilters(kind);$('.dialog-content',dlg).scrollTop=y}
 function record(r,action,aside='',sub='',look=null){
  if(!r)return '';
  return '<div class="record"><button data-act="'+action+'" data-id="'+r.id+'" class="item-main">'+poster(r,'micro','',look)+'<span class="split-copy"><b>'+esc(look?label(look):r.name)+'</b><small>'+esc(sub||[r.source,r.kind==='proxy'?'骨架预览 · 仅供参考':look?description(look):r.weapon].join(' · '))+'</small></span></button>'+aside+'</div>'
 }
 const missing=prior=>{
   const v=window.AWBSTATE||{};
   const now=!v.restricted&&!v.library&&!v.offline&&currentGroup(app.lib,prior);
   return '<p class="muted">'+esc(prior?.name||'原动作')+' 的版本已变化，需核对后再选。</p>'+
     (now?btn('check-group','next','查看当前动作','plain',idAttr(now.id)):'')
 };
 const usable=ids=>ids.filter(id=>!unavailable(id));
 const line=(text)=>'<div class="empty mini">'+icon('stack',27)+'<p>'+text+'</p></div>';
 function mine(k='picked'){
  tab=k;let list='',footer='',tabs=[['picked','本次挑选',me.picked.length],['stars','收藏',me.stars.length],['lists','清单',me.lists.length],['notes','意见',me.notes.length],['drafts','交接',me.drafts.length]];
  const nav='<div class="tabs scroller">'+tabs.map(([id,name,n])=>btn('mine-tab','',name+(n?' '+n:''),'','data-tab="'+id+'"'+on(k===id))).join('')+'</div>';
  if(['picked','stars'].includes(k)){
    list=me[k].map(id=>{
      const r=rowBy(id),out=btn('rm-item','x','','plain tool',idAttr(id),'移除 '+(r?.name||'这一项'));
      return unavailable(id,k)?'<div class="record">'+missing(me.versions?.[id])+out+'</div>':record(r,'view-one',(k==='stars'?btn('tray-toggle',me.picked.includes(id)?'check':'add','','sub tool',idAttr(id)+on(me.picked.includes(id)),'加入或移出挑选'):'')+out,'',stored(id,k))
    }).join('')||line(k==='picked'?'点动作旁的加号，把它留在本次挑选中。':'点动作旁的书签，收藏喜欢的动作。');
    if(k==='picked'&&usable(me[k]).length)footer=end('handoff','给项目',(usable(me.picked).length>1?btn('compare-chosen','comp','对照','sub'):'')+btn('save-list','save','存清单','sub'),'','go')
  }else if(k==='lists'){
    list=[...me.lists].reverse().map(l=>'<div class="record"><button class="item-main" data-act="list-open" '+attr(l.id)+'><span class="minis">'+l.items.slice(0,3).filter((id,j)=>matches(l.refs?.[j])&&compatible(id,l.looks?.[id])).map(id=>poster(rowBy(id),'tiny','',stored(id,'list',l.looks?.[id]))).join('')+'</span><span class="split-copy"><b>'+esc(l.title)+'</b><small>'+l.items.length+' 个动作 · '+dateTime(l.ts)+'</small></span>'+icon('next')+'</button>'+btn('remove','x','','plain tool',attr(l.id),'移除清单')+'</div>').join('')||line('挑好动作后，可以保存一份具名清单。')
  }else if(k==='notes'){
   list=noteRows(me.notes)+earlier()
  }else{
    list=[...me.drafts].reverse().map(d=>'<div class="record"><button class="item-main" data-act="draft" '+attr(d.id)+'><span class="split-copy"><b>'+esc(d.title)+'</b><small>本机草稿 · '+dateTime(d.ts)+'</small></span>'+icon('next')+'</button>'+btn('remove','x','','plain tool',attr(d.id),'移除草稿')+'</div>').join('')||line('交接草稿会保存在这台电脑上。')
  }
  modal('mine','我的清单',nav+'<div class="records">'+list+'</div>'+footer,'medium')
 }
 function noteRows(notes){
  return [...notes].reverse().map(n=>{
   const r=n.pose?.sides?.[0]?.id;
   return '<div class="record feedback"><button class="item-main" data-act="past" '+attr(n.id)+'>'+
   (precise(n.pose)?poster(rowBy(r),'micro','',n.pose.sides[0]):'')+'<span class="split-copy"><b>'+esc(compact(n.text,68))+'</b><small>'+esc(n.caption)+' · '+time(n.pose.time)+' 秒</small></span>'+icon('next')+'</button>'+btn('remove','x','','plain tool',attr(n.id),'移除本机意见')+'</div>'
  }).join('')||line('播放到想说的地方，点「记下这一刻」。')
 }
 function viewList(l){
   working=l;
   const lines=l.items.map((id,i)=>matches(l.refs?.[i])&&compatible(id,l.looks?.[id])?record(rowBy(id),'view-one','','',stored(id,'list',l.looks?.[id])):missing(l.refs?.[i])).join('');
   modal('list',l.title,'<div class="records">'+lines+'</div>'+end('list-add','加入本次挑选',btn('mine-tab','prev','所有清单','plain','data-tab="lists"')),'medium')
 }
 function saveList(){
  const selected=usable(me.picked);if(!selected.length){toast('先挑选动作');return}
  working={items:selected,refs:selected.map(ref),looks:Object.fromEntries(selected.map(id=>[id,holdSide(stored(id))])),id:seq()};
  modal('save-list','存为清单','<div class="names">'+selected.map(id=>poster(rowBy(id),'small-pic','',stored(id))).join('')+'</div><label class="input-field">清单名称<input type="text" data-key="list-name" maxlength="54" autofocus placeholder="例如　守卫的三种起手"></label>'+end('list-save','保存 '+selected.length+' 个动作'),'compact')
 }
 const projEligible=r=>r.kind==='clip';
 function sendPanel(ids=currentSelection(),project=false,single=null){
   const chosen=usable(ids).map(rowBy);if(!chosen.length){toast('先挑选动作');return}
   intent={items:chosen,project,id:seq(),looks:Object.fromEntries(chosen.map(r=>[r.id,single||stored(r.id)]))};
   const check=chosen.map(r=>record(r,'view-one','<em class="use-tag">'+(projEligible(r)?'可交引用':r.kind==='project'?'仅原项目可引用':'只留要求')+'</em>','',intent.looks[r.id])).join('');
   modal('handoff','整理给项目','<label class="input-field">目标项目'+sel('dest',[['','选择项目'],['雾港信号','雾港信号'],['other','填写其他项目名…']],project?'雾港信号':'','目标项目')+'</label><input type="text" maxlength="55" hidden placeholder="项目名称" data-key="other">'+
    '<div class="records hand-items">'+check+'</div><label class="input-field">用途'+sel('use',[['动作参考','动作参考'],['试套角色','试套角色'],['讨论改稿','讨论改稿']],'动作参考','用途')+'</label>'+
    '<label class="input-field" id="actor-choice" hidden>试套给谁<input type="text" data-key="role" maxlength="40" autocomplete="off" placeholder="角色名（可选）"><datalist id="blade-actors"><option value="游刃者"></option><option value="铸铁卫士"></option></datalist></label>'+
    '<label class="input-field">想保留什么<textarea data-key="wish" rows="3" maxlength="600" placeholder="例如　起手慢一点，举盾时要看清朝向"></textarea></label>'+
    (chosen.some(t=>t.kind==='proxy')?'<p class="alert">这批 Mixamo 动作只供本机参考。交接时只保留你写的要求。</p>':'')+end('show-draft','预览交接内容'),'medium')
 }
 function currentSelection(){return me.picked}
 function draftPreview(d,existing=false){
  working=d;modal('draft-text',existing?'本机交接草稿':'交接预览','<p class="muted">会在本机生成一份清单。复制后粘贴到项目会话。</p><pre class="export">'+esc(d.text)+'</pre>'+
   end('copy','生成清单并复制',existing?'':btn('draft-save','save','保存到本机','sub'),'','copy'),'medium')
 }
 function createDraft(){
   const dest=val('dest')==='other'?val('other')?.trim():val('dest'),wish=val('wish').trim(),use=val('use');
   if(!dest)return message('先选目标项目。');
   const role=use==='试套角色'?val('role').trim():'';
   const good=intent.items.filter(r=>projEligible(r)||r.kind==='project'&&dest==='雾港信号');
   if(!good.length&&!wish)return message('这些动作不能带给目标项目。请写下你想保留的动作特点。');
   const lines=good.map(r=>{const look=intent.looks[r.id];return label(look)+' · '+description(look)+' · '+r.source+'（'+(r.kind==='project'?r.asset+'/'+sceneSpec(look).id:choice(r,look.model).id)+'，版本 '+choice(r,look.model).hash.slice(0,12)+'）'});
   const title=dest+' · '+use+(role?' · '+role:'');
   const text=[title,...lines,wish&&'希望 '+wish,good.length?'请先确认项目用法和角色适配。':''].filter(Boolean).join('\n');
   draftPreview({id:intent.id,title,ts:Date.now(),text,dest,wish,use,...(role?{role}:{}),refs:good.map(r=>({...ref(r.id),look:holdSide(intent.looks[r.id])}))})
 }
 async function copy(text){
   try{await navigator.clipboard.writeText(text);message('已复制，尚未发给项目。')}catch{
     const ta=document.createElement('textarea');ta.className='copy-area';ta.value=text;$('.dialog-content',dlg).append(ta);ta.focus();ta.select();message('请选择文字复制。')
   }
 }
 function variants(r,side){
    const options=[];
    if(r.models.length>1){
      const paired=r.models.filter(m=>m!==side.model);
      paired.sort((a,b)=>Number(isTrial(r,b))-Number(isTrial(r,a)));
      for(const model of paired)options.push([sideFor(r,{...side,model}),'同一动作换模型'])
    }
    if(r.variants)options.push([sideFor(r,{...side,variant:1-side.variant}),'同一动作换版本']);
    return options
 }
 // Project comparisons have a fixed reading order. Free comparisons keep the user's order.
 function pairSides(a,b,swap){
    return !swap&&a.id===b.id&&a.variant===1&&b.variant===0&&rowBy(a.id).nativePair?[b,a]:[a,b]
 }
 function comparison(chosen=false,swap=false){
  let ids=usable(me.picked),origin=chosen&&ids.length?stored(ids[0]):s();
  if(!origin||chosen&&ids.length<2)return;
  if(chosen&&ids.length===2){close();app.compare(ids.map(id=>stored(id)));return}
  const r=rowBy(origin.id);let extra=variants(r,origin);q='';
  working={origin,ids,chosen,swap,extra};
  const head=extra.length&&!chosen?extra.map(([other,txt],i)=>'<button class="quick-pair" data-act="compare-var" data-i="'+i+'">'+icon('comp')+'<span>'+pairSides(origin,other,swap).map(side=>esc(primaryName(side))).join(' 与 ')+'</span>'+icon('next')+'</button>').join(''):'';
  const mini=chosen?'<div class="choose-main"><span>主看</span>'+sel('primary',ids.map(id=>[id,rowBy(id).name]),origin.id,'主看动作')+'</div>':'<p class="eyebrow">主看　'+esc(fullName(origin))+'</p>';
  modal('compare',swap?'换参考':'选择对照动作',mini+head+(chosen?'':app.searchbox('查找其他动作','','find-ref'))+'<div class="records" id="refs"></div>','medium');
  refs()
 }
 function refs(){
  const {origin,ids,chosen}=working;
  const found=search(lib,{...emptyFilter(),q},me.stars,true);
  const ranks=found.map(q=>q.r).filter(r=>r.id!==origin.id&&(!chosen||ids.includes(r.id)));
  working.references=new Map(found.map(t=>[t.r.id,!q&&ids.includes(t.r.id)?stored(t.r.id):t.side]));
  if(!q)ranks.sort((a,b)=>Number(ids.includes(b.id))-Number(ids.includes(a.id))||Number(b.weapon===rowBy(origin.id).weapon)-Number(a.weapon===rowBy(origin.id).weapon));
  const container=$('#refs',dlg);
  if(ranks.length)present(container,ranks,r=>record(r,'ref-action',icon('next'),!q&&ids.includes(r.id)?'已选 · '+description(working.references.get(r.id)):'',working.references.get(r.id)),{batch:32});
  else container.innerHTML=line('没有找到合适的参考动作。');
  refreshPosters()
 }
 function pair(a,b){
    const old=p(),swap=working.swap;
    const o=swap&&old?{time:old.time,camera:{...old.camera},align:'auto'}:{};
    close();app.compare(pairSides(a,b,swap),o)
 }

 function info(){
   const x=p(),r=rowBy(s().id),isProject=r.kind==='project';
   const star=btn('star-here',me.stars.includes(r.id)?'check':'bookmark',me.stars.includes(r.id)?'取消收藏':'收藏动作','neutral');
   const pick=btn('pick-here',me.picked.includes(r.id)?'check':'add',me.picked.includes(r.id)?'移出本次挑选':'加入本次挑选','neutral');
   const relevant=me.notes.filter(n=>n.pose.sides?.[0]?.id===r.id);
   const visual=x.dual?'':'<div class="source-preview">'+poster(r,'micro','',s())+'<div class="split-copy"><b>'+esc(fullName(s()))+'</b><small>'+esc(r.source)+' · '+esc(r.scope)+'</small></div></div><p class="light">'+esc(explain(r))+'</p>';
   const shown=key=>!!$('[data-act="'+key+'"]',x.el)?.getClientRects().length;
   const features=x.dual?'':(shown('star')?'':star)+(shown('pick')?'':pick)+btn('send-one','go','给项目','neutral');
   modal('extra','查看选项',visual+'<div class="option-list">'+btn('show-grid','grid',x.grid?'隐藏地面网格':'显示地面网格','neutral',on(x.grid))+features+
    (plates(s()).length&&!shown('boards')&&!x.dual?btn('boards','photo','查看图板','neutral'):'')+(shown('guide-context')?'':btn('guide-context','book','制作指南','neutral'))+btn('shortcuts','info','操作方式','neutral')+
    btn('see-notes','comment','这个动作的意见'+(relevant.length?' '+relevant.length:''),'neutral')+
    (x.dual?'':btn('about','info','素材与使用范围','neutral'))+'</div>','compact')
 }
 function about(){
   const x=s(),r=rowBy(x.id),d=meta(x)?.duration||r.duration;
   const body='本地动作预览。示例模型与动作由本仓生成，导入素材沿用各自许可。';
   const rows0=[['来源',r.source],['动作',r.kind==='proxy'?r.raw:r.kind==='project'?r.pack:r.clip],['时长',time(d)+' 秒'],['模型',models[x.model]],...(r.group?[['相同动作',r.group.length+' 条登记，共用一个预览']]:[])];
   modal('details',r.name,'<dl>'+rows0.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl><p>'+esc(body)+'</p>'+end('close','知道了'),'compact')
 }
 function goTime(){
   const x=p(),d=x.endTime-x.startTime;
   modal('time','跳到指定位置','<form id="timestamp" class="time-form"><label class="input-field">步数（每秒 120 步）<input autofocus data-key="tick" type="number" min="0" step="1" max="'+Math.floor(d*120+1e-6)+'" value="'+Math.round((x.time-x.startTime)*120)+'"></label><label class="input-field">秒<input data-key="sec" type="number" min="0" step="any" max="'+d+'" value="'+(x.time-x.startTime).toFixed(5)+'"></label></form>'+end('seek-now','跳转'),'compact');
   working={by:'tick'};$('[data-key=tick]',dlg).select()
 }
 function sync(){
   const x=p(),arr=[['raw','按开头'],['start','按出招'],['hit','按首次直接命中对齐'],['release','按离手']].filter(([key])=>x.autoOffset(key)!==null);
   modal('align','对齐两段动作','<div class="option-list">'+arr.map(([id,label])=>btn('align',x.p.align===id?'check':'',label,'neutral','data-which="'+id+'"'+on(x.p.align===id))).join('')+
    '</div><h3>指定同一时刻</h3><div class="time-form">'+x.renderers.map((a,i)=>'<label class="input-field">'+(i?'参考':'主看')+' · 秒<input type="number" data-key="anchor'+i+'" min="0" max="'+a.duration+'" step="any" value="'+(bounds(x.time+(i?x.offset:0),0,a.duration)).toFixed(4)+'"></label>').join('')+'</div>'+end('align-manual','按指定时刻对齐'),'compact')
 }
 function align(k){
   const x=p();let t=x.time,off=x.autoOffset(k);
   if(k==='manual'){
     let nums=[val('anchor0'),val('anchor1')];
     if(nums.some((n,i)=>!n||+n<0||!isFinite(+n)||+n>x.renderers[i].duration+.0001))return message('请填入两个片段内的秒数。');
     off=+nums[1]-Number(nums[0]);t=Number(nums[0])
   }
   x.offset=off;x.p.align=k;x.realign();x.seek(t,true);close()
 }
 function note(i=0,marked=false){
  const x=p();if(!x?.ready)return;
  const sides=x.p.sides,options=sides.map((s,idx)=>[idx,(idx===0?'主看':'参考')+' · '+fullName(s)+(rowBy(s.id).models.length>1?' · '+models[s.model]:'')]).filter(([k])=>!x.stages[k].classList.contains('blank'));
  if(!options.length)return toast('这个时间点没有对应画面。');
  if(!options.some(([idx])=>idx===i))i=options[0][0];
  if(!marked){noteMemo='';x.pin=null;x.draw()}
  sideIdx=i;const side=sides[i],r=rowBy(side.id);
  const snap=x.snapshot(i);
  const caption=fullName(side)+(r.models.length>1?' · '+models[side.model]+(isTrial(r,side.model)?'（试套）':''):'');
  savedPose={id:seq(),ts:Date.now(),caption,pose:snap,project:(r.kind==='project'||r.inProject)?'雾港信号':null};
   if(x.dual&&options.length===2){
     const take=x.snapshot(1-i);
     if(precise(take))savedPose.companion={at:i,take,offset:x.offset,align:x.p.align}
   }
   if(r.kind==='project')savedPose.recording=identify(x.renderers[i].extra()).catch(()=>null);
  const select=x.dual?sel('side',options,i,'意见归属'):'<strong>'+esc(caption)+'</strong>';
  modal('note','记下这一刻','<div class="note-head">'+select+'<span>'+time(snap.time)+' 秒 · '+(snap.sources[0]?.clock?.clock?.tick??Math.round(snap.time*120))+' 步</span></div>'+
    '<canvas id="still" aria-label="意见现场"></canvas><div class="note-tools">'+btn('locate','mark',snap.point?'重选位置':'标记位置','flat')+
    (snap.point?btn('unmark','x','取消标记','flat'):'')+'</div><label class="input-field">'+
    '<textarea data-key="comment" rows="3" autofocus aria-label="意见内容" maxlength="1000" placeholder="写下想保留或调整的地方">'+esc(noteMemo)+'</textarea></label>'+
    end('post-note','保存到本机','<span class="light">'+((r.kind==='project'||r.inProject)?'项目意见草稿':'个人笔记')+'</span>','','save'),'medium');
  const c=$('#still'),orig=x.canvases[i];c.width=orig.width;c.height=orig.height;const ctx=c.getContext('2d');ctx.drawImage(orig,0,0);
  if(snap.point){
   const pt=snap.point;ctx.fillStyle='#ffba4d';ctx.strokeStyle='#162c37';ctx.lineWidth=Math.max(2,c.width/245);ctx.beginPath();ctx.arc(pt.x*c.width,pt.y*c.height,Math.max(8,c.width/54),0,Math.PI*2);ctx.fill();ctx.stroke()
  }
 }
 function noteRead(n){
    activeNote=n;
    const exact=precise(n.pose),at=n.pose.time,pair=exact&&notePair(n);
    const contextual=pair?btn('restore-pair','comp','当时的对照','flat','',pair.sides.map((s,i)=>(i?'参考':'主看')+' · '+fullName(s)).join(' / ')):
      exact&&n.companion?'<p class="light">另一版已变更，仍可回看这条意见对应的动作。</p>':'';
    modal('old-note',n.caption,'<div class="note-quote">'+esc(n.text)+'</div><p class="light">'+(n.project?'《雾港信号》 · ':'')+time(at)+' 秒 · '+(n.pose.sources?.[0]?.clock?.clock?.tick??Math.round(at*120))+' 步 · 本机记录</p>'+contextual+
    (exact?'':'<p class="alert">原版本有变化，无法准确还原当时的画面。</p>')+
    '<footer class="foot">'+(n.project?btn('note-copy','copy',exact?'给项目':'复制意见','sub'):'')+
    (exact?btn('restore','replay','回到这一刻','primary'):'')+'</footer>','medium')
 }
 window.addEventListener('freshness',()=>{
   if(kind==='guide'&&dlg.open){const active=dlg.querySelector('.guide-step[aria-pressed="true"]');if(active)showGuide(+active.dataset.i)}
 });
 function showGuide(i){
   modal('guide','一个动作从想法到上场',guide(i),'guide-modal')
 }
 function handle(a,el){
   if(['weapon','model-filter','filters'].includes(a)){
     filter=structuredClone(state.f);drawFilters(a)
   }
   if(a==='motion-picker')return picker(app,modal,close);
   if(a==='mine'||a==='selection')mine(a==='selection'||me.picked.length?'picked':me.lists.length?'lists':me.stars.length?'stars':me.notes.length?'notes':me.drafts.length?'drafts':'picked');
   if(a==='guide'||a==='guide-context')showGuide(a==='guide-context'?(state.workspace==='project'?2:1):Number(el?.dataset.step||0));
   if(a==='save-list')saveList();
   if(a==='handoff')sendPanel();
   if(a==='compare'||a==='compare-chosen'||a==='swap-ref'){p()?.pause();comparison(a==='compare-chosen',a==='swap-ref')}
   if(a==='project-notes'){tab='notes';modal('project-notes','雾港信号 · 我的意见','<div class="records">'+noteRows(me.notes.filter(t=>t.project==='雾港信号'))+earlier()+'</div>','medium')}
   if(a==='boards')showBoards(modal,s(),0,false);
   if(a==='extra')info();
   if(a==='annotate'){p()?.pause();note()}
   if(a==='sync')sync();
   if(a==='time')goTime()
 }
 dlg.addEventListener('change',e=>{
    const k=e.target.dataset.key;
    if(k==='fitOnly'){filter.fitOnly=e.target.checked;keepFilter()}
    if(k==='sort')filter.sort=e.target.value;
    if(k==='use'||k==='dest'){
      const other=val('dest')==='other',field=$('[data-key="role"]',dlg);
      $('[data-key="other"]',dlg).hidden=!other;
      $('#actor-choice',dlg).hidden=val('use')!=='试套角色';
      if(k==='dest')field.value='';
      if(val('dest')==='雾港信号')field.setAttribute('list','blade-actors');else field.removeAttribute('list')
    }
    if(k==='primary'){working.origin=stored(e.target.value);refs()}
    if(k==='side'){noteMemo=val('comment');p().pin=null;p().draw();note(+e.target.value,true)}
 });
 dlg.addEventListener('input',e=>{
    const k=e.target.dataset.key;
    if(k==='find-ref'&&!e.isComposing){q=e.target.value;$('.clear',e.target.parentElement).hidden=!q;refs()}
    if(k==='tick'||k==='sec'){
      working.by=k;
      $('[data-key="'+(k==='tick'?'sec':'tick')+'"]',dlg).value=k==='tick'?(Number(e.target.value)/120).toFixed(6):Math.round(+e.target.value*120)
    }
 });
 dlg.addEventListener('keydown',e=>{
    if(e.isComposing||e.key!=='Enter'||e.target.tagName!=='INPUT')return;
    if(kind==='time'||kind==='save-list'){e.preventDefault();$('[data-act="'+(kind==='time'?'seek-now':'list-save')+'"]',dlg).click()}
 });
 dlg.addEventListener('submit',e=>e.preventDefault());
 dlg.addEventListener('click',async e=>{
  e.stopPropagation();
  const el=e.target.closest('[data-act]');if(!el||el.disabled)return;
  const {act:a,id,i,key,val:v,tab:k,model}=el.dataset;
  const hold=async task=>{el.disabled=true;const ok=await task;el.disabled=false;if(!ok&&dlg.open)message('未能确认保存。请保留当前内容，检查连接后重试。');return ok};
  switch(a){
   case 'close':close();break;
   case 'plate':showBoards(modal,s(),+i,false);break;
   case 'magnify':showBoards(modal,s(),+i,!$('.plate-image.bigger',dlg),e);break;
   case 'facet':if(filter[key].includes(v))filter[key]=filter[key].filter(t=>t!==v);else filter[key].push(v);keepFilter();break;
   case 'choose-model':filter.model=model;filter.fitOnly=Boolean(model);keepFilter();break;
   case 'apply-filter':close();app.alterFilter(filter);break;
   case 'reset-filter':if(kind==='weapon')filter.weapon=[];else if(kind==='model-filter')filter={...filter,model:'',fitOnly:false};else filter=emptyFilter();keepFilter();break;
   case 'mine-tab':mine(k);break;
   case 'rm-item':if(await hold(setItem(tab,id,false)))mine(tab);break;
   case 'tray-toggle':if(await hold(setItem('picked',id,!me.picked.includes(id),stored(id,'stars'))))mine(tab);break;
   case 'check-group':{const now=rowBy(id);if(now?.kind==='proxy'){close();app.target(now,sideFor(now))}break}
   case 'view-one':{const side=kind==='list'?stored(id,'list',working.looks?.[id]):kind==='handoff'?intent.looks[id]:stored(id,tab);close();app.target(rowBy(id),side);break}
   case 'list-open':viewList(me.lists.find(v=>v.id===id));break;
   case 'list-add':{
    const refs=working.refs.filter(t=>matches(t)&&compatible(t.id,working.looks?.[t.id])).map(v=>v.id);
    if(!refs.length){message('原动作有变化，暂时不能加入。');break}
    const looks=Object.fromEntries(refs.map(id=>[id,holdSide(stored(id,'list',working.looks?.[id]))]));
    if(await hold(change(b=>{b.selections||={};b.selections.picked||={};for(const id of refs)if(!b.picked.includes(id)){b.picked.push(id);b.selections.picked[id]=looks[id];b.versions||={};b.versions[id]=ref(id)}}))){close();toast('已加入本次挑选')}break
   }
   case 'list-save':{
    const title=val('list-name')?.trim();
    if(!title){message('请写一个清单名称。');break}
    const copy={...working,title,ts:Date.now()};
    if(me.lists.some(l=>l.title===title)){message('同名清单已存在，请换一个名称。');break}
    if(await hold(change(b=>{if(b.lists.some(l=>l.title===title||l.id===copy.id))return false;b.lists.push(copy)}))){
      if(!me.lists.some(t=>t.id===copy.id)){message('清单重名，请换一个名称。');break}
      close();toast('清单已保存在本机')
    }break
   }
   case 'remove':{
    working={tab,id};modal('remove','移除本机记录','<p>移除这条记录，保留原动作和其他清单。</p>'+end('remove-yes','移除',btn('mine-tab','','取消','sub','data-tab="'+tab+'"')),'compact');break
   }
   case 'remove-yes':if(await hold(removeEntry(working.tab,working.id)))mine(working.tab);break;
   case 'send-one':sendPanel([s().id],rowBy(s().id).kind==='project',s());break;
   case 'show-draft':createDraft();break;
   case 'draft':draftPreview(me.drafts.find(v=>v.id===id),true);break;
   case 'draft-save':{
    const copy0=working;
    if(await hold(change(b=>{if(!b.drafts.some(v=>v.id===copy0.id))b.drafts.push(copy0)}))){el.hidden=true;message('已保存在本机，尚未发给项目。')}break
   }
   case 'copy':{
      const current=working;
      if(!current.dest){message('请重新选择目标项目。');break}
      el.disabled=true;
      try{const bundle=await picks(current);if(dlg.open&&working===current&&kind==='draft-text')await copy(bundle)}
      catch{if(dlg.open&&working===current)message('这份清单的内容已变化。请核对所选动作，再整理一次。')}
      finally{el.disabled=false}break
    }
   case 'compare-var':pair(working.origin,working.extra[+i][0]);break;
   case 'ref-action':pair(working.origin,working.references.get(id));break;
   case 'clear-query':$('[data-key="find-ref"]',dlg).value='';el.hidden=true;q='';refs();break;
   case 'show-grid':p().grid=!p().grid;p().draw();close();break;
   case 'star-here':case 'pick-here':{
     const bucket=a==='star-here'?'stars':'picked',rid=s().id;await hold(setItem(bucket,rid,!me[bucket].includes(rid),s()));close();break
   }
   case 'see-notes':tab='notes';modal('notes','这个动作的意见',noteRows(me.notes.filter(n=>n.pose.sides[0].id===s().id)),'medium');break;
   case 'about':about();break;
   case 'shortcuts':modal('keys','操作方式','<dl><dt>旋转镜头</dt><dd>拖动画面</dd><dt>缩放</dt><dd>滚轮或双指捏合</dd><dt>移动画面</dt><dd>按住 Shift 拖动</dd><dt>播放或暂停</dt><dd>空格</dd><dt>前后一步</dt><dd>←　→</dd><dt>全屏</dt><dd>F</dd><dt>返回</dt><dd>Esc</dd></dl>','compact');break;
   case 'align':align(el.dataset.which);break;
   case 'align-manual':align('manual');break;
   case 'seek-now':{
     const x=p(),n=val(working.by),t=working.by==='tick'?+n/120:+n;
     if(!n||!isFinite(t)||t<0||t>x.endTime-x.startTime+.00001||working.by==='tick'&&!Number.isInteger(+n)){message('请填写有效范围内的步数或秒数。');break}
     x.seek(x.startTime+t,true);close();x.stages[0].focus({preventScroll:true});break
   }
   case 'locate':noteMemo=val('comment');close();app.mark(sideIdx);break;
   case 'unmark':noteMemo=val('comment');p().pin=null;p().draw();note(sideIdx,true);break;
   case 'post-note':{
    const text=val('comment').trim();if(!text){message('请写下你的意见。');break}
    const n={...savedPose,text};
     if(n.recording){
       n.recording=await n.recording;
       if(!dlg.open||kind!=='note'||n.id!==savedPose?.id)break;
       if(!n.recording){message('未能记录当前姿势，请重试。');break}
     }
     if(!precise(n.pose)){message('版本无法准确还原。请回到原动作后重试。');break}
    if(await hold(change(b=>{if(!b.notes.some(t=>t.id===n.id))b.notes.push(n)}))){close();toast('已保存在本机，可从「我的清单」回看。')}break
   }
   case 'past':noteRead(me.notes.find(t=>t.id===id));break;
   case 'restore-pair':{const n=activeNote,pair=notePair(n);if(pair){close();app.jumpPose(pair,n.pose)}break}
   case 'restore':{const n=activeNote;if(precise(n.pose)){close();app.jumpPose(n.pose)}break}
   case 'note-copy':{
    const n=activeNote;
    if(!precise(n.pose)){await copy([n.project+' · '+n.caption,n.text,'原版本已变化，仅附意见。'].join('\n'));break}
    const s=n.pose.sides[0],pick=rowBy(s.id);
    modal('scene-transfer','给《雾港信号》','<p class="muted">会在本机保存这条意见和对应的动作现场。复制后粘贴到项目会话。</p>'+
      '<div class="record">'+poster(pick,'micro','',s)+'<span class="split-copy"><strong>'+esc(n.caption)+'</strong><small>'+esc(pick.pack)+' · 第 '+(n.pose.sources[0].clock?.clock?.tick??Math.round(n.pose.time*120))+' 步</small></span></div>'+
      '<div class="note-quote">'+esc(n.text)+'</div>'+end('copy-scene','生成现场并复制',btn('past','prev','返回','plain',attr(n.id)),'','copy'),'medium');break
   }
   case 'copy-scene':{
    const n=activeNote;el.disabled=true;
    try{const text=await projectNote(n);if(dlg.open&&kind==='scene-transfer'&&activeNote===n)await copy(text)}
    catch{if(dlg.open&&kind==='scene-transfer'&&activeNote===n)message('现场暂时无法复现。意见已保留，请核对动作版本后再试。')}
    finally{el.disabled=false}break
   }
   case 'guide-turn':showGuide(+i);break;
   case 'guide-contact':contactStep(dlg,+i);break;
   case 'guide-watch':case 'guide-fit':{
     const r=rowBy('strike'),orig=sideFor(r),t=meta(orig).duration*Number(el.dataset.part||.457);close();
     const pose=readyPose([orig],t,false,{...cameraFor(orig),yaw:a==='guide-fit'?-33:-63});
     if(a==='guide-fit')app.compare([orig,sideFor(rowBy('signal'))],poseSwap(pose));else app.viewer(pose);
     break
   }
   default:handle(a,el)
  }
 });
 function poseSwap(p){return {time:p.time,camera:p.camera,align:'raw'}}
 return {handle,note,close}
}
