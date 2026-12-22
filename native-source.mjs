import {readFileSync,realpathSync,existsSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep,extname,dirname,posix} from 'node:path';
import {createHash} from 'node:crypto';
import {Problem} from './store.mjs';
import {discussionBinding,readDiscussions} from './native-discussion.mjs';
import {Marked} from './marked-v17.mjs';
import {documentTasks} from './native-tasks.mjs';
import {progressExcerpts} from './native-progress.mjs';
import {nativeLinkPrefix,readNativeLink,encodeNativeLink,localReferencePath,protectedReferencePath} from './native-link.mjs';
import {markdownText} from './markdown-view.js';
import {sequenceTasks} from './native-sequence.mjs';
import {atlasProjection,atlasAssetId,atlasAssetRecord,atlasAssetSummaries} from './native-atlas.mjs';
import {atlasReviewGrant} from './native-atlas-contract.mjs';
import {progressReferenceBindings} from './native-progress-reference.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const nativeAdapters=['documents','html-demo','brainstorm'];
export function nativePath(root,path) {
  if(typeof path!=='string'||!path||isAbsolute(path))throw new Problem(409,'原生资料需要明确的相对位置');
  const base=realpathSync(root),file=realpathSync(resolve(base,path)),rel=relative(base,file);
  if(!rel||isAbsolute(rel)||rel==='..'||rel.startsWith('..'+sep))throw new Problem(403,'原生资料超出登记范围');
  return file;
}
function bytes(root,path,max=2*1024*1024) {
  const file=nativePath(root,path),stat=statSync(file);
  if(!stat.isFile()||stat.size>max)throw new Problem(413,'原资料不是文件或超过读取范围');
  return readFileSync(file);
}
const json=(root,path)=>JSON.parse(bytes(root,path).toString('utf8').replace(/^\uFEFF/,''));
const defaultDocuments={'project-entry.md':'项目入口','design-baseline.md':'设计底稿','decisions-and-issues.md':'决定与问题','verification-and-delivery.md':'验证与交付'};
export function planNativeSource(root,input) {
  if(!nativeAdapters.includes(input.adapter)||input.write!==false)throw new Problem(400,'原生来源当前经原入口维护，请明确登记为只读');
  const adapter=input.adapter,title=input.title;
  if(typeof title!=='string'||!title.trim()||title.length>180)throw new Problem(400,'请提供原生来源的显示名称');
  const documents=input.documents??(adapter==='html-demo'?Object.entries(defaultDocuments).filter(([path])=>existsSync(resolve(root,path))).map(([path,title])=>({id:path,path,title})):[]);
  if(!Array.isArray(documents)||documents.length>80||new Set(documents.map(item=>item.id)).size!==documents.length)throw new Problem(400,'原文清单需要唯一身份，最多80项');
  for(const item of documents)if(typeof item.id!=='string'||!item.id||typeof item.title!=='string'||item.role!==undefined&&!['progress','entry','content'].includes(item.role)||!['.md','.txt','.json'].includes(extname(item.path).toLowerCase()))throw new Problem(400,'仅登记明确的Markdown、文本或JSON原文及合法用途');else bytes(root,item.path,item.taskAtlas?8*1024*1024:2*1024*1024);
  if(documents.filter(document=>document.taskAtlas).length>1)throw new Problem(409,'同一来源只登记一份资源审阅目录');
  const config={adapter,documents};
  if(input.progressReferences!==undefined)config.progressReferences=progressReferenceBindings({...config,progressReferences:input.progressReferences});
  const atlasReview=atlasReviewGrant({...config,write:input.write,atlasReview:input.atlasReview});
  if(atlasReview)config.atlasReview=atlasReview;
  for(const document of documents)if(document.progressSections!==undefined)progressExcerpts(document,bytes(root,document.path,document.taskAtlas?8*1024*1024:2*1024*1024));
  for(const document of documents)if(document.taskTable||document.taskObject||document.taskSequence||document.taskAtlas){
    if(adapter==='brainstorm')throw new Problem(400,'Brainstorm会话投影与文档任务表请分开登记');
    const projected=sourceDocumentTasks({path:root,documents},document,bytes(root,document.path,document.taskAtlas?8*1024*1024:2*1024*1024),input.owner);
    if(projected.some(task=>documents.some(item=>item.id===task.id)))throw new Problem(409,'原文和任务表身份冲突');
  }
  if(adapter==='html-demo') {
    const state=json(root,'project-state.json');
    if(state.schema_version!==2||typeof state.project_name!=='string')throw new Problem(409,'项目状态不符合当前HTML项目合同');
    config.projectName=state.project_name;
  }
  if(adapter==='brainstorm') {
    config.discussionRoot=input.discussionRoot??'workspace/sessions';
    config.own=input.own===true;config.sessions=input.sessions??[];
    readDiscussions(discussionBinding(root,nativePath(root,config.discussionRoot),config.sessions,config.own));
  }
  return {...config,title,id:'native:'+hash(realpathSync(root)).slice(0,32)};
}
function sourceAtlas(source,document,content,owner=source.owner||'原资源owner'){
 const result=atlasProjection(document,content,path=>bytes(source.path,path),owner);
 if(result.items.some(item=>source.documents.some(documentEntry=>documentEntry.id===atlasAssetId(document,item.asset.id))))throw new Problem(409,'原资源与已登记原文身份冲突');
 for(const input of result.inputs)if(hash(bytes(source.path,input.path,input.path===document.path?8*1024*1024:2*1024*1024))!==input.hash)throw new Problem(409,'原资源目录或依赖正在更新，请重新读取');
 return result;
}
export function nativeAtlasState(source,documentId){
  const document=source.documents?.find(item=>item.id===documentId&&item.taskAtlas);
  if(!document)throw new Problem(404,'原资源审阅目录未登记');
  return sourceAtlas(source,document,bytes(source.path,document.path,8*1024*1024));
}
function sourceDocumentTasks(source,document,content,owner=source.owner||'原项目owner',cache){
 if(document.taskAtlas)return sourceAtlas(source,document,content,owner).tasks;
 if(!document.taskSequence)return documentTasks(document,content,owner);
 const state=source.documents.find(item=>item.id===document.taskSequence?.stateDocument);
 if(!state)throw new Problem(409,'原顺序状态文档未明确登记');
 const observed=cache?.get(state.id)??bytes(source.path,state.path),tasks=sequenceTasks(document,content,owner,state,observed);
 if(!content.equals(bytes(source.path,document.path,document.taskAtlas?8*1024*1024:2*1024*1024))||!observed.equals(bytes(source.path,state.path)))throw new Problem(409,'原顺序输入或状态正在更新，请重读');
 return tasks;
}
function binding(source){return discussionBinding(source.path,nativePath(source.path,source.discussionRoot),source.sessions,source.own);}
export function nativeBuild(source) {
  const stateBytes=bytes(source.path,'project-state.json'),state=JSON.parse(stateBytes.toString('utf8').replace(/^\uFEFF/,''));
  if(state.schema_version!==2||state.project_name!==source.projectName)throw new Problem(409,'项目原生身份或合同已改变');
  const selected=json(source.path,'builds/current.json');
  const artifact=bytes(source.path,selected.artifact?.file,32*1024*1024);
  const manifestPath=relative(source.path,resolve(dirname(nativePath(source.path,selected.artifact.file)),'build.json'));
  const manifest=bytes(source.path,manifestPath),receipt=JSON.parse(manifest.toString('utf8'));
  const digest=hash(artifact);
  if(!receipt.source?.configuration||!Array.isArray(receipt.source?.files)||hash(JSON.stringify({configuration:receipt.source.configuration,files:receipt.source.files}))!==receipt.source.sha256)throw new Problem(409,'构建来源清单不完整或摘要不符');
  if(selected.schema_version!==1||receipt.schema_version!==1||selected.id!==state.build?.id||receipt.id!==selected.id||selected.manifest_sha256!==hash(manifest)||digest!==selected.artifact.sha256||digest!==state.build.artifact?.sha256||selected.artifact.file!==state.build.artifact?.file||receipt.artifact?.sha256!==digest||receipt.artifact.bytes!==artifact.length||receipt.artifact.file!=='game.html')throw new Problem(409,'已选构建、原项目状态、清单或产物字节不一致');
  if(!stateBytes.equals(bytes(source.path,'project-state.json'))||JSON.stringify(selected)!==JSON.stringify(json(source.path,'builds/current.json')))throw new Problem(409,'已选构建正在更新，请重新核对');
  return {bytes:artifact,hash:digest,id:selected.id,file:selected.artifact.file,state,stateHash:hash(stateBytes)};
}
export function nativeSnapshot(source) {
  if(realpathSync(source.path)!==source.path)throw new Problem(409,'原生来源位置已改变，请重新核对登记');
  const warnings=[],contents=new Map();
  const documents=source.documents.map(item=>{
    try{const content=bytes(source.path,item.path,item.taskAtlas?8*1024*1024:2*1024*1024);contents.set(item.id,content);return {...item,kind:'原文',rev:hash(content),note:'',lazy:true,format:extname(item.path).toLowerCase()==='.md'?'markdown':'text'};}
    catch(error){warnings.push({id:item.id,detail:error.message});return {...item,kind:'原文',rev:null,note:'',lazy:true,unavailable:true};}
  });
  const result={documents,tasks:[],reviews:[],progressKnown:false,taskCoverage:'当前登记未配置任务映射，原项目全部任务覆盖未知',nativeFacts:[],warnings,enabledModules:[],writable:false,adapter:source.adapter,linkedDocuments:source.adapter!=='brainstorm'||source.own===true,...(source.documents.some(document=>document.taskAtlas)?{nativeAssetLibrary:true}:{})};
  result.progressDocument=documents.find(item=>item.role==='progress'&&!item.unavailable)??null;
  result.progressExcerpts=[];
  for(const document of source.documents.filter(item=>item.progressSections!==undefined)){
    if(!contents.has(document.id))continue;
    try{result.progressExcerpts.push(...progressExcerpts(document,contents.get(document.id)));}
    catch(error){warnings.push({id:document.id,detail:error.message});}
  }
  const taskDocuments=source.documents.filter(item=>item.taskTable||item.taskObject||item.taskSequence||item.taskAtlas);
  if(taskDocuments.length){
    for(const document of taskDocuments)try{if(contents.has(document.id)){if(document.taskAtlas){const atlas=sourceAtlas(source,document,contents.get(document.id));result.tasks.push(...atlas.tasks);result.atlasProgress=atlas.summary;result.nativeAssets=atlasAssetSummaries(document,atlas);}else result.tasks.push(...sourceDocumentTasks(source,document,contents.get(document.id),source.owner||'原项目owner',contents));}}catch(error){warnings.push({id:document.id,detail:error.message});}
    result.taskCoverage=(taskDocuments.some(item=>item.taskSequence)?'已读取':'已接入')+taskDocuments.length+'处明确任务来源、'+result.tasks.length+'项'+(taskDocuments.some(item=>item.taskSequence)?'；顺序任务按原条目统计，阶段不代表当前执行或入库采用':'')+'；整项目任务覆盖仍未知';
  }
  if(result.atlasProgress)result.taskCoverage='原资源当前待审候选 '+result.atlasProgress.reviewCandidates+' 项；仅已登记catalog及发布清单，不代表项目全部任务、媒体核验或工程安装';
  if(source.adapter==='html-demo') {
    const state=json(source.path,'project-state.json');
    if(state.project_name!==source.projectName||state.schema_version!==2)throw new Problem(409,'项目原生身份或合同已改变');
    result.nativeFacts=[['阶段',state.stage],['核心玩法认可',state.recognition?.status??'unknown'],['交接',state.handoff?.status??'unknown']];
    result.documents.push({id:'project-state',title:'项目原生状态',kind:'原生JSON',rev:hash(bytes(source.path,'project-state.json')),lazy:true,format:'json'});
    result.nativeIssues=state.issues??[];
    try{const build=nativeBuild(source);result.selectedBuild={id:build.id,hash:build.hash,label:'当前已选构建，认可状态沿原记录'};}
    catch(error){warnings.push({id:'selected-build',detail:error.message});}
  }
  if(source.adapter==='brainstorm') {
    const index=readDiscussions(binding(source),null,{continuations:true});
    warnings.push(...index.warnings);
    result.runs=index.sessions;
    const states={open:['进行中','讨论中'],paused:['待处理','已暂停'],converged:['进行中','已收敛'], 'handoff-ready':['进行中','待交接'],closed:['已完成','会话已关闭']};
    result.tasks=index.sessions.flatMap(row=>{
      if(!states[row.status]){warnings.push({id:row.id,detail:'原生会话状态未识别：'+row.status});return [];}
      const [state,phase]=states[row.status];
      return [{id:row.id,title:row.title,kind:'native-run',rev:row.revision??null,state,phase,sourceStatus:row.status,nativeRun:true,owner:source.owner||'原工作流owner',note:'读取原会话状态，不代表Agent正在执行、用户审阅或项目采用。',continuation:row.continuation??{status:row.status==='closed'?'archived':'not_recorded'},sourceDocument:'session:'+row.id,sourceDocumentRev:row.continuation?.recordHash??null,refs:[]}];
    });
    result.progressKnown=result.tasks.length===index.sessions.length&&index.indexHealth!=='degraded';
    result.nativeFacts=[['会话',String(index.sessions.length)],['索引',index.indexHealth??'按授权范围读取']];
    result.documents.push(...index.sessions.map(row=>({id:'session:'+row.id,title:row.title,kind:'原生会话',rev:null,lazy:true,note:'原状态 '+row.status+' / 状态序号 '+row.revision})));
    if(index.indexHealth==='degraded')warnings.push({id:'discussion-index',detail:'原生索引仅列出部分会话，请由原owner恢复'});
    result.taskCoverage='统计单元为原生会话；保留开放、暂停、收敛、待交接与关闭，不视为用户审阅或项目采用';
  }
  return result;
}
export function nativeRecord(source,id,revision,{refreshLinked=false}={}) {
  if(typeof id!=='string'||!id)throw new Problem(400,'请提供原文身份');
  if(realpathSync(source.path)!==source.path)throw new Problem(409,'原生来源位置已改变');
  if(source.adapter==='html-demo'){const state=json(source.path,'project-state.json');if(state.schema_version!==2||state.project_name!==source.projectName)throw new Problem(409,'项目原生身份或合同已改变');}
  if(id.startsWith(nativeLinkPrefix))return linkedRecord(source,id,revision,refreshLinked);
  if(refreshLinked)throw new Problem(400,'重新核对引用仅用于原文引用路径');
  if(id.startsWith('asset:')&&!source.documents.some(document=>document.id===id)){
    const document=source.documents.find(document=>document.taskAtlas&&id.startsWith('asset:'+encodeURIComponent(document.id)+':'));
    if(!document)throw new Problem(404,'原资源目录未登记');
    const atlas=sourceAtlas(source,document,bytes(source.path,document.path,8*1024*1024)),item=atlas.items.find(item=>atlasAssetId(document,item.asset.id)===id);
    if(!item)throw new Problem(404,'原资源登记中未找到该编号');
    if(revision&&revision!==atlas.revision)throw new Problem(409,'原资源来源已有新版，所选历史字节当前不可取回');
    return atlasAssetRecord(document,item,atlas.revision,source.owner||'原资源owner');
  }
  if(id.startsWith('task:')&&!source.documents.some(document=>document.id===id)){
    const task=source.documents.filter(item=>(item.taskTable||item.taskObject||item.taskSequence||item.taskAtlas)&&id.startsWith('task:'+encodeURIComponent(item.id)+':')).flatMap(document=>sourceDocumentTasks(source,document,bytes(source.path,document.path,document.taskAtlas?8*1024*1024:2*1024*1024))).find(item=>item.id===id);
    if(!task)throw new Problem(404,'原任务来源中未找到该编号');
    if(revision&&revision!==task.rev)throw new Problem(409,'原任务来源已有新版，所选历史字节当前不可取回');
    return task;
  }
  let content,format='text',title,sourcePath,originalHash;
  if(source.adapter==='brainstorm'&&id.startsWith('session:')) {
    const {record}=readDiscussions(binding(source),id.slice(8));
    content=Buffer.from(record.content);format='markdown';title=record.title;originalHash=record.hash;
    sourcePath=posix.join(source.discussionRoot.replaceAll('\\','/'),record.relativePath);
  }else{
    const item=source.documents.find(item=>item.id===id)??(source.adapter==='html-demo'&&id==='project-state'?{path:'project-state.json',title:'项目原生状态'}:null);
    if(!item)throw new Problem(404,'原文未登记');
    content=bytes(source.path,item.path,item.taskAtlas?8*1024*1024:2*1024*1024);format=extname(item.path).toLowerCase()==='.md'?'markdown':extname(item.path).toLowerCase()==='.json'?'json':'text';title=item.title;sourcePath=item.path;
  }
  const rev=originalHash??hash(content);
  if(revision&&revision!==rev)throw new Problem(409,'原文已有新版，所选历史字节当前无法从来源取回，请重新打开当前原文');
  return {id,title,kind:'原文',rev,note:content.toString('utf8').replace(/^\uFEFF/,''),format,sourcePath,native:true,readOnly:true,refs:[]};
}
function linkedRecord(source,id,revision,refreshLinked){
  let input;try{input=readNativeLink(id);}catch{throw new Problem(400,'原引用身份无效或超过单次阅读范围');}
  if(refreshLinked&&revision)throw new Problem(400,'重新核对引用不能同时请求旧正文');
  const root=nativeRecord(source,input.root),basis={v:1,root:input.root,rootRev:root.rev,trail:[]},ancestors=[],seen=[];
  function readLink(path){
    try{
      const file=nativePath(source.path,path),canonical=relative(realpathSync(source.path),file).replaceAll('\\','/');
      const registered=source.documents.some(document=>{try{return nativePath(source.path,document.path)===file;}catch{return false;}})||source.adapter==='html-demo'&&path==='project-state.json';
      if(!registered&&(source.adapter==='brainstorm'&&!source.own||protectedReferencePath(path)||protectedReferencePath(canonical)||!['.md','.txt'].includes(extname(path).toLowerCase())))throw new Problem(403,'该附文需要由原owner明确登记读取范围');
      return bytes(source.path,path);
    }catch(error){if(error instanceof Problem)throw error;throw new Problem(404,'原引用文件暂不可读，请从原项目核对');}
  }
  let parent=root,drifted=root.rev!==input.rootRev,total=Buffer.byteLength(root.note,'utf8');
  for(const step of input.trail){
    if(parent.format!=='markdown')throw new Problem(403,'引用不在Markdown原文范围');
    const parser=new Marked(),links=new Set();parser.walkTokens(parser.lexer(parent.note),token=>{if(token.type==='link')links.add(token.href);});
    if(!links.has(step.href))throw new Problem(403,'原引用已撤回或不再属于当前可见原文');
    const path=localReferencePath(parent.sourcePath,step.href);if(!path)throw new Problem(403,'原引用超出登记来源或不是本地文件');
    const content=readLink(path);
    total+=content.length;if(total>16*1024*1024)throw new Problem(413,'引用展开超过16MiB单次读取范围');
    drifted||=parent.rev!==step.parentRev;
    ancestors.push({id:parent.id,title:parent.title,sourcePath:parent.sourcePath,rev:parent.rev});
    basis.trail.push({href:step.href,parentRev:parent.rev});
    const format=extname(path).toLowerCase()==='.md'?'markdown':extname(path).toLowerCase()==='.json'?'json':'text',note=content.toString('utf8').replace(/^\uFEFF/,'');
    const heading=format==='markdown'?new Marked().lexer(note).find(token=>token.type==='heading'):null,title=heading?markdownText(heading.tokens):posix.basename(path);
    parent={id:encodeNativeLink(basis),title,kind:'原文',rev:hash(content),note,format,sourcePath:path,native:true,readOnly:true,refs:[]};seen.push({path,rev:parent.rev});
  }
  if(nativeRecord(source,input.root).rev!==root.rev||seen.some(row=>hash(readLink(row.path))!==row.rev))throw new Problem(409,'原引用正在更新，请重新读取');
  if(drifted&&!refreshLinked)throw new Problem(409,'引用所在原文已更新，请明确重新核对引用');
  if(revision&&revision!==parent.rev)throw new Problem(409,'原文已有新版，所选历史字节当前无法从来源取回，请重新打开当前原文');
  return {...parent,linkBasis:basis,linkAncestors:ancestors};
}
export function nativeMedia(source,id,revision,href) {
  const record=nativeRecord(source,id,revision);
  let path,atlasFile;
  if(record.nativeAtlas){
    atlasFile=record.atlasCandidate.files.find(file=>file.path===href);if(!atlasFile)throw new Problem(404,'图片不属于所选原资源版本');path=href;
  }else{
    if(record.format!=='markdown'||!record.sourcePath||typeof href!=='string'||/^[a-z][a-z0-9+.-]*:/i.test(href)||href.startsWith('//'))throw new Problem(404,'图片不在当前原文范围');
    const parser=new Marked(),references=new Set();parser.walkTokens(parser.lexer(record.note),token=>{if(token.type==='image')references.add(token.href);});
    if(!references.has(href))throw new Problem(404,'图片未被当前原文引用');
    let reference=href.split(/[?#]/,1)[0];try{reference=decodeURIComponent(reference);}catch{}reference=reference.replaceAll('\\','/');
    if(isAbsolute(reference))throw new Problem(403,'图片引用超出登记范围');path=posix.normalize(posix.join(posix.dirname(record.sourcePath),reference));
  }
  const canonical=relative(realpathSync(source.path),nativePath(source.path,path)).replaceAll('\\','/');
  if(record.linkBasis&&(protectedReferencePath(path)||protectedReferencePath(canonical)))throw new Problem(403,'附文图片位于未开放目录');
  if(source.adapter==='brainstorm'&&!source.own){
    const directory=source.discussionRoot.replaceAll('\\','/');
    if(canonical.startsWith(directory+'/')){
      const visible=readDiscussions(binding(source)).sessions,allowed=visible.some(row=>{const {record:session}=readDiscussions(binding(source),row.id);return canonical.startsWith(posix.dirname(posix.join(directory,session.relativePath))+'/');});
      if(!allowed)throw new Problem(403,'图片所属讨论不可用或未共享');
    }
  }
  const content=bytes(source.path,path,8*1024*1024);
  if(atlasFile&&hash(content)!==atlasFile.sha256)throw new Problem(409,'原资源文件与候选SHA256不符，请回原工作台核对');
  const types=[['image/png',content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))],['image/jpeg',content[0]===255&&content[1]===216],['image/gif',content.subarray(0,3).toString()==='GIF'],['image/webp',content.subarray(0,4).toString()==='RIFF'&&content.subarray(8,12).toString()==='WEBP']];
  const type=types.find(([,matches])=>matches)?.[0];
  if(!type)throw new Problem(415,'当前仅内嵌PNG、JPEG、GIF或WebP原图');
  nativeRecord(source,id,revision);
  return {bytes:content,type};
}
export function nativeHealth(source) {
  try{const view=nativeSnapshot(source);return {ok:!view.warnings.length,checks:[{name:'native-source',ok:!view.warnings.length}],issues:view.warnings.map(issue=>({check:'native-source',detail:issue.detail,recovery:'由原来源owner核对该原件、构建或索引，再重新读取。'})),outsideScope:['未展开的原文引用','原项目完整健康合同','人工认可与实际效果',...(view.atlasProgress?['未请求预览的资源媒体字节','资源工程安装与项目验收']:[])]};}
  catch(error){return {ok:false,checks:[{name:'native-source',ok:false}],issues:[{check:'native-source',detail:error.message,recovery:'核对原生身份、位置和合同，不复制数据绕过故障。'}]};}
}
