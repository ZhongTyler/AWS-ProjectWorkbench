import {mkdirSync,existsSync,writeFileSync,readFileSync,realpathSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {install,loadConfig} from '../instance.mjs';
import {applyWorkspaceSources,planWorkspaceSources,registeredWorkspaceSources} from '../workspace-registry.mjs';
import {serveProjectStudio} from '../project-studio.mjs';
import {livePeer} from '../pilot-exchange.mjs';
import {pilotEndpoints} from '../pilot-server.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
function seed(project,title,game){
 const dir=join(project,'builds/candidates/v1');mkdirSync(dir,{recursive:true});
 const html=readFileSync(new URL(game?'./harbor.html':'./post.html',import.meta.url));
 const put=(path,x)=>writeFileSync(join(project,path),typeof x==='string'||Buffer.isBuffer(x)?x:JSON.stringify(x),{flag:'wx'});
 const declared={configuration:{offline:true},files:[]};
 const manifest=JSON.stringify({schema_version:1,id:'v1',source:{...declared,sha256:hash(JSON.stringify(declared))},artifact:{file:'game.html',bytes:html.length,sha256:hash(html)}});
 const artifact={file:'builds/candidates/v1/game.html',sha256:hash(html)};
 put(artifact.file,html);put('builds/candidates/v1/build.json',manifest);
 put('builds/current.json',{schema_version:1,id:'v1',manifest_sha256:hash(manifest),artifact});
 put('project-state.json',{schema_version:2,project_name:title,stage:'internal',build:{id:'v1',artifact},recognition:{status:'pending'},handoff:{status:'not-started'},issues:[]});
 if(game){
  put('project-entry.md','# 雾港信号\n\n依次敲开闸门。');
  put('design-baseline.md','# 闸门\n\n东、北、西。');
  return;
 }
 put('project-entry.md','# 夜间邮局\n\n最后一封信没有地址。试试玩家能不能发现纸张上的线索。\n\n[查看设计](design-baseline.md)');
 put('design-baseline.md','# 透光的邮戳\n\n点亮台灯，水印显出桥西收发室。投到西桥即可收到回执。\n\n猜对也能通关，复盘时要问清楚玩家看到的线索。');
}
export async function postOffice(base,desk=null,peers=null){
 const title=desk?'雾港信号':'夜间邮局';
 const root=join(base,desk?'harbor-desk':'post-desk'),project=join(base,desk?'harbor-source':'post-source');
 if(!existsSync(project)){mkdirSync(project);seed(project,title,desk);}
 if(!existsSync(root)){mkdirSync(root);install(root,'game-play',{title});}
 for(const d of [root,project])if(!lstatSync(d).isDirectory())throw Error('示例目录已变化');
 if(loadConfig(root).preset!=='game-play')throw Error('实例类型已变化');
 let r=registeredWorkspaceSources(root);
 const documents=[{id:'entry',path:'project-entry.md',title:'项目入口'},{id:'design',path:'design-baseline.md',title:'设计底稿'}];
 if(!r.sources.length)r=applyWorkspaceSources(root,planWorkspaceSources(root,{sources:[{adapter:'html-demo',documents,path:project,title,owner:title,write:false}]}));
 if(r.sources.length!==1)throw Error('请核对试玩来源');
 const role=desk?'blade':'wind';
 peers?.set(role,livePeer(root,role,realpathSync(project)));
 const pilot=pilotEndpoints({example:true,peers,role:desk?'blade':'wind',desk,root,project:realpathSync(project)});
 return serveProjectStudio({root,project,sourceId:r.sources[0].id,pilot,port:0});
}
