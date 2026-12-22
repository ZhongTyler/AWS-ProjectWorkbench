import {readFileSync,realpathSync,existsSync} from 'node:fs';
import {join,resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {Problem} from './store.mjs';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=bytes=>JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
export function discussionContinuation(text,{expected=false}={}){
  let active=false,count=0,fence=null;const lines=[];
  for(const line of text.split(/\r?\n/)){
    const marker=line.match(/^\s{0,3}(`{3,}|~{3,})/);if(marker){if(!fence)fence=marker[1];else if(marker[1][0]===fence[0]&&marker[1].length>=fence.length)fence=null;continue;}if(fence)continue;
    const heading=line.match(/^#{1,2}\s+(.+?)\s*$/);if(heading){active=heading[1]==='Current Continuation';if(active)count++;continue;}if(active)lines.push(line);
  }
  if(!count)return {status:expected?'invalid':'not_recorded',reason:'原正文未提供 Current Continuation，未从标题或其他内容猜测续接。'};
  if(count!==1)return {status:'invalid',reason:'原正文的 Current Continuation 标题重复，需要原主责核对。'};
  const result={status:'current'};
  for(const [name,key]of [['Current focus','currentFocus'],['Next action','nextStep'],['Pause boundary','pauseBoundary'],['Decision refs','decisionRefs']]){
    const matches=lines.filter(line=>line.startsWith('- '+name+':')).map(line=>line.slice(name.length+3).trim());
    if(matches.length!==1||!matches[0]||matches[0]==='-'||matches[0].length>16000)return {status:'invalid',reason:'原续接字段缺失、重复或超出读取范围：'+name};result[key]=matches[0];
  }
  return result;
}
function contained(base,name){
  if(typeof name!=='string'||!name||isAbsolute(name))throw new Problem(409,'来源相对位置无效');
  const file=realpathSync(resolve(base,name)),rel=relative(realpathSync(base),file);
  if(!rel||isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw new Problem(409,'来源位置超出指定目录');
  return file;
}
export function discussionBinding(project,root,ids=[],owner=false){
  if(!root)throw new Problem(400,'请指定 Brainstorm 会话索引目录');
  const canonical=realpathSync(root);
  if(owner){
    const dirs=['docs/brainstorm','workspace/sessions'].map(s=>resolve(realpathSync(project),s));
    if(!dirs.includes(canonical))throw new Problem(403,'项目内读取仅适用于本项目持有的讨论目录');
  }
  if(!owner&&!ids.length)throw new Problem(400,'请用 --session-id 指定关联的讨论');
  if(ids.some(id=>typeof id!=='string'||!/^bs-\d{8}-\d{6}-[0-9a-f]{6}$/.test(id)))throw new Problem(400,'讨论标识无效');
  return {root:canonical,ids:new Set(ids),owner};
}
function permitted(state,binding){
  return ['private','shareable','example'].includes(state.visibility)&&(binding.owner||state.visibility!=='private');
}
function sections(text){
  const names=new Set(['Current Continuation','Idea Ledger','Decision Record','Open Questions','Handoff']);
  const found={};let active, fence;
  for(const line of text.split(/\r?\n/)){
    const marker=line.match(/^\s{0,3}(`{3,}|~{3,})/);
    if(marker){if(!fence)fence=marker[1];else if(marker[1][0]===fence[0]&&marker[1].length>=fence.length)fence=null;}
    const heading=!fence&&line.match(/^#{1,2}\s+(.+?)\s*$/);
    if(heading){active=names.has(heading[1])?heading[1]:null;if(active)found[active]??=[];}
    else if(active)found[active].push(line);
  }
  return Object.fromEntries(Object.entries(found).map(([k,v])=>[k,v.join('\n').trim()]));
}
export function readDiscussions(binding,id=null,{continuations=false}={}){
  const unavailable=()=>new Problem(404,'该讨论不可用或未共享');
  if(id&&!binding.owner&&!binding.ids.has(id))throw unavailable();
  try{
    if(realpathSync(binding.root)!==binding.root)throw new Problem(409,'讨论目录位置已变动，请重新选择来源');
    const index=json(readFileSync(contained(binding.root,'index.json')));
    const sessions=[],seen=new Set(),warnings=[];let record,readBytes=0;
    for(const item of index.sessions){
      if(binding.ids.size&&!binding.ids.has(item.session_id)||id&&id!==item.session_id)continue;
      if(seen.has(item.session_id))throw new Problem(409,'讨论标识重复，需要来源负责人核对索引');seen.add(item.session_id);
      const dir=contained(binding.root,item.relative_path),stateFile=contained(dir,'session-state.json'),before=readFileSync(stateFile),state=json(before);
      if(state.session_id!==item.session_id)throw new Problem(409,'讨论与索引的身份不符');
      if(!permitted(state,binding))continue;
      const row={id:state.session_id,title:state.title,status:state.status,revision:state.state_sequence,visibility:state.visibility};
      if(id||continuations&&state.status!=='closed'){
        try{
          const file=contained(dir,state.record_path),bytes=readFileSync(file);readBytes+=bytes.length;
          if(bytes.length>2*1024*1024||readBytes>8*1024*1024)throw new Problem(413,'原讨论正文超过本次续接读取范围，请从原工作流核对');
          if(!before.equals(readFileSync(stateFile))||!bytes.equals(readFileSync(file)))throw new Problem(409,'讨论正在更新，请重新读取');
          const content=bytes.toString('utf8').replace(/^\uFEFF/,''),continuation=discussionContinuation(content,{expected:state.schema_version===2});
          if(continuations){row.continuation={...continuation,recordHash:digest(bytes)};if(continuation.status==='invalid')warnings.push({id:row.id,detail:continuation.reason});}
          if(id)record={...row,hash:digest(bytes),relativePath:relative(binding.root,file).replaceAll('\\','/'),content,sections:sections(content)};
        }catch(error){if(id)throw error;row.continuation={status:'unavailable',reason:error instanceof Problem?error.message:'原讨论正文当前不可读，请由原主责核对'};warnings.push({id:row.id,detail:row.continuation.reason});}
      }
      sessions.push(row);
    }
    if(id&&!record)throw unavailable();
    const fullIndex=binding.owner&&!binding.ids.size&&!id;
    const health=fullIndex&&['healthy','degraded'].includes(index.health_status)?{indexHealth:index.health_status}:{};
    return {mode:'read-only',sessions,...health,...(continuations?{warnings}:{}),...(id?{record}:{})};
  }catch(error){if(error instanceof Problem)throw error;throw new Problem(503,'讨论来源当前不可读，请检查索引及原目录');}
}
export function ownerDirectory(project,source){
  const same=realpathSync(project)===realpathSync(source);
  return same&&existsSync(join(source,'docs/brainstorm/index.json'));
}
