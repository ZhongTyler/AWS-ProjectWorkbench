function text(tag,value){const n=document.createElement(tag);n.textContent=value;return n;}
export function recordHref(project,id,rev){
  return '#'+new URLSearchParams({project,item:id,rev:String(rev)});
}
export function factState(row){
  if(typeof row.passed==='boolean')return row.passed?'通过':'未通过';
  if(row.choice)return row.choice;
  if(row.artifact&&row.kind==='installs')return '已生成';
  if(row.kind==='sources')return '修订 '+row.rev;
  return row.state;
}
export function recordViewer(host,getView,request){
  let serial=0,opener,returning=false;
  document.addEventListener('click',event=>{
    const anchor=event.target.closest?.('a[href]');
    if(!anchor||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const hash=anchor.getAttribute('href');
    if(hash.startsWith('#')&&new URLSearchParams(hash.slice(1)).has('item')&&!host.contains(anchor))opener=anchor;
    if(hash==='#workspace'&&host.contains(anchor))returning=true;
  });
  return async function show(){
    const seq=++serial,params=new URLSearchParams(location.hash.slice(1)),id=params.get('item'),rev=params.get('rev'),view=getView();
    if(!id||!view){
      host.hidden=true;
      if(returning){
        returning=false;
        const replacement=opener&&Array.from(document.links).find(a=>!host.contains(a)&&a.href===opener.href&&a.getClientRects().length);
        (replacement??document.querySelector('#nav [aria-current="true"]'))?.focus();
      }
      opener=null;
      return;
    }
    host.replaceChildren();host.hidden=false;
    try{
      if(params.get('project')!==view.config.projectId)throw Error('这个引用属于另一个工作台。');
      if(!/^[1-9]\d*$/.test(rev))throw Error('需要有效的历史修订号。');
      const row=await request('/api/record?'+new URLSearchParams({id,rev}));
      if(seq!==serial)return;
      const title=text('h2',row.title);host.append(title,text('p',(view.catalog.modules[row.kind]??row.kind)+' · 修订 '+row.rev+' · '+factState(row)),text('pre',row.note));
      if(row.nextAction)host.append(text('p','交接事项：'+row.nextAction),text('p',row.shareConclusion?'已向关联项目开放':'仅讨论内可见'));
      for(const r of [...(row.refs??[]),...(row.claimedInputs??[])]){
        const basis=await request('/api/record?'+new URLSearchParams({id:r.id,rev:r.rev}));if(seq!==serial)return;
        const link=text('a',basis.title+' · 修订 '+r.rev);link.href=recordHref(view.config.projectId,r.id,r.rev);host.append(link);
      }
      if(row.artifact){const file=text('a','下载 '+row.artifact.name);file.href='/api/delivery?'+new URLSearchParams({id:row.id,rev:row.rev});file.download=row.artifact.name;host.append(file);}
      const back=text('a','返回当前工作');back.href='#workspace';host.append(back);title.tabIndex=-1;title.focus();
    }catch(e){if(seq===serial)host.append(text('p',e.message),Object.assign(text('a','返回当前工作'),{href:'#workspace'}));}
  };
}
