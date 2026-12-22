import {recordHref} from './record-view.js';
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
function action(label,fn){const b=el('button',label);b.type='button';b.onclick=fn;return b;}
function input(label){const wrap=el('label',label),field=el('textarea');field.rows=2;wrap.append(field);return {wrap,field};}
export function discussionDesk(host,request,refresh,notify,options={}){
  let stamp='',selected,project,inputs=new Map();
  const canWrite=kind=>options.writableKinds?options.writableKinds.includes(kind):true;
  const post=data=>request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const show=function(view,module){
    if(!['sessions','ideas','decisions'].includes(module)){host.hidden=true;stamp='';return;}
    const sessions=view.records.filter(r=>r.kind==='sessions');
    if(!sessions.length){host.hidden=true;return;}
    if(project!==view.config.projectId){inputs=new Map();selected=Object.values(options.privateDrafts??{}).find(context=>context?.requested())?.requested().draft.id;project=view.config.projectId;}
    const session=sessions.find(r=>r.id===selected)??sessions[0];selected=session.id;
    const ideas=view.records.filter(r=>r.kind==='ideas'&&r.refs.some(ref=>ref.id===selected));
    const conclusions=view.records.filter(row=>row.kind==='decisions'&&row.nextAction&&row.refs[0]?.id===selected);
    const key=JSON.stringify([module,selected,conclusions.map(r=>[r.id,r.rev]),sessions.map(r=>[r.id,r.rev]),ideas.map(r=>[r.id,r.rev])]);if(stamp===key)return;stamp=key;
    host.replaceChildren();host.hidden=false;
    const menu=el('select');menu.setAttribute('aria-label','选择讨论');for(const s of sessions)menu.add(new Option(s.title,s.id));menu.value=selected;
    menu.onchange=()=>{selected=menu.value;show(view,module);};host.append(menu,el('h3',session.title),el('p',session.note));
    const cards=el('div');cards.className='idea-grid';
    for(const idea of ideas){const a=el('article');a.append(el('h4',idea.title),el('p',idea.note));cards.append(a);}
    if(module==='decisions'&&options.compact){const summary=el('details');summary.className='discussion-candidates';summary.append(el('summary','本次讨论的候选（'+ideas.length+'）'),cards);host.append(summary);}else host.append(cards);
    const resume=options.privateDrafts?.resume,ideaDrafts=options.privateDrafts?.idea;
    if(!inputs.has(selected)){
      const next=resume?.latest(session.id)?.draft,idea=ideaDrafts?.latest(session.id)?.draft;
      const initial={draftBase:next?.baseRev??session.rev,ideaBase:idea?.baseRev??session.rev};
      if(next){Object.assign(initial,{next:next.data.next,nextRefs:next.data.refs});const patch={note:next.data.next.trim(),refs:next.data.refs};initial.resumeRequest={id:next.data.requestId,signature:JSON.stringify([next.baseRev,patch])};}
      if(idea)Object.assign(initial,{newId:idea.data.id,title:idea.data.title,note:idea.data.note});inputs.set(selected,initial);
    }
    const fields=inputs.get(selected),draftStatus=el('p');draftStatus.className='small muted';draftStatus.setAttribute('role','status');
    const status=text=>{if(draftStatus.isConnected)draftStatus.textContent=text;};
    function retain(label,key){const v=input(label);v.field.value=fields[key]??'';v.field.oninput=()=>{
      fields[key]=v.field.value;
      if(key==='next'){
        fields.nextRefs??=ideas.map(row=>({id:row.id,rev:row.rev}));const patch={note:fields.next.trim(),refs:fields.nextRefs};fields.resumeRequest={id:crypto.randomUUID(),signature:JSON.stringify([fields.draftBase,patch])};
        resume?.save({id:session.id,kind:'sessions',baseRev:fields.draftBase,title:'续接 · '+session.title,data:{next:fields.next,refs:fields.nextRefs,requestId:fields.resumeRequest.id}},status);
      }else{
        fields.newId=crypto.randomUUID();ideaDrafts?.save({id:session.id,kind:'ideas',baseRev:fields.ideaBase,title:'候选 · '+session.title,data:{id:fields.newId,title:fields.title??'',note:fields.note??'',requestId:fields.newId}},status);
      }
    };return v;}
    const busy=async fn=>{try{await fn();await refresh();}catch(e){notify(e.message);}};
    if(module==='decisions'){
      showConclusions(host,view,session,ideas,conclusions,post,refresh,notify,{canWrite:canWrite('decisions'),recordHref:options.recordHref,compact:options.compact,drafts:options.privateDrafts?.conclusion});
      return;
    }
    if(view.config.modules.includes('ideas')&&canWrite('ideas')){
      const details=el('details'),title=retain('候选名称','title'),note=retain('适用条件与取舍','note');
      details.open=Boolean(fields.title||fields.note);details.append(el('summary','补充候选'),title.wrap,note.wrap,action('保存候选',()=>busy(async()=>{
        if(!title.field.value.trim()||!note.field.value.trim())throw Error('请填写候选和取舍。');
        fields.newId??=crypto.randomUUID();const submittedId=fields.newId,base=fields.ideaBase,titleText=title.field.value.trim(),noteText=note.field.value.trim();
        await ideaDrafts?.flush(session.id,base);
        await post({id:submittedId,kind:'ideas',expected:0,requestId:submittedId,patch:{title:titleText,note:noteText,refs:[{id:session.id,rev:base}]}});
        await ideaDrafts?.finish(session.id,base,submittedId);
        if(fields.newId===submittedId){delete fields.title;delete fields.note;delete fields.newId;}notify('候选已加入本次讨论。');
      })));if((fields.title||fields.note)&&fields.ideaBase!==session.rev)details.append(el('small','本候选依据讨论修订 '+fields.ideaBase+'，当前为修订 '+session.rev+'。'));host.append(details);
    }
    if(view.config.modules.includes('sessions')&&canWrite('sessions')){
      if(fields.next===undefined)fields.draftBase=session.rev;
      const next=retain('下次要判断的问题','next');
      if(fields.next&&fields.draftBase!==session.rev)host.append(action('核对当前问题并继续编辑',async()=>{const old=fields.draftBase;fields.draftBase=session.rev;fields.nextRefs=ideas.map(row=>({id:row.id,rev:row.rev}));fields.resumeRequest={id:crypto.randomUUID(),signature:JSON.stringify([fields.draftBase,{note:fields.next.trim(),refs:fields.nextRefs}])};await resume?.changeBasis(old,{id:session.id,kind:'sessions',baseRev:session.rev,title:'续接 · '+session.title,data:{next:fields.next,refs:fields.nextRefs,requestId:fields.resumeRequest.id}});stamp='';show(view,module);}));
      host.append(next.wrap,action('保存续接点',()=>busy(async()=>{
        if(!next.field.value.trim())throw Error('请填写下一步要判断的问题。');
        const patch={note:next.field.value.trim(),refs:fields.nextRefs??ideas.map(r=>({id:r.id,rev:r.rev}))},signature=JSON.stringify([fields.draftBase,patch]);
        if(fields.resumeRequest?.signature!==signature)fields.resumeRequest={signature,id:crypto.randomUUID()};
        const expected=fields.draftBase,requestId=fields.resumeRequest.id,result=await post({id:session.id,kind:'sessions',expected,requestId,patch});
        await resume?.finish(session.id,expected,requestId);if(fields.resumeRequest?.id===requestId){delete fields.next;delete fields.nextRefs;delete fields.resumeRequest;fields.draftBase=result.rev;}notify('已保存续接点和本次对照的候选版本。');
      })));
    }
    host.append(draftStatus);
  };return show;
}

function showConclusions(host,view,session,ideas,conclusions,post,refresh,notify,options={}){
  const key='workbench:conclusion:'+view.config.projectId+':'+session.id;
  for(const row of conclusions){
    const article=el('article'),link=el('a',row.title+' · 修订 '+row.rev);
    link.href=options.recordHref?options.recordHref(row):recordHref(view.config.projectId,row.id,row.rev);
    article.append(link,el('p',row.note),el('p','交接事项：'+row.nextAction),el('small',row.shareConclusion?'已向关联项目开放':'仅讨论内可见'));
    const access=action(row.shareConclusion?'收回项目可见性':'交给关联项目',async()=>{
      access.disabled=true;
      try{
        await post({id:row.id,kind:row.kind,expected:row.rev,requestId:crypto.randomUUID(),patch:{shareConclusion:!row.shareConclusion}});
        await refresh();notify(row.shareConclusion?'已从项目侧收回讨论结论。':'关联项目现在可以查看这条结论。');
      }catch(e){notify(e.message);}finally{access.disabled=false;}
    });
    if(options.canWrite!==false)article.append(access);host.append(article);
  }
  if(!ideas.length||options.canWrite===false)return;
  const form=el('form'),heading=el('h4','记录讨论结论'),choices=el('fieldset');
  const title=input('结论'),reason=input('依据与取舍'),next=input('下一步交接事项');
  const share=el('input');share.type='checkbox';
  const shareLabel=el('label','向关联项目显示这条结论');shareLabel.prepend(share);
  const stored=options.drafts?.latest(session.id)?.draft;
  let draft=stored?{...stored.data,sessionRev:stored.baseRev}:JSON.parse(sessionStorage.getItem(key)??'null')??{id:crypto.randomUUID(),sessionRev:session.rev,refs:[]};
  const draftStatus=el('p',stored?'已恢复本机草稿 · 依据讨论修订 '+stored.baseRev:'');draftStatus.className='small muted';draftStatus.setAttribute('role','status');
  let rememberedSignature=JSON.stringify([draft.title??'',draft.note??'',draft.nextAction??'',draft.shared??false,draft.refs]);
  draft.requestId??='discussion:'+draft.id;
  function remember(){
    Object.assign(draft,{title:title.field.value,note:reason.field.value,nextAction:next.field.value,shared:share.checked});
    const signature=JSON.stringify([draft.title,draft.note,draft.nextAction,draft.shared,draft.refs]);if(signature!==rememberedSignature){draft.requestId=crypto.randomUUID();rememberedSignature=signature;}
    sessionStorage.setItem(key,JSON.stringify(draft));
    options.drafts?.save({id:session.id,kind:'decisions',baseRev:draft.sessionRev,title:'结论 · '+session.title,data:{id:draft.id,title:draft.title??'',note:draft.note??'',nextAction:draft.nextAction??'',shared:draft.shared??false,refs:draft.refs,requestId:draft.requestId}},text=>{if(draftStatus.isConnected)draftStatus.textContent=text;});
  }
  for(const [control,name] of [[title,'title'],[reason,'note'],[next,'nextAction']]){
    control.field.value=draft[name]??'';control.field.required=true;control.field.oninput=remember;
  }
  share.checked=draft.shared??false;share.onchange=remember;
  choices.append(el('legend','本次结论依据的候选'));
  for(const idea of ideas){
    const selected=draft.refs.find(ref=>ref.id===idea.id),version=selected?.rev??idea.rev;
    const label=el('label'),caption=el('span',idea.title+' · 修订 '+version),check=el('input');
    check.type='checkbox';check.checked=Boolean(selected);label.append(check,caption);choices.append(label);
    if(version!==idea.rev)label.append(el('small',' 当前为修订 '+idea.rev+'，重选可改用新版。'));
    check.onchange=()=>{
      draft.refs=draft.refs.filter(ref=>ref.id!==idea.id);
      if(check.checked)draft.refs.push({id:idea.id,rev:idea.rev});
      remember();
      caption.textContent=idea.title+' · 修订 '+idea.rev;label.querySelector('small')?.remove();
    };
  }
  const submit=el('button','保存讨论结论');submit.type='submit';
  form.append(heading,title.wrap,choices,reason.wrap,next.wrap,shareLabel,submit);
  form.append(draftStatus);
  if(options.compact){const wrap=el('details');wrap.className='new-conclusion';wrap.open=!conclusions.length||Boolean(sessionStorage.getItem(key))||Boolean(stored);wrap.append(el('summary','新增讨论结论'),form);host.append(wrap);}else host.append(form);
  form.onsubmit=async event=>{
    event.preventDefault();if(submit.disabled)return;
    if(!draft.refs.length){notify('请选择至少一个候选修订。');return;}
    remember();submit.disabled=true;const submittedId=draft.requestId;form.querySelectorAll('input,textarea').forEach(control=>control.disabled=true);
    try{
      const patch={title:draft.title.trim(),note:draft.note.trim(),nextAction:draft.nextAction.trim(),shareConclusion:draft.shared,refs:[{id:session.id,rev:draft.sessionRev},...draft.refs]};
      await post({id:draft.id,kind:'decisions',expected:0,requestId:submittedId,patch});
      await options.drafts?.finish(session.id,draft.sessionRev,submittedId);
      sessionStorage.removeItem(key);await refresh();notify('讨论结论已保存。');
    }catch(e){notify(e.message);}finally{submit.disabled=false;form.querySelectorAll('input,textarea').forEach(control=>control.disabled=false);}
  };
}
