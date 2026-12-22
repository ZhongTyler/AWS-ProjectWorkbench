import {nativeAtlasReviewView} from './native-atlas-review-view.js';
import {bindAtlasMedia,atlasTaskView} from './native-atlas-view.js';
import {atlasLibraryView,atlasLibrarySelection,bindAtlasLibraryMedia} from './native-atlas-library-view.js';
import {progressPreview,rememberProgressContexts} from './native-progress-view.js';
import {observationsView} from '/workspace-observations-view.js';
import {taskControlView} from '/task-control-view.js';
import {taskPaused,taskNeedsUser,taskWorkflowState,taskActive} from '/task-state.mjs';
import {taskNextView} from '/task-next-view.js';
import {feedbackHandlingView} from '/feedback-handling-view.js';
import {drawHarbor} from '/beacon-model.mjs';
import {drawDock,harborBuild} from '/harbor-scene.mjs';
import {sourceViews} from '/workspace-source-view.js';
import {ownerGoalView} from '/owner-goal-view.js';
import {renderMarkdown,markdownReferences} from '/markdown-view.js';
import {nativeLinkPrefix,readNativeLink} from '/native-link.mjs';
import {moduleViews} from '/workspace-modules-view.js';

// Alternative organizations of the same workspace and task sources.
const root=document.querySelector('#root');
const params=new URLSearchParams(location.search);
const acknowledgementRequests=new Map();
const feedbackRequests=new Map();
const state={
  variant:['A','B','A1','A2','A3'].includes(params.get('variant'))?params.get('variant'):'A2',
  page:params.get('page')??'active',
  module:params.get('module')??'harbor',
  task:params.get('task')??'beacon',area:params.get('area')??'tasks',
  document:params.get('document')??'design',
  documentAnchor:(()=>{try{return decodeURIComponent(location.hash.slice(1))||params.get('anchor')||'';}catch{return params.get('anchor')||'';}})(),
  documentReturn:['module-progress','module-area','task','review'].includes(params.get('returnPage'))?params.get('returnPage'):'module-current',
  documentReturnModule:params.get('returnModule')??null,
  documentReturnTask:params.get('returnTask')??null,
  documentReturnY:/^\d{1,7}$/.test(params.get('returnY')??'')?Number(params.get('returnY')):0,
  recordRev:params.get('rev')||null,sourceRecord:null,sourceError:null,sourceErrorStatus:null,sourceNewRevision:null,
  assetModule:params.get('assetModule')??params.get('module'),assetQuery:params.get('assetQuery')??'',assetStage:params.get('assetStage')??'all',assetScope:params.get('assetScope')??'current',assetSort:params.get('assetSort')??'order',assetPage:Number(params.get('assetPage')??1),
  scene:params.get('scene')??'normal',
  query:params.get('q')??'',compare:false,playing:false,player:28,feedback:null,delivery:null,
  taskScope:params.get('scope')??(params.get('variant')==='A1'?'others':'active'),
  filterState:params.get('status')??'',filterModule:params.get('filterModule')??'',filterOwner:params.get('owner')??'',
  sort:params.get('sort')??'attention',group:params.get('group')??'none',
  taskView:params.get('view')??(params.get('variant')==='A3'?'board':'list'),
  showFilters:false,showDistribution:false,showDeliveries:true,returnTo:['active','modules','health'].includes(params.get('contextPage'))?{page:params.get('contextPage'),scrollY:/^\d{1,7}$/.test(params.get('contextY')??'')?Number(params.get('contextY')):0}:null
};
let snapshot,health,observations,animation,refreshSequence=0,writing=false,navigationSequence=0,nativeReadSequence=0,observationReadSequence=0,observationsLoading=false,observationsError=null;
const drafts=new Map();
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const time=value=>value?new Date(value).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}):'待核对';
const active=taskActive;
const category=task=>taskPaused(task)?'paused':task.state==='已完成'?'done':task.state==='待确认'?'review':'active';
const status=task=>`<span class="state ${category(task)}">${escape(taskPaused(task)?'已暂停':task.nativeSequence?(task.nativeBacklog?'未接入':task.state==='已完成'?'顺序已结':'未闭合'):task.nativeObject?task.state:snapshot.demo||task.nativeTask||task.nativeRun?task.phase||task.state:task.state)}</span>`;
const mark=module=>`<span class="module-mark" style="background:${module.color}">${escape(module.short)}</span>`;
const button=(label,action,extra='',className='')=>`<button data-action="${action}" ${extra} class="${className}">${label}</button>`;
const currentModule=()=>snapshot.modules.find(module=>module.id===state.module)??snapshot.modules[0];
const queue=()=>snapshot.modules.flatMap(module=>module.tasks.filter(taskNeedsUser).map(task=>({...task,module})));
const navigation=(page,module,task)=>`data-page="${escape(page)}"${module?` data-module="${escape(module)}"`:''}${task?` data-task="${escape(task)}"`:''}`;
const ownerGoal=ownerGoalView({escape,button,render});
const sourceView=sourceViews({currentModule,state,drafts,escape,button,navigation,heading,moduleHeading,status,goalPanel:module=>ownerGoal.html(module),assetLibrary:module=>atlasLibraryView(module,{state,escape,button}),taskList:module=>nativeTaskPanel(module),moduleSection:module=>modulesView.section(module),artifactView:recordArtifact,draftPanel:module=>modulesView.draftList(module),feedbackHistory:(module,item,history)=>feedbackView.html(module,item,history),taskControls:(module,item)=>taskControl.html(module,item)+taskNext.html(module,item),atlasReview:{panel:(module,item)=>atlasReview.panel(module,item),missing:(module,id)=>atlasReview.missing(module,id)}});
const modulesView=moduleViews({state,escape,button,api,notice,go,currentModule,moduleHeading,refresh,render,openSourceRecord,onDraftChange:draftChanged});
const feedbackView=feedbackHandlingView({escape,button,api,notice,refresh,render,drafts:module=>modulesView.verdictDrafts(module)});
const taskControl=taskControlView({escape,button,api,notice,refresh,render,currentModule,state,drafts:module=>modulesView.controlDrafts(module)});
const taskNext=taskNextView({escape,button,api,notice,refresh,render,currentModule,state,drafts:module=>modulesView.nextDrafts(module)});
const atlasReview=nativeAtlasReviewView({state,currentModule,drafts:module=>modulesView.atlasDrafts(module),api,refresh,render,escape,notice,button,navigation,heading});
function draftChanged(id){restoreFeedbackDraft(id);feedbackView.restore(id);}
const sourceCurrentPage=()=>sourceView.current();
const sourceTaskPage=review=>sourceView.task(review);

async function api(path,input) {
  const response=await fetch(path,input?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)}:undefined);
  const result=await response.json();
  if(!response.ok)throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}

async function openSourceRecord(module,id,revision){
  const token=++navigationSequence;
  const query=new URLSearchParams({module,id});if(revision)query.set('rev',String(revision));
  const result=await api('/api/workspace-record?'+query);
  if(token!==navigationSequence)return;
  captureDocumentReturn();
  state.document=id;state.sourceRecord=result;state.recordRev=String(result.rev);state.sourceError=null;state.sourceNewRevision=null;
  go('document',module);record('document-open');
}

function notice(message) {
  const node=document.querySelector('#message');
  node.textContent=message;node.classList.add('visible');
  clearTimeout(notice.timer);notice.timer=setTimeout(()=>node.classList.remove('visible'),4000);
}

function record(type,extra={}) {
  return api('/api/event',{type,variant:state.variant,page:state.page,module:state.module,...extra}).catch(()=>notice('操作记录暂未保存，可继续使用工作台'));
}

async function refresh({healthCheck=true}={}) {
  const sequence=++refreshSequence;
  const query='?scene='+encodeURIComponent(state.scene);
  const result=await Promise.all([api('/api/snapshot'+query),healthCheck||!health?api('/api/health'+query):Promise.resolve(health)]);
  if(sequence===refreshSequence){
    [snapshot,health]=result;
    if(!snapshot.modules.some(module=>module.id===state.module))state.module=snapshot.modules[0]?.id??'';
    const module=currentModule();
    if(state.sourceRecord?.native&&(!module?.available||![...module.documents,...(state.sourceRecord.nativeAsset?module.nativeAssets??[]:[])].some(item=>item.id===(state.sourceRecord.linkBasis?.root??state.document)))){state.sourceRecord=null;state.sourceError='原来源不可用或可见范围已变化，请从模块重新核对。';state.sourceErrorStatus=403;}
    if(!snapshot.demo&&state.recordRev&&state.page==='document'&&!state.sourceRecord&&!state.sourceError){
      try{state.sourceRecord=await api('/api/workspace-record?'+new URLSearchParams({module:state.module,id:state.document,rev:state.recordRev}));}
      catch(error){state.sourceError=error.message;state.sourceErrorStatus=error.status;}
    }
  }
}

async function refreshObservations({redraw=true,refreshSources=true}={}) {
  const request=++observationReadSequence,navigation=navigationSequence;
  observationsLoading=true;observationsError=null;if(redraw)render();
  try{if(refreshSources)await refresh();if(request!==observationReadSequence||navigation!==navigationSequence||state.page!=='health')return false;const value=await api('/api/observations');if(request!==observationReadSequence||navigation!==navigationSequence||state.page!=='health')return false;observations=value;observationsLoading=false;if(redraw)render();return true;}
  catch(error){if(request!==observationReadSequence||navigation!==navigationSequence||state.page!=='health')return false;observationsLoading=false;observationsError=error.message;if(redraw)render();return false;}
}

function rememberDraft() {
  const note=document.querySelector('#feedback-note');
  if(note){
    const module=currentModule(),item=module.tasks.find(item=>item.id===state.task),key=state.module+':'+state.task,previous=drafts.get(key),submit=document.querySelector('[data-action="feedback"]'),choice=document.querySelector('input[name=choice]:checked')?.value??'需要修改';
    if(snapshot.demo||note.value||previous||choice!=='需要修改'){
      const taskRev=Number(submit?.dataset.expected),same=previous?.note===note.value&&previous?.choice===choice&&previous?.taskRev===taskRev;
      const draft={note:note.value,choice,taskRev,assetRev:Number(submit?.dataset.basis)||null,requestId:same&&previous.requestId?previous.requestId:'review-'+crypto.randomUUID(),restored:previous?.restored??false};drafts.set(key,draft);
      if(!snapshot.demo&&item&&!item.nativeRun&&module.writableKinds?.includes('reviews'))modulesView.feedbackDrafts(module).save({id:item.id,kind:'reviews',baseRev:taskRev,title:'反馈 · '+item.title.slice(0,480),data:{note:draft.note,choice:draft.choice,requestId:draft.requestId}},text=>{if(state.module===module.id&&state.task===item.id){const status=document.querySelector('#feedback-draft-status');if(status)status.textContent=text;}});
    }
  }
  const idea=document.querySelector('#idea-note');
  if(idea)drafts.set('idea:'+state.module,idea.value);
}
function restoreFeedbackDraft(moduleId){
  if(!snapshot||snapshot.demo||!['task','review'].includes(state.page)||state.module!==moduleId)return;
  const module=currentModule(),item=module.tasks.find(item=>item.id===state.task),key=moduleId+':'+state.task;
  if(!item||item.nativeRun||item.nativeTask||drafts.has(key))return;
  const stored=modulesView.feedbackDrafts(module).latest(item.id)?.draft;
  if(stored){drafts.set(key,{...stored.data,taskRev:stored.baseRev,assetRev:null,restored:true});render();}
}

function captureDocumentReturn(returnModule){
  if(state.page==='document')return;
  state.documentReturn=['module-progress','module-area','task','review'].includes(state.page)?state.page:'module-current';
  state.documentReturnModule=returnModule??state.module;
  state.documentReturnTask=['task','review'].includes(state.page)?state.task:null;
  state.documentReturnY=window.scrollY;
}

function saveLocation() {
  const search=new URLSearchParams({variant:state.variant,page:state.page,module:state.module,task:state.task,document:state.document,area:state.area});
  if(state.assetModule===state.module){for(const [key,value]of Object.entries({assetModule:state.assetModule,assetQuery:state.assetQuery,assetStage:state.assetStage,assetScope:state.assetScope,assetSort:state.assetSort,assetPage:state.assetPage}))if(value!==undefined&&value!==null)search.set(key,String(value));}
  if(state.recordRev)search.set('rev',state.recordRev);
  if(state.page==='document'&&state.documentAnchor)search.set('anchor',state.documentAnchor);
  if(state.page==='document'&&state.documentReturn!=='module-current')search.set('returnPage',state.documentReturn);
  if(state.page==='document'&&state.documentReturnModule)search.set('returnModule',state.documentReturnModule);
  if(state.page==='document'&&state.documentReturnTask)search.set('returnTask',state.documentReturnTask);
  if(state.page==='document'&&state.documentReturnY)search.set('returnY',String(Math.max(0,Math.min(9999999,Math.floor(state.documentReturnY)))));
  if(state.scene!=='normal')search.set('scene',state.scene);
  if(state.returnTo&&['task','review','document'].includes(state.page)){search.set('contextPage',state.returnTo.page);search.set('contextY',String(Math.max(0,Math.min(9999999,Math.floor(state.returnTo.scrollY)))));}
  for(const [key,value] of Object.entries({q:state.query,scope:state.taskScope,status:state.filterState,filterModule:state.filterModule,owner:state.filterOwner,sort:state.sort,group:state.group,view:state.taskView}))if(value)search.set(key,value);
  history.replaceState(null,'','?'+search);
}

function go(page,module,task) {
  navigationSequence++;nativeReadSequence++;
  rememberDraft();
  if(['active','modules'].includes(state.page)&&!['active','modules','health'].includes(page))state.returnTo={page:state.page,scrollY:window.scrollY};
  if(state.page==='health'&&['task','review','document'].includes(page))state.returnTo={page:'health',scrollY:window.scrollY};
  if(page==='health')state.returnTo=null;
  if(page!=='health'){observationReadSequence++;observationsLoading=false;observationsError=null;}
  state.page=page;
  if(page!=='document'){state.sourceRecord=null;state.recordRev=null;state.sourceError=null;state.sourceNewRevision=null;}
  if(module)state.module=module;
  if(task&&state.task!==task){state.task=task;state.feedback=null;state.delivery=null;}
  state.playing=false;state.player=28;
  saveLocation();render();record('page-open');
  document.querySelector('#main')?.focus({preventScroll:true});
  window.scrollTo(0,0);
  if(page==='document')scrollToDocumentAnchor();
}
function scrollToDocumentAnchor(){if(state.page==='document'&&state.documentAnchor)document.getElementById(state.documentAnchor)?.scrollIntoView({block:'start'});}

function stack(module) {
  const counts={active:0,review:0,paused:0,done:0};
  for(const task of module.tasks)counts[category(task)]++;
  const total=module.tasks.length;
  if(module.progressKnown===false)return {counts,total,unknown:true,html:'<p class="source-info">'+(total?total+'项已接入；整项目覆盖未知。':'任务清单未接入，查看模块原生进度。')+'</p>'};
  return {counts,total,html:`<div class="stacked-bar" role="img" aria-label="${escape(module.name)}，共${total}项，推进中${counts.active}项，待审阅${counts.review}项，暂停${counts.paused}项，完成${counts.done}项">${Object.entries(counts).map(([key,count])=>`<span class="segment-${key}" style="width:${total?count/total*100:0}%"></span>`).join('')}</div>`};
}

function legend() {
  return '<div class="legend"><span><i class="dot"></i>推进与等待</span><span><i class="dot review"></i>待审阅</span><span><i class="dot paused"></i>已暂停</span><span><i class="dot done"></i>已完成</span></div>';
}

function chart() {
  return `<section class="flow-summary" aria-label="各模块任务分布"><div class="summary-head"><h2>各模块任务分布</h2>${legend()}</div>${snapshot.modules.map(module=>{
    const data=stack(module);
    return `<div class="chart-row">${button(escape(module.name),'go',navigation('module-progress',module.id))}${module.available?data.html:'<span class="muted small">来源失联，数量待核对</span>'}<span class="chart-total">${module.available?(data.unknown?(data.total?data.total+'项已接':'未接任务'):data.total+' 项'):'未知'}</span></div>`;
  }).join('')}</section>`;
}

function taskRows(tasks,module) {
  if(!tasks.length)return '<p class="empty">没有符合条件的任务。可以清空查找条件，或查看模块任务全貌。</p>';
  return tasks.map(task=>{
    const source=task.module??module;
    const next=taskNeedsUser(task)?'review':'task',action=task.nextAction;
    return button(`<span><span class="task-title"><i class="dot ${category(task)}"></i>${escape(task.title)}</span><span class="task-meta">${task.nativeAtlas?'资源审阅 / ':''}${escape(source.name)} / ${escape(task.owner)}</span>${action?'<span class="task-meta task-next-meta">'+escape(action.status==='current'?action.actor+'：'+action.action:action.status==='outdated'?'下一行动待重核':'下一执行者未明确')+'</span>':task.continuation?.status==='current'?'<span class="task-meta task-next-meta">原续接：'+escape(task.continuation.nextStep.length>140?task.continuation.nextStep.slice(0,140)+'…':task.continuation.nextStep)+'</span>':''}</span><span class="task-right">${status(task)}<span>${task.nativeRun?'状态序号':task.nativeTask?'源版本':'修订'} ${task.nativeTask?escape(task.rev.slice(0,8)):task.rev??'unknown'}</span></span>`,'go',navigation(next,source.id,task.id),'task-row');
  }).join('');
}

function nativeTaskPanel(module){
  if(!module.tasks.some(task=>task.nativeTask))return '';
  const current=module.tasks.filter(active),groups=[['排队未接入',module.tasks.filter(task=>task.nativeBacklog===true)],['已暂停',module.tasks.filter(task=>taskPaused(task))],['已完成记录',module.tasks.filter(task=>task.state==='已完成')]];
  return `<section class="panel native-task-panel"><div class="panel-header"><h2>当前任务</h2><span class="small muted">${current.length} 项</span></div><div class="task-list">${current.length?taskRows(current,module):'<p class="empty">当前没有已接入的活跃条目。</p>'}</div>${groups.filter(([,rows])=>rows.length).map(([label,rows])=>`<details class="native-task-group"><summary>${label} <span>${rows.length}</span></summary><div class="task-list">${taskRows(rows,module)}</div></details>`).join('')}</section>`;
}
function taskPanel(module) {
  let tasks=(module?module.tasks:snapshot.modules.flatMap(source=>source.tasks.filter(active).map(task=>({...task,module:source}))));
  if(state.query)tasks=tasks.filter(task=>(task.title+' '+task.owner).includes(state.query));
  const title=module?'全部任务':'当前活跃任务';
  return `<section class="panel"><div class="panel-header"><h2>${title}</h2><span class="muted small">${tasks.length} 项</span></div><form class="list-tools" id="search-form"><input class="search" id="task-search" type="search" aria-label="查找任务" placeholder="查找任务或负责人" value="${escape(state.query)}"><button type="submit">查找</button></form><div class="task-list">${taskRows(tasks,module)}</div></section>`;
}

function sceneCanvas(asset='B',className='mini-scene',scene=state.page==='review'&&state.task==='door'?'door':'beacon') {
  const revised=currentModule().documents?.find(document=>document.id==='candidate')?.rev>1;
  return `<canvas class="${className}" data-asset="${asset}" data-scene="${scene}" data-color="${asset==='B'&&revised?'#ddca8c':'#ffe89b'}" aria-label="雾港信号码头，${scene==='door'?'仓库入口提示':asset==='A'?'信标持续亮光':'信标双脉冲'}预览"></canvas>`;
}

function reviewCards() {
  const items=queue();
  if(!items.length)return '<p class="empty">当前没有待审阅项。</p>';
  return items.map(task=>`<article class="review-card">${sceneCanvas('B','mini-scene',task.id==='door'?'door':'beacon')}<h3>${escape(task.title)}</h3><p>${escape(task.module.name)} / ${escape(task.owner)}</p>${button('打开审阅','go',navigation('review',task.module.id,task.id),'text-button')}</article>`).join('');
}

function heading(title,description,actions='') {
  return `<header class="heading"><div><h1>${title}</h1>${description?`<p>${description}</p>`:''}</div><div class="heading-actions">${actions}</div></header>`;
}

function overviewTabs() {
  const firstLabel=['A1','A2','A3'].includes(state.variant)?'任务总览':'活跃任务 <span class="count">'+snapshot.modules.flatMap(module=>module.tasks).filter(active).length+'</span>';
  return `<div class="tabs">${button(firstLabel,'go',navigation('active'),' '+(state.page==='active'?'active':''))}${button('各模块全貌','go',navigation('modules'),state.page==='modules'?'active':'')}</div>`;
}

function allTasks() {
  return snapshot.modules.flatMap(module=>module.tasks.map(task=>({...task,module})));
}

function workflowState(task) {
  return taskWorkflowState(task);
}

const workflowLabels={review:'待你处理',working:'进行中',ready:'待推进',backlog:'排队未接入',waiting:'等待前置',other:'等待其他执行者',unassigned:'下一行动待明确',paused:'已暂停',done:'已完成'};
const scopeLabels={active:'活跃任务',others:'其他活跃任务',review:'待你处理',delivered:'最近交付',all:'全部任务'};

function deliveries() {
  return snapshot.modules.flatMap(module=>module.documents.flatMap(document=>{
    let receipt;try{receipt=JSON.parse(document.note);}catch{}
    return receipt?.type==='delivery'?[{...document,module,receipt}]:[];
  }));
}

function scopedTasks(scope=state.taskScope) {
  const records=allTasks();
  if(scope==='active')return records.filter(active);
  if(scope==='others')return records.filter(task=>active(task)&&!taskNeedsUser(task));
  if(scope==='review')return records.filter(task=>workflowState(task)==='review');
  if(scope==='delivered') {
    const keys=new Set(deliveries().map(item=>item.module.id+':'+item.receipt.taskId));
    return records.filter(task=>keys.has(task.module.id+':'+task.id));
  }
  return records;
}

function selectedTasks() {
  const query=state.query.toLocaleLowerCase().trim();
  const records=scopedTasks().filter(task=>
    (!query||(task.title+' '+task.owner+' '+task.module.name+' '+task.note+' '+(task.nextAction?.actor??'')+' '+(task.nextAction?.action??'')+' '+(task.continuation?.status==='current'?task.continuation.currentFocus+' '+task.continuation.nextStep:'')).toLocaleLowerCase().includes(query))&&
    (!state.filterState||workflowState(task)===state.filterState)&&
    (!state.filterModule||task.module.id===state.filterModule)&&
    (!state.filterOwner||task.owner===state.filterOwner)
  );
  const rank={review:0,unassigned:1,working:2,ready:3,waiting:4,other:5,backlog:6,paused:7,done:8};
  return records.sort((left,right)=>{
    if(state.sort==='title')return left.title.localeCompare(right.title,'zh-CN');
    if(state.sort==='module')return left.module.name.localeCompare(right.module.name,'zh-CN')||left.title.localeCompare(right.title,'zh-CN');
    if(state.sort==='owner')return left.owner.localeCompare(right.owner,'zh-CN')||left.title.localeCompare(right.title,'zh-CN');
    return rank[workflowState(left)]-rank[workflowState(right)]||left.module.name.localeCompare(right.module.name,'zh-CN')||left.title.localeCompare(right.title,'zh-CN');
  });
}

function selectControl(label,key,options,disabled=false) {
  return `<label class="explorer-select">${label}<select data-control="${key}" aria-label="${label}" ${disabled?'disabled':''}>${options.map(([value,text])=>`<option value="${escape(value)}" ${state[key]===value?'selected':''}>${escape(text)}</option>`).join('')}</select></label>`;
}

function explorerToolbar() {
  const owners=[...new Set(allTasks().map(task=>task.owner))];
  const count=[state.filterState,state.filterModule,state.filterOwner].filter(Boolean).length;
  return `<div class="explorer-toolbar">
    <form id="explorer-search"><input type="search" id="explorer-query" aria-label="搜索任务" value="${escape(state.query)}" placeholder="搜索任务、模块或负责人"><button type="submit">搜索</button></form>
    <div class="explorer-controls">
      ${button('筛选'+(count?' '+count:''),'filters','aria-expanded="'+state.showFilters+'" aria-controls="task-filters"',state.showFilters?'selected-control':'')}
      ${selectControl('排序','sort',[['attention','处理顺序'],['title','任务名称'],['module','模块名称'],['owner','负责人']])}
      ${selectControl('分组','group',[['none','不分组'],['module','按模块'],['status','按状态'],['owner','按负责人']])}
      <div class="view-choice" role="group" aria-label="任务呈现方式">${button('列表','task-view','data-view="list" aria-pressed="'+(state.taskView==='list')+'"')}${button('状态分栏','task-view','data-view="board" aria-pressed="'+(state.taskView==='board')+'"')}</div>
    </div>
  </div><div id="task-filters" class="filter-fields" ${state.showFilters?'':'hidden'}>
    ${selectControl('处理状态','filterState',[['','全部状态'],...Object.entries(workflowLabels)])}
    ${selectControl('所属模块','filterModule',[['','全部模块'],...snapshot.modules.map(module=>[module.id,module.name])])}
    ${selectControl('负责人','filterOwner',[['','全部负责人'],...owners.map(owner=>[owner,owner])])}
    ${button('清空搜索与筛选','clear-filters','','text-button')}
  </div>`;
}

function groupRecords(records) {
  if(state.group==='none')return [['',records]];
  const groups=new Map();
  for(const task of records) {
    const title=state.group==='module'?task.module.name:state.group==='owner'?task.owner:workflowLabels[workflowState(task)];
    if(!groups.has(title))groups.set(title,[]);
    groups.get(title).push(task);
  }
  return [...groups.entries()];
}

function explorerResults() {
  const records=selectedTasks();
  const scopeCount=scopedTasks().length;
  const hasFilters=state.query||state.filterState||state.filterModule||state.filterOwner;
  const uncovered=snapshot.modules.filter(module=>module.available&&module.progressKnown===false&&!module.tasks.length).length;
  const partial=snapshot.modules.filter(module=>module.available&&module.progressKnown===false&&module.tasks.length).length;
  const caption=`<div class="result-caption"><span>显示 ${records.length} / ${scopeCount} 项${hasFilters?' · 已应用筛选':''}${uncovered?` · ${uncovered} 个来源未提供任务清单`:''}${partial?` · ${partial} 个来源仅接入部分任务`:''}</span>${state.taskScope==='delivered'?'<span>交付时间未登记</span>':''}${state.taskView==='board'?'<span>分栏按处理状态，分组在栏内显示</span>':''}</div>`;
  if(!records.length)return caption+`<div class="empty-result"><h3>当前条件下没有任务</h3><p>查找范围为“${scopeLabels[state.taskScope]}”。可以清空条件，或切换到全部任务。</p>${button('清空搜索与筛选','clear-filters')}${button('查看全部任务','scope','data-scope="all"','text-button')}</div>`;
  if(state.taskView==='board') {
    const columns=Object.entries(workflowLabels).filter(([key])=>records.some(task=>workflowState(task)===key));
    return caption+`<div class="task-board" style="--column-count:${columns.length}">${columns.map(([key,title])=>{
      const items=records.filter(task=>workflowState(task)===key);
      return `<section class="board-column" data-column="${key}"><div class="board-column-title"><span class="dot ${key==='review'?'review':key==='done'?'done':key==='paused'?'paused':''}"></span><h3>${title}</h3><span>${items.length}</span></div>${groupRecords(items).map(([group,tasks])=>`${group?'<p class="board-group">'+escape(group)+'</p>':''}${tasks.map(task=>button(`<span class="board-task-title">${escape(task.title)}</span><span class="board-task-module">${escape(task.module.name)}</span><span class="board-task-owner">${escape(task.owner)}<span>${task.nativeRun?'状态序号':task.nativeTask?'源版本':'修订'} ${task.nativeTask?escape(task.rev.slice(0,8)):task.rev??'unknown'}</span></span>`,'go',navigation(taskNeedsUser(task)?'review':'task',task.module.id,task.id),'board-task')).join('')}`).join('')}</section>`;
    }).join('')}</div>`;
  }
  return caption+groupRecords(records).map(([title,tasks])=>`<section class="result-group">${title?`<h3 class="group-title">${escape(title)}<span>${tasks.length}</span></h3>`:''}<div class="task-list">${taskRows(tasks)}</div></section>`).join('');
}

function scopeNavigation() {
  const scopes=state.variant==='A1'?['others','active','all']:['active','review','delivered','all'];
  if(!scopes.includes(state.taskScope))scopes.splice(1,0,state.taskScope);
  return `<nav class="scope-tabs" aria-label="任务查看范围">${scopes.map(scope=>button(scopeLabels[scope]+` <span>${scopedTasks(scope).length}</span>`,'scope',`data-scope="${scope}" aria-pressed="${state.taskScope===scope}"`,state.taskScope===scope?'active':'')).join('')}</nav>`;
}

function taskExplorer() {
  return `<section class="panel task-explorer" aria-label="任务查阅">${scopeNavigation()}${explorerToolbar()}<div id="task-results">${explorerResults()}</div></section>`;
}

function deliveryPanel(compact=false) {
  const items=deliveries();
  return `<section class="panel delivery-panel ${compact?'delivery-compact':''}"><div class="panel-header"><h2>最近交付</h2><span class="muted small">${items.length} 项</span></div>${items.map(item=>button(`<span class="delivery-check">✓</span><span><strong>${escape(item.title)}</strong><span class="delivery-meta">${escape(item.module.name)} / ${escape(item.receipt.version)}</span><span class="source-info">交付时间未登记</span></span>`,'document',`data-module="${escape(item.module.id)}" data-document="${escape(item.id)}"`,'delivery-row')).join('')||'<p class="empty">暂无可核对的交付记录。</p>'}</section>`;
}

function distributionPanel() {
  return `<section class="distribution-disclosure"><button data-action="distribution" aria-expanded="${state.showDistribution}" aria-controls="workspace-distribution"><span>各模块任务分布</span><span class="muted small">${snapshot.modules.length} 个模块</span><span>${state.showDistribution?'收起':'展开'}</span></button><div id="workspace-distribution" ${state.showDistribution?'':'hidden'}>${chart()}</div></section>`;
}

function deliveryIdentity(item) {
  return item.module.id+':'+item.id+':'+item.rev;
}

function deliveryAttention() {
  const items=deliveries().filter(item=>!item.module.tasks.find(task=>task.id===item.receipt.taskId)?.deliveryAcknowledgements?.some(ack=>ack.id===item.id&&ack.rev===item.rev));
  if(!items.length)return '';
  return `<section class="delivery-attention" aria-label="首页最近交付">
    <button class="delivery-attention-toggle" data-action="toggle-deliveries" aria-expanded="${state.showDeliveries}" aria-controls="delivery-attention-cards">
      <span>最近交付</span><span class="small muted">${items.length} 项待了解</span><span>${state.showDeliveries?'收起':'展开'}</span>
    </button>
    <div class="delivery-attention-cards" id="delivery-attention-cards" ${state.showDeliveries?'':'hidden'}>
      ${items.map(item=>`<article class="delivery-attention-card">
        ${item.module.writable===false?'':button('×','dismiss-delivery',`data-delivery="${escape(deliveryIdentity(item))}" aria-label="已了解并移出首页：${escape(item.title)}" title="已了解，移出首页"`,'dismiss-delivery')}
        ${button(`<span class="delivery-card-module">${mark(item.module)}${escape(item.module.name)}</span><strong>${escape(item.title)}</strong><span class="delivery-card-version">${escape(item.receipt.version)}</span><span class="delivery-card-footer">查看交付<span>${item.receipt.deliveredAt?escape(new Date(item.receipt.deliveredAt).toLocaleString('zh-CN')):'交付时间未登记'}</span></span>`,'document',`data-module="${escape(item.module.id)}" data-document="${escape(item.id)}"`,'open-delivery-card')}
      </article>`).join('')}
    </div>
  </section>`;
}

function attentionBand() {
  return `<section class="attention-band"><div class="section-heading"><h2>待你处理</h2><span class="muted small">${queue().length} 项</span></div><div class="attention-items">${queue().map(task=>{
    const candidate=task.module.documents.find(document=>document.id==='candidate');
    return `<article class="attention-item">${sceneCanvas('B','mini-scene',task.id==='door'?'door':'beacon')}<div><span class="small muted">${escape(task.module.name)} / ${escape(candidate.title)}</span><h3>${escape(task.title)}</h3><p>${escape(task.note)}</p>${button(task.id==='door'?'打开试玩与反馈':'打开资源审阅','go',navigation('review',task.module.id,task.id),'primary')}</div></article>`;
  }).join('')||'<p class="empty">当前没有需要你处理的事项。</p>'}</div></section>`;
}

function refinedOverview() {
  const head=heading('工作总览','',button('刷新来源','refresh'))+overviewTabs();
  if(state.variant==='A1')return head+attentionBand()+`<div class="focus-layout"><div>${taskExplorer()}${distributionPanel()}</div><aside>${deliveryPanel()}</aside></div>`;
  if(state.variant==='A2')return head+`<div class="unified-layout delivery-first">${distributionPanel()}${deliveryAttention()}${taskExplorer()}</div>`;
  return head+taskExplorer()+`<div class="board-support">${deliveryPanel(true)}${distributionPanel()}</div>`;
}

function activePage() {
  if(state.variant.startsWith('A')&&state.variant!=='A')return refinedOverview();
  return heading('工作总览','先看需要你处理的事，再了解正在推进的工作。',button('刷新来源','refresh'))+overviewTabs()+`<div class="overview-grid"><div>${chart()}${taskPanel()}</div><aside><section class="panel attention"><div class="panel-header"><h2>待你处理</h2><span class="small muted">${queue().length} 项</span></div>${reviewCards()}</section><div class="side-note"><h3>最近交付</h3><div class="activity"><time>样例交付记录</time><p>键盘与触屏输入已完成验收</p><span class="small muted">雾港信号 / 程序会话</span></div><div class="activity"><time>样例交付记录</time><p>字幕原件与校正结果分别导出</p><span class="small muted">字幕校正工具 / 工具会话</span></div></div></aside></div>`;
}

function moduleCards() {
  return snapshot.modules.map(module=>{
    const {counts,total,html}=stack(module);
    return `<article class="module-card"><div class="module-card-head">${mark(module)}<div><h2>${escape(module.name)}</h2><span class="small muted">${escape(module.type)}</span></div></div><p>${escape(module.next)}</p>${module.available?html:'<p class="error">来源暂不可用，任务进度待核对</p>'}<div class="counts">${module.available?`<span>共 ${total} 项</span><span>${counts.review} 项待审阅</span><span>${counts.paused} 项已暂停</span><span>${counts.done} 项已完成</span>`:'<span>上次状态无法确认</span>'}</div><div class="card-links">${button('查看进度','go',navigation('module-progress',module.id),'text-button')}${button('查看现状','go',navigation('module-current',module.id),'text-button')}</div><p class="source-info">${module.available?'最近核对 '+time(module.checkedAt):'来源核对待恢复'}</p></article>`;
  }).join('');
}

function portfolioPage() {
  const rows=snapshot.modules.map(module=>{
    const data=stack(module);
    return `<article class="portfolio-row"><div class="portfolio-name">${mark(module)}<div><h2>${escape(module.name)}</h2><p>${escape(module.type)} / ${escape(module.owner)}</p></div></div><div>${module.available?`<div class="portfolio-states"><span>${data.unknown?(data.total?data.total+' 项已接入，全量未知':'任务清单未接入'):data.total+' 项任务'}</span>${data.unknown?'':`<span>${data.counts.review} 待审阅</span><span>${data.counts.done} 已完成</span>`}</div>${module.progressExcerpts?.length&&data.unknown?'':data.html}${progressPreview(module,escape)}<p class="portfolio-next">${module.progressDocument?button("打开当前进度原文","native-document",`data-module="${escape(module.id)}" data-document="${escape(module.progressDocument.id)}"`,"text-button"):escape(module.next)}</p>`:'<p class="error">来源失联，当前进度未知</p>'}</div><div class="portfolio-actions">${button('查看进度','go',navigation('module-progress',module.id))}${button('现状与可用内容','go',navigation('module-current',module.id),'text-button')}</div></article>`;
  }).join('');
  return heading(state.page==='active'?'工作总览':'各模块全貌','所有任务与可用内容，都能从所属模块找到。',button('刷新来源','refresh'))+`<div class="b-overview"><section><div class="summary-head"><h2>模块</h2>${legend()}</div><div class="portfolio">${rows}</div><p class="source-info">条形长度表示本模块内任务数量分布；当前样例共 ${snapshot.modules.length} 个模块。</p></section><aside class="b-attention attention"><h2>待你处理 <span class="muted small">${queue().length}</span></h2>${reviewCards()}</aside></div>`;
}

function modulesPage() {
  if(state.variant==='B')return portfolioPage();
  if(state.variant!=='A') {
    const rows=snapshot.modules.map(module=>{
      const data=stack(module);
      return `<article class="portfolio-row"><div class="portfolio-name">${mark(module)}<div><h2>${escape(module.name)}</h2><p>${escape(module.type)} / ${escape(module.owner)}</p></div></div><div>${module.available?`<div class="portfolio-states"><span>${data.unknown?(data.total?data.total+' 项已接入，全量未知':'任务清单未接入'):data.total+' 项任务'}</span>${data.unknown?'':`<span>${data.counts.review} 待审阅</span><span>${data.counts.done} 已完成</span>`}</div>${module.progressExcerpts?.length&&data.unknown?'':data.html}${progressPreview(module,escape)}<p class="portfolio-next">${module.progressDocument?button("打开当前进度原文","native-document",`data-module="${escape(module.id)}" data-document="${escape(module.progressDocument.id)}"`,"text-button"):escape(module.next)}</p>`:'<p class="error">来源失联，当前进度未知</p>'}</div><div class="portfolio-actions">${button('查看进度','go',navigation('module-progress',module.id))}${button('现状与可用内容','go',navigation('module-current',module.id),'text-button')}</div></article>`;
    }).join('');
    return heading('工作总览','',button('刷新来源','refresh'))+overviewTabs()+`<section class="portfolio">${rows}</section>`;
  }
  return heading('工作总览','按模块查看全部任务，也能进入现有内容。',button('刷新来源','refresh'))+overviewTabs()+`<div class="module-grid">${moduleCards()}</div>`;
}

function moduleHeading(module) {
  return heading(`<span class="module-head">${mark(module)}<span>${escape(module.name)}</span></span>`,escape(module.description),!snapshot.demo&&module.directory?.open?button('打开原目录','open-directory',`data-module="${escape(module.id)}"`):'')+`<div class="tabs">${button('进度','go',navigation('module-progress',module.id),(state.page==='module-progress'||state.page==='module-area'&&['tasks','goals','owners','deps','budget','reviews'].includes(state.area))?'active':'')}${button('现状','go',navigation('module-current',module.id),(state.page==='module-current'||state.page==='module-area'&&!['tasks','goals','owners','deps','budget','reviews'].includes(state.area))?'active':'')}</div>`;
}

function moduleProgress() {
  const module=currentModule();
  if(!module.available)return moduleHeading(module)+ownerGoal.html(module)+'<div class="error">来源暂不可用，当前任务状态未知。请恢复来源后刷新核对。</div>';
  if(module.adapter)return sourceView.progress();
  const data=stack(module);
  return moduleHeading(module)+ownerGoal.html(module)+`<div class="module-summary"><section class="module-overview"><h2>本轮工作</h2><div class="milestone"><h3>${escape(module.next)}</h3><p>${escape(module.owner)}负责收口，${data.counts.review} 项等待审阅。</p>${button('打开待审阅项','go',navigation('review',module.id,module.tasks.find(task=>task.state==='待确认')?.id??module.tasks[0]?.id),'text-button')}</div></section><section class="module-overview"><div class="summary-head"><h2>任务分布</h2><span class="small muted">共 ${data.total} 项</span></div>${data.html}<div style="margin-top:15px">${legend()}</div><p class="source-info">原事项修订可查 / 最近核对 ${time(module.checkedAt)}</p></section></div>${taskPanel(module)}`;
}

function currentPage() {
  if(!snapshot.demo)return sourceCurrentPage();
  const module=currentModule();
  if(!module.available)return moduleHeading(module)+'<div class="error">来源暂不可用，现有内容待重新核对。</div>';
  const stable=module.documents.find(document=>document.id==='stable');
  const candidate=module.documents.find(document=>document.id==='candidate');
  const files=module.documents.filter(document=>document.id!=='stable'&&document.id!=='candidate');
  const scene=module.id==='harbor';
  return moduleHeading(module)+`<div class="current-grid"><section class="panel preview-panel"><div class="panel-header" style="padding:0"><h2>${scene?'当前稳定试玩':'当前可用内容'}</h2><span class="small muted">修订 ${stable.rev}</span></div><div class="version-line" style="margin-top:18px"><strong>${escape(stable.title)}</strong><span class="state done">当前采用</span></div><p class="muted small">${escape(stable.note)}</p>${scene?sceneCanvas('A'):'<div class="notice-line">'+escape(module.description)+'</div>'}<div class="preview-controls" style="margin-top:20px">${scene?button(state.playing?'暂停试玩':'开始试玩','play','','primary')+button('向右移动','move'):button('打开内容','document','data-document="stable"','primary')}<span class="small muted">${scene?'方向按钮可操作 / 预设小游戏':'来自本模块原记录'}</span></div>${scene?`<p class="source-info">${state.player>=160?'已抵达灯塔。':'沿码头向右移动到灯塔。'}</p>`:''}<div class="notice-line">正在制作 ${escape(candidate.title)}。${button('查看本轮进度','go',navigation('module-progress',module.id),'text-button')}</div></section><aside><section class="panel"><div class="panel-header"><h2>${module.id==='brainstorm'?'讨论与灵感':'文档与资料'}</h2></div>${files.map(document=>button(`<span class="file-symbol">文档</span><span>${escape(document.title)}<small>修订 ${document.rev} / ${escape(document.owner)}</small></span><span class="muted">›</span>`,'document',`data-document="${escape(document.id)}"`,'file-row')).join('')}</section>${module.id==='brainstorm'?`<section class="panel idea-box" style="margin-top:20px"><h2>记一个灵感</h2><textarea id="idea-note" aria-label="灵感内容" placeholder="先记下来，之后再展开讨论">${escape(drafts.get('idea:'+module.id)??'')}</textarea>${button('保存到灵感记录','idea','','primary')}<p class="source-info">保存在本次虚构工作流的原记录中。</p></section>`:`<section class="side-note"><h3>内容归属</h3><p class="small muted" style="margin-top:8px">${escape(module.owner)}维护当前内容和采用版本。审阅意见可从对应任务继续追踪。</p></section>`}</aside></div>`;
}

function reviewPage() {
  if(!snapshot.demo)return sourceTaskPage(true);
  const module=currentModule();
  const task=module.tasks.find(task=>task.id===state.task);
  if(!task)return heading('任务暂不可用','请刷新来源核对任务。',button('返回进度','go',navigation('module-progress',module.id)));
  const candidate=module.documents.find(document=>document.id==='candidate');
  const draft=drafts.get(module.id+':'+task.id)??{note:'',choice:'需要修改'};
  const items=queue();
  const history=(module.reviews??[]).filter(review=>review.refs.some(ref=>ref.id===task.id));
  return button('‹ 返回模块进度','go',navigation('module-progress',module.id),'text-button back-link')+heading(escape(task.title),escape(module.name)+' / '+escape(task.owner),button('查看模块现状','go',navigation('module-current',module.id)))+`<div class="review-queue" aria-label="连续审阅队列">${items.map(item=>button(escape(item.title),'go',navigation('review',item.module.id,item.id),item.id===task.id?'active':'')).join('')}</div><div class="review-layout"><div class="review-main"><section class="review-preview"><div class="summary-head"><div><h2>${escape(candidate.title)}</h2><p class="review-subtitle">所评任务修订 ${task.rev} / 候选修订 ${candidate.rev}</p></div>${button(state.compare?'单独预览':'与稳定版比较','compare')}</div>${state.compare?`<div class="compare-grid"><div>${sceneCanvas('A')}<p class="canvas-caption">稳定 v0.3 / 持续亮光</p></div><div>${sceneCanvas('B')}<p class="canvas-caption">${escape(candidate.title)} / 双脉冲</p></div></div>`:sceneCanvas('B')}<div class="preview-controls" style="margin-top:17px">${button(state.playing?'暂停预览':'播放预览','play','','primary')}<span class="small muted">原生像素比例 / 游戏内场景</span></div></section><section class="review-notes"><h2>这次需要你看什么</h2><p>${escape(task.note)}</p><p>请观察远景是否足够清楚、节奏是否合适，以及与码头场景是否协调。</p><p class="source-info">原意见、所评修订与后续交回版本关联到同一事项。</p></section></div><aside class="review-side"><section class="panel form-panel"><h2>审阅意见</h2><p class="review-subtitle">针对 ${escape(candidate.title)}</p><label class="field" for="feedback-note">你的意见</label><textarea id="feedback-note" placeholder="描述需要保留或修改的部分…">${escape(draft.note)}</textarea><div class="radio-row"><label><input type="radio" name="choice" value="需要修改" ${draft.choice==='需要修改'?'checked':''}>需要修改</label><label><input type="radio" name="choice" value="通过" ${draft.choice==='通过'?'checked':''}>通过</label></div><p id="form-error" class="form-error" role="alert"></p><div class="form-actions">${button('保存审阅意见','feedback',`data-expected="${task.rev}" data-basis="${candidate.rev}"`,'primary')}${state.feedback?button('演示 Agent 接手并交回新版','continue-demo'):''}${state.delivery?button('查看演示新版','review-new','','primary'):''}${state.feedback&&items.length>1?button('下一项','next-review'):''}</div><p class="source-info">样例意见实际保存。接手与交回由演示动作模拟。</p></section><section class="panel history" style="margin-top:18px"><h2 style="margin-bottom:18px">处理记录</h2><div class="history-row"><strong>${escape(candidate.title)}</strong><p>${escape(task.owner)}交回 / 等待审阅</p></div>${history.map(review=>`<div class="history-row"><strong>意见已保存</strong><p>${escape(JSON.parse(review.note).text)}</p></div>`).join('')}${state.delivery?'<div class="history-row"><strong>演示新版已交回</strong><p>已关联原意见 / 待你复验</p></div>':''}</section></aside></div>`;
}

function taskPage() {
  if(!snapshot.demo)return sourceTaskPage(false);
  const module=currentModule();
  const task=module.tasks.find(task=>task.id===state.task);
  if(!task)return heading('任务暂不可用','请核对来源。');
  return button('‹ 返回模块进度','go',navigation('module-progress',module.id),'text-button back-link')+heading(escape(task.title),escape(module.name)+' / '+escape(task.owner))+`<article class="document"><div class="doc-meta">${status(task)} / 任务修订 ${task.rev}</div><h2>当前工作</h2><p>${escape(task.note)}</p><h2>相关内容</h2><p>${escape(module.next)}</p><div style="margin-top:24px">${button('查看模块现状','go',navigation('module-current',module.id),'primary')}</div></article>`;
}

function recordArtifact(module,row){
  if(!row?.artifact)return '';
  const query=new URLSearchParams({module:module.id,id:row.id,rev:row.rev});
  return `<section class="record-artifact">${/\.(png|jpe?g|gif|webp)$/i.test(row.artifact.name)?`<div class="asset-image"><img alt="${escape(row.title)} / 修订 ${row.rev}" src="/api/workspace-media?${query}"><p class="asset-image-error" hidden>原图暂不可预览，可下载原件核对。</p></div>`:''}<a class="artifact-link" href="/api/workspace-file?${query}" download>下载 ${escape(row.artifact.name)}</a><details class="source-info"><summary>原件版本</summary><p>事项修订 ${row.rev} / ${row.artifact.size} 字节</p><p class="artifact-hash">SHA-256 ${escape(row.artifact.hash)}</p></details></section>`;
}

function nativeReturnLink(module){
 const id=state.documentReturnModule??module.id,source=snapshot.modules.find(source=>source.id===id),taskOrigin=['task','review'].includes(state.documentReturn),task=taskOrigin&&source?.tasks.find(task=>task.id===state.documentReturnTask);
 const page=!source?'active':taskOrigin&&!task?'module-progress':state.documentReturn,label=!source?'‹ 返回工作总览':taskOrigin?(task?'‹ 返回原任务':'‹ 返回原模块进度'):page==='module-progress'?'‹ 返回模块进度':page==='module-area'?'‹ 返回原模块页面':'‹ 返回模块现状';
 return button(label,'return-document-origin',navigation(page,source?id:undefined,task?task.id:undefined)+' data-document-origin="true" data-return-y="'+(taskOrigin&&!task?0:state.documentReturnY)+'"','text-button back-link');
}
function nativeDocumentFailure(module){
  let origin=state.document,linked=false;try{if(origin.startsWith(nativeLinkPrefix)){origin=readNativeLink(origin).root;linked=true;}}catch{}
  const originAvailable=module.documents.some(item=>item.id===origin)||(module.nativeAssets??[]).some(item=>item.id===origin),reopen=originAvailable&&(!linked||![403,404].includes(state.sourceErrorStatus));
  return heading(state.document.startsWith('asset:')?'原资源当前不可取回':'原文当前不可取回',escape(state.sourceError),'<div class="reading-navigation">'+nativeReturnLink(module)+'</div>')+`<section class="panel panel-body">${reopen?button(state.document.startsWith('asset:')?'打开当前原资源':'打开当前原文','native-document',`data-module="${escape(module.id)}" data-document="${escape(state.document)}" ${linked?'data-refresh-linked="true"':''}`,'primary'):''}${linked&&originAvailable?button('打开引用入口原文','native-document',`data-module="${escape(module.id)}" data-document="${escape(origin)}"`):''}<p class="source-info">当前页面没有以新版替代原先选定的字节。</p></section>`;
}
function nativeDocumentBody(module,document,content){
  const parent=document.linkAncestors?.at(-1),references=document.format==='markdown'?markdownReferences(content):[];
  const back=parent?button('‹ 返回引用原文','native-document',`data-module="${escape(module.id)}" data-document="${escape(parent.id)}" data-rev="${escape(parent.rev)}"`,'text-button back-link')+nativeReturnLink(module):nativeReturnLink(module);
  const changed=state.sourceNewRevision==='reference',notice=state.sourceNewRevision?`<div class="notice-line">${changed?'引用所在原文已更新，当前保留已打开版本。':document.nativeAsset?'原资源登记已有新版，当前保留你打开的版本。':'原文已有新版，当前保留你打开的版本。'} ${button(changed?'重新核对引用并打开当前原文':document.nativeAsset?'打开当前原资源':'打开当前原文','native-document',`data-module="${escape(module.id)}" data-document="${escape(document.id)}" ${changed?'data-refresh-linked="true"':''}`,'text-button')}</div>`:'';
  if(document.nativeAsset)return `<div class="reading-navigation">${back}</div>`+notice+atlasTaskView({module,item:document,escape,button,navigation,heading,backLink:''});
  return `<div class="reading-navigation">${back}</div>`+heading(escape(document.title),'原生来源 / '+escape(module.name))+`<article class="document native-document"><div class="doc-meta">只读原文件 / ${escape(document.rev.slice(0,12))}</div>${notice}<div class="markdown-body">${document.format==='markdown'?renderMarkdown(content,{module,record:document,omitTitle:document.title}):'<pre>'+escape(content)+'</pre>'}</div><details class="source-info"><summary>原文版本与归属</summary><p class="artifact-hash">SHA-256 ${escape(document.rev)}</p><p class="artifact-hash">原文件：${escape(document.sourcePath)}</p><p>版本范围：正文文件；引用图片沿来源当前文件读取。</p>${references.length?'<h3>原引用</h3><ul class="native-reference-paths">'+references.map(row=>'<li>'+escape(row.label)+'：<span>'+escape(row.href)+'</span></li>').join('')+'</ul>':''}<p>原文件由来源 owner 维护，本页没有生成副本或改写原文。</p></details></article>`;
}
function applyAssetLibraryFilters(page){
 const module=currentModule(),selection=atlasLibrarySelection(module,state);
 state.assetModule=module.id;
 if(page===undefined){state.assetQuery=document.querySelector('#native-asset-query')?.value??selection.query;state.assetStage=document.querySelector('#native-asset-stage')?.value??selection.stage;state.assetScope=document.querySelector('#native-asset-scope')?.value??selection.scope;state.assetSort=document.querySelector('#native-asset-sort')?.value??selection.sort;state.assetPage=1;}
 else state.assetPage=Number.isSafeInteger(page)&&page>0?page:1;
 go('module-current',module.id);const panel=document.querySelector('.native-asset-library');panel?.scrollIntoView({block:'start'});panel?.querySelector(page===undefined?'#native-asset-query':'h2')?.focus({preventScroll:true});
}
function documentPage() {
  const module=currentModule();
  if(state.sourceError)return nativeDocumentFailure(module);
  const document=state.sourceRecord??module.documents.find(document=>document.id===state.document);
  if(!document)return heading('来源暂不可用','恢复来源后可以重新打开。');
  if(document.native){
    let content=document.note;
    if(document.format==='json'){try{content=JSON.stringify(JSON.parse(content),null,2);}catch{}}
    return nativeDocumentBody(module,document,content);
  }
  let receipt;try{receipt=JSON.parse(document.note);}catch{}
  if(receipt?.type==='asset-review'){
    const choice=receipt.choice;
    const refs=(document.refs??[]).map(ref=>`<div class="source-reference">${button(ref.id===choice?.id&&ref.rev===choice?.rev?'查看所选原件':'查看对照原件','source-record',`data-id="${escape(ref.id)}" data-rev="${ref.rev}"`,'text-button')}<span class="small muted">固定修订 ${ref.rev}</span><a href="/api/workspace-file?${new URLSearchParams({module:module.id,id:ref.id,rev:ref.rev})}" download>下载此修订</a></div>`).join('');
    return '<div class="reading-navigation">'+nativeReturnLink(module)+'</div>'+heading(escape(receipt.purpose),'用途选择 / '+escape(module.name))+`<article class="document"><div class="doc-meta">审阅记录修订 ${document.rev}</div><h2>选型意见</h2><p class="source-text">${escape(receipt.comment||'未补充文字意见。')}</p><h2>候选与依据</h2>${refs}<p class="source-info">用途选择与实际接入分别沿原项目记录。</p></article>`;
  }
  if(receipt?.type==='delivery') {
    const task=module.tasks.find(task=>task.id===receipt.taskId);
    return '<div class="reading-navigation">'+nativeReturnLink(module)+'</div>'+heading(escape(document.title),'来自 '+escape(module.name))+`<article class="document"><div class="doc-meta">${escape(document.owner)} / 交付记录修订 ${document.rev}</div><h2>交付内容</h2><p>${escape(task?.note??'原任务待核对')}</p><h2>${snapshot.demo?'采用版本':'交付版本'}</h2><p>${escape(receipt.version)}</p><p class="source-info">${receipt.deliveredAt?escape(new Date(receipt.deliveredAt).toLocaleString('zh-CN')):'交付时间未登记'}。原任务及审阅依据保留在同一项目记录中。</p><div style="margin-top:22px">${button('查看原任务','go',navigation('task',module.id,receipt.taskId),'primary')}</div></article>`;
  }
  return '<div class="reading-navigation">'+nativeReturnLink(module)+'</div>'+heading(escape(document.title),'来自 '+escape(module.name))+`<article class="document"><div class="doc-meta">${escape(document.owner)} / ${state.recordRev?'固定历史依据':'原记录'}修订 ${document.rev}</div><p class="source-text">${escape(document.note)}</p>${recordArtifact(module,document)}${snapshot.demo&&document.id==='design'?'<h2>验收关注点</h2><p>进入场景后能找到目标，交互反馈清楚。每次修订保留原依据，便于复验和比较。</p>':''}</article>`;
}

function healthPage() {
  const panels=observationsView({observations,snapshot,escape,button,navigation});
  const sourceRows=snapshot.modules.map(module=>{const failed=health.results?.find(result=>result.module===module.id)?.ok===false;return `<div class="health-item"><span>${escape(module.name)}</span><span class="${!module.available||failed?'state review':'state done'}">${!module.available?'失联 / 状态未知':failed?'可读 / 检查需核对':'可读 / '+time(module.checkedAt)}</span></div>`;}).join('');
  const sourcePanel=`<section class="panel"><div class="panel-header"><h2>来源健康</h2><span class="state ${health.issues.length?'review':'done'}">${health.status}</span></div><div class="panel-body"><p>${snapshot.modules.filter(module=>module.available).length} / ${snapshot.modules.length} 个来源可读，${health.issues.length} 处检查待核对。</p>${health.issues.map(issue=>`<div class="error"><strong>${escape(snapshot.modules.find(module=>module.id===issue.module)?.name??issue.module)}</strong><p>${escape(issue.reason)}</p><p class="small">${escape(issue.recovery)}</p></div>`).join('')}<details class="source-health-details"><summary>查看全部来源与检查范围</summary>${sourceRows}<p class="source-info">${escape(health.coverage.join('、'))}</p></details></div></section>`;
  return heading('维护与效果','从原来源与实际处理回执定位待核项。',button('重新检查','health-refresh'))+`${observationsLoading?'<p class="task-flow-loading" role="status">正在刷新原任务与处理回执…</p>':''}${observationsError?'<p class="error" role="alert">观测暂不可读取：'+escape(observationsError)+'。已保留上次读取范围，可重新检查。</p>':''}<div class="health-grid">${panels.summary}${sourcePanel}${panels.cost}${panels.findings}${panels.log}</div>`;
}

function render() {
  rememberProgressContexts(root);modulesView.capture();feedbackView.capture();atlasReview.capture();
  cancelAnimationFrame(animation);
  const module=currentModule();
  const local=['module-progress','module-current','module-area','review','document','task'].includes(state.page);
  const railMain=`${button('工作总览 <span>'+snapshot.modules.flatMap(source=>source.tasks).filter(active).length+'</span>','go',navigation('active'),state.page==='active'?'active':'')}${button('各模块全貌','go',navigation('modules'),state.page==='modules'?'active':'')}`;
  const moduleNav=snapshot.modules.map(source=>button(mark(source)+'<span class="module-label">'+escape(source.name)+'</span>','go',navigation(state.variant==='B'?'module-current':'module-progress',source.id)+' title="'+escape(source.name)+'"','module-button '+(local&&source.id===module.id?'active':''))).join('');
  let content;
  if(state.page==='active')content=state.variant==='B'?portfolioPage():activePage();
  else if(state.page==='modules')content=modulesPage();
  else if(state.page==='module-progress')content=moduleProgress();
  else if(state.page==='module-current')content=currentPage();
  else if(state.page==='module-area')content=modulesView.area();
  else if(state.page==='review')content=reviewPage();
  else if(state.page==='document')content=documentPage();
  else if(state.page==='task')content=taskPage();
  else content=healthPage();
  root.innerHTML=`<div class="shell ${state.variant==='B'?'b':'a'}"><aside class="rail"><div class="brand"><i class="brand-mark"></i>项目工作台</div><nav class="rail-main" aria-label="工作区">${railMain}</nav><div class="modules-nav"><p class="rail-caption">模块</p><nav aria-label="各模块">${moduleNav}</nav></div><nav aria-label="运行维护">${button('维护与效果','go',navigation('health'),state.page==='health'?'active':'')}</nav><div class="rail-foot">${snapshot.demo?`虚构预设资料<br>布局方向 ${state.variant}<br>意见与灵感保存在样例项目`:`项目原记录<br>工作总览<br>按原来源维护`}</div></aside><div class="workspace"><div class="topbar"><div class="breadcrumb">${button('工作区','go',navigation('modules'))}${local?'<span>/</span><span>'+escape(module.name)+'</span>':''}</div><div class="top-actions"><span class="small muted">读取于 ${time(snapshot.checkedAt)}</span><a class="open-tools" href="/" target="_blank" rel="noopener">项目工具 ↗</a></div></div><main class="main" id="main" tabindex="-1">${health.issues.length&&state.page!=='health'?'<div class="error">有 '+health.issues.length+' 处来源待核对。失联模块的当前进度显示未知。 '+button('查看原因','go',navigation('health'),'text-button')+'</div>':''}${content}</main></div></div>`;
  bindAtlasMedia(root);bindAtlasLibraryMedia(root);
  if(state.returnTo&&['review','task','document'].includes(state.page)) {
   const back=root.querySelector('.back-link'),origin=root.querySelector('.reading-navigation [data-document-origin]'),label=state.returnTo.page==='health'?'‹ 返回维护与效果':state.returnTo.page==='modules'?'‹ 返回各模块全貌':'‹ 返回工作总览';
   if(origin?.dataset.page===state.returnTo.page){origin.dataset.action='return-overview';origin.textContent=label;}
   else if(back?.closest('.reading-navigation'))back.insertAdjacentHTML('beforebegin',button(label,'return-overview','','text-button'));
    else if(back){back.dataset.action='return-overview';back.textContent=label;}
  }
  modulesView.mount();feedbackView.mount();atlasReview.mount().catch(error=>notice('原资源意见入口暂不可用：'+error.message));taskControl.mount().catch(error=>notice(error.message));taskNext.mount().catch(error=>notice(error.message));
  document.body.dataset.variant=state.variant;
  if(state.page==='review'&&state.task==='door') {
    const captions=document.querySelectorAll('.canvas-caption');
    if(captions[0])captions[0].textContent='稳定 v0.3 / 原仓库入口';
    if(captions[1])captions[1].textContent='候选 / 新增入口轮廓提示';
    const note=document.querySelector('.review-notes p:nth-of-type(2)');
    if(note)note.textContent='请从码头场景观察仓库门，确认提示能否帮助定位入口。';
  }
  document.querySelectorAll('[data-variant]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.variant===state.variant)));
  if(document.querySelector('#scene'))document.querySelector('#scene').value=state.scene;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvases=[...document.querySelectorAll('canvas[data-asset]')];
  const tick=stamp=>{
    for(const canvas of canvases) {
      if(canvas.dataset.scene==='door')drawDock(canvas,harborBuild(canvas.dataset.asset==='A'?1:2),state.player);
      else drawHarbor(canvas,canvas.dataset.asset,state.playing&&!reduced?stamp/1000:.29,state.player,canvas.dataset.color);
    }
    if(state.playing&&!reduced)animation=requestAnimationFrame(tick);
  };
  tick(performance.now());
}

document.addEventListener('click',async event=>{
  const variantButton=event.target.closest('.prototype-bar button[data-variant]');
  if(variantButton){
    rememberDraft();state.variant=variantButton.dataset.variant;
    state.taskView=state.variant==='A3'?'board':'list';
    if(state.variant==='A1'&&state.taskScope==='active')state.taskScope='others';
    if(state.variant!=='A1'&&state.taskScope==='others')state.taskScope='active';
    saveLocation();render();return;
  }
  const target=event.target.closest('[data-action]');
  if(!target)return;
  const action=target.dataset.action;
  try {
    if(action==='native-asset-page'){applyAssetLibraryFilters(Number(target.dataset.page));
    } else if(action==='open-directory'){target.disabled=true;try{const result=await api('/api/workspace-open-directory',{module:target.dataset.module});notice(result.observation==='unavailable'?'已请求打开原目录，操作记录暂未保存':'已请求资源管理器打开原目录');}finally{target.disabled=false;}
    } else if(action==='owner-goal-read'){await ownerGoal.read(currentModule());
    } else if(action==='task-next-open'){const module=currentModule(),task=module.tasks.find(row=>row.id===target.dataset.id);if(task)await taskNext.open(module,task,target);
    } else if(action==='task-control-open'){const module=currentModule(),task=module.tasks.find(row=>row.id===target.dataset.id);if(task)await taskControl.open(module,task,target.dataset.control,target);
    } else if(action.startsWith('asset-')||action==='artifact-preview'){await modulesView.assetAction(action,target);
    } else if(action==='record-new'){await modulesView.newRecord(target.dataset.kind);
    } else if(action==='record-edit'){await modulesView.editRecord(target.dataset.id);
    } else if(action==='draft-open'){await modulesView.resume(target.dataset.slot);
    } else if(action==='draft-backup'){modulesView.backup(target.dataset.slot);
    } else if(action==='form-draft-backup'){modulesView.backupForm(target.dataset.slot);
    } else if(action==='module-layout'){modulesView.openLayout();
    } else if(action==='module-configure'){modulesView.configure();
    } else if(action==='module-area'){state.area=target.dataset.area;go('module-area',currentModule().id);
    } else if(action==='module-record'){
      if(target.dataset.kind==='tasks')go('task',currentModule().id,target.dataset.id);
      else await openSourceRecord(state.module,target.dataset.id);
    } else if(action==='return-document-origin') {
      const y=Number(target.dataset.returnY)||0;go(target.dataset.page,target.dataset.module,target.dataset.task);const token=navigationSequence;requestAnimationFrame(()=>{if(token===navigationSequence)window.scrollTo(0,y);});
    } else if(action==='return-overview') {
      const previous=state.returnTo;go(previous.page);const token=navigationSequence;if(previous.page==='health')await refreshObservations();if(token===navigationSequence)requestAnimationFrame(()=>window.scrollTo(0,previous.scrollY));
    } else if(action==='scope') {
      state.taskScope=target.dataset.scope;saveLocation();render();
    } else if(action==='filters') {
      state.showFilters=!state.showFilters;render();
    } else if(action==='clear-filters') {
      state.query='';state.filterModule='';state.filterState='';state.filterOwner='';saveLocation();render();
    } else if(action==='task-view') {
      state.taskView=target.dataset.view;saveLocation();render();
    } else if(action==='distribution') {
      state.showDistribution=!state.showDistribution;render();
    } else if(action==='toggle-deliveries') {
      state.showDeliveries=!state.showDeliveries;render();
    } else if(action==='dismiss-delivery') {
      const cards=[...root.querySelectorAll('.dismiss-delivery')];
      const index=cards.indexOf(target);
      const identity=target.dataset.delivery;
      const item=deliveries().find(item=>deliveryIdentity(item)===identity);
      if(!item)return;
      const requestId=acknowledgementRequests.get(identity)??crypto.randomUUID();
      acknowledgementRequests.set(identity,requestId);
      writing=true;target.disabled=true;
      try {
        await api('/api/delivery-understood',{module:item.module.id,deliveryId:item.id,deliveryRev:item.rev,requestId});
        acknowledgementRequests.delete(identity);
        await refresh();
      } finally {writing=false;}
      render();
      const remaining=root.querySelectorAll('.dismiss-delivery');
      const focus=remaining[Math.min(index,remaining.length-1)]??root.querySelector('#explorer-query');
      focus?.focus({preventScroll:true});
    } else if(action==='go') {
      if(target.dataset.document)state.document=target.dataset.document;
      go(target.dataset.page,target.dataset.module,target.dataset.task);
      if(state.page==='health')await refreshObservations();
    } else if(action==='refresh'||action==='health-refresh') {
      rememberDraft();if(state.page==='health')await refreshObservations();else await refresh();render();notice('已重新核对来源');
    } else if(action==='play') {
      rememberDraft();state.playing=!state.playing;render();if(state.playing)record('preview-play');
    } else if(action==='move') {
      state.player=Math.min(225,state.player+22);render();
    } else if(action==='compare') {
      rememberDraft();state.compare=!state.compare;render();
    } else if(action==='document'||action==='native-document') {
      const token=++navigationSequence,moduleId=target.dataset.module??state.module;
      const module=snapshot.modules.find(item=>item.id===moduleId);
      const sourceRecord=module.adapter?await api('/api/workspace-record?'+new URLSearchParams({module:module.id,id:target.dataset.document,...(target.dataset.rev?{rev:target.dataset.rev}:{}),...(target.dataset.refreshLinked?{refreshLinked:'1'}:{})})):null;
      if(token!==navigationSequence)return;
      captureDocumentReturn(target.dataset.returnModule);
      state.documentAnchor=target.dataset.anchor??(state.page==='document'&&target.dataset.document===state.document?state.documentAnchor:'');
      state.module=moduleId;state.sourceRecord=sourceRecord;state.recordRev=sourceRecord?.rev??null;state.sourceError=null;state.sourceErrorStatus=null;state.sourceNewRevision=null;
      state.document=sourceRecord?.id??target.dataset.document;go('document');record('document-open');
    } else if(action==='source-record') {
      const token=++navigationSequence;
      const sourceRecord=await api('/api/workspace-record?'+new URLSearchParams({module:state.module,id:target.dataset.id,rev:target.dataset.rev}));
      if(token!==navigationSequence)return;
      captureDocumentReturn();
      state.document=target.dataset.id;state.recordRev=target.dataset.rev;state.sourceRecord=sourceRecord;
      go('document');record('document-open');
    } else if(action==='native-preview') {
      target.disabled=true;
      const token=navigationSequence,moduleId=state.module;
      const result=await api('/api/native-preview',{module:moduleId,hash:target.dataset.hash});
      if(token!==navigationSequence||state.module!==moduleId)return;
      sourceView.setPreview(result.hash,result.url);render();record('preview-play');
    } else if(action==='native-download') {
      target.disabled=true;
      try{
        const response=await fetch('/api/native-build-file?'+new URLSearchParams({module:state.module,hash:target.dataset.hash}));
        if(!response.ok)throw new Error((await response.json()).error);
        const url=URL.createObjectURL(await response.blob()),link=document.createElement('a');
        link.href=url;link.download=target.dataset.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }finally{target.disabled=false;}
    } else if(action==='native-fullscreen') {
      const frame=document.querySelector('iframe.native-play');
      if(!frame?.requestFullscreen)throw new Error('当前浏览器不支持全屏，可下载原构建独立试玩。');
      await frame.requestFullscreen();
    } else if(action==='feedback') {
      rememberDraft();
      const draft=drafts.get(state.module+':'+state.task);
      if(!draft.note.trim()){document.querySelector('#form-error').textContent='请填写意见，说明保留或修改的内容。';document.querySelector('#feedback-note').focus();return;}
      target.disabled=true;
      const requestKey=JSON.stringify([state.module,state.task,target.dataset.expected,target.dataset.basis,draft.choice,draft.note]);
      const id=(!snapshot.demo&&draft.requestId)||feedbackRequests.get(requestKey)||'review-'+crypto.randomUUID();
      feedbackRequests.set(requestKey,id);
      const module=currentModule(),taskId=state.task,expected=Number(target.dataset.expected),controls=[...document.querySelectorAll('#feedback-note,input[name=choice]')];controls.forEach(control=>control.disabled=true);
      try{
        const result=await api('/api/feedback',{module:module.id,task:taskId,expected,assetVersion:Number(target.dataset.basis),choice:draft.choice,note:draft.note,id,requestId:id});
        if(!snapshot.demo){await modulesView.feedbackDrafts(module).finish(taskId,expected,id);if(drafts.get(module.id+':'+taskId)?.requestId===id)drafts.delete(module.id+':'+taskId);}
        if(state.module===module.id&&state.task===taskId)state.feedback=result;
        await refresh();render();notice(state.module===module.id&&state.task===taskId?'意见已保存到当前事项，可继续审阅下一项':'意见已保存到原事项，可继续审阅下一项');
      }finally{controls.forEach(control=>control.disabled=false);}
    } else if(action==='rebase-feedback') {
      rememberDraft();
      const task=currentModule().tasks.find(item=>item.id===state.task);
      const draft=drafts.get(state.module+':'+state.task);
      if(task&&draft){const module=currentModule(),old=draft.taskRev;draft.taskRev=task.rev;draft.requestId='review-'+crypto.randomUUID();if(!snapshot.demo)await modulesView.feedbackDrafts(module).changeBasis(old,{id:task.id,kind:'reviews',baseRev:task.rev,title:'反馈 · '+task.title.slice(0,480),data:{note:draft.note,choice:draft.choice,requestId:draft.requestId}});render();notice('草稿已切换到当前修订，请核对后保存。');}
    } else if(action==='continue-demo') {
      rememberDraft();target.disabled=true;
      state.delivery=await api('/api/continue-demo',{module:state.module,review:state.feedback.id});await refresh();render();notice('演示新版已交回，稳定版保持原采用版本');
    } else if(action==='review-new') {
      state.compare=true;render();notice('正在查看演示新版，可对照稳定版复验');
    } else if(action==='next-review') {
      const items=queue(),index=items.findIndex(item=>item.id===state.task),next=items[(index+1)%items.length];go('review',next.module.id,next.id);
    } else if(action==='idea') {
      const note=document.querySelector('#idea-note').value;
      if(!note.trim()){notice('请先写下灵感');return;}
      target.disabled=true;const id='idea-'+crypto.randomUUID();
      await api('/api/idea',{module:state.module,id,requestId:id,note});drafts.delete('idea:'+state.module);await refresh();render();notice('灵感已保存，可从原记录重新打开');
    }
  } catch(error) {
    target.disabled=false;
    if(error.status===409) {
      rememberDraft();await refresh();render();
      const formError=document.querySelector('#form-error');if(formError)formError.textContent='来源已有新版。意见已保留，请核对新版后再次保存。';
    }
    notice(error.message);
  }
});

document.addEventListener('submit',event=>{
  if(event.target.id==='native-assets-filter'){event.preventDefault();applyAssetLibraryFilters();return;}
  if(event.target.id==='search-form'){event.preventDefault();state.query=document.querySelector('#task-search').value.trim();render();}
  if(event.target.id==='explorer-search'){event.preventDefault();state.query=document.querySelector('#explorer-query').value;saveLocation();document.querySelector('#task-results').innerHTML=explorerResults();}
});

document.addEventListener('input',event=>{
  if(event.target.id==='feedback-note'){rememberDraft();return;}
  if(event.target.id!=='explorer-query')return;
  state.query=event.target.value;saveLocation();document.querySelector('#task-results').innerHTML=explorerResults();
});

document.addEventListener('change',event=>{
  if(event.target.name==='choice'){rememberDraft();return;}
  const key=event.target.dataset.control;
  if(!['filterState','filterModule','filterOwner','sort','group'].includes(key))return;
  state[key]=event.target.value;saveLocation();render();
  root.querySelector(`[data-control="${key}"]`)?.focus({preventScroll:true});
});

document.querySelector('#scene')?.addEventListener('change',async event=>{
  rememberDraft();state.scene=event.target.value;saveLocation();
  try{await refresh();render();}catch(error){notice(error.message);}
});

document.addEventListener('keydown',event=>{
  if(event.target.closest('input,textarea,select,[contenteditable=true]'))return;
  if(event.altKey&&(event.key==='ArrowLeft'||event.key==='ArrowRight')) {
    event.preventDefault();rememberDraft();state.variant=state.variant==='A'?'B':'A';saveLocation();render();
  }
});
document.addEventListener('error',event=>{
  const image=event.target;
  if(image.tagName!=='IMG')return;
  if(image.closest('.record-artifact')){image.hidden=true;if(image.nextElementSibling)image.nextElementSibling.hidden=false;return;}
  if(!image.closest('.markdown-body'))return;
  image.hidden=true;
  const explanation=document.createElement('p');explanation.className='error';
  explanation.textContent='图片暂不可用。原引用：'+image.dataset.sourceHref;
  image.closest('figure')?.append(explanation);
},true);

try {
  await refresh();
  if(state.page==='health')await refreshObservations({redraw:false,refreshSources:false});
  render();scrollToDocumentAnchor();record('page-open');
  const refreshVisible=async()=>{
    if(taskControl.isOpen()||taskNext.isOpen()){if(document.hidden||writing)return;try{await refresh({healthCheck:false});taskControl.sync();taskNext.sync();}catch(error){taskControl.sync(error);taskNext.sync(error);}return;}
    if(document.hidden||writing||document.querySelector('dialog[open]')||state.playing||document.querySelector('iframe.native-play')||document.activeElement?.closest('input,textarea,select,details,[contenteditable=true]'))return;
    const content=()=>JSON.stringify(snapshot?.modules.map(({checkedAt,...module})=>module));
    const before=content();
    const previousNotice=state.sourceNewRevision,previousError=state.sourceError;
    rememberDraft();
    try {
      await refresh({healthCheck:false});
      if(state.page==='document'&&state.sourceRecord?.native){
        const sequence=++nativeReadSequence,basis=state.sourceRecord;
        try{const current=await api('/api/workspace-record?'+new URLSearchParams({module:state.module,id:state.document}));if(sequence===nativeReadSequence&&basis===state.sourceRecord)state.sourceNewRevision=current.rev!==basis.rev?current.rev:null;}
        catch(error){if(sequence===nativeReadSequence&&basis===state.sourceRecord){if([403,404].includes(error.status)){state.sourceRecord=null;state.sourceError=error.message;state.sourceErrorStatus=error.status;}else if(error.status===409&&basis.linkBasis)state.sourceNewRevision='reference';}}
      }
      if(document.activeElement?.closest('input,textarea,select,details,[contenteditable=true]'))return;
      if(before!==content()||previousNotice!==state.sourceNewRevision||previousError!==state.sourceError)render();
    }
    catch {/* Preserve the current view and unsaved input during a transient failure. */}
  };
  window.addEventListener('focus',refreshVisible);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshVisible();});
  setInterval(refreshVisible,5000);
} catch(error) {
  root.innerHTML='<main class="main"><h1>样例来源暂不可用</h1><p class="error">'+escape(error.message)+'</p><p>请检查本机启动窗口，恢复后重新载入。</p></main>';
}
