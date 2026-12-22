const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
const headings=[['Current Continuation','续接点'],['Idea Ledger','候选原文'],['Decision Record','讨论决定'],['Open Questions','未决问题'],['Handoff','交接']];
export function nativeDiscussionView(toggle,pane,request){
  const status=el('p','索引只列出部分讨论。请由讨论负责人修复来源后重建索引。');
  status.setAttribute('role','status');status.hidden=true;
  const list=el('div'),body=el('section');pane.append(status,list,body);
  let selected=null,ticket=0,listKey=null,bodyKey=null;
  function clear(message){
    ticket++;listKey=null;bodyKey=null;status.hidden=true;list.replaceChildren();body.replaceChildren();
    if(message)body.append(el('p',message));
  }
  async function update(){
    if(pane.hidden)return;
    const n=++ticket;
    try{
      const {sessions,indexHealth}=await request('/api/discussions');if(ticket!==n)return;
      status.hidden=indexHealth!=='degraded';
      const key=JSON.stringify(sessions);
      if(key!==listKey){
        list.replaceChildren();listKey=key;
        for(const row of sessions){
          const b=el('button',row.title);b.type='button';b.onclick=()=>{selected=row.id;bodyKey=null;body.replaceChildren();update();};list.append(b);
        }
      }
      if(!selected||!sessions.some(row=>row.id===selected)){
        const removed=Boolean(selected);
        selected=null;bodyKey=null;body.replaceChildren();
        if(removed||!sessions.length)body.append(el('p',removed?'该讨论当前不可用。':'当前没有可查看的讨论。'));
        return;
      }
      const {record}=await request('/api/discussions?'+new URLSearchParams({session:selected}));if(ticket!==n)return;
      const stamp=JSON.stringify([record.id,record.title,record.status,record.visibility,record.revision,record.hash]);
      if(stamp===bodyKey)return;bodyKey=stamp;body.replaceChildren();
      body.append(el('h3',record.title),el('small',(record.status==='closed'?'已归档':record.status)+' · 状态修订 '+record.revision+' · 原文只读'));
      for(const [id,label] of headings){
        if(!record.sections[id])continue;
        const fold=el('details');fold.open=id==='Current Continuation';fold.append(el('summary',label),el('pre',record.sections[id]));body.append(fold);
      }
      const original=el('details');original.append(el('summary','完整原文'),el('pre',record.content));body.append(original);
    }catch(e){if(ticket===n)clear(e.message);}
  }
  toggle.onclick=()=>{pane.hidden=!pane.hidden;toggle.setAttribute('aria-expanded',String(!pane.hidden));if(pane.hidden)clear();else update();};
  return {update,offline:()=>clear('来源暂时不可读。')};
}
