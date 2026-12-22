import {openHarborFeedback,feedbackSource,candidateScene,completeHarborRetest} from './harbor-feedback.mjs';
import {controlTask} from './task-control.mjs';
import {setTaskNext} from './task-next.mjs';
import {captionInputs,previewCaption,recordCaption,acceptCaption} from './caption-fix.mjs';
import {attachDocument} from './project-material.mjs';
import {draftPath,bootstrapDraftCookie,draftOwner,privateDrafts,writeDraft,stagePrivateFile,privateFile,privateFileLimit,privateFormFormat} from './personal-drafts.mjs';
import http from 'node:http';
import { randomBytes,createHash } from 'node:crypto';
const readFileHash=bytes=>createHash('sha256').update(bytes).digest('hex');
import {acknowledgeDelivery} from './delivery-status.mjs';
import { readFileSync,writeFileSync,mkdirSync,appendFileSync,existsSync,realpathSync } from 'node:fs';
import { join,resolve } from 'node:path';
import {themeImage,apiAt,validateExtensions,projectCatalog,themeCss,moduleCanWrite} from './extensions.mjs';
import { catalog, home, loadConfig,saveProject,modulePlan,configure } from './instance.mjs';
import { connect, list, read, save, transitions, Problem } from './store.mjs';
import {discussionBinding,readDiscussions,ownerDirectory} from './native-discussion.mjs';
import { projectView } from './source.mjs';
import {bindPeers,board,decide,ensureTask,deliveredFile} from './handoff.mjs';

import {releaseState,runCaptionChecks} from './caption-release.mjs';
import {recordProbe} from './level-demo.mjs';
import {beaconStatus,pickBeacon} from './beacon-project.mjs';
import {layouts,saveLayout} from './layout.mjs';
import {bindWorkspaceSources,workspaceSnapshot,workspaceHealth,workspaceSource,workspaceRecord,workspacePeers} from './workspace-model.mjs';
import {workspaceFeedback,verifyFeedback} from './workspace-feedback.mjs';
import {workspaceObservations} from './workspace-observations.mjs';
import {nativeBuild,nativeMedia,planNativeSource} from './native-source.mjs';
import {attachArtifact,reviewArtifacts,artifactHistory,artifactMedia} from './workspace-artifacts.mjs';
import {nativePreview} from './native-preview.mjs';
import {readOperation,writeOperation} from './workspace-operations.mjs';
import {registrySchema} from './workspace-registry.mjs';
import {ownerGoalReader} from './owner-goal.mjs';
import {agentCapabilities} from './agent-capabilities.mjs';
import {registeredDirectory,directoryOpener} from './workspace-directory.mjs';
import {nativeAtlasReviewer} from './native-atlas-review.mjs';
export const serverCapabilities={workspace:1,nativeProgressReferences:1,nativeAtlas:1,nativeAtlasReview:1,nativeAtlasReviewForm:1,nativeSources:1,sourceRegistry:registrySchema,feedbackHandling:1,observations:1,taskControl:1,taskNext:1,nativeSequence:1,ownerGoal:1,agentCapabilities:2};

export async function serve(root, port=0, source,peerPaths=[],canManage=false,discussions={},workspaceOptions={}){
  const bound=discussions.root?discussionBinding(root,discussions.root,discussions.ids,discussions.owner):null;
  const peers=bindPeers(root,peerPaths);
  const readOwnerGoal=ownerGoalReader(root,workspaceOptions.ownerGoalReader);
  const openDirectory=directoryOpener(workspaceOptions.directoryOpener);
  const token=randomBytes(24).toString('hex');
  const workspaceHostId=loadConfig(root).projectId;
  const explicitSources=(workspaceOptions.sources??[]).map(source=>{const path=realpathSync(resolve(root,source.path)),config=source.adapter?planNativeSource(path,source):loadConfig(path);return {...source,...(source.adapter?config:{}),path,id:config.id??config.projectId,title:config.title};});
  const db=connect(root);
  const saveAtlasReview=nativeAtlasReviewer(root,id=>workspaceSource(bindWorkspaceSources(root,explicitSources),id));
  const eventPath=join(root,'workbench','.private','workspace-events.jsonl');
  const previews=new Map();
  const recordEvent=event=>{const dir=join(root,'workbench','.private');mkdirSync(dir,{recursive:true});try{writeFileSync(join(dir,'.gitignore'),'*\n',{flag:'wx'});}catch(error){if(error.code!=='EEXIST')throw error;}appendFileSync(eventPath,JSON.stringify({at:new Date().toISOString(),...event})+'\n');};
  const assets=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]]);
  assets.set('/workspace',['workspace.html','text/html']);
  for(const file of ['native-atlas-library-view.js','native-atlas-review-view.js','native-atlas-view.js','owner-goal-view.js','task-next-view.js','native-link.mjs','native-progress-view.js','task-state.mjs','task-control-view.js','workspace-observations-view.js','feedback-handling-view.js','workspace-private-forms.js','workspace-operations-view.js','workspace-assets-view.js','workspace-record-editor.js','workspace-modules-view.js','marked-v17.mjs','markdown-view.js','workspace-source-view.js','workspace-view.js','workspace-style.css'])assets.set('/'+file,[file,file.endsWith('.css')?'text/css':'text/javascript']);
  for(const file of ['native-discussion-view.js','progress.mjs','progress-view.js','draft-view.js','material-view.js','caption-fix-view.js','harbor-view.js','harbor-scene.mjs','preset-lab.js','examples.mjs','handoff-view.js','layout-view.js','research-view.js','beacon-view.js','beacon-model.mjs','team-view.js','work-plan.mjs','level-model.mjs','level-view.js','discussion-view.js','caption-view.js','record-view.js'])assets.set('/'+file,[file,'text/javascript']);
  const server=http.createServer(async(req,res)=>{
    const reply=(code,value,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-src http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"});res.end(type==='application/json'?JSON.stringify(value):value);};
    try{
      const host='127.0.0.1:'+server.address().port;
      const cookieName='wb_'+server.address().port;
      if(req.headers.host!==host)throw new Problem(403,'仅允许本机入口');
      const url=new URL(req.url,'http://'+host);
      if(req.method==='GET'&&url.pathname==='/open'&&url.searchParams.get('key')===token){
        res.writeHead(303,{'Location':workspaceOptions.entry==='workspace'?'/workspace':'/','Set-Cookie':cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});return res.end();
      }
      if(!(req.headers.cookie??'').split(';').map(x=>x.trim()).includes(cookieName+'='+token))throw new Problem(403,'请从启动器的本机链接打开');
      if(req.method==='GET'&&assets.has(url.pathname)){
        const [file,type]=assets.get(url.pathname);return reply(200,readFileSync(join(home,file)),type);
      }
      const config=loadConfig(root),privatePath=draftPath(config.projectId);
      if(config.projectId!==workspaceHostId)throw new Problem(409,'宿主项目身份已改变，请核对原入口');
      const workspaceSources=()=>bindWorkspaceSources(root,explicitSources);
      if(req.method==='GET'&&url.pathname==='/api/snapshot')return reply(200,workspaceSnapshot(workspaceSources(),{manageId:canManage?workspaceHostId:undefined,configureId:workspaceOptions.manageModules?workspaceHostId:undefined}));
      if(req.method==='GET'&&url.pathname==='/api/health')return reply(200,workspaceHealth(workspaceSources()));
      if(req.method==='GET'&&url.pathname==='/api/capabilities')return reply(200,agentCapabilities(root,{sources:workspaceSources()}));
      if(req.method==='GET'&&url.pathname==='/api/workspace-directory')return reply(200,registeredDirectory(workspaceSource(workspaceSources(),url.searchParams.get('module'))));
      if(req.method==='GET'&&url.pathname==='/api/owner-goal'){
        const module=url.searchParams.get('module'),before=workspaceSource(workspaceSources(),module),threadId=url.searchParams.get('thread');
        if(!before.codexGoal)throw new Problem(404,'该模块未登记主责目标');
        if(threadId!==before.codexGoal.threadId)throw new Problem(409,'主责目标绑定已变化，请刷新原模块后重读');
        const result=await readOwnerGoal(before.codexGoal,{refresh:url.searchParams.get('refresh')==='1'}),after=workspaceSource(workspaceSources(),module);
        if(JSON.stringify(after.codexGoal)!==JSON.stringify(before.codexGoal))throw new Problem(403,'主责目标读取范围已变化，已停止呈现原结果');
        return reply(200,result);
      }
      if(req.method==='GET'&&['/api/workspace-theme.css','/api/workspace-art'].includes(url.pathname)){
        const selected=workspaceSource(workspaceSources(),url.searchParams.get('module'));
        if(selected.adapter)throw new Problem(404,'该来源没有登记实例主题');
        const config=loadConfig(selected.path);
        if(config.extensions)validateExtensions(config.extensions,apiAt(home),catalog);
        if(url.pathname.endsWith('.css'))return reply(200,themeCss(config).replaceAll('/project-art?','/api/workspace-art?module='+encodeURIComponent(selected.id)+'&'),'text/css');
        const theme=config.extensions?.themes.find(item=>item.id===url.searchParams.get('id'));
        if(!theme?.artwork||theme.artwork.sha256!==url.searchParams.get('v'))throw new Problem(404,'主题配图版本不可用');
        return reply(200,themeImage(selected.path,theme),'image/png');
      }
      if(req.method==='GET'&&['/api/workspace-media','/api/workspace-artifact-history','/api/workspace-special','/api/workspace-operation'].includes(url.pathname)){
        const selected=workspaceSource(workspaceSources(),url.searchParams.get('module'));
        if(selected.adapter)throw new Problem(409,'原生来源请使用原文或构建入口');
        const other=connect(selected.path,false,true);
        try{
          const config=loadConfig(selected.path),input=Object.fromEntries(url.searchParams);
          if(url.pathname==='/api/workspace-operation')return reply(200,readOperation(selected.path,other,config,input,workspacePeers(workspaceSources(),selected.id,peers)));
          if(url.pathname==='/api/workspace-media'){const file=artifactMedia(other,input.id,input.rev);return reply(200,file.bytes,file.type);}
          if(url.pathname==='/api/workspace-artifact-history')return reply(200,artifactHistory(other,input.id));
          if(!config.demo)throw new Problem(409,'该操作只用于对应的虚构预设');
          if(input.operation==='beacon'&&config.modules.some(id=>['assets','compare','installs'].includes(id)))return reply(200,beaconStatus(other));
          if(config.preset==='game-play'){
            if(input.operation==='harbor-image'){const file=feedbackSource(other,input.id);return reply(200,file.bytes,'image/png');}
            if(input.operation==='harbor-candidate')return reply(200,candidateScene(other,input.id,input.rev));
          }
          throw new Problem(404,'当前预设没有该操作');
        }finally{other.close();}
      }
      if(req.method==='GET'&&url.pathname==='/api/workspace-record'){
        const refreshLinked=url.searchParams.get('refreshLinked');if(refreshLinked!==null&&refreshLinked!=='1')throw new Problem(400,'引用重核参数无效');
        return reply(200,workspaceRecord(workspaceSources(),url.searchParams.get('module'),url.searchParams.get('id'),url.searchParams.get('rev'),{refreshLinked:refreshLinked==='1'}));
      }
      if(req.method==='GET'&&url.pathname==='/api/native-media'){
        const source=workspaceSource(workspaceSources(),url.searchParams.get('module'));
        if(!source.adapter)throw new Problem(404,'该来源未登记原生图片');
        const image=nativeMedia(source,url.searchParams.get('id'),url.searchParams.get('rev'),url.searchParams.get('href'));
        return reply(200,image.bytes,image.type);
      }
      if(req.method==='GET'&&url.pathname==='/api/native-build-file'){
        const source=workspaceSource(workspaceSources(),url.searchParams.get('module'));
        if(source.adapter!=='html-demo')throw new Problem(404,'未登记可下载构建');
        const build=nativeBuild(source);
        if(url.searchParams.get('hash')!==build.hash)throw new Problem(409,'已选构建变化，请核对当前版本');
        res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(build.id+'-game.html')});return res.end(build.bytes);
      }
      const scopedDraft=url.pathname.startsWith('/private-drafts/')&&url.searchParams.has('module');
      const privateFileRequest=scopedDraft&&/\/files\/([a-f0-9-]{36})$/i.exec(url.pathname);
      function selectedDraft(file=false){
        const registered=workspaceSources().find(source=>source.id===url.searchParams.get('module'));
        if(registered?.adapter){
          if(file||url.pathname!==privatePath||url.searchParams.get('format')!==privateFormFormat||!registered.documents.some(document=>document.taskAtlas))throw new Problem(403,'原资源草稿只保存在宿主私有库，不开放原文件写入');
          return {path:root,nativeDraftSource:registered.id};
        }
        const selected=workspaceSource(workspaceSources(),url.searchParams.get('module'),{write:true});
        const path=draftPath(loadConfig(selected.path).projectId);
        if(selected.adapter||url.pathname!==path&&!(file&&privateFileRequest&&url.pathname===path+'/files/'+privateFileRequest[1]))throw new Problem(403,'草稿来源不匹配');
        return selected;
      }
      function selectedDraftOwner(selected,project){const owner=draftOwner(req,project);return owner&&selected.nativeDraftSource?readFileHash('native-atlas-drafts:'+selected.nativeDraftSource+':'+owner):owner;}
      if(privateFileRequest&&['GET','POST'].includes(req.method)){
        const selected=selectedDraft(true),project=loadConfig(selected.path).projectId,owner=draftOwner(req,project);if(!owner)throw new Problem(403,'请先从本浏览器打开草稿入口');
        if(req.method==='GET'){const file=privateFile(selected.path,owner,privateFileRequest[1]);res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name)});return res.end(file.bytes);}
        if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/octet-stream')throw new Problem(403,'请从本工作台暂存文件');
        let name;try{name=decodeURIComponent(req.headers['x-workbench-name']??'');}catch{throw new Problem(400,'文件名编码无效');}
        const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>privateFileLimit)throw new Problem(413,'单份暂存原件最大16 MiB');chunks.push(chunk);}
        return reply(200,stagePrivateFile(selected.path,owner,privateFileRequest[1],name,Buffer.concat(chunks)));
      }
      if(req.method==='GET'&&scopedDraft){
        const selected=selectedDraft(),project=loadConfig(selected.path).projectId,owner=selectedDraftOwner(selected,project);
        if(!owner){res.setHeader('Set-Cookie',bootstrapDraftCookie(project));return reply(200,[]);}
        return reply(200,privateDrafts(selected.path,owner,url.searchParams.get('format')));
      }
      if(req.method==='GET'&&url.pathname==='/api/observations'){const sources=workspaceSources();return reply(200,workspaceObservations(sources,eventPath,{snapshot:workspaceSnapshot(sources)}));}
      if(req.method==='GET'&&url.pathname==='/api/workspace-file'){
        const source=workspaceSource(workspaceSources(),url.searchParams.get('module'));
        if(source.adapter)throw new Problem(404,'原生来源请从原文或已选构建入口取回');
        const other=connect(source.path,false,true);
        try{const {name,bytes}=deliveredFile(other,workspacePeers(workspaceSources(),source.id,peers),Object.fromEntries(url.searchParams),source.id);
          res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name)});return res.end(bytes);
        }finally{other.close();}
      }
      if(config.extensions)validateExtensions(config.extensions,apiAt(home),catalog);
      if(req.method==='GET'&&url.pathname==='/project-art'){
        const theme=config.extensions?.themes.find(t=>t.id===url.searchParams.get('id'));
        if(!theme?.artwork||theme.artwork.sha256!==url.searchParams.get('v'))throw new Problem(404,'主题配图版本不可用');
        return reply(200,themeImage(root,theme),'image/png');
      }
      if(req.method==='GET'&&url.pathname==='/project-theme.css')return reply(200,themeCss(config),'text/css');
      if(req.method==='GET'&&url.pathname===privatePath){
        const owner=draftOwner(req,config.projectId);
        if(!owner){res.setHeader('Set-Cookie',bootstrapDraftCookie(config.projectId));return reply(200,[]);}
        return reply(200,privateDrafts(root,owner,url.searchParams.get('format')));
      }
      if(req.method==='GET'&&url.pathname==='/api/srt-inputs')return reply(200,captionInputs(root));
      if(req.method==='GET'&&url.pathname==='/api/srt-preview')return reply(200,previewCaption(root,url.searchParams.get('name'),Number(url.searchParams.get('offset'))));
      if(req.method==='GET'&&config.demo&&config.preset==='game-play'){
        const id=url.searchParams.get('id');
        if(url.pathname==='/api/harbor-image'){
          const {bytes}=feedbackSource(db,id);
          return reply(200,bytes,'image/png');
        }
        if(url.pathname==='/api/harbor-candidate')return reply(200,candidateScene(db,id,url.searchParams.get('rev')));
      }
      if(req.method==='GET'&&url.pathname==='/api/delivery'){
        const {name,bytes}=deliveredFile(db,peers,Object.fromEntries(url.searchParams),config.projectId);
        res.writeHead(200,{'Content-Type':'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(name)});return res.end(bytes);
      }
      if(req.method==='GET'&&url.pathname==='/api/caption'&&config.demo)return reply(200,releaseState(db));
      if(req.method==='GET'&&url.pathname==='/api/beacon'&&config.demo)return reply(200,beaconStatus(db));
      if(req.method==='GET'&&url.pathname==='/api/handoff')return reply(200,board(root,db,peers));
      if(req.method==='GET'&&url.pathname==='/api/view')return reply(200,{config,catalog:projectCatalog(catalog,config),layout:layouts(db,config,canManage),records:list(db),transitions,sourceAvailable:Boolean(source),discussionsAvailable:Boolean(bound)});
      if(req.method==='GET'&&url.pathname==='/api/source'&&source)return reply(200,projectView(source,url.searchParams.get('session'),{owner:ownerDirectory(root,source),ids:discussions.ids??[]}));
      if(req.method==='GET'&&url.pathname==='/api/discussions'&&bound)return reply(200,readDiscussions(bound,url.searchParams.get('session')));
      if(req.method==='GET'&&url.pathname==='/api/record'){
        const record=read(db,url.searchParams.get('id'),url.searchParams.get('rev')??undefined);
        if(!record)throw new Problem(404,'版本不可用');return reply(200,record);
      }
      if(req.method==='POST'&&(scopedDraft||[privatePath,'/api/workspace-open-directory','/api/native-atlas-review','/api/workspace-operation','/api/workspace-artifact','/api/workspace-asset-review','/api/workspace-preview','/api/workspace-special','/api/workspace-save','/api/workspace-layout','/api/workspace-modules-plan','/api/workspace-modules-apply','/api/native-preview','/api/event','/api/feedback','/api/feedback-verify','/api/task-next','/api/task-control','/api/delivery-understood','/api/document','/api/srt-run','/api/srt-accept','/api/harbor-feedback','/api/harbor-retest','/api/save','/api/decide','/api/trial','/api/layout','/api/beacon','/api/level-probe','/api/caption-check'].includes(url.pathname))){
        if(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json')throw new Problem(403,'请从本工作台提交');
        const limit=url.pathname==='/api/workspace-artifact'?22500000:url.pathname==='/api/document'?1450000:200000,chunks=[];
        let size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw new Problem(413,'提交过大');chunks.push(chunk);}
        const body=Buffer.concat(chunks).toString('utf8');
        let input;try{input=JSON.parse(body);}catch{throw new Problem(400,'JSON 格式无效');}
      if(url.pathname==='/api/workspace-open-directory'){if(!input||typeof input.module!=='string'||Object.keys(input).some(key=>key!=='module'))throw new Problem(400,'请仅提供当前来源身份，不接受目录路径');const result=await openDirectory(workspaceSource(workspaceSources(),input.module));let observation='recorded';try{recordEvent({type:'directory-open-requested',module:result.sourceId});}catch{observation='unavailable';}return reply(200,{...result,observation});}
      if(url.pathname==='/api/native-atlas-review'){const result=await saveAtlasReview(input);return reply(result.status==='pending'?202:200,result);}
      if(url.pathname==='/api/native-preview'){
        const source=workspaceSource(workspaceSources(),input.module);
        if(source.adapter!=='html-demo')throw new Problem(404,'该来源未登记单文件构建');
        const build=nativeBuild(source);
        if(input.hash!==build.hash)throw new Problem(409,'已选构建变化，请核对当前版本');
        const key=source.id+':'+build.hash;
        if(!previews.has(key)){
          if(previews.size>=8)throw new Problem(429,'当前工作台已有8个不同版本的试玩，请保存进度后重启本机工作台释放预览');
          const pending=nativePreview('http://'+host,build.bytes);
          previews.set(key,pending);
          pending.catch(()=>{if(previews.get(key)===pending)previews.delete(key);});
        }
        return reply(200,{url:(await previews.get(key)).url,id:build.id,hash:build.hash});
      }
        if(scopedDraft){
          const selected=selectedDraft(),project=loadConfig(selected.path).projectId,owner=selectedDraftOwner(selected,project);
          if(!owner)throw new Problem(403,'请从本浏览器重新打开草稿入口');
          if(selected.nativeDraftSource?input.format!==privateFormFormat||input.draft!==null&&(input.draft?.type!=='native-atlas-review'||input.draft.data?.module!==selected.nativeDraftSource):input.draft?.type==='native-atlas-review')throw new Problem(403,'草稿须对应当前原资源来源，不能沿此入口修改其他内容');
          return reply(200,writeDraft(selected.path,owner,input,projectCatalog(catalog,loadConfig(selected.path))));
        }
        if(url.pathname==='/api/workspace-preview'){
          const selected=workspaceSource(workspaceSources(),input.module);
          if(selected.adapter)throw new Problem(409,'请从原生构建入口试玩');
          const other=connect(selected.path,false,true);let file,record;
          try{file=deliveredFile(other,[],input);record=read(other,input.id,input.rev);}finally{other.close();}
          if(!/\.html?$/i.test(file.name)||file.bytes.length>32*1024*1024)throw new Problem(415,'当前仅预览不超过32 MiB的独立HTML构建');
          const digest=readFileHash(file.bytes);if(digest!==input.hash)throw new Problem(409,'原构建摘要不符');
          const key=selected.id+':'+digest;
          if(!previews.has(key)){if(previews.size>=8)throw new Problem(429,'已有8个不同试玩版本，请保存后重启工作台释放预览');const pending=nativePreview('http://'+host,file.bytes);previews.set(key,pending);pending.catch(()=>{if(previews.get(key)===pending)previews.delete(key);});}
          return reply(200,{url:(await previews.get(key)).url,hash:digest,id:record.id,rev:record.rev,title:record.title});
        }
        if(['/api/workspace-artifact','/api/workspace-asset-review','/api/workspace-special','/api/workspace-operation'].includes(url.pathname)){
          const selected=workspaceSource(workspaceSources(),input.module,{write:true});if(selected.adapter)throw new Problem(409,'请从原工作流维护原件');
          const writer=connect(selected.path);
          try{
            const config=loadConfig(selected.path);
            if(url.pathname==='/api/workspace-operation'){const result=writeOperation(selected.path,writer,config,input,workspacePeers(workspaceSources(),selected.id,peers));recordEvent({type:'workflow-operation',module:selected.id,operation:input.operation,id:result.check?.id??result.id,revision:result.check?.rev??result.rev});return reply(200,result);}
            if(url.pathname==='/api/workspace-artifact'){const result=attachArtifact(writer,config,input.record);recordEvent({type:'artifact-attached',module:selected.id,id:result.id,revision:result.rev,requestId:input.record?.requestId});return reply(200,result);}
            if(url.pathname==='/api/workspace-asset-review'){const result=reviewArtifacts(writer,config,input.review);recordEvent({type:'asset-choice-saved',module:selected.id,id:result.id,revision:result.rev,requestId:input.review?.requestId});return reply(200,result);}
            if(input.operation==='beacon')return reply(200,pickBeacon(selected.path,writer,input.data));
            if(input.operation==='harbor-feedback')return reply(200,openHarborFeedback(writer,catalog,config,input.data));
            if(input.operation==='harbor-retest')return reply(200,completeHarborRetest(writer,catalog,config,input.data));
            throw new Problem(404,'未登记该预设操作');
          }finally{writer.close();}
        }
        if(url.pathname==='/api/workspace-save'){
          const selected=workspaceSource(workspaceSources(),input.module,{write:true});
          if(selected.adapter)throw new Problem(409,'原生来源请从原工作流修订');
          const writer=connect(selected.path);
          try{const result=saveProject(selected.path,writer,input.record);recordEvent({type:'record-saved',module:selected.id,task:result.id,revision:result.rev,requestId:input.record?.requestId});return reply(200,result);}finally{writer.close();}
        }
        if(url.pathname==='/api/workspace-layout'){
          const selected=workspaceSource(workspaceSources(),input.module,{write:true});
          if(selected.adapter)throw new Problem(409,'原生来源布局由原工作流维护');
          const writer=connect(selected.path);
          try{return reply(200,saveLayout(writer,loadConfig(selected.path),input,canManage&&selected.id===workspaceHostId));}finally{writer.close();}
        }
        if(['/api/workspace-modules-plan','/api/workspace-modules-apply'].includes(url.pathname)){
          const selected=workspaceSource(workspaceSources(),input.module,{write:true});
          if(!workspaceOptions.manageModules||selected.id!==workspaceHostId||selected.adapter)throw new Problem(403,'模块配置请从原项目的管理入口修改');
          return reply(200,url.pathname.endsWith('-plan')?modulePlan(selected.path,input.preset,input.modules):configure(selected.path,input.plan));
        }
        if(url.pathname==='/api/event'){
          if(!['page-open','review-open','document-open','preview-play'].includes(input.type))throw new Problem(400,'未知观测事件');
          if(input.module)workspaceSource(workspaceSources(),input.module);
          recordEvent({type:input.type,module:input.module,page:String(input.page??'').slice(0,80)});return reply(200,{recorded:true});
        }
        if(['/api/delivery-understood','/api/feedback','/api/feedback-verify'].includes(url.pathname)){
          const selected=workspaceSource(workspaceSources(),input.module??config.projectId,{write:true});
          if(url.pathname.startsWith('/api/feedback')&&!['reviews','tasks'].every(kind=>{const config=loadConfig(selected.path);return config.modules.includes(kind)&&moduleCanWrite(config,kind);}))throw new Problem(409,'原项目的任务或审阅模块尚未启用写入');
          const writer=connect(selected.path);
          try{const result=url.pathname==='/api/feedback'?workspaceFeedback(writer,projectCatalog(catalog,loadConfig(selected.path)),input):url.pathname==='/api/feedback-verify'?verifyFeedback(writer,projectCatalog(catalog,loadConfig(selected.path)),input):acknowledgeDelivery(writer,projectCatalog(catalog,loadConfig(selected.path)),input);
            if(!result.replayed)recordEvent({type:url.pathname==='/api/feedback'?'feedback-saved':url.pathname==='/api/feedback-verify'?'feedback-verified':'delivery-understood',module:selected.id,id:result.id??result.review?.id,task:input.task??result.task.id,revision:result.rev??result.review?.rev??result.acknowledgement.rev});
            return reply(200,result);
          }finally{writer.close();}
        }
        if(url.pathname==='/api/task-control'||url.pathname==='/api/task-next'){
          const {module:moduleId,...operation}=input,selected=workspaceSource(workspaceSources(),moduleId??config.projectId,{write:true}),settings=loadConfig(selected.path);
          if(selected.adapter||!settings.modules.includes('tasks')||!moduleCanWrite(settings,'tasks'))throw new Problem(403,'原项目任务模块尚未启用写入');
          const writer=connect(selected.path);try{const next=url.pathname==='/api/task-next',result=(next?setTaskNext:controlTask)(writer,projectCatalog(catalog,settings),operation);if(!result.replayed)recordEvent({type:next?'task-next':'task-control',module:selected.id,id:result.task.id,revision:result.task.rev,operation:next?operation.target:result.action});return reply(200,result);}finally{writer.close();}
        }
        if(url.pathname===privatePath){
          const owner=draftOwner(req,config.projectId);
          if(!owner)throw new Problem(403,'请从本浏览器重新打开草稿入口');
          if(input.draft?.type==='native-atlas-review')throw new Problem(403,'原资源意见草稿需从其独立来源入口保存');
          return reply(200,writeDraft(root,owner,input,projectCatalog(catalog,config)));
        }
        if(url.pathname==='/api/document')return reply(200,attachDocument(db,config,input));
        if(url.pathname==='/api/srt-run')return reply(200,recordCaption(root,db,input));
        if(url.pathname==='/api/srt-accept')return reply(200,acceptCaption(root,db,input));
        if(url.pathname==='/api/harbor-retest')return reply(200,completeHarborRetest(db,catalog,config,input));
        if(url.pathname==='/api/harbor-feedback')return reply(200,openHarborFeedback(db,catalog,config,input));
        if(url.pathname==='/api/caption-check')return reply(200,runCaptionChecks(root,db));
        if(url.pathname==='/api/level-probe')return reply(200,recordProbe(root,db,input));
        if(url.pathname==='/api/beacon')return reply(200,pickBeacon(root,db,input));
        if(url.pathname==='/api/layout')return reply(200,saveLayout(db,config,input,canManage));
        if(url.pathname==='/api/decide')return reply(200,decide(root,db,peers,input));
        if(url.pathname==='/api/trial')return reply(200,ensureTask(root,db,input));
        if(!config.modules.includes(input?.kind))throw new Problem(409,'当前模块已收起');
        return reply(200,saveProject(root,db,input));
      }
      throw new Problem(404,'入口不存在');
    }catch(error){reply(error.status??500,{error:error.status?error.message:'本地操作失败'});}
  });
  server.on('close',()=>{db.close();for(const pending of previews.values())pending.then(preview=>preview.server.close()).catch(()=>{});});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  return {server,url:'http://127.0.0.1:'+server.address().port+'/open?key='+token};
}
