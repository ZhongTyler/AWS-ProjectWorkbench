import {readFileSync,realpathSync,statSync} from 'node:fs';
import {resolve,relative,isAbsolute,basename,extname,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {catalog,loadConfig} from './instance.mjs';
import {inspectSources} from './install-plan.mjs';
import {save,read,Problem} from './store.mjs';

const hash=data=>createHash('sha256').update(data).digest('hex');
const ref=row=>({id:row.id,rev:row.rev});
export function suggestResearchMap(root){
  const paths=inspectSources(root).filter(p=>p.endsWith('.md'));
  const choices=key=>paths.filter(p=>basename(p,'.md')===key);
  const questions=choices('研究问题'),drafts=choices('研究草稿'),sources=paths.filter(p=>/^观察[-_\d一二三]*\.md$/.test(basename(p)));
  if(questions.length!==1||drafts.length!==1||!sources.length)throw new Problem(409,'请以 JSON 指定 question、draft 和 sources 的项目内 Markdown 路径');
  return {question:questions[0],draft:drafts[0],sources};
}
function selectFile(root,kind,selection){
  const name=typeof selection==='string'?selection:selection?.path;
  const paragraph=typeof selection==='object'?selection?.paragraph:null;
  if(typeof name!=='string'||!name||isAbsolute(name)||extname(name).toLowerCase()!=='.md'||name.split(/[\\/]/).some(p=>!p||p==='.'||p==='..'||p.startsWith('.'))||name.includes(':'))throw new Problem(400,'来源必须是项目内的 Markdown 相对路径');
  const path=realpathSync(resolve(root,name)),rel=relative(realpathSync(root),path);
  if(!rel||rel.startsWith('..'+sep)||isAbsolute(rel)||['workbench','project-data'].includes(rel.split(sep)[0].toLowerCase()))throw new Problem(400,'来源须位于项目原资料目录');
  if(!statSync(path).isFile()||statSync(path).size>96000)throw new Problem(400,'单份 Markdown 上限为 96 KB');
  const bytes=readFileSync(path),raw=bytes.toString('utf8').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const title=(raw.match(/^#\s+(.+)$/m)?.[1]??basename(name,'.md')).trim();
  const blocks=raw.split(/\n[ \t]*\n/).map(b=>b.replace(/^#{1,6}\s+.*(?:\n|$)/gm,'').trim()).filter(Boolean);
  if(paragraph!=null&&(!Number.isSafeInteger(paragraph)||paragraph<1||paragraph>blocks.length))throw new Problem(400,'段号超出原文范围');
  const note=paragraph!=null?blocks[paragraph-1]:raw.trim();if(!note||note.length>30000)throw new Problem(400,'摘录为空或过长，请指定段号');
  const sourcePath=rel.split(sep).join('/'),locator={path:sourcePath,paragraph:paragraph??null};
  const id='rfile:'+kind+':'+hash(JSON.stringify(locator)).slice(0,32);
  return {id,kind,title,note,locator,bytes,hash:hash(bytes)};
}
function inspect(root,db,mapping){
  const c=loadConfig(root);
  if(c.preset!=='research'||!['questions','sources','drafts'].every(k=>c.modules.includes(k)))throw new Problem(409,'请启用研究预设的问题、来源和稿件模块');
  const m=mapping??suggestResearchMap(root);
  if(!Array.isArray(m.sources)||!m.sources.length||m.sources.length>32)throw new Problem(400,'请选择 1–32 处原始依据');
  const files=[selectFile(root,'questions',m.question),...m.sources.map(s=>selectFile(root,'sources',s)),selectFile(root,'drafts',m.draft)];
  if(new Set(files.map(f=>f.id)).size!==files.length)throw new Problem(400,'来源及段号重复');
  const assets=files.map(f=>({id:f.id,kind:f.kind,...f.locator,hash:f.hash,current:read(db,f.id)?.rev??0}));
  const input=hash(JSON.stringify([c.projectId,assets.map(({current,...a})=>a)]));
  return {files,assets,input,preview:hash(JSON.stringify([input,assets.map(a=>a.current)]))};
}
export function planResearchFiles(root,db,mapping){
  const {assets,preview}=inspect(root,db,mapping);return {assets,preview};
}
export function applyResearchFiles(root,db,mapping,expected){
  db.exec('BEGIN IMMEDIATE');
  try{
    const {files,assets,input,preview}=inspect(root,db,mapping);
    db.exec('CREATE TABLE IF NOT EXISTS research_sync(preview TEXT PRIMARY KEY,input TEXT NOT NULL,result TEXT NOT NULL)');
    const previous=db.prepare('SELECT input,result FROM research_sync WHERE preview=?').get(expected??'');
    if(previous&&previous.input===input){
      const result=JSON.parse(previous.result);
      if(result.every(r=>read(db,r.id)?.rev===r.rev)){db.exec('COMMIT');return result;}
    }
    if(expected!==preview)throw new Problem(409,'来源或已登记修订有变化，请重新预览');
    const records=[];
    for(const [i,file] of files.entries()){
      const old=read(db,file.id),refs=file.kind==='drafts'?records.map(ref):[];
      if(old?.artifact?.hash===file.hash&&JSON.stringify(old.refs)===JSON.stringify(refs)){records.push(old);continue;}
      records.push(save(db,catalog,{id:file.id,kind:file.kind,expected:assets[i].current,requestId:'research-sync:'+preview+':'+i,
        patch:{title:file.title,note:file.note,refs,sourceLocator:file.locator}},
        {imported:true,attachment:{name:basename(file.locator.path),hash:file.hash,bytes:file.bytes}}));
    }
    const result=records.map(ref);
    db.prepare('INSERT OR REPLACE INTO research_sync VALUES(?,?,?)').run(preview,input,JSON.stringify(result));
    db.exec('COMMIT');return result;
  }catch(e){db.exec('ROLLBACK');throw e;}
}
