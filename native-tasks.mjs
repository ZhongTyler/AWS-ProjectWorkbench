import {createHash} from 'node:crypto';
import {Marked} from './marked-v17.mjs';
import {Problem} from './store.mjs';
import {objectTask} from './native-task-object.mjs';
import {nativeTaskNext} from './native-task-next.mjs';

const states=new Set(['待处理','进行中','待确认','已完成']);
export function documentTasks(document,content,owner='原项目owner'){
  if(document.taskObject)return objectTask(document,content,owner);
  const table=document.taskTable;
  if(!table)return [];
  if(table.titleColumn!==undefined&&(typeof table.titleColumn!=='string'||!table.titleColumn.trim()||table.titleColumn.length>180))throw new Problem(409,'任务标题列映射格式不兼容');
  if(!table||typeof table!=='object'||typeof table.heading!=='string'||!table.heading||table.heading.length>180||typeof table.idColumn!=='string'||typeof table.stateColumn!=='string'||typeof table.noteColumn!=='string'||table.triggerColumn!==undefined&&typeof table.triggerColumn!=='string'||!table.states||typeof table.states!=='object'||Array.isArray(table.states)||Object.keys(table.states).length>50||Object.values(table.states).some(value=>!states.has(value))||table.idStateSeparator!==undefined&&(typeof table.idStateSeparator!=='string'||!table.idStateSeparator||table.idStateSeparator.length>8)||table.titles!==undefined&&(!table.titles||Array.isArray(table.titles)||typeof table.titles!=='object'||Object.values(table.titles).some(value=>typeof value!=='string'||!value||value.length>180)))throw new Problem(409,'任务表映射格式不兼容');
  const note=content.toString('utf8').replace(/^\uFEFF/,''),tokens=new Marked().lexer(note);
  const matches=tokens.map((token,index)=>({token,index})).filter(({token})=>token.type==='heading'&&token.text===table.heading);
  if(matches.length!==1)throw new Problem(409,'原任务表标题缺失或重复：'+table.heading);
  const {token:heading,index}=matches[0];let end=tokens.findIndex((token,at)=>at>index&&token.type==='heading'&&token.depth<=heading.depth);if(end<0)end=tokens.length;
  const required=[table.idColumn,table.stateColumn,table.noteColumn,...(table.triggerColumn?[table.triggerColumn]:[]),...(table.titleColumn?[table.titleColumn]:[]),...['targetColumn','actorColumn','actionColumn','reasonColumn'].flatMap(key=>table.nextAction?.[key]?[table.nextAction[key]]:[])];
  const tables=tokens.slice(index+1,end).filter(token=>token.type==='table'&&required.every(label=>token.header.filter(cell=>cell.text===label).length===1));
  if(tables.length!==1)throw new Problem(409,'原任务表列缺失或匹配不唯一');
  const selected=tables[0],columns=selected.header.map(cell=>cell.text),seen=new Set(),rev=createHash('sha256').update(content).digest('hex');
  return selected.rows.map(row=>{
    const cell=label=>row[columns.indexOf(label)]?.text.trim()??'';
    let id=cell(table.idColumn),phase=cell(table.stateColumn);
    if(table.idColumn===table.stateColumn){const parts=id.split(table.idStateSeparator??' · ');if(parts.length!==2)throw new Problem(409,'原任务编号与状态无法明确分开');[id,phase]=parts.map(value=>value.trim());}
    if(!/^[a-z0-9][a-z0-9_.:-]{0,99}$/i.test(id)||seen.has(id))throw new Problem(409,'原任务编号缺失、重复或不兼容');
    seen.add(id);
    if(!Object.hasOwn(table.states,phase))throw new Problem(409,'原任务状态未登记映射：'+phase);
    const trigger=table.triggerColumn?cell(table.triggerColumn):'';
    const title=Object.hasOwn(table.titles??{},id)?table.titles[id]:table.titleColumn?cell(table.titleColumn):id;
    const nextAction=nativeTaskNext(table.nextAction,cell,'table');
    if(!title||title.length>180)throw new Problem(409,'原任务标题缺失或过长：'+id);
    return {id:'task:'+encodeURIComponent(document.id)+':'+id,title,originalId:id,kind:'native-task',rev,state:table.states[phase],phase,sourceStatus:phase,owner,nativeTask:true,note:cell(table.noteColumn),trigger,sourceDocument:document.id,sourceHeading:table.heading,sourcePath:document.path,refs:[],readOnly:true,native:true,format:'text',...(nextAction?{nextAction}:{})};
  });
}
