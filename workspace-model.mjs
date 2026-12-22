import {realpathSync} from 'node:fs';
import {ownerGoalBinding} from './owner-goal.mjs';
import {resolve} from 'node:path';
import {loadConfig,catalog} from './instance.mjs';
import {projectCatalog,moduleCanWrite} from './extensions.mjs';
import {layouts} from './layout.mjs';
import {connect,list,read,Problem,transitions} from './store.mjs';
import {inspectInstance} from './health.mjs';
import {registeredWorkspaceSources} from './workspace-registry.mjs';
import {nativeSnapshot,nativeHealth,nativeRecord} from './native-source.mjs';
import {feedbackInbox} from './workspace-feedback.mjs';
import {taskNextStatus} from './task-next.mjs';
import {dependencyStatus} from './work-plan.mjs';
import {atlasReviewGrant,atlasReviewAccess} from './native-atlas-contract.mjs';
import {referencedProgress} from './native-progress-reference.mjs';

export function bindWorkspaceSources(root,sources=[]) {
  const seen=new Set();
  const registry=registeredWorkspaceSources(root),registered=registry.sources;
  const bound=registered.map(source=>({...source,path:resolve(realpathSync(root),source.path),write:source.writable}));
  return [{path:root,write:true},...bound,...sources].map(source=>{
    if(source.id){
      if(seen.has(source.id))throw new Problem(409,'工作区来源身份重复，请保留一个入口');
      seen.add(source.id);
      return {...source,path:source.path,id:source.id,title:source.title,writable:source.write===true,owner:source.owner,peerIds:registry.connections.filter(link=>link.from===source.id).map(link=>link.to)};
    }
    const path=realpathSync(resolve(root,source.path));
    const config=loadConfig(path);
    if(seen.has(config.projectId))throw new Problem(409,'工作区来源身份重复，请保留一个入口');
    seen.add(config.projectId);
    return {path,id:config.projectId,title:config.title,writable:source.write===true,peerIds:registry.connections.filter(link=>link.from===config.projectId).map(link=>link.to)};
  });
}

export function workspacePeers(sources,actorId,legacyPeers=new Map()){
  const actor=workspaceSource(sources,actorId),peers=actorId===sources[0].id?new Map(legacyPeers):new Map();
  for(const id of actor.peerIds??[]){const peer=sources.find(source=>source.id===id);if(!peer||peer.adapter)throw new Problem(409,'关联来源已撤下或不是实例，请核对原登记');peers.set(id,{projectId:id,path:peer.path,title:peer.title});}
  return peers;
}

export function workspaceSnapshot(sources,{manageId,configureId}={}) {
  const checkedAt=new Date().toISOString();
  const colors=['#426a88','#68765b','#876755','#796d96'];
  const modules=sources.map((source,index)=>{
    const base={id:source.id,name:source.title,type:'项目 / 工作流',short:source.title.slice(0,1),color:colors[index%colors.length],owner:source.owner||'未登记主责',description:'读取原项目的任务与内容记录。',next:'按原任务推进',writable:source.writable,available:false,checkedAt:null,tasks:[],documents:[],reviews:[],enabledModules:[],directory:{open:process.platform==='win32'},toolHref:index===0?'/':null,...(source.codexGoal?{codexGoal:ownerGoalBinding(source.codexGoal)}:{})};
    if(source.adapter&&source.documents.some(document=>document.taskAtlas))base.nativeDrafts={projectId:sources[0].id,sourceId:source.id};
    let db;
    try {
      if(source.adapter){
        const view=nativeSnapshot(source);
        const grant=atlasReviewGrant(source),nativeDrafts=source.documents.some(document=>document.taskAtlas)?{projectId:sources[0].id,sourceId:source.id}:null;
        return {...base,...view,...(nativeDrafts?{nativeDrafts}:{}),...(grant?{atlasReview:{...grant,accessRevision:atlasReviewAccess(source)}}:{}),available:true,checkedAt,type:source.adapter==='brainstorm'?'原生 Brainstorm':'原生项目资料',description:'读取登记的原文、原生状态与选定构建；修改沿原项目入口。',next:view.progressDocument?'原进度：'+view.progressDocument.path:source.adapter==='brainstorm'?'按原会话状态查阅':'进度依据尚未登记'};
      }
      const config=loadConfig(source.path);
      if(config.projectId!==source.id)throw new Problem(409,'来源身份已改变，请核对原配置');
      db=connect(source.path,false,true);
      const records=list(db);
      return {...base,name:config.title,short:config.title.slice(0,1),available:true,checkedAt,
        tasks:records.filter(record=>record.kind==='tasks').map(task=>({...task,inputs:dependencyStatus(task,id=>records.find(row=>row.id===id)),...(task.taskNext?{nextAction:taskNextStatus(db,task)}:{})})),documents:records.filter(record=>!['tasks','reviews'].includes(record.kind)),reviews:records.filter(record=>record.kind==='reviews'),feedback:feedbackInbox(db).map(row=>({id:row.review.id,verifiable:row.verifiable})),enabledModules:config.modules,
        preset:config.preset,owner:source.owner||config.workspaceOwner||base.owner,
        nativeSource:config.projectId,transitions,writableKinds:source.writable?config.modules.filter(id=>moduleCanWrite(config,id)):[],canConfigure:source.writable&&configureId===source.id,moduleCatalog:projectCatalog(catalog,config),moduleConfig:{preset:config.preset,demo:config.demo,extensions:config.extensions},moduleLayout:layouts(db,config,source.writable&&manageId===source.id)};
    }catch(error){return {...base,error:error.status?error.message:'来源读取失败，请检查原项目'};}
    finally{db?.close();}
  });
  for(const source of sources.filter(source=>source.progressReferences?.length)){
    const view=modules.find(module=>module.id===source.id);
    try{view.progressExcerpts=[...referencedProgress(sources,source,nativeRecord,{views:modules,onIssue:error=>{view.warnings=[...(view.warnings??[]),{id:'progress-reference',detail:error.message}];}}),...(view.progressExcerpts??[])];}
    catch(error){view.warnings=[...(view.warnings??[]),{id:'progress-reference',detail:error.message}];}
  }
  return {demo:false,checkedAt,modules};
}

export function workspaceHealth(sources) {
  const results=sources.map(source=>({module:source.id,...(source.adapter?nativeHealth(source):inspectInstance(source.path))}));
  for(const source of sources.filter(source=>source.progressReferences?.length)){
    const report=error=>{const result=results.find(result=>result.module===source.id);result.ok=false;result.issues.push({check:'progress-reference',detail:error.message,recovery:'保全原安排与项目记录，恢复已登记原来源/章节或重核关联，不复制状态或自动恢复项目。'});};
    try{referencedProgress(sources,source,nativeRecord,{onIssue:report});}catch(error){report(error);}
  }
  const issues=results.flatMap(result=>result.issues.map(issue=>({module:result.module,reason:issue.detail??issue.check,recovery:issue.recovery})));
  return {status:issues.length?'需核对':'已核对',issues,results,coverage:['实例原生health；原生文件/工作流适配的读取、身份、授权及已选构建校验','各来源独立报告实际覆盖与未检项'],humanReview:['实际使用收益','内容采用决定']};
}

export function workspaceSource(sources,id,{write=false}={}) {
  const source=sources.find(item=>item.id===id);
  if(!source)throw new Problem(404,'工作区未登记该来源');
  if(write&&!source.writable)throw new Problem(403,'该来源仅供查阅，请使用原主责入口');
  if(source.adapter){if(realpathSync(source.path)!==source.path)throw new Problem(409,'原生来源位置已变动');return source;}
  if(loadConfig(source.path).projectId!==source.id)throw new Problem(409,'来源身份已改变');
  return source;
}
export function workspaceRecord(sources,module,id,revision,options={}) {
  const source=workspaceSource(sources,module);
  if(source.adapter)return nativeRecord(source,id,revision,options);
  if(options.refreshLinked)throw new Problem(400,'该来源不使用原文引用路径');
  const db=connect(source.path,false,true);
  try{const record=read(db,id,revision??undefined);if(!record)throw new Problem(404,'原修订不可用');return record;}finally{db.close();}
}
