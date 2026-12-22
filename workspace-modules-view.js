import {dashboard} from '/layout-view.js';
import {progressDesk} from '/progress-view.js';
import {assetViews} from '/workspace-assets-view.js';
import {operationViews} from '/workspace-operations-view.js';
import {recordEditor} from '/workspace-record-editor.js';
import {privateForms} from '/workspace-private-forms.js';

export function moduleViews({state,escape,button,api,notice,go,currentModule,moduleHeading,refresh,render,openSourceRecord,onDraftChange}) {
  let controller,progressController;
  const filters=new Map();
  const changed=id=>{const host=document.querySelector('#module-drafts');if(host&&currentModule().id===id){const open=host.querySelector('details')?.open;host.innerHTML=editor.list(currentModule(),forms.list(currentModule()));if(open&&host.querySelector('details'))host.querySelector('details').open=true;}onDraftChange?.(id);};
  const editor=recordEditor({api,escape,notice,changed,afterSave:async()=>{await refresh();render();}});
  const forms=privateForms({api,initialize:editor.initialize,changed,escape,notice});
  const assets=assetViews({state,escape,button,api,notice,currentModule,refresh,render,openSourceRecord,go,drafts:forms});
  const operations=operationViews({state,api,notice,currentModule,refresh,render,go,drafts:forms});
  const draftList=module=>`<div id="module-drafts">${editor.list(module,forms.list(module))}</div>`;
  const canCreate=(module,id)=>module.writableKinds?.includes(id)&&['tasks','goals','knowledge'].includes(id);
  const assetChoice=row=>{try{return row.kind==='reviews'&&(row.id.startsWith('asset-review:')||JSON.parse(row.note)?.type==='asset-review');}catch{return row.id.startsWith('asset-review:');}};
  const editable=(module,row)=>{let handled=false;try{handled=Boolean(JSON.parse(row.note)?.handling);}catch{}return !handled&&!assetChoice(row)&&module.writableKinds?.includes(row.kind)&&!row.origin&&!row.id.startsWith('rfile:');};
  const records=module=>[...module.tasks,...module.documents,...module.reviews];
  const label=(module,id)=>module.moduleCatalog?.modules[id]??id;
  function section(module){
    if(!module.moduleLayout)return '';
    const theme=module.moduleLayout.personal.theme,brand=module.moduleConfig.extensions?.themes?.find(item=>item.id===theme)?.artwork;
    return `<section class="module-dashboard" aria-label="项目模块" data-theme="${escape(theme)}"><link rel="stylesheet" href="/api/workspace-theme.css?${new URLSearchParams({module:module.id})}"><div class="section-heading"><div><h2>项目模块</h2><p class="small muted">${escape(module.moduleCatalog.presets[module.preset]?.label??module.preset)}</p></div><div class="heading-actions">${brand?`<img class="module-brand-art" alt="" src="/api/workspace-art?${new URLSearchParams({module:module.id,id:theme,v:brand.sha256})}">`:''}${module.writable?button('编辑布局','module-layout','id="layout"'):''}${module.canConfigure?button('配置阶段与模块','module-configure'):''}</div></div><nav class="module-shortcuts" aria-label="全部项目模块">${module.enabledModules.map(id=>button(escape(label(module,id)),'module-area',`data-area="${escape(id)}"`,'text-button')).join('')||'<p class="empty">当前没有启用模块，可从管理入口选择。</p>'}</nav><div id="module-overview"></div>${draftList(module)}<dialog id="layoutDialog" class="workbench-dialog"><h2>编辑模块布局</h2><div id="layoutControls"></div></dialog><dialog id="modulesDialog" class="workbench-dialog"><h2>配置阶段与模块</h2><div id="modulesControls"></div></dialog></section>`;
  }
  function area(){
    const module=currentModule(),id=state.area,enabled=module.enabledModules.includes(id),items=records(module).filter(row=>row.kind===id&&!row.origin),style=module.moduleConfig?.extensions?.modules?.find(item=>item.id===id)?.view??'list';
    if(!module.available)return moduleHeading(module)+'<p class="error">来源暂不可用，请恢复原来源后重新核对。</p>';
    const specialized=enabled?assets.html(module,id)+operations.html(module,id):'';
    return moduleHeading(module)+`<div class="area-layout" data-theme="${escape(module.moduleLayout?.personal.theme)}"><link rel="stylesheet" href="/api/workspace-theme.css?${new URLSearchParams({module:module.id})}"><nav class="area-nav" aria-label="项目模块">${module.enabledModules.map(kind=>button(escape(label(module,kind)),'module-area',`data-area="${escape(kind)}"`,kind===id?'active':'')).join('')}</nav><section class="panel"><div class="panel-header"><h2>${escape(label(module,id))}</h2><div class="heading-actions"><span class="small muted">${enabled?(id==='compare'?records(module).filter(row=>row.kind==='assets').length+' 个候选资源':items.length+' 项'):'模块已停用'}</span>${enabled&&canCreate(module,id)?button('新建'+(id==='goals'?'里程碑':label(module,id)),'record-new',`data-kind="${escape(id)}"`,'primary'):''}</div></div>${specialized}${enabled&&['goals','tasks'].includes(id)?'<div id="module-progress-desk" class="modern-progress"></div>':`${specialized?'<details class="source-records"><summary>原记录与编辑</summary>':''}<div class="module-items" data-view="${escape(style)}">${enabled?items.map(row=>`<article class="file-row module-item"><div>${button(escape(row.title),'module-record',`data-id="${escape(row.id)}" data-kind="${escape(id)}"`,'text-button')}<small>${escape(row.owner||'负责人未登记')} / ${escape(row.state)} / 修订 ${row.rev}</small></div>${editable(module,row)?button('编辑','record-edit',`data-id="${escape(row.id)}" aria-label="编辑 ${escape(row.title)}"`,'text-button'):''}</article>`).join('')||'<p class="empty">尚无记录，原数据保持在本项目中。</p>':'<div class="panel-body"><p>该模块已停用，原记录和布局仍然保留。</p></div>'}</div>${specialized?'</details>':''}`}${draftList(module)}</section></div>`;
  }
  function mount(){
    controller?.destroy();controller=null;assets.mount().catch(error=>notice(error.message));operations.mount().catch(error=>notice(error.message));
    const module=currentModule(),home=document.querySelector('#module-overview');
    if(module.available||module.nativeDrafts){if(!module.adapter&&module.writable)editor.load(module).catch(error=>notice('草稿清单暂不可用：'+error.message));if(module.nativeDrafts||!module.adapter&&module.writable)forms.load(module).catch(error=>notice('专业草稿清单暂不可用：'+error.message));}
    const progress=document.querySelector('#module-progress-desk');
    if(progress){
      const sourceId=module.id,key=sourceId+':'+state.area;
      const view=()=>{const source=currentModule();if(source.id!==sourceId||!source.available)throw Error('原来源不可用，请关闭编辑后重新核对。');return {config:{projectId:source.id,modules:source.enabledModules},records:records(source),transitions:source.transitions};};
      progressController=progressDesk(progress,async(path,options)=>api('/api/workspace-save',{module:sourceId,record:JSON.parse(options.body)}),async()=>{await refresh();progressController(view(),state.area);},notice,row=>{if(editable(currentModule(),row))editor.open(currentModule(),row).catch(error=>notice(error.message));else if(row.kind==='tasks')go('task',sourceId,row.id);else openSourceRecord(sourceId,row.id,row.rev).catch(error=>notice(error.message));},{canWrite:module.writableKinds?.includes(state.area),filters:filters.get(key),onFilters:value=>filters.set(key,value),dialogClass:'workbench-dialog progress-dialog',recordHref:(project,id,rev)=>'?'+new URLSearchParams({variant:state.variant,page:'document',module:sourceId,document:id,rev:String(rev)}),fileHref:row=>'/api/workspace-file?'+new URLSearchParams({module:sourceId,id:row.id,rev:row.rev})});
      progressController(view(),state.area);
    }
    if(!home||!module.moduleLayout)return;
    controller=dashboard(async(path,options)=>{
      const next=await api('/api/workspace-layout',{module:module.id,...JSON.parse(options.body)});
      module.moduleLayout=next;
      const host=document.querySelector('.module-dashboard');host.dataset.theme=next.personal.theme;
      host.querySelector('.module-brand-art')?.remove();
      const brand=module.moduleConfig.extensions?.themes?.find(item=>item.id===next.personal.theme)?.artwork;
      if(brand){const image=document.createElement('img');image.className='module-brand-art';image.alt='';image.src='/api/workspace-art?'+new URLSearchParams({module:module.id,id:next.personal.theme,v:brand.sha256});host.querySelector('.heading-actions').prepend(image);}
      return next;
    },notice,id=>{state.area=id;go('module-area',module.id);},{home,dialog:document.querySelector('#layoutDialog'),controls:document.querySelector('#layoutControls'),opener:document.querySelector('#layout'),bodyTheme:false,actionPrefix:''});
    controller.update({catalog:module.moduleCatalog,config:module.moduleConfig,records:records(module),layout:module.moduleLayout});
  }
  function configure(){
    const module=currentModule(),dialog=document.querySelector('#modulesDialog'),host=document.querySelector('#modulesControls');
    if(!module.canConfigure)return notice('请从原项目管理入口修改模块配置。');
    const draw=(preset,chosen)=>{
      let plan;
      host.innerHTML=`<label class="field">项目阶段<select id="module-preset">${Object.entries(module.moduleCatalog.presets).map(([id,value])=>`<option value="${escape(id)}" ${preset===id?'selected':''}>${escape(value.label)}</option>`).join('')}</select></label><fieldset class="module-options"><legend>启用模块</legend>${Object.entries(module.moduleCatalog.modules).map(([id,title])=>`<label><input type="checkbox" value="${escape(id)}" ${chosen.includes(id)?'checked':''}> ${escape(title)}</label>`).join('')}</fieldset><div id="module-plan" role="status"></div><div class="form-actions"><button type="button" id="module-cancel">取消</button><button type="button" id="module-preview">预览变更</button><button type="button" id="module-apply" class="primary" disabled>应用配置</button></div>`;
      const result=host.querySelector('#module-plan'),apply=host.querySelector('#module-apply');
      const invalidate=()=>{plan=null;apply.disabled=true;result.textContent='选项已变，请重新预览。';};
      host.querySelector('#module-preset').onchange=event=>{const next=event.target.value;draw(next,module.moduleCatalog.presets[next].modules);};
      host.querySelectorAll('input').forEach(input=>input.onchange=invalidate);
      host.querySelector('#module-cancel').onclick=()=>dialog.close();
      host.querySelector('#module-preview').onclick=async event=>{
        event.target.disabled=true;
        try{plan=await api('/api/workspace-modules-plan',{module:module.id,preset,modules:[...host.querySelectorAll('input:checked')].map(input=>input.value)});result.textContent='启用：'+(plan.enable.map(id=>label(module,id)).join('、')||'无')+'；停用：'+(plan.disable.map(id=>label(module,id)).join('、')||'无')+'。停用保留数据与布局。';apply.disabled=false;}
        catch(error){result.textContent=error.message;plan=null;apply.disabled=true;}finally{event.target.disabled=false;}
      };
      apply.onclick=async()=>{
        if(!plan)return;apply.disabled=true;
        try{await api('/api/workspace-modules-apply',{module:module.id,plan});dialog.close();await refresh();render();notice('阶段与模块配置已更新，原记录保留。');}
        catch(error){result.textContent=error.message;}
      };
    };
    draw(module.preset,module.enabledModules);dialog.showModal();
  }
  return {section,area,mount,draftList,atlasDrafts:module=>forms.context(module,'native-atlas-review','reviews'),feedbackDrafts:module=>forms.context(module,'task-feedback','reviews'),verdictDrafts:module=>forms.context(module,'feedback-verdict','reviews'),controlDrafts:module=>forms.context(module,'task-control','tasks'),nextDrafts:module=>forms.context(module,'task-next','tasks'),capture:()=>{assets.capture();operations.capture();},assetAction:assets.action,newRecord:kind=>editor.open(currentModule(),{kind}),editRecord:id=>{const module=currentModule(),row=records(module).find(row=>row.id===id);return row?editor.open(module,row):Promise.reject(Error('事项暂不可用'));},resume:slot=>editor.resume(currentModule(),slot),backup:slot=>editor.backup(currentModule(),slot),backupForm:slot=>forms.backup(currentModule(),slot),openLayout:()=>controller?.open(),configure};
}
