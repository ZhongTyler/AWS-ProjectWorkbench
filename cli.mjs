import { readFileSync, existsSync } from 'node:fs';
import {controlTask} from './task-control.mjs';
import {setTaskNext} from './task-next.mjs';
import { join,resolve } from 'node:path';
import {projectCatalog,moduleCanWrite} from './extensions.mjs';
import { planExtensions,adoptExtensions,saveProject,catalog, install, plan, loadConfig, switchPreset, modulePlan, configure } from './instance.mjs';
import { connect,list,read } from './store.mjs';
import {acknowledgeDelivery} from './delivery-status.mjs';
import {registeredWorkspaceSources,planWorkspaceSources,applyWorkspaceSources} from './workspace-registry.mjs';
import {discoverWorkspace} from './workspace-discovery.mjs';
import {ownerGoalReader} from './owner-goal.mjs';
import {agentCapabilities} from './agent-capabilities.mjs';
import {planWorkspaceSourceMove,applyWorkspaceSourceMove} from './workspace-source-move.mjs';
import {registeredDirectory,directoryOpener} from './workspace-directory.mjs';
import {workspaceObservations} from './workspace-observations.mjs';
import {nativeAtlasReviewer} from './native-atlas-review.mjs';
import {workspaceFeedback,feedbackInbox,receiveFeedback,returnFeedback} from './workspace-feedback.mjs';
import {bindWorkspaceSources,workspaceSnapshot,workspaceRecord,workspaceSource,workspacePeers,workspaceHealth} from './workspace-model.mjs';
import {readOperation,writeOperation} from './workspace-operations.mjs';
import {attachArtifact,reviewArtifacts,artifactHistory} from './workspace-artifacts.mjs';
import { serve } from './server.mjs';
import {openLocalBrowser} from './browser-open.mjs';
import {releasePlan,upgrade,rollback} from './release.mjs';
import {planResearchFiles,applyResearchFiles} from './research-files.mjs';
import {exportMaterial} from './project-material.mjs';
import {inspectInstance} from './health.mjs';
import {healthSelftest} from './health-selftest.mjs';
import {captionInputs,previewCaption,recordCaption,acceptCaption} from './caption-fix.mjs';
import {runCaptionChecks,releaseState} from './caption-release.mjs';
import {projectProgress} from './progress.mjs';
import {teamSummary} from './work-plan.mjs';
import {packBeacon} from './beacon-project.mjs';
import {discussionBinding,readDiscussions} from './native-discussion.mjs';
import {projectView} from './source.mjs';
import {bindPeers,board,decide,ensureTask,deliver} from './handoff.mjs';

const [cmd,dir,...args]=process.argv.slice(2);
const root=resolve(dir??'.');
function discussionOptions(args){
  const value=flag=>{const i=args.indexOf(flag);if(i<0)return undefined;if(!args[i+1]||args[i+1].startsWith('--'))throw Error('缺少参数 '+flag);return args[i+1];};
  const ids=args.flatMap((s,i)=>s==='--session-id'?[args[i+1]]:[]);
  return {root:value('--discussion-root'),ids,owner:args.includes('--own-discussions')};
}
const print=value=>console.log(JSON.stringify(value,null,2));
try{
  if(cmd==='capabilities')print(agentCapabilities(root));
  else if(cmd==='catalog')print(dir&&existsSync(join(root,'workbench/instance.json'))?projectCatalog(catalog,loadConfig(root)):catalog);
  else if(cmd==='extensions-plan'||cmd==='extensions-apply'){
    const proposal=JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,''));
    print(cmd==='extensions-plan'?planExtensions(root,proposal):adoptExtensions(root,proposal,args[1]));
  }
  else if(cmd==='plan'||cmd==='install'){
    if(!dir)throw Error('需要项目目录');
    const get=name=>args.includes(name)?args[args.indexOf(name)+1]:undefined;
    const key=get('--preset'), need=get('--need');
    const options={need,demo:args.includes('--demo'),title:get('--title'),expectedPreview:get('--expect')};
    print(cmd==='plan'?plan(root,key,need,options):install(root,key,options));
  }else if(cmd==='research-plan'||cmd==='research-sync'){
    const selected=args[0]&&args[0]!=='auto'?JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,'')):null;
    const db=connect(root,false,cmd==='research-plan');
    try{print(cmd==='research-plan'?planResearchFiles(root,db,selected):applyResearchFiles(root,db,selected,args[1]));}finally{db.close();}
  }else if(cmd==='srt-inputs')print(captionInputs(root));
  else if(cmd==='srt-preview')print(previewCaption(root,args[0],Number(args[1])));
  else if(cmd==='srt-run'||cmd==='srt-accept'){
    const db=connect(root);try{print(cmd==='srt-run'?recordCaption(root,db,{name:args[0],version:args[1],offset:Number(args[2]),digest:args[3]}):acceptCaption(root,db,{id:args[0],rev:Number(args[1]),checkId:args[2]}));}finally{db.close();}
  }else if(cmd==='caption-check'||cmd==='caption-status'){
    const db=connect(root);try{print(cmd==='caption-check'?runCaptionChecks(root,db):releaseState(db));}finally{db.close();}
  }else if(cmd==='beacon-build'){
    const db=connect(root);try{print(packBeacon(root,db,Number(args[0]),Number(args[1])));}finally{db.close();}
  }else if(cmd==='upgrade-plan')print(releasePlan(root));
  else if(cmd==='upgrade')print(upgrade(root,Number(args[0]),args[1]));
  else if(cmd==='rollback')print(rollback(root,Number(args[0])));
  else if(cmd==='discussions'){
    const {root:dir,ids,owner}=discussionOptions(args),at=args.indexOf('--open-session');
    print(readDiscussions(discussionBinding(root,dir,ids,owner),at<0?null:args[at+1]));
  }
  else if(cmd==='source')print(projectView(root,args[0]));
  else if(cmd==='workspace-sources')print(registeredWorkspaceSources(root));
  else if(cmd==='workspace-discover')print(discoverWorkspace(root,args[0]?JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,'')):{}));
  else if(cmd==='workspace-status')print(workspaceSnapshot(bindWorkspaceSources(root)));
  else if(cmd==='workspace-directory'||cmd==='workspace-open-directory'){const source=workspaceSource(bindWorkspaceSources(root),args[0]);if(args.length!==1)throw Error('请仅提供已登记来源ID，不接受客户端路径');print(cmd==='workspace-directory'?registeredDirectory(source):await directoryOpener()(source));}
  else if(cmd==='workspace-observations'){const sources=bindWorkspaceSources(root);print(workspaceObservations(sources,join(root,'workbench/.private/workspace-events.jsonl'),{snapshot:workspaceSnapshot(sources)}));}
  else if(cmd==='workspace-atlas-review')print(await nativeAtlasReviewer(root,id=>workspaceSource(bindWorkspaceSources(root),id))(JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''))));
  else if(cmd==='workspace-owner-goal'){const source=workspaceSource(bindWorkspaceSources(root),args[0]);print(await ownerGoalReader(root)(source.codexGoal));}
  else if(cmd==='workspace-health'){const result=workspaceHealth(bindWorkspaceSources(root));print(result);if(result.issues.length)process.exitCode=1;}
  else if(cmd==='task-control'||cmd==='task-next'){
    const config=loadConfig(root);if(!config.modules.includes('tasks')||!moduleCanWrite(config,'tasks'))throw Error('原项目任务模块尚未启用写入');
    const db=connect(root);try{print((cmd==='task-next'?setTaskNext:controlTask)(db,projectCatalog(catalog,config),JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''))));}finally{db.close();}
  }
  else if(['feedback-inbox','feedback-create','feedback-receive','feedback-return'].includes(cmd)){
    const config=loadConfig(root),write=cmd!=='feedback-inbox';
    if(write&&!['reviews','tasks'].every(kind=>config.modules.includes(kind)&&moduleCanWrite(config,kind)))throw Error('请在原项目启用任务与审阅模块写入');
    const db=connect(root,false,!write);try{print(cmd==='feedback-inbox'?feedbackInbox(db,args[0]?{owner:args[0]}:{}):(cmd==='feedback-create'?workspaceFeedback:cmd==='feedback-receive'?receiveFeedback:returnFeedback)(db,projectCatalog(catalog,config),JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''))));}finally{db.close();}
  }
  else if(cmd==='workspace-read')print(workspaceRecord(bindWorkspaceSources(root),args[0],args[1],args[2]?.startsWith('--')?undefined:args[2],{refreshLinked:args.includes('--refresh-linked')}));
  else if(['workspace-links','workspace-decide','workspace-trial'].includes(cmd)){
    const sources=bindWorkspaceSources(root),write=cmd!=='workspace-links',source=workspaceSource(sources,args[0],{write});
    if(source.adapter)throw Error('原生来源请从原工作流维护关联');
    const db=connect(source.path,false,!write),config=loadConfig(source.path),peers=workspacePeers(sources,source.id);
    try{print(write?writeOperation(source.path,db,config,{operation:cmd.slice('workspace-'.length),data:JSON.parse(readFileSync(args[1]??0,'utf8').replace(/^\uFEFF/,''))},peers):readOperation(source.path,db,config,{operation:'handoff'},peers));}finally{db.close();}
  }
  else if(cmd==='workspace-source-move-plan'||cmd==='workspace-source-move-apply'){
    const input=JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''));
    print(cmd==='workspace-source-move-plan'?planWorkspaceSourceMove(root,input):applyWorkspaceSourceMove(root,input));
  }
  else if(cmd==='workspace-sources-plan'||cmd==='workspace-sources-apply'){
    const input=JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''));
    print(cmd==='workspace-sources-plan'?planWorkspaceSources(root,input):applyWorkspaceSources(root,input));
  }
  else if(cmd==='delivery-understood'){
    loadConfig(root);
    const input=JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''));
    const db=connect(root);try{print(acknowledgeDelivery(db,projectCatalog(catalog,loadConfig(root)),input));}finally{db.close();}
  }
  else if(cmd==='serve'){
    const sourceArg=args.indexOf('--source');
    const peerPaths=args.flatMap((s,i)=>s==='--peer'?[args[i+1]]:[]);
    const workspaceSources=args.flatMap((flag,index)=>['--workspace-source','--workspace-write-source'].includes(flag)?[{path:args[index+1],write:flag==='--workspace-write-source'}]:[]);
    const launched=await serve(root,Number(args[0]?.startsWith('--')?0:(args[0]??0)),sourceArg!==-1?args[sourceArg+1]:undefined,peerPaths,args.includes('--manage-layout'),discussionOptions(args),{sources:workspaceSources,manageModules:args.includes('--manage-modules'),entry:args.includes('--legacy')||args.includes('--item')?'legacy':'workspace'});
    const itemArg=args.indexOf('--item'),revArg=args.indexOf('--rev');
    const fragment=itemArg>=0&&revArg>=0?'#'+new URLSearchParams({project:loadConfig(root).projectId,item:args[itemArg+1],rev:args[revArg+1]}):'';
    console.log('在本机浏览器打开 '+launched.url+fragment);
    if(args.includes('--open'))try{await openLocalBrowser(launched.url+fragment);console.log('已请求浏览器打开工作台。保留此窗口以继续运行本机服务。');}catch(error){console.error(error.message+'；服务仍在运行。');}
  }else if(['links','decide','trial'].includes(cmd)){
    const peers=bindPeers(root,args.flatMap((s,i)=>s==='--peer'?[args[i+1]]:[]));
    const db=connect(root);
    try{
      if(cmd==='links')print(board(root,db,peers));
      else{
        const input=JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,''));
        print(cmd==='decide'?decide(root,db,peers,input):ensureTask(root,db,input));
      }
    }finally{db.close();}
  }else if(cmd==='modules-plan')print(modulePlan(root,args[0],args[1]===undefined?undefined:args[1].split(',').filter(Boolean)));
  else if(cmd==='modules-apply')print(configure(root,JSON.parse(readFileSync(args[0],'utf8').replace(/^\uFEFF/,''))));
  else if(['artifact-attach','asset-review','artifact-history'].includes(cmd)){
    const db=connect(root);try{print(cmd==='artifact-history'?artifactHistory(db,args[0]):(cmd==='artifact-attach'?attachArtifact:reviewArtifacts)(db,loadConfig(root),JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''))));}finally{db.close();}
  }
  else if(cmd==='switch')print(switchPreset(root,args[0],args[1]));
  else if(cmd==='health'||cmd==='health-selftest'){
    const result=cmd==='health'?inspectInstance(root):healthSelftest();print(result);if(!result.ok)process.exitCode=1;
  }else if(cmd==='export-file'){
    const db=connect(root,false,true);try{print(exportMaterial(db,args[0],Number(args[1]),args[2]));}finally{db.close();}
  }else if(['list','read','save','deliver','team','progress'].includes(cmd)){
    const readOnly=['list','read','team','progress'].includes(cmd);
    if(!readOnly){const config=loadConfig(root);if(cmd==='deliver'&&(!config.modules.includes('tasks')||!moduleCanWrite(config,'tasks')))throw Error('原项目任务模块尚未启用写入，不能交回任务');}
    const db=connect(root,false,readOnly);
    try{
      if(cmd==='progress'){
        const filters={};for(let i=0;i<args.length;i+=2){
          const key=args[i].slice(2);if(!['--goal','--owner','--phase','--area'].includes(args[i])||!args[i+1])throw Error('请成对指定 --goal、--owner、--phase 或 --area 及其值');
          filters[key]=args[i+1];
        }
        print(projectProgress(list(db),filters));
      }
      if(cmd==='team')print(teamSummary(list(db)));
      if(cmd==='list')print(list(db));
      if(cmd==='deliver')print(deliver(db,args[0],Number(args[1]),args[2]));
      if(cmd==='read'){const record=read(db,args[0],args[1]);if(!record)throw Error('找不到指定对象或修订');print(record);}
      if(cmd==='save')print(saveProject(root,db,JSON.parse(readFileSync(args[0]??0,'utf8').replace(/^\uFEFF/,''))));
    }finally{db.close();}
  }else {console.log('capabilities 项目（先读本实例能力与调用约定） | catalog | plan 项目 [--need 描述] | install 项目 [--preset 名] [--demo] | serve 项目 [端口] | list 项目 | read 项目 ID [修订] | save 项目 [JSON文件] | switch 项目 新预设 原预设 | health 项目');if(cmd&&!['help','--help','-h'].includes(cmd))process.exitCode=2;}
}catch(error){console.error(error.message);process.exitCode=1;}
