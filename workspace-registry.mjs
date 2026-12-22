import {createHash,randomUUID} from 'node:crypto';
import {realpathSync} from 'node:fs';
import {resolve,relative} from 'node:path';
import {loadConfig} from './instance.mjs';
import {connect,Problem} from './store.mjs';
import {nativeAdapters,planNativeSource} from './native-source.mjs';
import {ownerGoalBinding} from './owner-goal.mjs';
import {atlasReviewGrant} from './native-atlas-contract.mjs';
import {progressReferenceBindings} from './native-progress-reference.mjs';
import {verifyNativeIdentity} from './source-location.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const registrySchema=4;
function checkedConnections(sources,hostId,connections=[]){
  const allowed=new Set([hostId,...sources.filter(source=>!source.adapter).map(source=>source.id)]);
  if(!Array.isArray(connections)||connections.length>500||connections.some(link=>!link||typeof link.from!=='string'||typeof link.to!=='string'||link.from===link.to||!allowed.has(link.from)||!allowed.has(link.to))||new Set(connections.map(link=>JSON.stringify([link.from,link.to]))).size!==connections.length)throw new Problem(409,'工作流关联需明确登记两个不同实例的身份，且两端来源仍在清单中');
  return connections.map(({from,to})=>({from,to}));
}
export function readWorkspaceRegistry(db,hostId) {
  const row=db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_configuration'").get()&&db.prepare("SELECT rev,data FROM workspace_configuration WHERE slot='sources'").get();
  const value=row?{...JSON.parse(row.data),revision:row.rev}:{schema:1,hostProjectId:hostId,revision:0,sources:[]};
  if(![1,2,3,registrySchema].includes(value.schema)||value.schema>=2&&!Array.isArray(value.connections)||value.hostProjectId!==hostId||!Number.isSafeInteger(value.revision)||value.revision<0||!Array.isArray(value.sources)||value.sources.length>100||value.sources.some(source=>typeof source?.id!=='string'||!source.id||typeof source.path!=='string'||!source.path||typeof source.title!=='string'||typeof source.writable!=='boolean'||typeof source.owner!=='string')||new Set(value.sources.map(source=>source.id)).size!==value.sources.length||value.sources.some(source=>source.id===hostId))throw new Problem(409,'来源登记格式或宿主身份不兼容，请保全原配置后核对');
  if(value.sources.some(source=>source.adapter&&(!nativeAdapters.includes(source.adapter)||source.writable||!Array.isArray(source.documents))))throw new Problem(409,'原生来源适配或写入范围不兼容');
  for(const source of value.sources.filter(source=>source.adapter)){
    if(source.documents.some(item=>typeof item?.id!=='string'||typeof item.path!=='string'||typeof item.title!=='string')||source.adapter==='html-demo'&&typeof source.projectName!=='string'||source.adapter==='brainstorm'&&(typeof source.own!=='boolean'||typeof source.discussionRoot!=='string'||!Array.isArray(source.sessions)))throw new Problem(409,'原生来源合同字段不完整');
  }
  for(const source of value.sources){verifyNativeIdentity(db,hostId,source,value.schema);ownerGoalBinding(source.codexGoal);atlasReviewGrant(source);progressReferenceBindings(source);}
  return {...value,connections:checkedConnections(value.sources,hostId,value.connections)};
}
export function registeredWorkspaceSources(root) {
  const config=loadConfig(root),db=connect(root,false,true);
  try{return readWorkspaceRegistry(db,config.projectId);}finally{db.close();}
}
function proposedSources(root,input,current,db) {
  if(!input||!Array.isArray(input.sources)||input.sources.length>100)throw new Problem(400,'需要最多100项的来源清单');
  const seen=new Set([loadConfig(root).projectId]);
  return input.sources.map(source=>{
    if(!source||typeof source.path!=='string'||typeof source.write!=='boolean'||(source.owner!==undefined&&typeof source.owner!=='string'))throw new Problem(400,'来源需要本机路径及明确的读写范围');
    const path=realpathSync(resolve(root,source.path));
    const config=source.adapter?planNativeSource(path,source):loadConfig(path);
    const previous=current.sources.find(item=>item.adapter&&resolve(realpathSync(root),item.path)===path);
    const nativeIdentity=source.nativeIdentity??previous?.nativeIdentity;
    const id=nativeIdentity?.id??config.id??config.projectId;
    if(nativeIdentity!==undefined)verifyNativeIdentity(db,current.hostProjectId,{...config,id,path:relative(realpathSync(root),path)||'.',writable:source.write,nativeIdentity},4);
    if(seen.has(id))throw new Problem(409,'来源身份重复或与宿主相同');
    seen.add(id);
    const codexGoal=ownerGoalBinding(source.codexGoal);
    return {...(source.adapter?config:{}),id,path:relative(realpathSync(root),path)||'.',title:config.title,writable:source.write,owner:(source.owner??'').slice(0,180),...(nativeIdentity?{nativeIdentity}:{}),...(codexGoal?{codexGoal}:{})};
  });
}
export function planWorkspaceSources(root,input) {
  const current=registeredWorkspaceSources(root);
  if(!input||!Array.isArray(input.sources))throw new Problem(400,'需要来源清单');
  const db=connect(root,false,true);let sources;try{sources=proposedSources(root,input,current,db);}finally{db.close();}
  const ids=new Set([current.hostProjectId,...sources.map(source=>source.id)]);
  const connections=checkedConnections(sources,current.hostProjectId,input.connections??current.connections.filter(link=>ids.has(link.from)&&ids.has(link.to)));
  const proposal={sources:input.sources,connections,requestId:input.requestId??randomUUID()};
  if(typeof proposal.requestId!=='string'||!proposal.requestId.trim()||proposal.requestId.length>150)throw new Problem(400,'请求标识无效');
  return {schema:1,hostProjectId:current.hostProjectId,expected:current.revision,input:proposal,sources,connections,
    removed:current.sources.filter(source=>!sources.some(item=>item.id===source.id)).map(source=>({id:source.id,title:source.title})),
    removedConnections:current.connections.filter(link=>!connections.some(next=>link.from===next.from&&link.to===next.to)),
    preview:hash([current,proposal,sources]),coverage:'登记来源与明确的工作流关联、主责和读写范围；不复制或迁移来源任务'};
}
export function applyWorkspaceSources(root,plan) {
  if(plan?.schema!==1||!plan.input||typeof plan.preview!=='string')throw new Problem(400,'请先生成完整来源预览');
  const db=connect(root),config=loadConfig(root),digest=hash(['workspace-sources',plan.input,plan.preview]);
  db.exec('BEGIN IMMEDIATE');
  try {
    const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(plan.input.requestId);
    if(prior){if(prior.digest!==digest)throw new Problem(409,'此请求标识已用于其他改动');db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true};}
    const current=readWorkspaceRegistry(db,config.projectId),sources=proposedSources(root,plan.input,current,db),connections=checkedConnections(sources,config.projectId,plan.input.connections);
    if(plan.hostProjectId!==config.projectId||plan.expected!==current.revision||plan.preview!==hash([current,plan.input,sources]))throw new Problem(409,'来源登记预览已变化，请重新核对');
    const schema=current.schema===4||sources.some(source=>source.nativeIdentity)?4:current.schema>=3||sources.some(source=>source.progressReferences?.length||source.documents?.some(document=>document.taskObject?.noteFields?.some(field=>field.allowNull!==undefined)))?3:current.schema>=2||connections.length?2:1;
    const result={schema,hostProjectId:config.projectId,revision:current.revision+1,sources,connections};
    db.exec('CREATE TABLE IF NOT EXISTS workspace_configuration(slot TEXT PRIMARY KEY,rev INTEGER NOT NULL,data TEXT NOT NULL)');
    db.prepare("INSERT INTO workspace_configuration VALUES('sources',?,?) ON CONFLICT(slot) DO UPDATE SET rev=excluded.rev,data=excluded.data").run(result.revision,JSON.stringify(result));
    db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(plan.input.requestId,digest,JSON.stringify(result));
    db.exec('COMMIT');return result;
  }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}finally{db.close();}
}
