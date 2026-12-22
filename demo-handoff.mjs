import { resolve,join,basename } from 'node:path';
import {pathToFileURL} from 'node:url';
import {selected} from './start.mjs';
import {install} from './instance.mjs';
const target=process.argv[2];
if(!target)throw Error('请指定持久化演示目录');
const [w,g,p]=['码头讨论','雾港信号','夜间邮局'].map(name=>resolve(target,name));
for(const [root,preset] of [[w,'brainstorm-project'],[g,'game-play'],[p,'game-play']])install(root,preset,{demo:true,title:basename(root)});
const hosts=[];
try{
  for(const [root,peers] of [[w,[g,p]],[g,[w]],[p,[w]]]){
    const {serve}=await import(pathToFileURL(join(selected(root).dir,'server.mjs')).href);
    const host=await serve(root,0,undefined,peers);hosts.push(host);console.log(root+'\n'+host.url);
  }
  console.log('在各页选择「关联工作流」。本地演示目录会保留选择和交回任务。');
}catch(e){for(const h of hosts)h.server.close();throw e;}
