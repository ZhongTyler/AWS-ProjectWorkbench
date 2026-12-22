import {createHash} from 'node:crypto';
import {Problem} from './store.mjs';
import {nativeTaskNext} from './native-task-next.mjs';

const pointer=/^(?:\/(?:[^~/]|~[01])*)+$/;
const validPointer=value=>typeof value==='string'&&value.length<=500&&pointer.test(value);
function field(root,path,{allowNull=false}={}){
 let value=root;
 for(const part of path.slice(1).split('/').map(part=>part.replaceAll('~1','/').replaceAll('~0','~'))){
  if(!value||typeof value!=='object'||!Object.hasOwn(value,part))throw new Problem(409,'原任务字段缺失：'+path);
  value=value[part];
 }
 if(value===null&&allowNull)return 'null';
 if(!['string','number','boolean'].includes(typeof value)||typeof value==='number'&&!Number.isFinite(value)||String(value).length>16000)throw new Problem(409,'原任务字段不是受支持的单值：'+path);
 return String(value);
}

// One explicitly identified existing workflow object. No inference from chat liveness,
// free text, counters or nested collections; the source remains the only state owner.
export function objectTask(document,content,owner){
 const map=document.taskObject,allowed=['id','title','statePointer','states','phasePointer','noteFields','nextAction'];
 if(document.taskTable||!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).some(key=>!allowed.includes(key))||!String(document.path).toLowerCase().endsWith('.json')||typeof map.id!=='string'||!/^[a-z0-9][a-z0-9_.:-]{0,99}$/i.test(map.id)||typeof map.title!=='string'||!map.title.trim()||map.title.length>180||!validPointer(map.statePointer)||map.phasePointer!==undefined&&!validPointer(map.phasePointer)||!map.states||typeof map.states!=='object'||Array.isArray(map.states)||!Object.keys(map.states).length||Object.keys(map.states).length>50||Object.values(map.states).some(state=>!['待处理','进行中','待确认','已完成'].includes(state))||!Array.isArray(map.noteFields)||!map.noteFields.length||map.noteFields.length>12||map.noteFields.some(item=>!item||Object.keys(item).some(key=>!['label','pointer','allowNull'].includes(key))||item.allowNull!==undefined&&typeof item.allowNull!=='boolean'||typeof item.label!=='string'||!item.label.trim()||item.label.length>100||!validPointer(item.pointer)))throw new Problem(409,'原任务JSON对象映射格式不兼容');
 let data;try{data=JSON.parse(content.toString('utf8').replace(/^\uFEFF/,''));}catch{throw new Problem(409,'原任务JSON正在变化或格式无效，请重新读取');}
 if(!data||typeof data!=='object'||Array.isArray(data))throw new Problem(409,'原任务JSON必须是明确对象');
 const sourceStatus=field(data,map.statePointer);if(!Object.hasOwn(map.states,sourceStatus))throw new Problem(409,'原任务状态未登记映射：'+sourceStatus);
 const phase=map.phasePointer?field(data,map.phasePointer):sourceStatus;
 const nextAction=nativeTaskNext(map.nextAction,path=>{if(!validPointer(path))throw new Problem(409,'原任务下一行动需要有效JSON Pointer');return field(data,path);},'json');
 return [{id:'task:'+encodeURIComponent(document.id)+':'+map.id,originalId:map.id,title:map.title,kind:'native-task',rev:createHash('sha256').update(content).digest('hex'),state:map.states[sourceStatus],phase,sourceStatus,owner,nativeTask:true,nativeObject:true,note:map.noteFields.map(item=>item.label+'：'+field(data,item.pointer,{allowNull:item.allowNull===true})).join('\n\n'),trigger:'',sourceDocument:document.id,sourcePath:document.path,sourceLabel:'原任务状态',refs:[],readOnly:true,native:true,format:'text',...(nextAction?{nextAction}:{})}];
}
