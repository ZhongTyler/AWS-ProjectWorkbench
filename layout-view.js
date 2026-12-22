import {factState} from './record-view.js';
function element(tag,text) {
  const node=document.createElement(tag);
  if(text!==undefined)node.textContent=text;
  return node;
}
function action(text,handler) {
  const b=element('button',text);b.type='button';b.onclick=handler;return b;
}
function select(title,values,current,change) {
  const label=element('label',title),control=element('select');
  for(const [key,name] of values)control.add(new Option(name,key));
  control.value=current;control.onchange=()=>change(control.value);label.append(control);return label;
}
export function dashboard(request,say,openModule,options={}) {
  const home=options.home??document.querySelector('#overview'), dialog=options.dialog??document.querySelector('#layoutDialog'),controls=options.controls??document.querySelector('#layoutControls');
  let view,session,busy=false,last='',dragged=null;
  function paint(target,layout,preview=false) {
    target.replaceChildren();target.classList.add('tiles');target.dataset.theme=layout.theme;
    for(const id of layout.order) {
      const c=layout.cards[id];if(c.hidden)continue;
      const tile=element('article');tile.className='tile';tile.dataset.id=id;tile.dataset.width=c.width;tile.dataset.height=c.height;
      const title=view.catalog.modules[id],records=view.records.filter(r=>r.kind===id&&!r.origin);
      const heading=element('h3');
      heading.append(preview?document.createTextNode(title):action((options.actionPrefix??'打开')+title,()=>openModule(id)));
      tile.append(heading);
      if(c.fold)tile.append(element('small',records.length+' 项'));
      else if(records.length){
        const items=element('ul');for(const row of records.slice(0,c.height==='tall'?6:2))items.append(element('li',row.title+' · '+factState(row)));tile.append(items);
      }else tile.append(element('small','暂无事项'));
      target.append(tile);
    }
  }
  function update(next) {
    view=next;
    const stamp=JSON.stringify([view.layout.personal,view.records.map(r=>[r.id,r.rev])]);
    if(last!==stamp){last=stamp;paint(home,view.layout.personal);if(options.bodyTheme!==false)document.body.dataset.theme=view.layout.personal.theme;}
  }
  function edit(mutate,focusId) {
    const previous=structuredClone(session.value);mutate(session.value);session.undo.push(previous);render(focusId);
  }
  function move(id,to) {
    if(!id||id===to||!session.value.order.includes(to))return;
    edit(v=>{const i=v.order.indexOf(id),j=v.order.indexOf(to);v.order.splice(i,1);v.order.splice(j,0,id);},id);
  }
  function render(focusId) {
    controls.replaceChildren();
    const s=session,layout=s.value;
    const scopeOptions=[['personal','个人布局']];if(s.data.canManage)scopeOptions.push(['team','团队默认布局']);
    const toolbar=element('div');toolbar.className='layout-tools';
    toolbar.append(select('编辑范围',scopeOptions,s.scope,k=>{
      // Separate working copies so changing the selector never drops edits.
      s.copies[s.scope]={value:s.value,undo:s.undo};s.scope=k;
      const other=s.copies[k];s.value=other?.value??structuredClone(s.data[k]);s.undo=other?.undo??[];render();
    }),select('配色',[['paper','纸页'],['harbor','港湾'],['plum','梅子'],...(view.config.extensions?.themes??[]).map(t=>[t.id,t.label])],layout.theme,k=>edit(v=>{v.theme=k;})),
    select('预览宽度',[['desktop','桌面'],['narrow','窄屏']],s.preview,k=>{s.preview=k;render();}));
    controls.append(toolbar);
    const list=element('div');list.className='layout-list';
    for(const [i,id] of layout.order.entries()){
      const name=view.catalog.modules[id],card=layout.cards[id],row=element('fieldset');
      row.dataset.module=id;row.append(element('legend',name));
      const field=(prop,choices)=>select(({width:'占宽',height:'高度',display:'显示'})[prop],choices,
        prop==='display'?(card.hidden?'hide':card.fold?'fold':'show'):card[prop],k=>edit(v=>{
          if(prop==='display'){v.cards[id].hidden=k==='hide';v.cards[id].fold=k==='fold';}else v.cards[id][prop]=k;
        },id));
      const handle=element('span','拖动');handle.draggable=true;handle.className='grip';
      handle.ondragstart=e=>{dragged=id;e.dataTransfer.setData('text/plain',id);};handle.ondragend=()=>{dragged=null;};
      row.ondragover=e=>{if(dragged)e.preventDefault();};row.ondrop=e=>{e.preventDefault();move(dragged,id);dragged=null;};
      const up=action('上移',()=>move(id,layout.order[i-1])),down=action('下移',()=>move(id,layout.order[i+1]));
      up.disabled=i===0;down.disabled=i===layout.order.length-1;
      row.append(handle,up,down,field('width',[['half','半行'],['full','整行']]),field('height',[['short','标准'],['tall','加高']]),
        field('display',[['show','展开'],['fold','摘要'],['hide','从首页隐藏']]));list.append(row);
    }
    controls.append(list);
    const preview=element('div');preview.className='layout-preview';preview.dataset.size=s.preview;paint(preview,layout,true);controls.append(preview);
    const buttons=element('div');buttons.className='layout-actions';
    const undo=action('撤销上一步',()=>{s.value=s.undo.pop();render();});undo.disabled=!s.undo.length;
    const reset=action(s.scope==='team'?'恢复预设':'恢复团队默认',()=>edit(v=>Object.assign(v,structuredClone(s.scope==='team'?s.data.preset:s.data.team))));
    const error=element('p',s.error??'');error.setAttribute('role','status');
    const submit=action('保存布局',async()=>{
      if(busy)return;busy=true;submit.disabled=true;
      try{
        const data=await request('/api/layout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:s.scope,versions:s.data.versions,preset:s.preset,layout:s.value})});
        view.layout=data;update(view);dialog.close();say('已保存'+(s.scope==='team'?'团队默认':'个人')+'布局。');
      }catch(e){s.error=e.message;error.textContent=e.message;}finally{busy=false;submit.disabled=false;}
    });
    buttons.append(undo,reset,action('取消',()=>dialog.close()),submit);controls.append(error,buttons);
    if(focusId){const row=[...list.children].find(x=>x.dataset.module===focusId);row?.querySelector('button:not(:disabled), select')?.focus();}
  }
  const onClose=()=>{session=null;(options.opener??document.querySelector('#layout'))?.focus();};
  dialog.addEventListener('close',onClose);
  function open(){
    if(!view||dialog.open)return;
    const data=structuredClone(view.layout);session={preset:view.config.preset,data,value:structuredClone(data.personal),scope:'personal',preview:'desktop',undo:[],copies:{}};
    render();dialog.showModal();
  }
  return {update,open,destroy:()=>dialog.removeEventListener('close',onClose)};
}
