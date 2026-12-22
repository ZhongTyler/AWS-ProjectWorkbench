const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
export function captionDesk(host,request,refresh,notify,options={}){
  let stamp,serial=0;
  const canWrite=kind=>options.writableKinds?options.writableKinds.includes(kind):true;
  const show=async function(view,module){
    if(!['goals','versions','cases','checks','deps'].includes(module)||!view.records.some(r=>r.id==='caption-goal')){
      stamp=null;serial++;host.hidden=true;return;
    }
    const next=JSON.stringify([module,view.records.map(r=>[r.id,r.rev])]);if(next===stamp)return;stamp=next;const seq=++serial;
    try{
      const s=await request('/api/caption');if(seq!==serial)return;
      host.replaceChildren();host.hidden=false;
      host.append(el('h3','字幕工具 · 交付前回归'),el('p','开发交付 · '+(s.source.artifact?s.source.artifact.name+' · 修订 '+s.source.rev:'待交回')),
        el('p','验证负责人 · '+(s.qa.owner||'待指派')+' · '+s.qa.state));
      const table=el('table'),head=table.createTHead().insertRow();for(const name of ['输入（毫秒）','偏移','预期区间'])head.append(el('th',name));
      for(const c of s.cases.intervalCases){const row=table.insertRow();for(const text of [c.input.join('–'),String(c.offset),c.expected.join('–')])row.insertCell().textContent=text;}
      const wrap=el('div');wrap.className='srt-table-scroll';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','交付回归用例');wrap.append(table);host.append(wrap);
      if(s.check){const details=el('details');details.append(el('summary','查看实际回归结果'),el('pre',s.check.note));host.append(el('h4',s.check.title),details);}
      host.append(el('p',s.ready?'当前版本回归通过':'当前版本待通过'),el('p','里程碑 · '+s.goal.state));
      function button(label,action){const b=el('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await action();await refresh();}catch(e){notify(e.message);}finally{b.disabled=false;}};host.append(b);return b;}
      if(view.config.modules.includes('checks')&&canWrite('checks')){
        const check=button('运行两项字幕回归',()=>request('/api/caption-check',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(['source','qa','cases'].map(key=>[key,{id:s[key].id,rev:s[key].rev}])))}));
        check.disabled=s.qa.state!=='进行中'||!s.qa.claimedInputs?.some(r=>r.id===s.source.id&&r.rev===s.source.rev);
      }
      const to=({'待处理':'进行中','进行中':'待确认','待确认':'已完成'})[s.goal.state];
      if(to&&view.config.modules.includes('goals')&&canWrite('goals')){
        const b=button(({'进行中':'开始交付回归','待确认':'提交里程碑复核','已完成':'确认里程碑'})[to],()=>request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'goals',id:s.goal.id,expected:s.goal.rev,requestId:crypto.randomUUID(),patch:{state:to}})}));
        b.disabled=to!=='进行中'&&!s.ready;
      }
    }catch(e){if(seq===serial)notify(e.message);}
  };show.destroy=()=>{serial++;stamp=null;};return show;
}
