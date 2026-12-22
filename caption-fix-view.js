const el=(name,text='')=>Object.assign(document.createElement(name),{textContent:text});
function labeled(name,control){const label=el('label',name);label.append(control);return label;}
export function captionFixDesk(host,request,notify,refresh,options={}){
  let current,stamp,sequence=0;
  const canWrite=options.canWrite!==false,fileHref=options.fileHref??(row=>'/api/delivery?'+new URLSearchParams({id:row.id,rev:row.rev}));
  const post=(path,data)=>request(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const show=function(view,tab){
    if(view.config.preset!=='software-fix'||!['timeline','cases','versions','checks','tasks'].includes(tab)){host.hidden=true;current=null;return;}
    host.hidden=false;
    const key=view.config.projectId+':'+tab;
    if(current!==key){
      current=key;stamp=null;const heading=el('h3','字幕时间轴校正器'),name=el('select'),offset=el('input'),version=el('select'),table=el('table'),msg=el('p'),run=el('button','运行并保存验证'),results=el('div');
      offset.type='number';offset.value='-500';offset.min='-60000';offset.max='60000';version.add(new Option('修订版 v2','v2'));version.add(new Option('旧工具 v1','v1'));
      name.setAttribute('aria-label','字幕文件');offset.setAttribute('aria-label','整体偏移（毫秒）');version.setAttribute('aria-label','保存哪个工具的输出');
      msg.setAttribute('aria-live','polite');table.className='srt-intervals';const inputs=el('div');inputs.className='srt-inputs';
      inputs.append(labeled('字幕文件',name),labeled('整体偏移（毫秒）',offset),labeled('保存哪个工具的输出',version));
      const quick=el('button','下载校正结果');quick.disabled=true;quick.title='运行修订版 v2，保存通过结果后下载';
      const tableWrap=el('div');tableWrap.className='srt-table-scroll';tableWrap.tabIndex=0;tableWrap.setAttribute('role','region');tableWrap.setAttribute('aria-label','字幕时间区间对照');tableWrap.append(table);
      const actions=el('div');actions.className='workflow-actions';if(canWrite)actions.append(run,quick);
      host.replaceChildren(heading,inputs,tableWrap,actions,msg,results);results.dataset.results='srt';
      let digest=null;
      async function preview(){
        const seq=++sequence;digest=null;run.disabled=true;quick.disabled=true;table.replaceChildren();
        if(!name.value||offset.value===''){msg.textContent='';return;}
        msg.textContent='正在读取字幕…';
        try{
          const p=await request('/api/srt-preview?'+new URLSearchParams({name:name.value,offset:offset.value}));
          if(seq!==sequence||current!==key)return;
          const header=table.insertRow();for(const h of ['字幕','输入（毫秒）','旧工具','修订版','预期'])header.append(el('th',h));
          for(const [i,row] of p.after.entries()){
            const tr=table.insertRow();for(const value of [row.body,row.input,p.before[i].actual,row.actual,row.expected])tr.insertCell().textContent=typeof value==='string'?value:value.join(' – ');
          }
          digest=p.digest;run.disabled=false;quick.disabled=false;msg.textContent='';
        }catch(e){if(seq===sequence)msg.textContent=e.message;}
      }
      name.onchange=preview;offset.oninput=preview;
      request('/api/srt-inputs').then(list=>{
        if(key!==current)return;
        if(list.length!==1)name.add(new Option(list.length?'选择待核对的字幕':'项目根目录还没有 SRT 文件',''));
        for(const item of list)name.add(new Option(item.replace(/^demo:/,''),item));
        preview();
      }).catch(e=>{msg.textContent=e.message;});run.disabled=true;
      quick.onclick=async()=>{
        if(!digest)return;
        try{const r=await post('/api/srt-run',{name:name.value,version:'v2',offset:Number(offset.value),digest});const link=el('a');link.href=fileHref(r.check);link.click();await refresh();}
        catch(e){msg.textContent=e.message;}
      };
      run.onclick=async()=>{
        if(!digest)return;run.disabled=true;
        try{const r=await post('/api/srt-run',{name:name.value,version:version.value,offset:Number(offset.value),digest});
          await refresh();msg.textContent=r.passed?'已保存通过的验证和输出':'已保存未通过的验证和旧版输出';
        }catch(e){msg.textContent=e.message;if(e.status===409){digest=null;await preview();notify(e.message);}}finally{run.disabled=!digest;}
      };
    }
    const records=view.records.filter(r=>r.id.startsWith('srt-check:')||r.id.startsWith('srt-issue:'));
    const signature=JSON.stringify(records.map(r=>[r.id,r.rev]));if(signature===stamp)return;stamp=signature;
    const results=host.querySelector('[data-results=srt]');results.replaceChildren();
    for(const record of records.filter(r=>r.kind==='checks').reverse()){
      const section=el('article'),download=el('a',record.passed?'下载此份验证的输出':'下载旧版输出');
      download.href=fileHref(record);section.className='workflow-result';
      const details=el('details');details.append(el('summary','逐条运行结果'),el('pre',record.note));section.append(el('h4',record.title),el('p',record.passed?'验证通过':'验证未通过'),details,download);
      const issue=records.find(row=>row.kind==='tasks'&&row.refs[0]?.id===record.refs[0]?.id);
      if(issue&&record.passed){
        const label=({'待处理':'领取修复问题','进行中':'交回此输出','待确认':'确认问题已修复'})[issue.state];
        section.append(el('p','问题 · '+issue.state));
        if(label&&canWrite){const apply=el('button',label);apply.onclick=async()=>{apply.disabled=true;try{await post('/api/srt-accept',{id:issue.id,rev:issue.rev,checkId:record.id});await refresh();}catch(e){notify(e.message);}finally{apply.disabled=false;}};section.append(apply);}
      }results.append(section);
    }
  };
  show.destroy=()=>{current=null;sequence++;};return show;
}
