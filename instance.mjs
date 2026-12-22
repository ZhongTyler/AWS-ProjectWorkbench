import { readFileSync, writeFileSync, existsSync, lstatSync, mkdirSync, renameSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {checkImages,apiAt,extensionPlan,validateDependencies,projectCatalog,moduleCanWrite,validateExtensions} from './extensions.mjs';
import {selected} from './start.mjs';
import {installJournal,putInstallFile} from './install-recovery.mjs';
import {choosePreset} from './install-plan.mjs';
import { randomUUID,createHash } from 'node:crypto';
import {initializeStore,connect, Problem, newRecord,read,save} from './store.mjs';
import {manifest,launcher} from './release.mjs';
import {seedCaptionRelease} from './caption-release.mjs';
import {seedDiscussion} from './discussion-demo.mjs';
import {seedLevel} from './level-demo.mjs';
import {seedTeam} from './team-demo.mjs';
import {seedBeacon} from './beacon-project.mjs';
import {seedResearch} from './research-demo.mjs';
import {samples} from './examples.mjs';

export const home=dirname(fileURLToPath(import.meta.url));
export const catalog=JSON.parse(readFileSync(join(home,'catalog.json'),'utf8'));
export const runtimeFiles=["browser-open.mjs","native-atlas-library-view.js","source-location.mjs","workspace-source-move.mjs","workspace-directory.mjs","task-observations.mjs","native-progress-reference.mjs","native-atlas-review-view.js","native-atlas-contract.mjs","native-atlas-review.mjs","native-atlas-view.js","native-atlas.mjs","agent-capabilities.mjs","agent-capabilities.md","owner-goal.mjs","owner-goal-view.js","owner-goal.md","native-sequence.mjs","native-task-next.mjs","task-next.mjs","task-next-view.js","task-next.md","native-link.mjs","native-progress.mjs","native-progress-view.js","native-task-object.mjs","task-control.md","task-state.mjs","task-control.mjs","task-control-view.js","preset-business.md","feedback-workflow.md","workspace-observations-view.js","workspace-observations.mjs","feedback-handling-view.js","native-tasks.mjs","workspace-discovery.mjs","workspace-private-forms.js","workspace-operations.mjs","workspace-operations-view.js","workspace-artifacts.mjs","workspace-assets-view.js","native-sources.md","third-party.md","marked-v17.mjs","marked-LICENSE.md","markdown-view.js","native-source.mjs","native-preview.mjs","workspace-registry.mjs","workspace-source-view.js","workspace-modules-view.js","workspace-record-editor.js","workspace-model.mjs","workspace-feedback.mjs","workspace-view.js","workspace-style.css","workspace.html","delivery-status.mjs","install-recovery.mjs","native-discussion.mjs","native-discussion-view.js","progress.mjs","progress-view.js","extensions.mjs","extension-api.json","research-files.mjs","install-plan.mjs","draft-view.js","personal-drafts.mjs","project-material.mjs","material-view.js","health-contract.json","health-selftest.mjs","maintenance.md","caption-tool.mjs","caption-demo.srt","caption-fix.mjs","caption-fix-view.js","harbor-scene.mjs","harbor-feedback.mjs","harbor-view.js","catalog.json","store.mjs","work-plan.mjs","team-view.js","team-demo.mjs","level-demo.mjs","discussion-demo.mjs","discussion-view.js","record-view.js","caption-release.mjs","caption-view.js","level-view.js","level-model.mjs","source.mjs","handoff.mjs","handoff-view.js","layout.mjs","layout-view.js","release.mjs","start.mjs","legacy-releases.json","health.mjs","research-demo.mjs","research-view.js","beacon-project.mjs","beacon-model.mjs","beacon-view.js","examples.mjs","preset-lab.js","instance.mjs","cli.mjs","server.mjs","index.html","app.js","style.css"];
export function loadConfig(root){
  const c=JSON.parse(readFileSync(join(root,'workbench','instance.json'),'utf8'));
  if(c.schema!==1||!catalog.presets[c.preset])throw new Problem(409,'实例配置需要兼容版本');
  return c;
}
function replace(path,data){const temp=path+'.'+randomUUID()+'.tmp';writeFileSync(temp,JSON.stringify(data,null,2));renameSync(temp,path);}
export function recommend(root,need=''){
  return choosePreset(root,need,catalog.defaults);
}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function externalTarget(target){
 const full=resolve(target);
 let parent=full;
 while(!existsSync(parent)&&dirname(parent)!==parent)parent=dirname(parent);
 const dest=resolve(realpathSync(parent),relative(parent,full));
 const delta=relative(realpathSync(home),dest);
 if(!isAbsolute(delta)&&delta!=='..'&&!delta.startsWith('..'+sep))
   throw new Problem(409,'项目及示例数据必须保存在工作台程序目录之外。');
}
export function plan(root,key,need='',{demo=false,title}={}){
  externalTarget(root);
  const recommendation=recommend(root,need);
  const installed=existsSync(join(root,'workbench','instance.json'))?loadConfig(root):null;
  const retained=installed&&!key&&!need;
  const preset=catalog.defaults[key]??key??(retained?installed.preset:recommendation.recommended);
  if(!Object.hasOwn(catalog.presets,preset))throw new Problem(400,'未知预设');
  const modules=retained?installed.modules:catalog.presets[preset].modules;
  const current=installed?.modules??[],from=installed?.preset??null;
  const family=recommendation.candidates.find(c=>c.branch===preset)?.family;
  const setup={root:resolve(root),preset,modules,recommendation,selection:key?'explicit':retained?'installed':'recommended',
    requiresChoice:!key&&!retained&&recommendation.requiresChoice,standard:family?catalog.defaults[family]:null,
    current:installed?{projectId:installed.projectId,preset:from,revision:installed.configRevision??0}:null,
    enable:modules.filter(id=>!current.includes(id)),disable:current.filter(id=>!modules.includes(id)),
    action:!installed?'create':preset!==from?'switch': 'keep',task:catalog.presets[preset].task??null,
    create:installed?[]:['workbench/','project-data/workbench.sqlite'],template:digest(manifest(home))};
  return {...setup,preview:digest([setup,demo,title??null])};
}
export function install(root,key,{demo=false,need='',title,expectedPreview}={}){
  const options=plan(root,key,need,{demo,title}),dir=join(root,'workbench'),file=join(dir,'instance.json');
  if(existsSync(file)){
    const old=loadConfig(root);
    if(old.preset!==options.preset||old.demo!==demo)throw new Problem(409,'已有实例，请使用 switch 切换');
    if(expectedPreview&&expectedPreview!==old.setup?.preview&&expectedPreview!==options.preview)throw new Problem(409,'搭建预览已变化，请重新预览');
    const launcherPath=join(dir,'打开工作台.cmd'),legacyLauncher=existsSync(launcherPath)&&readFileSync(launcherPath,'utf8').includes('runtime\\cli.mjs');
    if(!existsSync(launcherPath)||(!legacyLauncher&&!existsSync(join(dir,'start.mjs')))||!existsSync(join(selected(root).dir,'cli.mjs'))||!existsSync(join(root,'project-data','workbench.sqlite'))){
      throw new Problem(409,'实例启动入口或项目资料不完整，请核对原安装及备份');
    }
    return old;
  }
  if(options.requiresChoice)throw new Problem(409,'检测到多个工作方向，请在 plan 中选择 --preset');
  if(expectedPreview!==undefined&&expectedPreview!==options.preview)throw new Problem(409,'搭建预览已变化，请重新预览');

  const names={'game-play':'雾港信号','game-art':'雾港信号','game-team':'雾港信号','game-level':'雾港信号','software-fix':'字幕校正器','software-release':'字幕校正器','brainstorm-solo':'暗门提示讨论','brainstorm-project':'码头讨论','research':'教学提示研究笔记'};
  const proposal={schema:1,projectId:randomUUID(),title:title||(demo&&names[options.preset])||basename(resolve(root)),preset:options.preset,modules:options.modules,demo,setup:{preview:options.preview,template:options.template,selection:options.selection},created:new Date().toISOString()};
  return installJournal(root,proposal,c=>{
    if(existsSync(file))return loadConfig(root);
    mkdirSync(join(dir,'runtime'),{recursive:true});
    if(!lstatSync(join(dir,'runtime')).isDirectory())throw new Problem(409,'运行目录需要位于项目内');
    for(const name of runtimeFiles)putInstallFile(dir,join('runtime',name),readFileSync(join(home,name)));
    initializeStore(root,c.projectId,db=>seedProject(db,c));
    putInstallFile(dir,'original-manifest.json',JSON.stringify(manifest(join(dir,'runtime'))));
    putInstallFile(dir,'start.mjs',readFileSync(join(home,'start.mjs')));
    putInstallFile(dir,'打开工作台.cmd',launcher);
    replace(file,c);
    return c;
  });
}
function seedProject(db,c){
  if(c.demo&&c.preset==='research'){seedResearch(db,catalog);newRecord(db,catalog,'reviews','核对三份观察','打开论据与草稿，将量词与原观察对照。');}
  else if(c.demo){
    const beacon=c.modules.includes('assets');if(beacon)seedBeacon(db);
    if(c.preset==='software-release')seedCaptionRelease(db);
    if(c.preset.startsWith('brainstorm-'))seedDiscussion(db,catalog);
    if(c.preset==='game-level')seedLevel(db);
    if(c.preset==='game-team')seedTeam(db,catalog);
    let sampleGoal;
    for(const kind of c.modules)if(!(c.preset==='software-release'&&['tasks','cases','versions','goals'].includes(kind))&&!(c.preset.startsWith('brainstorm-')&&['sessions','ideas'].includes(kind))&&!(c.preset==='game-level'&&['knowledge','level','builds'].includes(kind))&&!(c.preset==='game-team'&&['budget','tasks'].includes(kind))&&(!beacon||!['assets','reviews','installs'].includes(kind))){
      const refs=kind==='tasks'&&sampleGoal?[{id:sampleGoal.id,rev:sampleGoal.rev}]:[];
      const row=newRecord(db,catalog,kind,...samples[kind],refs);
      if(kind==='goals')sampleGoal=row;
    }
  }
}
export function planExtensions(root,proposal){
  validateExtensions(proposal,apiAt(selected(root).dir),catalog);
  checkImages(root,proposal);return extensionPlan(loadConfig(root),proposal,apiAt(home),catalog);
}
export function adoptExtensions(root,proposal,expected){
  const db=connect(root);try{
    db.exec('BEGIN IMMEDIATE');const c=loadConfig(root),p=extensionPlan(c,proposal,apiAt(home),catalog);
    validateExtensions(proposal,apiAt(selected(root).dir),catalog);
    checkImages(root,proposal);
    if(expected!==p.preview)throw new Problem(409,'扩展预览已过期，请重新核对');
    if(JSON.stringify(c.extensions)!==JSON.stringify(proposal)){
      c.extensions=proposal;c.configRevision=p.expected+1;replace(join(root,'workbench','instance.json'),c);
    }
    db.exec('COMMIT');return c;
  }catch(e){db.exec('ROLLBACK');throw e;}finally{db.close();}
}
export function saveProject(root,db,input){
  db.exec('BEGIN IMMEDIATE');try{
    const config=loadConfig(root),id=input?.kind;
    if(config.extensions)validateExtensions(config.extensions,apiAt(home),catalog);
    if(typeof id!=='string'||!config.modules.includes(id)||!moduleCanWrite(config,id))throw new Problem(409,'模块已收起或仅支持读取');
    const row=save(db,projectCatalog(catalog,config),input);db.exec('COMMIT');return row;
  }catch(e){db.exec('ROLLBACK');throw e;}
}
export function modulePlan(root,preset,modules){
  const c=loadConfig(root), next=plan(root,preset);
  const desired=modules??next.modules;
  if(!Array.isArray(desired)||new Set(desired).size!==desired.length||desired.some(id=>!Object.hasOwn(projectCatalog(catalog,c).modules,id)))throw new Problem(400,'模块清单含未知或重复项');
  validateDependencies(desired,c.extensions);
  return {expected:c.configRevision??0,from:c.preset,preset:next.preset,modules:desired,
    enable:desired.filter(id=>!c.modules.includes(id)),disable:c.modules.filter(id=>!desired.includes(id))};
}
export function configure(root,input){
  const db=connect(root);
  try{
    db.exec('BEGIN IMMEDIATE');
    const c=loadConfig(root),p=modulePlan(root,input.preset,input.modules);
    if(c.preset!==input.from||p.expected!==input.expected)throw new Problem(409,'原配置已变化，请重新预览');
    const changed={...c,preset:p.preset,modules:p.modules,configRevision:p.expected+1};
    if(c.preset===p.preset&&!p.enable.length&&!p.disable.length&&c.modules.join()===p.modules.join()){db.exec('COMMIT');return c;}
    if(c.demo&&c.preset!==p.preset){
      if(['game-art','game-team'].includes(p.preset)&&!read(db,'beacon-build'))seedBeacon(db);
      if(p.preset==='game-team'&&!read(db,'beacon-code-task'))seedTeam(db,catalog);
      if(p.preset==='game-level'&&!read(db,'door-rule'))seedLevel(db);
      if(p.preset==='software-release'&&!read(db,'caption-goal'))seedCaptionRelease(db);
      if(p.preset.startsWith('brainstorm-')&&!read(db,'dock-session'))seedDiscussion(db,catalog);
      if(p.preset==='research'&&!read(db,'guide-draft'))seedResearch(db,catalog);
    }
    replace(join(root,'workbench','instance.json'),changed);db.exec('COMMIT');return changed;
  }catch(e){try{db.exec('ROLLBACK');}catch{}throw e;}finally{db.close();}
}
export function switchPreset(root,key,expected){
  const p=modulePlan(root,key);
  if(!key||expected!==p.from)throw new Problem(409,'原配置已变化或缺少原预设');
  return configure(root,p);
}
