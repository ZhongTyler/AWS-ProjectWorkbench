import {locations,harborX,harborBuild,drawDock} from './harbor-scene.mjs';

function node(name,text){const element=document.createElement(name);if(text)element.textContent=text;return element;}
function button(label,action){const b=node('button',label);b.type='button';b.onclick=action;return b;}
export function harborDesk(box,request,say,refresh,options={}){
  let mode,listing,identity,showCandidate,currentView;
  const post=(url,data)=>request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  function makeScene(parent){
    const select=node('select'),canvas=node('canvas'),report=node('p'),controls=node('div'),form=node('form');
    const stored=options.drafts?.current()?.draft;
    let spec,point,source,finished,key=crypto.randomUUID(),firstLoad=true,preservedPng,inFlightKey;
    select.setAttribute('aria-label','试玩版本');for(const v of [1,2])select.add(new Option(v===1?'v1 · 环境光':'v2 · 门框描边',String(v)));
    canvas.setAttribute('aria-label','码头试玩画面');canvas.className='harbor-image';
    report.setAttribute('aria-live','polite');
    const note=node('textarea'),label=node('label','试玩批注'),submit=node('button','保存画面与批注'),status=node('p'),draftStatus=node('p'),confirm=button('确认本次复验通过',async()=>{
      if(!finished||!source)return;
      try{await post('/api/harbor-retest',{id:source.id,rev:source.rev,...point});await refresh();confirm.hidden=true;say('已记录复验结果。');}catch(e){say(e.message);}
    });
    label.append(note);note.required=true;note.maxLength=2000;submit.type='submit';draftStatus.className='small muted';draftStatus.setAttribute('role','status');
    const goalLabel=node('label','所评里程碑'),goals=node('select');goals.setAttribute('aria-label','所评里程碑');goalLabel.append(goals);
    const available=currentView.config.modules.includes('goals')?currentView.records.filter(r=>r.kind==='goals'):[];
    goals.add(new Option('不关联里程碑',''));
    for(const goal of available)goals.add(new Option(goal.title+' · 修订 '+goal.rev,JSON.stringify({id:goal.id,rev:goal.rev})));
    if(available.length===1)goals.selectedIndex=1;
    goalLabel.hidden=!available.length;form.append(goalLabel,label,submit);
    function remember(){
      if(source||!options.drafts||!note.value&&!point)return;
      if(key===inFlightKey)key=crypto.randomUUID();
      options.drafts.save({id:'capture:'+key,kind:'tasks',baseRev:0,title:'试玩批注 · v'+spec.version,data:{key,version:spec.version,x:point?.x??null,y:point?.y??null,note:note.value,goal:goals.value?JSON.parse(goals.value):null,png:preservedPng??null,requestId:'capture:'+key}},text=>{if(draftStatus.isConnected)draftStatus.textContent=text;});
    }
    note.oninput=remember;goals.onchange=remember;
    function load(build,task=null){
      spec=build;source=task;point=null;finished=false;key=crypto.randomUUID();select.value=String(spec.version);
      if(firstLoad&&!task&&stored){const draft=stored.data;spec=harborBuild(draft.version);key=draft.key;point=draft.x===null?null:{x:draft.x,y:draft.y};preservedPng=draft.png;note.value=draft.note;select.value=String(spec.version);if(draft.goal){const value=JSON.stringify(draft.goal);if(![...goals.options].some(option=>option.value===value))goals.add(new Option('原所评里程碑 · 修订 '+draft.goal.rev,value));goals.value=value;}else goals.value='';draftStatus.textContent='已恢复草稿 · 原画面 v'+draft.version+(point?' / 坐标 '+point.x+', '+point.y:' / 尚未选点');}
      else preservedPng=null;firstLoad=false;
      confirm.hidden=true;form.hidden=Boolean(task)||options.canWrite===false;drawDock(canvas,spec);report.textContent='沿码头找出通往灯塔的入口。';
      if(point)drawDock(canvas,spec,point.x);
      status.textContent=task?'正在复验交回文件 · '+task.title+' · 修订 '+task.rev:'';
    }
    function locate(x,y,i){
      point={x,y};finished=i===2;drawDock(canvas,spec,x);
      preservedPng=canvas.toDataURL('image/png');remember();
      report.textContent=i===2?'暗门打开了。你抵达灯塔。':'这里没有入口。再看看码头。';
      confirm.hidden=!(finished&&source&&source.state==='待确认'&&options.canWrite!==false);
    }
    for(const [i,name] of locations.entries())controls.append(button(name,()=>locate(harborX[i],76,i)));
    canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),x=Math.max(0,Math.min(239,Math.floor((e.clientX-r.left)*240/r.width))),y=Math.max(0,Math.min(111,Math.floor((e.clientY-r.top)*112/r.height)));locate(x,y,x>=194&&x<=210&&y>=58&&y<=86?2:-1);};
    select.onchange=()=>{load(harborBuild(Number(select.value)));remember();};
    form.onsubmit=async e=>{
      e.preventDefault();if(!point){say('先在画面或地点按钮选一个位置。');return;}
      submit.disabled=true;
      const submittedKey=key;inFlightKey=submittedKey;
      try{const result=await post('/api/harbor-feedback',{key:submittedKey,version:spec.version,...point,goal:goals.value?JSON.parse(goals.value):null,note:note.value,png:preservedPng??canvas.toDataURL('image/png')});await options.drafts?.finish('capture:'+submittedKey,0,'capture:'+submittedKey);if(key===submittedKey){note.value='';key=crypto.randomUUID();}await refresh();say('已保存试玩反馈 · '+result.title);}
      catch(err){say(err.message);}finally{if(inFlightKey===submittedKey)inFlightKey=null;submit.disabled=false;}
    };
    parent.append(select,status,canvas,controls,report,button('重新试玩',()=>load(spec,source)),form,draftStatus,confirm);
    load(harborBuild(1));return load;
  }
  return function update(view,id){
    currentView=view;
    const active=view.config.demo&&view.config.preset==='game-play'&&['builds','reviews','tasks','goals'].includes(id);
    box.hidden=!active;if(!active){mode=null;return;}
    if(id!==mode){
      mode=id;identity='';showCandidate=null;box.replaceChildren();const player=node('div');listing=node('div');
      if(id==='builds'){box.append(node('h3','雾港信号 · 码头试玩'),player);showCandidate=makeScene(player);}
      box.append(listing);if(id!=='builds')box.append(player);
      showCandidate??=(s,t)=>{player.replaceChildren();const load=makeScene(player);load(s,t);};
    }
    const rows=view.records.filter(r=>r.id.startsWith('harbor-feedback:')),next=JSON.stringify(rows.map(r=>[r.id,r.rev]));
    if(identity===next)return;identity=next;listing.replaceChildren();
    if(rows.length)listing.append(node('h3','试玩反馈'));
    for(const task of rows){
      const card=node('article'),url='?'+new URLSearchParams({id:task.id,rev:task.rev}),details=node('details');
      card.append(node('h4',task.title),node('p',task.state==='待确认'?'已交回 · 等待复验':task.state));
      details.append(node('summary','查看原始画面与位置'));
      const img=node('img');img.className='harbor-image';img.alt='该次反馈保存的原始试玩画面';img.src=options.mediaHref?.('/api/harbor-image'+url)??('/api/harbor-image'+url);
      details.append(img);details.ontoggle=async()=>{if(!details.open||details.querySelector('pre'))return;try{const origin=await request('/api/record?'+new URLSearchParams({id:task.id,rev:1}));details.append(node('pre',origin.note+'\n'+origin.refs[0].id));}catch(e){say(e.message);}};
      card.append(details);
      if(task.state==='待确认'&&view.config.modules.includes('builds'))card.append(button('试玩交回版本',async()=>{try{const scene=await request('/api/harbor-candidate'+url);showCandidate(scene,task);}catch(e){say(e.message);}}));
      listing.append(card);
    }
  };
}
