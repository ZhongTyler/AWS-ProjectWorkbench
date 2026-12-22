import {readFileSync,existsSync,realpathSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {DatabaseSync} from 'node:sqlite';
export function selected(root) {
  const wb=join(root,'workbench'),file=join(wb,'release.json');
  const state=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):{generation:'original',revision:0};
  if(state.generation!=='original'&&!/^[0-9a-f]{64}$/.test(state.generation))throw Error('版本指针无效');
  return {state,dir:state.generation==='original'?join(wb,'runtime'):join(wb,'releases',state.generation)};
}
export async function compatibleServeArguments(root,args){
  if(args.includes('--legacy')||args.includes('--item'))return args;
  const file=join(root,'project-data/workbench.sqlite');if(!existsSync(file))return args;
  const db=new DatabaseSync(file,{readOnly:true});let schema=1,nativeAtlas=false,nativeAtlasReview=false,nativeProgressReferences=false;
  try{if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='workspace_configuration'").get()){const row=db.prepare("SELECT data FROM workspace_configuration WHERE slot='sources'").get();if(row){const registry=JSON.parse(row.data);schema=registry.schema;nativeProgressReferences=registry.sources?.some(source=>source.progressReferences?.length)===true;nativeAtlasReview=registry.sources?.some(source=>source.atlasReview!==undefined)===true;nativeAtlas=registry.sources?.some(source=>source.documents?.some(document=>document.taskAtlas!==undefined))===true;}}}finally{db.close();}
  let nativeAtlasForms=nativeAtlasReview;
  const draftsFile=join(root,'workbench/.private/drafts.sqlite');
  if(existsSync(draftsFile)){
    const drafts=new DatabaseSync(draftsFile,{readOnly:true});
    try{if(drafts.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='drafts'").get())nativeAtlasForms||=Boolean(drafts.prepare("SELECT 1 FROM drafts WHERE owner LIKE 'forms:%' AND CASE WHEN json_valid(body) THEN json_extract(body,'$.type') END='native-atlas-review' LIMIT 1").get());}finally{drafts.close();}
  }
  if(schema<=1&&!nativeAtlas&&!nativeAtlasReview&&!nativeAtlasForms&&!nativeProgressReferences)return args;
  const runtime=await import(pathToFileURL(join(selected(root).dir,'server.mjs')).href);
  return schema>(runtime.serverCapabilities?.sourceRegistry??1)||nativeAtlas&&runtime.serverCapabilities?.nativeAtlas!==1||nativeAtlasReview&&runtime.serverCapabilities?.nativeAtlasReview!==1||nativeAtlasForms&&runtime.serverCapabilities?.nativeAtlasReviewForm!==1||nativeProgressReferences&&runtime.serverCapabilities?.nativeProgressReferences!==1?[...args,'--legacy']:args;
}
if(process.argv[1]&&realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))){
  const [cmd,root,...args]=process.argv.slice(2);
  if(!cmd||!root)throw Error('需要动作和项目目录');
  const forwarded=cmd==='serve'?await compatibleServeArguments(resolve(root),args):args;
  if(forwarded!==args)process.stderr.write('当前运行时不支持已登记的工作区功能，已打开本项目原界面；来源和业务数据保留，升级后恢复工作区视图。\n');
  const result=spawnSync(process.execPath,[join(selected(resolve(root)).dir,'cli.mjs'),cmd,root,...forwarded],{stdio:'inherit'});
  if(result.error)throw result.error;process.exitCode=result.status??1;
}
