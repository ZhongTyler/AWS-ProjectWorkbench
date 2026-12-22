import {mkdirSync,existsSync,writeFileSync,realpathSync,lstatSync} from 'node:fs';
import {join} from 'node:path';
import {install,loadConfig} from '../instance.mjs';
import {applyWorkspaceSources,planWorkspaceSources,registeredWorkspaceSources} from '../workspace-registry.mjs';
import {serveProjectStudio} from '../project-studio.mjs';
import {livePeer} from '../pilot-exchange.mjs';
import {pilotEndpoints} from '../pilot-server.mjs';
function seed(project){
 const dir=join(project,'workspace/sessions'),sessions=[];
 const topics=[
 ['暗门需要怎样的提示？','让一道光从门缝透出来','等玩家第二次路过，再响起短促的雾笛'],
 ['夜间投递的最后一封信','让邮戳只在灯下显出收件人','退回时留下寄件人的一句留言'],
 ['雾里的信号从哪里来？','把灯塔的亮灭和船员的手势对上','试试只听声音能不能找到方向']
 ];
 for(const [i,[title,a,b]] of topics.entries()){
  const id='bs-20260101-120000-abc00'+i,folder=join(dir,id);
  mkdirSync(folder,{recursive:true});
  writeFileSync(join(folder,'session-state.json'),JSON.stringify({schema_version:2,session_id:id,title,status:'paused',state_sequence:1,record_path:'session.md',visibility:'shareable'}),{flag:'wx'});
  writeFileSync(join(folder,'session.md'),'# '+title+'\n\n## Current Continuation\n\n- Current focus: '+a+'\n- Next action: '+b+'\n- Pause boundary: 保持暂停\n- Decision refs: none\n\n## Idea Ledger\n\n- '+a+'\n- '+b+'\n',{flag:'wx'});
  sessions.push({session_id:id,relative_path:id});
 }
 writeFileSync(join(dir,'index.json'),JSON.stringify({schema_version:1,health_status:'healthy',sessions}),{flag:'wx'});
}
export async function notebook(base,peers=null){
 const root=join(base,'notebook'),project=join(base,'discussion-source');
 if(!existsSync(project)){mkdirSync(project);seed(project);}
 if(!existsSync(root)){mkdirSync(root);install(root,'brainstorm-project',{title:'Brainstorm'});}
 for(const d of [root,project])if(!lstatSync(d).isDirectory())throw Error('示例目录已变化');
 if(loadConfig(root).preset!=='brainstorm-project')throw Error('实例类型已变化');
 let r=registeredWorkspaceSources(root);
 if(!r.sources.length)r=applyWorkspaceSources(root,planWorkspaceSources(root,{sources:[{adapter:'brainstorm',own:true,path:project,title:'Brainstorm',owner:'Brainstorm',write:false}]}));
 if(r.sources.length!==1)throw Error('请核对讨论来源');
 const role='ideas';
 peers?.set(role,livePeer(root,role,realpathSync(project)));
 const pilot=pilotEndpoints({example:true,peers,role:'ideas',root,project:realpathSync(project)});
 return serveProjectStudio({root,project,sourceId:r.sources[0].id,pilot,port:0});
}
