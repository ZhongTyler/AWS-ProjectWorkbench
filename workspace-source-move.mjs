import {createHash,randomUUID} from 'node:crypto';
import {lstatSync,realpathSync,readFileSync,statSync} from 'node:fs';
import {resolve,relative,dirname,basename,isAbsolute,sep} from 'node:path';
import {connect,Problem} from './store.mjs';
import {loadConfig} from './instance.mjs';
import {registeredWorkspaceSources,readWorkspaceRegistry} from './workspace-registry.mjs';
import {nativePath,planNativeSource,nativeBuild,nativeAtlasState} from './native-source.mjs';
import {discussionBinding,readDiscussions} from './native-discussion.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const digest=value=>hash(JSON.stringify(value));
const json=value=>JSON.parse(value.toString('utf8').replace(/^\uFEFF/,''));
function absent(path){try{lstatSync(path);return false;}catch(error){if(error.code==='ENOENT')return true;throw new Problem(409,'无法确认目录不存在，请核对原位置权限');}}
function inside(base,path){const rel=relative(base,path);return !rel||!isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);}
function overlapsHost(host,from,to){return inside(from,host)||inside(to,host)||['workbench','project-data'].some(name=>inside(resolve(host,name),to)||inside(to,resolve(host,name)));}
function destination(root,path){
 if(typeof path!=='string'||!path.trim())throw new Problem(400,'请指定迁移后的完整目录位置');
 const lexical=resolve(root,path),parent=realpathSync(dirname(lexical));
 if(!statSync(parent).isDirectory())throw new Problem(409,'目标父目录不可用');
 return {path:resolve(parent,basename(lexical)),parent};
}
function sourceAt(root,registry,id){
 const source=registry.sources.find(source=>source.id===id);
 if(!source?.adapter)throw new Problem(409,'迁移入口只适用于已登记原生来源；已安装实例沿原projectId登记');
 return {entry:source,path:resolve(realpathSync(root),source.path)};
}
function witnesses(source){
 const root=source.path,files=new Map();let total=0;
 const add=(path,max=2*1024*1024)=>{
  const file=nativePath(root,path),canonical=relative(realpathSync(root),file).replaceAll('\\','/');
  if(files.has(canonical))return;
  const stat=statSync(file);if(!stat.isFile()||stat.size>max||files.size>=256||total+stat.size>64*1024*1024)throw new Problem(413,'迁移核对超出256文件／64MiB范围，请由来源主责收窄登记');
  const bytes=readFileSync(file);if(bytes.length!==stat.size||bytes.length>max||total+bytes.length>64*1024*1024)throw new Problem(409,'原文件正在更新或超出核对范围');
  total+=bytes.length;files.set(canonical,{path:canonical,bytes:bytes.length,sha256:hash(bytes)});
 };
 planNativeSource(root,{...source,write:false});
 for(const document of source.documents){add(document.path,document.taskAtlas?8*1024*1024:undefined);if(document.taskAtlas)for(const input of nativeAtlasState(source,document.id).inputs)add(input.path,input.path===document.path?8*1024*1024:undefined);}
 if(source.adapter==='html-demo'){
  add('project-state.json');
  if(absent(resolve(root,'builds/current.json')))files.set('builds/current.json',{path:'builds/current.json',missing:true});
  else{
   add('builds/current.json');const current=json(readFileSync(nativePath(root,'builds/current.json'))),build=nativeBuild(source);
   add(build.file,32*1024*1024);add(relative(root,resolve(dirname(nativePath(root,current.artifact.file)),'build.json')));
  }
 }
 if(source.adapter==='brainstorm'){
  const binding=discussionBinding(root,nativePath(root,source.discussionRoot),source.sessions,source.own),allowed=readDiscussions(binding).sessions;
  add(relative(root,resolve(binding.root,'index.json')));
  const index=json(readFileSync(nativePath(root,relative(root,resolve(binding.root,'index.json')))));
  for(const row of allowed){
   const item=index.sessions.find(item=>item.session_id===row.id),dir=nativePath(binding.root,item.relative_path),statePath=relative(root,resolve(dir,'session-state.json'));
   add(statePath);const state=json(readFileSync(nativePath(root,statePath)));add(relative(root,nativePath(dir,state.record_path)));
  }
 }
 if(!files.size)throw new Problem(409,'原来源没有可核对的已登记文件，不能保留身份迁移');
 const result=[...files.values()].sort((a,b)=>a.path.localeCompare(b.path));
 // No path supplied by a saved plan is used to read a file at apply time.
 for(const row of result)if(row.missing?!absent(resolve(root,row.path)):hash(readFileSync(nativePath(root,row.path)))!==row.sha256)throw new Problem(409,'原来源正在更新，请暂停来源写入后重新预览');
 return result;
}
const seal=plan=>digest(Object.fromEntries(Object.entries(plan).filter(([key])=>key!=='preview')));
export function planWorkspaceSourceMove(root,input){
 const registry=registeredWorkspaceSources(root),{entry,path:from}=sourceAt(root,registry,input?.sourceId);
 if(realpathSync(from)!==from||!statSync(from).isDirectory())throw new Problem(409,'原目录身份漂移，请先恢复原登记位置');
 const target=destination(root,input?.destination),host=realpathSync(root);
 if(inside(from,target.path)||inside(target.path,from)||overlapsHost(host,from,target.path)||!absent(target.path)||registry.sources.some(source=>resolve(host,source.path)===target.path))throw new Problem(409,'迁移目标已存在、重叠宿主或来源，或已被其他来源登记');
 const requestId=input.requestId??randomUUID();if(typeof requestId!=='string'||!requestId.trim()||requestId.length>150)throw new Problem(400,'请求标识无效');
 const plan={schema:1,operation:'native-source-relocation',hostProjectId:registry.hostProjectId,expected:registry.revision,requestId,source:entry,fromPath:from,toPath:target.path,targetParent:target.parent,witnesses:witnesses({...entry,path:from}),coverage:'仅核对已登记文档、资源目录依赖、授权讨论正文及当前HTML构建；不证明整目录所有文件完整，也不移动文件或写原来源'};
 return {...plan,preview:seal(plan)};
}
export function applyWorkspaceSourceMove(root,plan){
 if(plan?.schema!==1||plan.operation!=='native-source-relocation'||typeof plan.preview!=='string'||seal(plan)!==plan.preview||typeof plan.requestId!=='string'||!plan.requestId.trim()||plan.requestId.length>150)throw new Problem(400,'请提供完整且未改动的原来源迁移预览');
 const db=connect(root),config=loadConfig(root),requestDigest=digest(['native-source-relocation',plan]);db.exec('BEGIN IMMEDIATE');
 try{
  const prior=db.prepare('SELECT digest,result FROM receipts WHERE key=?').get(plan.requestId);
  if(prior){if(prior.digest!==requestDigest)throw new Problem(409,'此请求标识已用于其他改动');db.exec('COMMIT');return {...JSON.parse(prior.result),replayed:true};}
  const current=readWorkspaceRegistry(db,config.projectId),{entry,path:from}=sourceAt(root,current,plan.source?.id),host=realpathSync(root);
  if(plan.hostProjectId!==config.projectId||plan.expected!==current.revision||digest(entry)!==digest(plan.source)||from!==plan.fromPath)throw new Problem(409,'原登记或修订已变化，请重新预览');
  if(!absent(from))throw new Problem(409,'原目录仍存在；请由来源主责完成移动后再应用，不能用复制替代身份迁移');
  const target=destination(root,plan.toPath);
  if(target.path!==plan.toPath||target.parent!==plan.targetParent||inside(from,target.path)||inside(target.path,from)||overlapsHost(host,from,target.path)||current.sources.some(source=>source.id!==entry.id&&resolve(host,source.path)===target.path)||realpathSync(target.path)!==target.path||!statSync(target.path).isDirectory())throw new Problem(409,'迁移目标位置、父目录或来源边界已变化');
  if(digest(witnesses({...entry,path:target.path}))!==digest(plan.witnesses))throw new Problem(409,'迁移后文件与原预览不一致，请保全原件并核对');
  const toPath=relative(host,target.path),sources=current.sources.map(source=>source.id===entry.id?{...source,path:toPath,nativeIdentity:{schema:1,id:source.id,receipt:plan.requestId}}:source);
  const result={schema:4,hostProjectId:config.projectId,revision:current.revision+1,sources,connections:current.connections};
  const receipt={...result,relocation:{schema:1,sourceId:entry.id,fromPath:entry.path,toPath,witnessSha256:digest(plan.witnesses),filesystemMoves:0,originalSourceWrites:0}};
  db.prepare("UPDATE workspace_configuration SET rev=?,data=? WHERE slot='sources'").run(result.revision,JSON.stringify(result));
  db.prepare('INSERT INTO receipts VALUES(?,?,?)').run(plan.requestId,requestDigest,JSON.stringify(receipt));
  db.exec('COMMIT');return receipt;
 }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error;}finally{db.close();}
}
