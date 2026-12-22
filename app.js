import {nativeDiscussionView} from './native-discussion-view.js';
import {progressDesk} from './progress-view.js';
import {privateDraftView} from './draft-view.js';
import {materialEditor} from './material-view.js';
import {captionFixDesk} from './caption-fix-view.js';
import {harborDesk} from './harbor-view.js';
import {recordHref,recordViewer,factState} from './record-view.js';
import {captionDesk} from './caption-view.js';
import {discussionDesk} from './discussion-view.js';
import {levelDesk} from './level-view.js';
import {teamDesk} from './team-view.js';
import {beaconDesk} from './beacon-view.js';
import {researchDesk} from './research-view.js';
import {dashboard} from './layout-view.js';
import {mountLab} from './preset-lab.js';
import {handoffView} from './handoff-view.js';
const el=id=>document.getElementById(id);
const fieldIds=['name','owner','state','note'];
let view, moduleId, editing, lastChecked, busy=false;
let refreshSequence=0,lastSettledRefresh=0;
const showHandoff=handoffView(el('handoff'),request,say,async task=>{
  await refresh(true);moduleId='tasks';updateRows();openRecord(view.records.find(r=>r.id===task.id)??task);
});
const showLinked=recordViewer(el('permalink'),()=>view,request);
window.addEventListener('hashchange',showLinked);
const drafts=privateDraftView({request,notify:say,restore:async(d,row)=>{
  if(!view.config.modules.includes(d.kind))throw Error('恢复此模块后可继续编辑');
  const base=d.baseRev?await request('/api/record?'+new URLSearchParams({id:d.id,rev:d.baseRev})):
    {id:d.id,kind:d.kind,rev:0,title:'',owner:'',state:'待处理',note:''};
  if(base.kind!==d.kind)throw Error('草稿与原事项类型不一致');
  const latest=view.records.find(r=>r.id===d.id)??base;
  moduleId=d.kind;updateRows();drafts.resume(d.id,row);saveLocal('draft:'+d.id,{base,patch:d.patch});openRecord(latest);if(!row)drafts.change(base,d.patch);
}});
const showMaterial=materialEditor(el('materialEditor'),{request,notify:say,clean:()=>editing&&Object.entries(patch()).every(([k,v])=>v===editing[k]),reopen:async(result,previous)=>{await refresh(true);if(editing?.id===previous){openRecord(result);say('已保存 · 修订 '+result.rev);}}});
let sourceSession=null,sourceRequest=0,sourceStamp=null;
const nativeSource=nativeDiscussionView(el('nativeSource'),el('nativeSourceView'),request);
const progressPanel=progressDesk(el('rows'),request,()=>refresh(true),say,openRecord);
const fixPanel=captionFixDesk(el('captionFix'),request,say,()=>refresh(true));
const harborPanel=harborDesk(el('harborDesk'),request,say,()=>refresh(true));
const captionPanel=captionDesk(el('captionDesk'),request,()=>refresh(true),say);
const discussionPanel=discussionDesk(el('discussionDesk'),request,()=>refresh(true),say);
const levelPanel=levelDesk(el('levelDesk'),request,()=>refresh(true),say);
const teamPanel=teamDesk(el('teamDesk'),request,()=>refresh(true),say);
const beaconPanel=beaconDesk(el('beaconDesk'),request,say);
const researchPanel=researchDesk(el('researchDesk'),request,()=>refresh(true),say);
const desk=dashboard(request,say,id=>{
  editing=null;el('editor').hidden=true;moduleId=id;updateRows();
  const active=el('nav').querySelector('[aria-current=true]');active?.focus();
});
function say(s){el('notice').textContent=s;}
async function request(url,options){
  const r=await fetch(url,{cache:'no-store',...options});
  const body=await r.json();
  if(!r.ok)throw Object.assign(new Error(body.error),{status:r.status});
  return body;
}
function key(id){return 'workbench:'+view.config.projectId+':'+id;}
function loadLocal(id){try{return JSON.parse(localStorage.getItem(key(id)));}catch{return null;}}
function saveLocal(id,value){localStorage.setItem(key(id),JSON.stringify(value));}
function patch(){return {title:el('name').value,owner:el('owner').value,state:el('state').value,note:el('note').value};}
function remember(){
  if(!editing||busy)return;
  const value=patch();saveLocal('draft:'+editing.id,{base:editing,patch:value});drafts.change(editing,value);
}
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b;}
function updateRows(){
  const c=view.config, nav=el('nav');
  el('title').textContent=c.title;document.title=c.title+' · 项目工作台';el('preset').textContent=view.catalog.presets[c.preset].label+(c.demo?' · 示例':'');
  const navKey=JSON.stringify(c.modules.map(id=>[id,view.catalog.modules[id]]));
  if(nav.dataset.modules!==navKey){
    const focused=nav.contains(document.activeElement)?document.activeElement.dataset.module:null;
    nav.replaceChildren();
    for(const id of c.modules){
      const b=button(view.catalog.modules[id],()=>{editing=null;el('editor').hidden=true;moduleId=id;updateRows();});
      b.dataset.module=id;nav.append(b);
    }
    nav.dataset.modules=navKey;
    if(focused)([...nav.children].find(b=>b.dataset.module===focused)??nav.firstElementChild)?.focus();
  }
  for(const b of nav.children)b.setAttribute('aria-current',String(b.dataset.module===moduleId));
  el('heading').textContent=view.catalog.modules[moduleId]??'项目入口';
  fixPanel(view,moduleId);harborPanel(view,moduleId);showHandoff(moduleId==='links');desk.update(view);researchPanel(view,moduleId);beaconPanel(view,moduleId);teamPanel(view,moduleId);levelPanel(view,moduleId);discussionPanel(view,moduleId);captionPanel(view,moduleId);
  const lab=el('lab');if(lab.dataset.module!==moduleId){mountLab(lab,c.demo&&c.preset!=='software-fix'&&c.preset!=='game-play'&&!view.records.some(r=>r.id==='door-scene')?moduleId:null);lab.dataset.module=moduleId;}
  const ext=c.extensions?.modules.find(m=>m.id===moduleId);
  el('add').disabled=!moduleId||Boolean(ext&&!ext.actions.includes('save'));const rows=el('rows');rows.dataset.view=ext?.view??'list';
  const stylesheet=el('projectTheme'),styleRev=String(c.configRevision??0);
  if(stylesheet.dataset.rev!==styleRev){stylesheet.dataset.rev=styleRev;stylesheet.href='/project-theme.css?revision='+styleRev;}
  if(progressPanel(view,moduleId))return;
  rows.replaceChildren();
  for(const r of view.records.filter(x=>x.kind===moduleId&&!x.origin)){
    const b=button(r.title,()=>openRecord(r));b.className='card';
    const s=document.createElement('small');s.textContent=factState(r);b.append(s);rows.append(b);
  }
  if(!rows.childElementCount&&moduleId!=='links')rows.textContent=moduleId?'这里还没有事项。':'当前为空白配置，可通过安装器选择预设。';
}
function openRecord(candidate){
  const draft=loadLocal('draft:'+candidate.id);
  editing=draft?.base??candidate;
  const data=draft?.patch??candidate;
  const spec=view.config.extensions?.modules.find(m=>m.id===candidate.kind),readOnly=Boolean(spec&&!spec.actions.includes('save'));
  for(const id of fieldIds)el(id).disabled=readOnly;
  el('form').querySelector('[type=submit]').disabled=readOnly;
  const states=[editing.state,...(view.transitions[editing.state]??[])];
  el('state').replaceChildren(...states.map(x=>new Option(x,x)));
  el('name').value=data.title;el('owner').value=data.owner;el('state').value=data.state;el('note').value=data.note;
  el('rev').textContent=editing.rev?'依据修订 '+editing.rev:'新增事项';
  if(editing.rev){const a=document.createElement('a');a.href=recordHref(view.config.projectId,editing.id,editing.rev);a.textContent='查看此修订';el('rev').append(' · ',a);}
  if(editing.artifact){
    const a=document.createElement('a');a.textContent='下载 '+editing.artifact.name;
    a.href='/api/delivery?'+new URLSearchParams({id:editing.id,rev:String(editing.rev)});
    a.download=editing.artifact.name;el('rev').append(' · ',a);
  }
  el('draftStatus').textContent='';el('exportDraft').hidden=true;showMaterial(view,editing);
  el('editor').hidden=false;el('diff').hidden=true;
  el('compare').hidden=candidate.rev===editing.rev;
  if(candidate.rev!==editing.rev)say('原件已有新版，草稿已保留。');
  el('name').focus();
}
async function refresh(quiet=false){
  const sequence=++refreshSequence;
  let latest;
  try{
    latest=await request('/api/view',{signal:AbortSignal.timeout(10000)});
  }catch(error){
    if(sequence<lastSettledRefresh)return;
    lastSettledRefresh=sequence;
    throw error;
  }
  if(sequence<lastSettledRefresh)return;
  lastSettledRefresh=sequence;
  const first=!view;
  view=latest;lastChecked=new Date();el('connectionStatus').hidden=true;
  drafts.update(view);
  if(first)showLinked();
  if(!view.config.modules.includes(moduleId))moduleId=view.layout.personal.order.find(id=>!view.layout.personal.cards[id].hidden)??view.config.modules[0];
  updateRows();
  if(editing){
    if(!view.config.modules.includes(editing.kind)){editing=null;el('editor').hidden=true;say('该模块已收起，草稿已保留。');}
    else if(view.records.some(r=>r.id===editing.id&&r.rev!==editing.rev)){el('compare').hidden=false;say('原件已有新版，草稿已保留。');}
  }else if(!quiet)say('已核对最新记录。');
  document.body.classList.toggle('compact',loadLocal('compact')===true);
  el('source').hidden=!view.sourceAvailable;
  el('nativeSource').hidden=!view.discussionsAvailable;
  if(view.discussionsAvailable)await nativeSource.update();
  if(view.sourceAvailable&&!el('sourceView').hidden)await refreshProjectSource();
}
function showOffline(){
  const label=el('connectionStatus');label.hidden=false;label.textContent=lastChecked?'连接中断 · 上次核对 '+lastChecked.toLocaleTimeString():'连接中断 · 本页尚未核对项目资料';
}
window.addEventListener('offline',showOffline);
async function safeRefresh(quiet=false){try{await refresh(quiet);}catch(e){nativeSource.offline();sourceRequest++;sourceStamp=null;el('sourceView').replaceChildren();showOffline();say('暂时无法核对来源。'+e.message);}}
el('exportDraft').onclick=()=>drafts.download(editing,patch());
el('refresh').onclick=()=>safeRefresh();
el('layout').onclick=()=>desk.open();
el('add').onclick=()=>{
  let id=loadLocal('new:'+moduleId);if(!id){id=crypto.randomUUID();saveLocal('new:'+moduleId,id);}
  openRecord({id,kind:moduleId,rev:0,state:'待处理',title:'',note:'',owner:''});
};
el('close').onclick=()=>{editing=null;el('editor').hidden=true;};
for(const id of fieldIds)el(id).addEventListener('input',remember);
el('compare').onclick=()=>{
  const latest=view.records.find(r=>r.id===editing.id);
  if(!latest)return;
  if(el('diff').hidden){
    el('diff').textContent=['原依据',editing,'最新修订',latest,'我的草稿',patch()].map(x=>typeof x==='string'?x:JSON.stringify(x,null,2)).join('\n');
    el('diff').hidden=false;el('compare').textContent='以此版本重整草稿';
  }else{
    const previous=patch(), merged={...latest};
    for(const k of ['title','owner','note'])if(previous[k]!==editing[k])merged[k]=previous[k];
    editing=latest;saveLocal('draft:'+latest.id,{base:latest,patch:merged});
    const {title,owner,state,note}=merged;drafts.change(latest,{title,owner,state,note});
    openRecord(latest);el('compare').textContent='对照最新版本';say('已采用当前修订作为依据，请核对字段后保存。');
  }
};
el('form').onsubmit=async event=>{
  event.preventDefault();if(!editing||busy)return;remember();busy=true;
  const pending={id:editing.id,kind:editing.kind,expected:editing.rev,patch:patch()};
  const cached=loadLocal('pending:'+editing.id);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(pending)));
  const requestId=cached?.body===JSON.stringify(pending)?cached.requestId:'form:'+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  saveLocal('pending:'+editing.id,{body:JSON.stringify(pending),requestId});
  try{
    const result=await request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...pending,requestId})});
    await drafts.finish(result.id);
    for(const k of ['draft:'+result.id,'pending:'+result.id])localStorage.removeItem(key(k));
    if(loadLocal('new:'+result.kind)===result.id)localStorage.removeItem(key('new:'+result.kind));
    editing=null;await refresh(true);openRecord(result);say('已保存 · 修订 '+result.rev);
  }catch(e){await safeRefresh(true);say(e.message+'。草稿已保留。');}finally{busy=false;}
};
window.addEventListener('focus',()=>safeRefresh(true));window.addEventListener('online',()=>safeRefresh(true));
setInterval(()=>{if(!document.hidden&&!busy)safeRefresh(true);},5000);
safeRefresh(true);
el('source').onclick=()=>{
  const pane=el('sourceView');pane.hidden=!pane.hidden;sourceRequest++;sourceStamp=null;sourceSession=null;pane.replaceChildren();
  if(!pane.hidden)refreshProjectSource();
};
async function refreshProjectSource(){
  const pane=el('sourceView'),n=++sourceRequest;
  try{
    const s=await request('/api/source'+(sourceSession?'?'+new URLSearchParams({session:sourceSession}):''));
    if(n!==sourceRequest||pane.hidden)return;
    const stamp=JSON.stringify(s);if(stamp===sourceStamp)return;
    sourceStamp=stamp;pane.replaceChildren();
    const h=document.createElement('h2');h.textContent=s.title+' · 原项目资料';pane.append(h);
    const p=document.createElement('p');p.textContent=s.build+' · '+(s.matched?'构建指纹相符':'构建资料待核对')+' · 体验认可 '+s.recognition;pane.append(p);
    const intro=document.createElement('pre');intro.textContent=s.entry;pane.append(intro);
    const body=document.createElement('pre');
    for(const session of s.sessions)pane.append(button(session.title+' · '+session.status,()=>{sourceSession=session.id;refreshProjectSource();}));
    body.textContent=s.sessions.find(item=>item.id===sourceSession)?.content??'';pane.append(body);
  }catch(e){if(n===sourceRequest){sourceStamp=null;sourceSession=null;pane.replaceChildren();say(e.message);}}
}
