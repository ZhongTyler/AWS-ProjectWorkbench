const elem=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
function makeButton(text,onClick){
  const b=elem('button',text);b.type='button';b.onclick=onClick;return b;
}
export function handoffView(container,request,notice,openTask,options={}){
  let active=false, ticket=0, previous='';
  const canWrite=options.canWrite!==false,canTrial=options.canTrial??canWrite;
  const post=(url,input)=>request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)});
  async function act(url,input){
    try{
      const result=await post(url,input);
      notice(url==='/api/trial'?'任务已建立。':'项目决定已保存。');
      previous='';if(active)await show(true);
      await options.onChange?.();
      return result;
    }catch(e){notice(e.message);if(active)await show(true);}
  }
  function taskControls(block,row){
    if(row.task){
      block.append(makeButton('打开试玩任务 · '+row.task.state,()=>openTask(row.task)));
      if(row.task.artifact)block.append(fileLink(row.task));
    }else if(row.decision.choice==='试做'&&canTrial){
      block.append(elem('p','决定已保存，任务待建立。'),makeButton('建立试玩任务',()=>act('/api/trial',{id:row.decision.id,rev:row.decision.rev})));
    }
  }
  function fileLink(task,source){
    const a=elem('a','下载 '+task.artifact.name);
    const q=new URLSearchParams({id:task.id,rev:String(task.rev)});if(source)q.set('source',source);
    a.href=options.fileHref?options.fileHref(task,source):'/api/delivery?'+q;a.download=task.artifact.name;return a;
  }
  async function show(on){
    active=on;container.hidden=!on;
    const current=++ticket;
    if(!on){previous='';return;}
    try{
      const data=await request('/api/handoff');
      if(!active||current!==ticket)return;
      const signature=JSON.stringify(data);
      if(signature===previous)return;
      previous=signature;container.replaceChildren();
      for(const c of data.candidates){
        const block=elem('article');block.className='handoff-card';block.append(elem('small',c.peer+' · 候选修订 '+c.item.rev),elem('h3',c.item.title),elem('p',c.item.note));
        for(const entry of c.conclusions??[]){
          const details=elem('details');
          details.append(elem('summary','讨论结论 · '+entry.title+' · 修订 '+entry.rev),elem('p','依据候选修订 '+entry.basisRev),elem('p',entry.note),elem('p','交接事项：'+entry.nextAction));
          block.append(details);
        }
        const draftKey=JSON.stringify(['project-opinion',data.projectId,c.source,c.item.id]);
        const privateId=JSON.stringify([c.source,c.item.id]),stored=options.drafts?.latest(privateId)?.draft;
        let draft=stored?.data??JSON.parse(sessionStorage.getItem(draftKey)??'null');
        const currentDecision=c.decision?.rev??0;
        const fresh=()=>({rev:c.item.rev,original:c.item.note,expected:currentDecision,note:'',requestId:crypto.randomUUID()});
        const editor=elem('details'),label=elem('label','项目意见'),input=elem('textarea');
        editor.append(elem('summary','补充项目意见'));label.append(input);editor.append(label);
        input.value=draft?.note??'';editor.open=Boolean(draft);
        const choiceButtons=[];
        const updateButtons=()=>{for(const [choice,b] of choiceButtons)b.disabled=Boolean(changed||!draft&&c.decision?.choice===choice&&c.decision.origin.rev===c.item.rev);};
        const draftStatus=elem('p',stored?'已恢复本机草稿 · 候选修订 '+stored.data.rev:'');draftStatus.className='small muted';draftStatus.setAttribute('role','status');editor.append(draftStatus);
        const storeDraft=()=>{sessionStorage.setItem(draftKey,JSON.stringify(draft));options.drafts?.save({id:privateId,kind:'links',baseRev:0,title:'项目意见 · '+c.item.title.slice(0,480),data:{source:c.source,id:c.item.id,rev:draft.rev,original:draft.original,expected:draft.expected,note:draft.note,seen:draft.seen??0,choice:draft.choice??'',requestId:draft.requestId}},text=>{if(draftStatus.isConnected)draftStatus.textContent=text;});};
        input.oninput=()=>{
          draft??=fresh();draft.note=input.value;draft.requestId=crypto.randomUUID();storeDraft();updateButtons();
        };
        const changed=draft&&(draft.rev!==c.item.rev&&draft.seen!==c.item.rev||draft.expected!==currentDecision);
        if(changed){
          editor.append(elem('p','草稿依据修订 '+draft.rev+'：'+draft.original));
          if(draft.expected!==currentDecision)editor.append(elem('p','本项目已有新的决定，请先核对。'));
          const confirm=useLatest=>{
            draft.seen=c.item.rev;draft.expected=currentDecision;draft.requestId=crypto.randomUUID();
            if(useLatest){draft.rev=c.item.rev;draft.original=c.item.note;}
            storeDraft();previous='';show(true);
          };
          editor.append(makeButton('按当前版本继续',()=>confirm(true)));
          if(draft.rev!==c.item.rev)editor.append(makeButton('仍评草稿所据版本',()=>confirm(false)));
        }else if(draft&&draft.rev!==c.item.rev){
          editor.append(elem('p','本次意见仍依据修订 '+draft.rev+'：'+draft.original));
        }
        if(canWrite)block.append(editor);
        const choose=async choice=>{
          draft??=fresh();
          if(draft.choice!==choice){draft.choice=choice;draft.requestId=crypto.randomUUID();}
          storeDraft();
          const token=draft.requestId;
          const result=await act('/api/decide',{id:c.item.id,source:c.source,rev:draft.rev,seenRevision:c.item.rev,
            choice,expected:draft.expected,requestId:token,note:draft.note});
          if(result&&JSON.parse(sessionStorage.getItem(draftKey)??'null')?.requestId===token){
            await options.drafts?.finish(privateId,0,token);
            sessionStorage.removeItem(draftKey);previous='';if(active)await show(true);
          }
        };
        if(c.decision){
          const fixed=c.decision.origin.rev;
          block.append(elem('strong','项目决定：'+c.decision.choice+' · 依据修订 '+fixed));
          if(fixed!==c.item.rev){
            const details=elem('details');details.append(elem('summary','查看当时的候选原文'),elem('p',c.basis?.note??'原版本暂不可用'));block.append(details);
          }
          if(c.decision.note)block.append(elem('p',c.decision.note));
          taskControls(block,c);
        }
        const actions=elem('div');actions.className='handoff-actions';
        for(const choice of canWrite?['试做','搁置']:[]){
          const action=makeButton(choice,()=>choose(choice));choiceButtons.push([choice,action]);actions.append(action);
        }
        updateButtons();block.append(actions);container.append(block);
      }
      for(const row of data.outcomes){
        const block=elem('article');block.className='handoff-card';
        block.append(elem('h3',row.peer+' · '+row.decision.choice),elem('p',row.decision.title+' · 依据修订 '+row.decision.origin.rev));
        if(row.decision.note)block.append(elem('p',row.decision.note));
        if(row.task)block.append(elem('p','试玩任务：'+row.task.state),elem('p',row.task.note));
        if(row.task?.artifact)block.append(fileLink(row.task,row.source));
        container.append(block);
      }
      for(const row of data.unavailable)container.append(elem('p',row.peer+'：'+row.message));
      const shown=new Set(data.candidates.map(c=>c.decision?.id));
      for(const row of data.decisions.filter(r=>!shown.has(r.decision.id))){
        const block=elem('article');block.className='handoff-card';
        block.append(elem('h3',row.decision.title),elem('p',row.decision.choice+' · 来源当前未打开'));taskControls(block,row);container.append(block);
      }
      if(!container.childElementCount)container.append(elem('p',options.emptyMessage??'可在启动时用 --peer 指定关联工作台。'));
    }catch(e){if(active&&current===ticket){previous='';container.textContent=e.message;}}
  }
  show.destroy=()=>{active=false;ticket++;};return show;
}
