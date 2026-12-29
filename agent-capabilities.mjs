import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {loadConfig,catalog} from './instance.mjs';
import {moduleCanWrite,projectCatalog} from './extensions.mjs';
import {registeredWorkspaceSources} from './workspace-registry.mjs';
import {Problem} from './store.mjs';
import {selected} from './start.mjs';
import {atlasReviewGrant} from './native-atlas-contract.mjs';
export const capabilityContract=2;
const queries=[
 ['capabilities',[], '读取本实例的接口与已登记来源能力'],
 ['catalog',[], '读取本实例模块及预设目录'],
 ['health',[], '检查本实例合同；不替代来源项目完整健康'],
 ['list',[], '读取本实例原记录'],
 ['read',['id','revision?'],'读取本实例准确对象修订'],
 ['workspace-sources',[], '读取原来源登记与修订'],
 ['workspace-status',[], '读取已登记来源的任务与内容投影'],
 ['workspace-health',[], '分别检查已登记来源的实际覆盖'],
 ['workspace-observations',[], '只读派生原任务下一执行者、反馈回执和流程待核项；不推算成本'],
 ['workspace-read',['sourceId','recordId','revision?'],'读取所选原来源及修订；旧字节不可用时拒绝'],
 ['workspace-directory',['sourceId'],'只读定位当前登记的原目录，不启动资源管理器'],
 ['workspace-owner-goal',['sourceId'],'按明确绑定只读查询主责原目标；需本机读取器配置'],
 ['feedback-inbox',['owner?'],'读取本实例原意见、任务依据和处理阶段'],
 ['progress',['filters?'],'读取本实例原任务、目标及依赖进度；筛选沿原progress约定'],
 ['team',[],'读取原分工、依赖及已登记工时'],
 ['artifact-history',['recordId'],'读取本实例原件历史'],
 ['export-file',['recordId','revision','outputFile'],'导出所选原件；本地文件输出不改变业务记录']
];
const writes=[
 ['save',[], '按原记录种类、所读修订和requestId保存',null,'README.md'],
 ['deliver',['taskId','revision','file'],'交回准确任务与原件',['tasks'],'feedback-workflow.md'],
 ['task-control',['inputJson?'],'按原任务记录暂停／恢复，不操作外部进程',['tasks'],'task-control.md'],
 ['task-next',['inputJson?'],'登记下一执行者与动作，不改变原业务状态',['tasks'],'task-next.md'],
 ['feedback-create',['inputJson?'],'保存意见并固定所评任务修订',['tasks','reviews'],'feedback-workflow.md'],
 ['feedback-receive',['inputJson?'],'登记原意见接收人与实际处理任务',['tasks','reviews'],'feedback-workflow.md'],
 ['feedback-return',['inputJson?'],'登记准确交回及本轮处理说明',['tasks','reviews'],'feedback-workflow.md'],
 ['delivery-understood',['inputJson?'],'仅更新准确交付的关注状态',[],'README.md']
];
export function agentCapabilities(root,{sources:contextSources}={}){
 const config=loadConfig(root),registry=registeredWorkspaceSources(root),labels=projectCatalog(catalog,config).modules;
 const modules=config.modules.map(id=>({id,title:labels[id],read:true,write:moduleCanWrite(config,id)}));
 const commands=[...queries.map(([command,args,description])=>({command,args,description,effect:command==='export-file'?'local_export':'read',supported:true})),...writes.map(([command,args,description,requiresModules,documentation])=>({command,args:command==='save'?['inputJson?']:args,description,effect:'business_write',supported:requiresModules?requiresModules.every(id=>config.modules.includes(id)&&moduleCanWrite(config,id)):modules.some(item=>item.write),requiresModules:requiresModules??[],documentation,input:command==='deliver'?'positional':'JSON file or stdin',preconditions:'原动作仍校验种类、修订、依赖、暂停和请求回执；此清单不授予执行权限'}))];
 const registeredIds=new Set(registry.sources.map(source=>source.id)),sourceEntries=contextSources?contextSources.filter(source=>source.id!==config.projectId):registry.sources;
 commands.push({command:'workspace-open-directory',args:['sourceId'],description:'显式请求在本机资源管理器打开已登记原目录；不接受任意路径，不写业务记录',effect:'local_open',supported:process.platform==='win32',documentation:'native-sources.md',preconditions:'需本机Windows、当前登记仍有效及原目录身份一致；返回requested不代表窗口已人工核验'});
 commands.push({command:'workspace-atlas-review',args:['inputJson?'],description:'经明确登记的原资源API保存单项意见；保留原目录作为唯一意见源',effect:'business_write',supported:sourceEntries.some(source=>atlasReviewGrant(source)),requiresModules:[],documentation:'native-sources.md',input:'JSON file or stdin',preconditions:'需当前动作授权、原服务运行、准确候选与目录版本；不启动原服务或代替人工采用'});
 const sources=sourceEntries.map(source=>({id:source.id,title:source.title,owner:source.owner||null,adapter:source.adapter??'project-records',readOnly:!source.writable,registration:registeredIds.has(source.id)?'persistent':'server-only',queries:registeredIds.has(source.id)?['workspace-read',...(source.codexGoal?['workspace-owner-goal']:[])]:[],httpQueries:['/api/workspace-record',...(source.codexGoal?['/api/owner-goal']:[])],writes:[],actions:atlasReviewGrant(source)?['workspace-atlas-review']:[],writeEntry:atlasReviewGrant(source)?'仅单项审阅沿原API；文档与业务记录仍只读':source.adapter||!source.writable?'原来源当前仅可查阅；修改沿原owner入口':'需从原项目运行capabilities核对其模块、原写入口及当前授权',availability:'not_probed',taskCoverage:source.adapter?'按原来源映射核对；不由此清单推断全量任务':'按原实例原记录核对',...(source.codexGoal?{ownerGoal:{hostId:source.codexGoal.hostId,threadId:source.codexGoal.threadId,readerConfiguration:'check_on_read'}}:{})}));
 const release=selected(root).state,originalInstallManifestHash=createHash('sha256').update(readFileSync(join(root,'workbench/original-manifest.json'))).digest('hex');
 const sourceManagement={schema:1,transport:'installed_cli',originalSourceWrites:false,filesystemMoves:false,documentation:'native-sources.md',commands:[
  {command:'workspace-sources-plan',effect:'read'}, {command:'workspace-sources-apply',effect:'source_configuration_write'},
  {command:'workspace-source-move-plan',effect:'read'}, {command:'workspace-source-move-apply',effect:'source_configuration_write'}
 ]};
 const result={sourceManagement,schema:capabilityContract,projectId:config.projectId,preset:config.preset,runtime:{generation:release.generation,revision:release.revision,originalInstallManifestHash},sourceRegistryRevision:registry.revision,temporarySourceCount:sources.filter(source=>source.registration==='server-only').length,modules,commands,sources,recordInterface:{read:'read id [revision]',save:'save [inputJson]',fields:['id','kind','expected','requestId','patch'],kinds:modules.map(item=>item.id),professionalWorkflows:'专业示例的动作、输入与约束沿原README及各模块合同，不从模块显示名猜命令'},scope:'当前已安装实例的核心记录、工作区查询、交付和反馈接口；没有查询主责目标、加载模型、写业务记录或探测外部来源',authorization:'supported只说明模块与接口声明；每次动作仍需当前任务授权并经过原入口实际校验'};
 validateAgentCapabilities(result,config);return result;
}
export function validateAgentCapabilities(result,config){
 if(result?.schema!==2||result.projectId!==config.projectId||!Array.isArray(result.commands)||!Array.isArray(result.modules)||!Array.isArray(result.sources))throw new Problem(409,'Agent能力清单合同不兼容');
 const management=result.sourceManagement;
 if(management?.schema!==1||management.transport!=='installed_cli'||management.originalSourceWrites!==false||management.filesystemMoves!==false||!Array.isArray(management.commands)||management.commands.length!==4||['workspace-sources-plan','workspace-sources-apply','workspace-source-move-plan','workspace-source-move-apply'].some(command=>management.commands.filter(row=>row.command===command&&row.effect===(command.endsWith('-plan')?'read':'source_configuration_write')).length!==1))throw new Problem(409,'来源配置与迁移能力声明不完整或副作用不符');
 const names=result.commands.map(row=>row.command);if(new Set(names).size!==names.length||!['capabilities','health','read','save','workspace-status','workspace-read','workspace-directory','workspace-open-directory','workspace-observations','feedback-inbox'].every(name=>names.includes(name))||result.commands.some(row=>typeof row.command!=='string'||typeof row.supported!=='boolean'||!['read','local_export','local_open','business_write'].includes(row.effect)))throw new Problem(409,'Agent能力清单缺少原接口或含重复／非法动作');
 if(result.commands.find(row=>row.command==='workspace-open-directory').effect!=='local_open'||result.commands.find(row=>row.command==='workspace-open-directory').supported!==(process.platform==='win32')||result.commands.find(row=>row.command==='workspace-directory').effect!=='read')throw new Problem(409,'原目录定位与本机打开声明不一致');
 if(result.sources.some(source=>source.actions!==undefined&&(!Array.isArray(source.actions)||new Set(source.actions).size!==source.actions.length||source.actions.some(action=>action!=='workspace-atlas-review')||source.actions.length&&(!source.readOnly||!['documents','html-demo'].includes(source.adapter)))))throw new Problem(409,'原资源动作声明超出单项审阅范围');
 if(result.modules.length!==config.modules.length||new Set(result.modules.map(row=>row.id)).size!==result.modules.length||result.modules.some(row=>!config.modules.includes(row.id)||row.write!==moduleCanWrite(config,row.id))||new Set(result.sources.map(row=>row.id)).size!==result.sources.length||result.sources.some(source=>source.adapter!=='project-records'&&(!source.readOnly||source.writes.length)||source.readOnly&&source.writes.length))throw new Problem(409,'Agent能力清单与原模块或只读范围不一致');
 for(const row of result.commands.filter(row=>row.effect==='business_write')){if(!Array.isArray(row.requiresModules))throw new Problem(409,'Agent写动作缺少原模块约束');const supported=row.command==='workspace-atlas-review'?result.sources.some(source=>source.actions?.includes('workspace-atlas-review')):row.command==='save'?result.modules.some(module=>module.write):row.requiresModules.every(id=>config.modules.includes(id)&&moduleCanWrite(config,id));if(row.supported!==supported)throw new Problem(409,'Agent写动作与当前模块约束不一致');}
 return true;
}

export function capabilityView(root,args=[]){
 const full=agentCapabilities(root);
 if(!args.length)return full;
 const {commands,recordInterface,...identity}=full;
 const [mode,name]=args;
 if(mode==='--read-only'&&args.length===1){
  const {sourceManagement,sources,...scope}=identity;
  return {...scope,view:'read-only',fallback:'capabilities',
   sourceManagement:{...sourceManagement,commands:[]},
   sources:sources.map(({writes,actions,writeEntry,...source})=>source),
   commands:commands.filter(row=>row.supported===true&&row.effect==='read')};
 }
 if(mode==='--summary'&&args.length===1){
  return {...identity,view:'summary',commands:commands.map(({command,effect,supported,requiresModules})=>
   ({command,effect,supported,...(requiresModules?{requiresModules}:{})}))};
 }
 if(mode!=='--command'||args.length!==2||!name)throw new Problem(400,'请选择 --read-only、--summary 或 --command 完整命令名');
 const command=commands.find(row=>row.command===name);
 if(command)return {...identity,view:'detail',command,recordInterface};
 const management=full.sourceManagement.commands.find(row=>row.command===name);
 if(management)return {...identity,view:'sourceManagement',name,management};
 throw new Problem(404,'未找到该命令，请查阅完整能力清单');
}
