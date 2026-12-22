import {recordHref} from './record-view.js';
function element(type,text){const n=document.createElement(type);if(text)n.textContent=text;return n;}
function button(text,fn){const n=element('button',text);n.type='button';n.onclick=fn;return n;}
function bytesOf(file){
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);});
}
export function materialEditor(host,{request,notify,clean,reopen}){
  let sequence=0;
  return function mount(view,row){
    const seq=++sequence;
    host.replaceChildren();host.hidden=view.config.preset!=='standard'||!row.rev;
    if(host.hidden)return;
    const link=(title,id,rev)=>{const n=element('a',title+' · 修订 '+rev);n.href=recordHref(view.config.projectId,id,rev);return n;};
    const post=(url,data)=>request(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    async function change(control,operation){
      if(!clean()){notify('请先保存当前编辑，再更新关联或原件。');return;}
      control.disabled=true;
      try{const result=await operation();if(seq===sequence)await reopen(result,row.id);}
      catch(e){notify(e.message);}finally{control.disabled=false;}
    }
    function list(title,rows){
      if(!rows.length)return;
      const group=element('div'),heading=element('strong',title),ul=element('ul');group.append(heading,ul);
      for(const item of rows){const li=element('li');li.append(link(item.title,item.id,item.rev));ul.append(li);}host.append(group);
    }
    const refs=row.refs??[];
    const upstream=element('div');host.append(upstream);
    if(refs.length)Promise.all(refs.map(r=>request('/api/record?'+new URLSearchParams(r)))).then(rows=>{
      if(seq!==sequence)return;const ul=element('ul');upstream.append(element('strong','依据'),ul);
      for(const r of rows){const li=element('li');li.append(link(r.title,r.id,r.rev));ul.append(li);}
    }).catch(e=>{if(seq===sequence)notify(e.message);});
    const downstream=view.records.flatMap(r=>{
      const basis=r.refs?.find(ref=>ref.id===row.id);
      return basis?[{...r,title:r.title+'（依据本项修订 '+basis.rev+'）'}]:[];
    });
    list('引用此项的工作',downstream);
    const choices=view.records.filter(r=>r.id!==row.id&&view.config.modules.includes(r.kind)&&!refs.some(ref=>ref.id===r.id&&ref.rev===r.rev));
    const requestKey=crypto.randomUUID();
    if(choices.length){
      const label=element('label','关联已有事项'),select=element('select');select.add(new Option('选择依据',''));
      for(const r of choices)select.add(new Option(view.catalog.modules[r.kind]+' · '+r.title+' · 修订 '+r.rev,r.id));
      label.append(select);const add=button('关联所选修订',()=>change(add,()=>{
        const basis=choices.find(r=>r.id===select.value);
        if(!basis)throw Error('请选择依据');
        return post('/api/save',{id:row.id,kind:row.kind,expected:row.rev,requestId:requestKey+':'+basis.id.slice(0,32)+':'+basis.rev,patch:{refs:[...refs,{id:basis.id,rev:basis.rev}]}});
      }));host.append(label,add);
    }
    if(row.kind==='knowledge'){
      const label=element('label','原始说明文件（最多 1 MiB）'),input=element('input');input.type='file';label.append(input);
      const attach=button('保存原件',()=>change(attach,async()=>{
        const file=input.files[0];if(!file)throw Error('请选择原件');if(file.size>1048576)throw Error('单份原件最大 1 MiB');
        const content=await bytesOf(file);
        return post('/api/document',{id:row.id,expected:row.rev,requestId:requestKey+':file:'+file.size+':'+file.lastModified,name:file.name,content});
      }));host.append(label,attach);
    }
  };
}
