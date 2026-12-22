import {readFileSync,realpathSync,statSync} from 'node:fs';
import {isAbsolute,join,basename} from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {Problem} from './store.mjs';
const statuses=new Set(['active','paused','blocked','usageLimited','budgetLimited','complete']);
export function ownerGoalBinding(value){
 if(value===undefined)return undefined;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='hostId,threadId'||value.hostId!=='local'||typeof value.threadId!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.threadId))throw new Problem(409,'主责目标需明确登记本机聊天身份');
 return {hostId:'local',threadId:value.threadId};
}
function goalValue(threadId,value){
 if(value===null)return null;
 if(!value||typeof value!=='object'||value.threadId!==threadId||typeof value.objective!=='string'||!value.objective.trim()||Buffer.byteLength(value.objective)>65536||!statuses.has(value.status)||['createdAt','updatedAt','tokensUsed','timeUsedSeconds'].some(key=>!Number.isSafeInteger(value[key])||value[key]<0)||value.updatedAt<value.createdAt||value.tokenBudget!==undefined&&value.tokenBudget!==null&&(!Number.isSafeInteger(value.tokenBudget)||value.tokenBudget<=0))throw new Problem(502,'主责目标响应身份或字段不兼容，请保留原任务并核对读取器版本');
 return Object.fromEntries(['threadId','objective','status','tokenBudget','tokensUsed','timeUsedSeconds','createdAt','updatedAt'].filter(key=>value[key]!==undefined).map(key=>[key,value[key]]));
}
export function goalReaderConfiguration(root){
 let value;
 try{const file=join(root,'workbench/.private/owner-goal-reader.json');if(statSync(file).size>16384)throw Error('size');value=JSON.parse(readFileSync(file,'utf8'));}catch{throw new Problem(503,'此工作台尚未配置主责目标读取器；原任务与资料仍可使用');}
 if(value?.schema!==1||typeof value.executable!=='string'||!isAbsolute(value.executable)||!/^codex(?:\.exe)?$/i.test(basename(value.executable)))throw new Problem(503,'主责目标读取器配置不兼容，请由工作台维护者核对');
 try{const executable=realpathSync(value.executable);if(!statSync(executable).isFile())throw Error('file');return {executable};}catch{throw new Problem(503,'原主责目标读取器暂不可用，请由工作台维护者核对原版本');}
}
export async function readCodexGoal(threadId,{executable,openProcess,timeoutMs=12000}={}){
 ownerGoalBinding({hostId:'local',threadId});
 const child=openProcess?openProcess():spawn(executable,['app-server','--stdio','-c','analytics.enabled=false','-c','mcp_servers={}'],{windowsHide:true,stdio:['pipe','pipe','pipe']}),lines=createInterface({input:child.stdout});
 const startedAt=new Date().toISOString(),sent=[],allowed=new Set(['initialize','initialized','thread/goal/get']);let answer,answered=false,initialized=false,error,bytes=0,closed=false,deadline,killDeadline;
 const send=message=>{if(!allowed.has(message.method))throw Error('read-only method guard');sent.push(message.method);child.stdin.write(JSON.stringify(message)+'\n');};
 const shutdown=()=>{child.stdin.end();killDeadline??=setTimeout(()=>{if(!closed)child.kill();},1500);killDeadline.unref();};
 const fail=message=>{error??=new Problem(502,message);shutdown();};
 child.stdin.on('error',()=>fail('主责目标读取连接已中断，原任务状态未修改'));
 child.stderr.on('data',()=>{}); // Do not expose startup logs, paths or credentials to a browser.
 child.stdout.on('data',chunk=>{bytes+=chunk.length;if(bytes>2*1024*1024)fail('主责目标响应超过读取范围');});
 const exit=new Promise(resolve=>{child.on('error',()=>{error=new Problem(503,'无法启动已配置的只读目标读取器');resolve();});child.on('close',(code)=>{closed=true;if(code!==0&&!error)error=new Problem(502,'主责目标读取器未正常结束');resolve();});});
 deadline=setTimeout(()=>fail('主责目标读取超时；保留原状态，未启动或恢复聊天'),timeoutMs);deadline.unref();
 lines.on('line',line=>{if(error)return;let message;try{message=JSON.parse(line);}catch{return fail('主责目标读取器返回了不兼容协议');}
  if(message.method&&message.id!==undefined)return fail('主责目标读取器请求了额外操作，已停止本次读取');
  if(message.id===1){if(initialized||answered)return fail('主责目标读取器返回了重复初始化');if(message.error)return fail('主责目标读取器初始化失败');initialized=true;send({method:'initialized',params:{}});send({id:2,method:'thread/goal/get',params:{threadId}});}
  else if(message.id===2){if(!initialized||answered)return fail('主责目标读取器返回了错序或重复结果');if(message.error)return fail('原聊天目标当前不可读取，请核对原聊天及读取器版本');try{if(!Object.hasOwn(message.result??{},'goal'))throw Error('missing goal');answer=goalValue(threadId,message.result.goal);answered=true;}catch{return fail('主责目标响应身份或字段不兼容，请核对原来源');}shutdown();}
 });
 send({id:1,method:'initialize',params:{clientInfo:{name:'project_workbench_readonly',version:'0.1.0'},capabilities:{experimentalApi:false}}});
 await exit;clearTimeout(deadline);clearTimeout(killDeadline);lines.close();if(error)throw error;if(!answered)throw new Problem(502,'主责目标读取未返回结果，不能认定目标已清除');
 return {schema:1,threadId,goal:answer,observedAt:new Date().toISOString(),startedAt,source:'codex-app-server/thread/goal/get',methods:sent,coverage:'原聊天当前持久目标；不代表全部任务、Agent正在运行或项目人工验收',usageScope:'仅此持久目标回报的累计token及计时；不包含账单、人工分钟或收益'};
}
export function ownerGoalReader(root,{query=readCodexGoal,configuration=goalReaderConfiguration,cacheMs=5000}={}){
 const pending=new Map(),cache=new Map();
 return async(binding,{refresh=false}={})=>{const checked=ownerGoalBinding(binding);if(!checked)throw new Problem(404,'该模块未登记主责目标');const config=configuration(root),key=JSON.stringify([config.executable,checked]),prior=cache.get(key);if(!refresh&&prior&&Date.now()-prior.at<cacheMs)return prior.value;if(pending.has(key))return pending.get(key);if(pending.size>=4)throw new Problem(429,'目标读取正在处理，请稍后重试');
  const request=query(checked.threadId,config).then(value=>{if(cache.size>=100)cache.clear();cache.set(key,{at:Date.now(),value});return value;}).finally(()=>pending.delete(key));pending.set(key,request);return request;
 };
}
