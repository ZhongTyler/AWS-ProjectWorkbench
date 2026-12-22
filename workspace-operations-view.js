import {captionFixDesk} from '/caption-fix-view.js';
import {captionDesk} from '/caption-view.js';
import {teamDesk} from '/team-view.js';
import {researchDesk} from '/research-view.js';
import {levelDesk} from '/level-view.js';
import {discussionDesk} from '/discussion-view.js';
import {renderMarkdown} from '/markdown-view.js';
import {handoffView} from '/handoff-view.js';

export function operationViews({state,api,notice,currentModule,refresh,render,go,drafts}){
  let captured,controller,key,generation=0;
  const records=module=>[...module.tasks,...module.documents,...module.reviews];
  function kind(module,area){
    if(module.adapter||!module.available||!module.enabledModules.includes(area))return null;
    if(area==='links')return 'handoff';
    if(module.preset==='software-fix'&&['timeline','cases','versions','checks','tasks'].includes(area))return 'fix';
    if(module.preset==='research'&&area==='drafts')return 'research';
    if(['sessions','ideas','decisions'].includes(area)&&records(module).some(row=>row.kind==='sessions'))return 'discussion';
    if(module.moduleConfig?.demo&&['level','builds','checks'].includes(area)&&records(module).some(row=>row.id==='door-rule'))return 'level';
    if(['owners','deps','budget'].includes(area))return 'team';
    if(module.moduleConfig?.demo&&records(module).some(row=>row.id==='caption-goal')&&['goals','versions','cases','checks'].includes(area))return 'release';
    return null;
  }
  function html(module,area){const type=kind(module,area),label={fix:'字幕修复流程',team:'团队交付流程',release:'交付回归流程',research:'研究稿件与引用',discussion:'讨论与候选流程',level:'关卡调校流程',handoff:'关联工作流与项目处置'};return type?`<section id="operation-desk" class="operation-desk" data-type="${type}" aria-label="${label[type]}"></section>`:'';}
  async function mount(){
    const attempt=++generation;
    let host=document.querySelector('#operation-desk');
    if(!host){controller?.destroy?.();controller=null;captured=null;key=null;return;}
    const module=currentModule(),type=kind(module,state.area),context=[module.id,type,module.preset,module.writableKinds?.join(',')].join('/');
    if(!type)return;
    if(context===key&&captured?.context===context){host.replaceWith(captured.node);host=captured.node;}else{controller?.destroy?.();controller=null;}
    captured=null;key=context;host.dataset.context=context;
    const active=()=>key===context&&state.page==='module-area'&&state.module===module.id;
    const update=async()=>{await refresh();if(active())render();};
    const request=(path,options)=>{
      const url=new URL(path,location.origin),operation=url.pathname.slice('/api/'.length);
      if(operation==='record')return api('/api/workspace-record?'+new URLSearchParams({module:module.id,...Object.fromEntries(url.searchParams)}));
      if(operation==='save')return api('/api/workspace-save',{module:module.id,record:JSON.parse(options.body)});
      if(options)return api('/api/workspace-operation',{module:module.id,operation,data:JSON.parse(options.body)});
      return api('/api/workspace-operation?'+new URLSearchParams({module:module.id,operation,...Object.fromEntries(url.searchParams)}));
    };
    const fileHref=row=>'/api/workspace-file?'+new URLSearchParams({module:module.id,id:row.id,rev:row.rev});
    if(!controller){
      if(module.writable&&['research','team','level','discussion','handoff'].includes(type))await drafts?.load(module);
      if(attempt!==generation||!active())return;
      const options={canWrite:module.writableKinds?.includes('tasks'),fileHref,writableKinds:module.writableKinds,recordHref:row=>'/workspace?'+new URLSearchParams({variant:state.variant,page:'document',module:module.id,document:row.id,rev:row.rev})};
      if(type==='fix'){options.canWrite=['tasks','checks','cases','versions'].every(id=>module.writableKinds?.includes(id));controller=captionFixDesk(host,request,notice,update,options);}
      if(type==='release')controller=captionDesk(host,request,update,notice,options);
      if(type==='team')controller=teamDesk(host,request,update,notice,{...options,drafts:module.writable?drafts?.context(module,'team-time','budget'):null});
      if(type==='research'){
        const personal=module.writable?drafts?.context(module,'research-comment','drafts'):null;
        controller=researchDesk(host,request,update,notice,{...options,canWrite:module.writableKinds?.includes('reviews'),renderMarkdown,drafts:personal});
      }
      if(type==='level')controller=levelDesk(host,request,update,notice,{...options,drafts:module.writable?drafts?.context(module,'level-rule','level'):null});
      if(type==='discussion')controller=discussionDesk(host,request,update,notice,{...options,compact:true,privateDrafts:module.writable?{resume:drafts?.context(module,'brainstorm-resume','sessions'),idea:drafts?.context(module,'brainstorm-idea','ideas'),conclusion:drafts?.context(module,'brainstorm-conclusion','decisions')}:null});
      if(type==='handoff')controller=handoffView(host,request,notice,row=>go('task',module.id,row.id),{drafts:module.writable?drafts?.context(module,'project-opinion','links'):null,canWrite:module.writableKinds?.includes('links'),canTrial:module.writableKinds?.includes('tasks')&&module.writableKinds?.includes('links'),onChange:update,fileHref:(row,source)=>fileHref(row)+(source?'&source='+encodeURIComponent(source):''),emptyMessage:'尚未登记关联工作流。可在来源登记预览中明确关联两端，或从本项目启动时指定 --peer。'});
    }
    const view={config:{projectId:module.id,preset:module.preset,demo:module.moduleConfig?.demo,modules:module.enabledModules},records:records(module)};
    await (type==='handoff'?controller(true):controller(view,state.area));
  }
  return {html,mount,capture:()=>{const node=document.querySelector('#operation-desk');captured=node?{node,context:node.dataset.context}:null;}};
}
