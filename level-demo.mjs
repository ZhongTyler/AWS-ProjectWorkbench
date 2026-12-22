import {catalog,loadConfig} from './instance.mjs';
import {read,save,Problem} from './store.mjs';
import {insideDoor,crossing} from './level-model.mjs';
export function seedLevel(db){
  const add=(id,kind,patch)=>save(db,catalog,{id,kind,expected:0,requestId:'seed-'+id,patch});
  add('door-design','knowledge',{title:'旧仓库暗门',note:'门心在码头横坐标 168。玩家接近时才出现进入操作，最远允许距离由关卡编辑器调整。'});
  const rule=add('door-rule','level',{title:'旧仓库触发范围',rule:{center:168,radius:4},refs:[{id:'door-design',rev:1}]});
  add('door-scene','builds',{title:'雾港信号 · 码头实测场景',note:'从码头横坐标 120 出发。向右接近仓库，测量入口出现的位置。',refs:[{id:rule.id,rev:rule.rev}]});
}
export function recordProbe(root,db,input){
  const config=loadConfig(root);
  if(!config.demo||!config.modules.includes('checks'))throw new Problem(409,'此实例未启用关卡复验');
  const rule=read(db,'door-rule',input.rev),scene=read(db,'door-scene',input.sceneRev);
  if(!rule||!scene||!Number.isInteger(input.position)||input.position<0||input.position>239)throw new Problem(400,'需要有效坐标和场景、参数修订');
  const state=insideDoor(input.position,rule.rule)?'可进入':'未触发';
  if(input.observed!==state)throw new Problem(409,'页面观察与指定修订不符');
  const range=crossing(rule.rule),id=['probe',scene.rev,rule.rev,input.position].join(':');
  return save(db,catalog,{id,kind:'checks',expected:0,requestId:id,
    patch:{title:'码头 '+input.position+' · '+state,note:'从 120 出发。逐像素检查得到触发区间 '+range.first+'–'+range.last+'。本次停在 '+input.position+'，'+state+'。',refs:[{id:rule.id,rev:rule.rev},{id:scene.id,rev:scene.rev},...rule.refs]}});
}
