import {createHash} from 'node:crypto';
import {posix} from 'node:path';
import {Problem} from './store.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
export function sequenceTasks(document,content,owner,stateDocument,stateBytes){
 const config=document.taskSequence;
 if(document.taskTable||document.taskObject||!config||typeof config!=='object'||Array.isArray(config)||Object.keys(config).length!==1||typeof config.stateDocument!=='string'||!config.stateDocument||!stateDocument||stateDocument.id!==config.stateDocument||!stateDocument.path.toLowerCase().endsWith('.json')||!document.path.toLowerCase().endsWith('.md'))throw new Problem(409,'原顺序队列需要唯一明确的原输入和状态文档');
 const rows=[...content.toString('utf8').replace(/^\uFEFF/,'').matchAll(/^(\d+)\. (\S.*?)\s*$/gm)],titles=rows.map(row=>row[2]),titleKey=value=>value.normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\p{Cf}\p{S}\s]/gu,'');
 if(!titles.length||titles.length>1000||new Set(titles.map(titleKey)).size!==titles.length||titles.some(title=>title.length>500)||rows.some((row,index)=>Number(row[1])!==index+1))throw new Problem(409,'原顺序输入需要从1连续编号且标题唯一，最多1000项');
 let state;try{state=JSON.parse(stateBytes.toString('utf8').replace(/^\uFEFF/,''));}catch{throw new Problem(409,'原顺序状态正在变化或格式无效，请重读');}
 if(state?.schema!==1||state.identity!==hash(JSON.stringify(titles))||!Array.isArray(state.admitted)||state.admitted.length>titles.length||!Array.isArray(state.cooldown)||new Set(state.cooldown).size!==state.cooldown.length||state.cooldown.some(ordinal=>!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>state.admitted.length)||state.admitted.some((item,index)=>!item||item.ordinal!==index+1||!Object.hasOwn(item,'closure')||item.closure!==null&&(typeof item.closure!=='object'||Array.isArray(item.closure)||!['knowledge_commit','workspace_commit'].every(key=>/^[a-f0-9]{40}$/.test(item.closure[key]))||typeof item.closure.release_id!=='string'||!item.closure.release_id)))throw new Problem(409,'原顺序状态身份、条目或闭合回执不兼容');
 const queueHash=hash(content),stateHash=hash(stateBytes),rev=hash(JSON.stringify([queueHash,stateHash])),queueId=hash(posix.basename(document.path.replaceAll('\\','/')).toLowerCase()).slice(0,12),open=state.admitted.filter(item=>!item.closure).map(item=>item.ordinal),cooling=state.cooldown.filter(ordinal=>open.includes(ordinal)).length>1;
 return titles.map((title,index)=>{
  const ordinal=index+1,item=state.admitted[index],closed=Boolean(item?.closure),phase=closed?'原顺序已闭合':item?'已接入未闭合':'尚未接入',runId='sequence-'+queueId+'-'+String(ordinal).padStart(3,'0');
  const note=(closed?'原顺序记录已登记闭合回执。':item?'该条目已被原顺序接入，尚未登记闭合回执。':'该条目保留原排队位置，尚未接入。')+'\n\n原运行身份：'+runId+(closed?'\n\n原知识库提交：'+item.closure.knowledge_commit+'\n原父仓提交：'+item.closure.workspace_commit+(item.closure.outcome?'\n原回执结果：'+String(item.closure.outcome):''):'');
  return {id:'task:'+encodeURIComponent(document.id)+':'+ordinal,originalId:String(ordinal),title,kind:'native-task',rev,state:closed?'已完成':item?'进行中':'待处理',phase,sourceStatus:phase,owner,nativeTask:true,nativeSequence:true,nativeBacklog:!item,taskUnit:'原顺序条目',note,trigger:!item&&cooling?'原顺序处于冷却窗口，尚不允许接入新项':'',sourceDocument:document.id,sourceDocumentRev:queueHash,sourceStateDocument:stateDocument.id,sourceStateRev:stateHash,sourcePath:document.path,sourceLabel:'原顺序输入',sourceRunId:runId,revisionScope:'原输入与顺序状态组合摘要',refs:[],readOnly:true,native:true,format:'text'};
 });
}
