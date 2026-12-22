import {drawHarbor} from './beacon-model.mjs';
import {insideDoor} from './level-model.mjs';
const el=(name,text)=>Object.assign(document.createElement(name),{textContent:text??''});
const act=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b;};
export function levelDesk(host,request,refresh,notify,options={}){
  const restored=options.drafts?.latest('door-rule')?.draft;
  let key,seq=0,pinned,x=120,entered=false,radiusDraft=restored?{...restored.data,base:restored.baseRev}:undefined;
  const canWrite=kind=>options.writableKinds?options.writableKinds.includes(kind):true;
  function observations(view,rev){
    const hostList=host.querySelector('.level-observations');if(!hostList)return;
    const rows=view.records.filter(row=>row.kind==='checks'&&row.id.startsWith('probe:')&&row.refs.some(ref=>ref.id==='door-rule'&&ref.rev===rev));
    hostList.replaceChildren(el('h4','本参数修订的观察'));
    if(!rows.length){hostList.append(el('p','尚未登记观察。'));return;}
    for(const row of rows){const detail=el('details');detail.append(el('summary',row.title),el('small','参数修订 '+rev+' / 场景修订 '+(row.refs.find(ref=>ref.id==='door-scene')?.rev??'未登记')),el('p',row.note));if(options.recordHref){const link=el('a','查看固定观察');link.href=options.recordHref(row);detail.append(link);}hostList.append(detail);}
  }
  const post=(url,data)=>request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const show=async function(view,module){
    const current=view.records.find(r=>r.id==='door-rule'),scene=view.records.find(r=>r.id==='door-scene');
    if(!view.config.demo||!current||!scene||!['level','builds','checks'].includes(module)){key=null;seq++;host.hidden=true;return;}
    const stamp=[current.rev,scene.rev,module,pinned].join('/');
    if(key===stamp){observations(view,pinned??current.rev);return;}key=stamp;const serial=++seq;
    host.replaceChildren(el('p','正在读取关卡参数修订 '+(pinned??current.rev)+'…'));host.hidden=false;
    try{
      const rev=pinned??current.rev,record=rev===current.rev?current:await request('/api/record?id=door-rule&rev='+rev);
      const basis=record.refs.find(ref=>ref.id==='door-design');
      const design=basis?await request('/api/record?'+new URLSearchParams({id:basis.id,rev:basis.rev})):null;
      if(seq!==serial)return;
      host.replaceChildren();host.hidden=false;host.append(el('h3',scene.title));
      if(design)host.append(el('p',design.note));
      const versions=el('select');versions.setAttribute('aria-label','关卡参数修订');
      for(let v=current.rev;v>=1;v--)versions.add(new Option('参数修订 '+v,v));
      versions.value=rev;versions.onchange=()=>{pinned=Number(versions.value);x=120;entered=false;show(view,module);};host.append(versions);
      if(module==='level'&&rev===current.rev&&canWrite('level')){
        const label=el('label','最远触发距离（像素）'),input=el('input');input.type='number';input.min=2;input.max=32;input.value=radiusDraft?.value??record.rule.radius;label.append(input);
        const draftStatus=el('p',radiusDraft?'已恢复本机草稿 · 依据参数修订 '+radiusDraft.base:'');draftStatus.className='small muted';draftStatus.setAttribute('role','status');
        const form=()=>({id:current.id,kind:'level',baseRev:radiusDraft.base,title:'参数 · '+current.title,data:{value:radiusDraft.value,center:radiusDraft.center,requestId:radiusDraft.requestId}});
        input.oninput=()=>{radiusDraft={value:input.value,base:radiusDraft?.base??current.rev,center:radiusDraft?.center??record.rule.center,requestId:crypto.randomUUID()};options.drafts?.save(form(),text=>{if(draftStatus.isConnected)draftStatus.textContent=text;});};
        if(radiusDraft&&radiusDraft.base!==current.rev)host.append(el('p','参数已有新修订，未提交的触发距离保留。'),act('已核对，使用当前参数',async()=>{const old=radiusDraft.base;radiusDraft.base=current.rev;radiusDraft.center=record.rule.center;radiusDraft.requestId=crypto.randomUUID();await options.drafts?.changeBasis(old,form());key=null;show(view,module);}));
        host.append(label,act('保存触发范围',async()=>{
          try{
            if(!input.reportValidity())return;const expected=radiusDraft?.base??current.rev,requestId=radiusDraft?.requestId??crypto.randomUUID();
            const result=await post('/api/save',{id:current.id,kind:current.kind,expected,requestId,patch:{rule:{center:radiusDraft?.center??record.rule.center,radius:Number(input.value)}}});
            await options.drafts?.finish(current.id,expected,requestId);
            if(radiusDraft?.requestId===requestId)radiusDraft=null;pinned=result.rev;x=120;entered=false;await refresh();notify('已保存参数修订 '+result.rev+'。');
          }catch(e){notify(e.message);}
        }),draftStatus);
      }
      const canvas=el('canvas');canvas.className='level-canvas';canvas.tabIndex=0;canvas.setAttribute('aria-label','码头试玩，用左右方向键移动');
      const status=el('p');status.setAttribute('role','status');
      const enter=act('进入仓库',()=>{entered=true;draw();});
      function draw(){
        const inDoor=insideDoor(x,record.rule);
        drawHarbor(canvas,'A',0.2,x);
        const ctx=canvas.getContext('2d');ctx.fillStyle='#654634';ctx.fillRect(record.rule.center-3,72,8,13);
        if(inDoor){ctx.strokeStyle='#ffe89b';ctx.strokeRect(record.rule.center-4,71,10,15);}
        enter.disabled=!inDoor||entered;status.textContent='坐标 '+x+' · '+(entered?'已进入仓库':inDoor?'可进入':'未触发');
      }
      function move(n){x=Math.min(239,Math.max(0,x+n));entered=false;draw();}
      canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowLeft'?-4:4);}};
      const controls=el('div');controls.className='actions';controls.append(act('向左 4 像素',()=>move(-4)),act('向右 4 像素',()=>move(4)),enter,act('返回起点',()=>{x=120;entered=false;draw();}));
      host.append(canvas,status,controls);
      if(view.config.modules.includes('checks')&&canWrite('checks'))host.append(act('登记此位置的观察',async()=>{
        try{const result=await post('/api/level-probe',{rev:record.rev,sceneRev:scene.rev,position:x,observed:enter.disabled&&!entered?'未触发':'可进入'});await refresh();notify(result.note);}catch(e){notify(e.message);}
      }));
      if(options.recordHref){const list=el('section');list.className='level-observations';host.append(list);observations(view,record.rev);}
      draw();
    }catch(e){if(seq===serial){key=null;host.replaceChildren(el('p','关卡参数暂时无法读取。'));notify(e.message);}}
  };show.destroy=()=>{seq++;key=null;};return show;
}
