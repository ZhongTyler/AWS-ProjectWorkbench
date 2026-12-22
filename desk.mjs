import {realpathSync} from 'node:fs';
import {resolve} from 'node:path';
import {loadConfig} from './instance.mjs';
import {registeredWorkspaceSources} from './workspace-registry.mjs';
import {serveProjectStudio} from './project-studio.mjs';
import {pilotEndpoints} from './pilot-server.mjs';

// Use an already registered, read-only source. Never scan adjacent projects.
export async function openDesk(path,id,{projectView=false}={}){
 const root=realpathSync(path),conf=loadConfig(root);
 const sources=registeredWorkspaceSources(root).sources;
 const s=id?sources.find(x=>x.id===id):sources.length===1?sources[0]:null;
 if(!s||s.writable||conf.demo)throw Error('请选择一项已登记的只读来源，使用非示例实例。');
 const role=s.adapter==='brainstorm'&&s.own?'ideas':s.adapter==='html-demo'?'wind':null;
 if(!role||conf.preset!==(role==='ideas'?'brainstorm-project':'game-play'))throw Error('需要对应预设和已授权的原生来源。');
 const project=realpathSync(resolve(root,s.path));
 if(projectView&&role!=='wind')throw Error('项目视图需要已登记的 html-demo 来源');
 const pilot=pilotEndpoints({role,root,project,projectView});
 return serveProjectStudio({root,project,sourceId:s.id,pilot,port:0});
}
if(process.argv[1]&&import.meta.url===(await import('node:url')).pathToFileURL(process.argv[1]).href){
 if(!process.argv[2])throw Error('node desk.mjs <工作台实例路径> [来源ID]');
 const args=process.argv.slice(3);
 const ids=args.filter(x=>x!=='--project');
 if(ids.length>1||ids[0]?.startsWith('--'))throw Error('node desk.mjs <实例路径> [来源ID] [--project]');
 const app=await openDesk(process.argv[2],ids[0],{projectView:args.includes('--project')});
 console.log(app.url);
 process.stdin.once('data',async()=>{await app.close();process.exit(0)});
}
