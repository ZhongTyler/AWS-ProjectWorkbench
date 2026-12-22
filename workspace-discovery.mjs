import {existsSync,readFileSync,readdirSync,realpathSync,statSync} from 'node:fs';
import {resolve,join,relative,isAbsolute,sep,basename} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Problem} from './store.mjs';
import {loadConfig} from './instance.mjs';

// Discovery reads only project entry files. The returned proposal is not applied.
const entries=[['NOW.md','当前进度','progress'],['project-entry.md','项目入口','entry'],['README.md','使用与内容入口','entry'],['design-baseline.md','设计底稿','content'],['decisions-and-issues.md','决定与问题','content'],['verification-and-delivery.md','验证与交付','content']];
const excluded=new Set(['node_modules','vendor','dist','build','builds','coverage','workbench','preset-examples']);
const within=(base,file)=>{const rel=relative(base,file);return !isAbsolute(rel)&&rel!=='..'&&!rel.startsWith('..'+sep);};
const visible=name=>!name.startsWith('.')&&!name.startsWith('_')&&!excluded.has(name.toLowerCase());
export function discoverWorkspace(directory,{containers=['GameProjects','Life','TRPG'],owners={},titles={}}={}){
  const base=realpathSync(directory),candidates=new Map(),warnings=[],seen=new Set(),sources=[],inventory=[];
  if(!statSync(base).isDirectory()||!Array.isArray(containers)||containers.length>20||!owners||Array.isArray(owners)||typeof owners!=='object'||!titles||Array.isArray(titles)||typeof titles!=='object')throw new Problem(400,'需要工作区目录、有限容器清单和名称/主责映射');
  const add=(path,reason)=>{const prior=candidates.get(path);if(prior)prior.push(reason);else candidates.set(path,[reason]);};
  add('.','工作区入口');
  const manifest=join(base,'.gitmodules');
  if(existsSync(manifest)){
    if(statSync(manifest).size>256*1024)throw new Problem(413,'子仓清单超过发现范围');
    const text=readFileSync(manifest,'utf8');
    for(const match of text.matchAll(/^\s*path\s*=\s*(.*?)\s*$/gm)){
      let path=match[1];if(path.startsWith('"')&&path.endsWith('"'))path=path.slice(1,-1);
      const absolute=resolve(base,path);
      if(!path||isAbsolute(path)||!within(base,absolute)||path.split(/[\\/]/).some(part=>!visible(part))){warnings.push({path,reason:'子仓路径不在可发现范围'});continue;}
      add(path,'原子仓清单');
    }
  }
  const children=root=>readdirSync(root,{withFileTypes:true}).filter(item=>item.isDirectory()&&visible(item.name)).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  for(const item of children(base))add(item.name,'工作区一级目录');
  for(const container of containers){
    if(typeof container!=='string'||!container||isAbsolute(container)||!within(base,resolve(base,container)))throw new Problem(400,'容器目录须位于工作区内');
    const path=resolve(base,container);if(!existsSync(path))continue;
    const actual=realpathSync(path);if(!within(base,actual))throw new Problem(403,'容器目录超出工作区');
    for(const item of children(actual))add(join(container,item.name),'指定容器的一级项目');
  }
  if(candidates.size>300)throw new Problem(413,'发现的项目过多，请缩小工作区或容器范围');
  for(const [key,reasons] of candidates){
    const path=resolve(base,key),portable=key.replaceAll('\\','/');
    try{
      const actual=realpathSync(path);
      if(!within(base,actual))throw new Problem(403,'目录链接超出工作区');
      if(seen.has(actual))continue;
      seen.add(actual);
      let source;
      if(existsSync(join(actual,'workbench/instance.json'))){
        const config=loadConfig(actual);source={path:actual,write:false,title:config.title,owner:owners[portable]??config.workspaceOwner??''};
      }else{
        const documents=entries.filter(([file])=>existsSync(join(actual,file))&&statSync(join(actual,file)).isFile()).map(([file,title,role])=>({id:file==='NOW.md'?'now':file,path:file,title,role}));
        if(!documents.some(item=>item.role==='progress')){const entry=documents.find(item=>item.path==='project-entry.md');if(entry)entry.role='progress';}
        if(!documents.length){inventory.push({path:portable,reasons,state:'no-entry',detail:'未发现约定入口；未猜测进度或递归读取内容'});continue;}
        for(const document of documents)if(statSync(join(actual,document.path)).size>2*1024*1024)throw new Problem(413,'入口文件超过读取上限：'+document.path);
        source={path:actual,adapter:'documents',write:false,title:basename(actual),owner:owners[portable]??'',documents};
        const state=join(actual,'project-state.json');
        if(existsSync(state)){
          if(statSync(state).size>2*1024*1024)throw new Problem(413,'项目状态超过读取上限');
          const parsed=JSON.parse(readFileSync(state,'utf8').replace(/^\uFEFF/,''));
          if(parsed.schema_version===2&&typeof parsed.project_name==='string'){source.adapter='html-demo';source.title=parsed.project_name;}
        }
        // Only the source project's own session directory qualifies for owner visibility.
        if(existsSync(join(actual,'workspace/sessions/index.json'))){source.adapter='brainstorm';source.discussionRoot='workspace/sessions';source.own=true;source.sessions=[];}
      }
      source.title=titles[portable]??source.title;
      if(typeof source.title!=='string'||!source.title.trim()||source.title.length>180||typeof source.owner!=='string'||source.owner.length>180)throw new Problem(400,'名称/主责须是最多180字的明确映射');
      sources.push(source);inventory.push({path:portable,reasons,state:'candidate',adapter:source.adapter??'instance',owner:source.owner||null,documents:source.documents?.map(item=>item.path)??[]});
    }catch(error){warnings.push({path:portable,reason:error.message});inventory.push({path:portable,reasons,state:'unavailable'});}
  }
  return {schema:1,capturedAt:new Date().toISOString(),root:base,requestId:randomUUID(),sources,inventory,warnings,coverage:'入口发现提案；不安装、不修改来源、不把文档或聊天状态推断为任务进度。应用前仍走workspace-sources-plan/apply。'};
}
