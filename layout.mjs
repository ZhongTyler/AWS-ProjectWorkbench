import {userInfo} from 'node:os';
import {Problem} from './store.mjs';

const sizes = ['half','full'];
const heights = ['short','tall'];
const themes=config=>['paper','harbor','plum',...(config.extensions?.themes??[]).map(t=>t.id)];
const personal = 'person:'+userInfo().username;
function get(db,key) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='layouts'").get()) return {rev:0,settings:{}};
  const row=db.prepare('SELECT rev,settings FROM layouts WHERE owner=?').get(key);
  return row ? {rev:row.rev,settings:JSON.parse(row.settings)} : {rev:0,settings:{}};
}
function baseline(config) {
  const primary=({'game-play':'builds','game-level':'level','software-fix':'cases','brainstorm-project':'links','research':'drafts','game-team':'deps','software-release':'goals'})[config.preset]??config.modules[0];
  const order=[primary,...config.modules].filter((id,index,ids)=>id&&ids.indexOf(id)===index);
  return {order,theme:config.extensions?.defaultTheme??(config.preset.startsWith('game-')?'harbor':'paper'),cards:Object.fromEntries(order.map(id=>[id,{width:id===primary?'full':'half',height:'short',fold:false,hidden:false}]))};
}
function compose(layout,settings,config) {
  const active=config.modules;
  const order=[...new Set([...(settings.order??[]),...layout.order])].filter(id=>active.includes(id));
  return {order,theme:themes(config).includes(settings.theme)?settings.theme:layout.theme,cards:Object.fromEntries(order.map(id=>[id,{...layout.cards[id],...settings.cards?.[id]}]))};
}
export function layouts(db,config,canManage=false) {
  const team=get(db,'team'),person=get(db,personal),base=baseline(config);
  const shared=compose(base,team.settings,config);
  return {preset:base,team:shared,personal:compose(shared,person.settings,config),versions:{team:team.rev,personal:person.rev},canManage};
}
export function saveLayout(db,config,input,canManage=false) {
  const {scope,versions,layout}=input??{};
  if(scope!=='personal'&&scope!=='team')throw new Problem(400,'未知布局范围');
  if(scope==='team'&&!canManage)throw new Problem(403,'团队布局需从配置维护入口保存');
  if(input.preset!==config.preset)throw new Problem(409,'项目阶段已变，请重开布局编辑');
  const ids=config.modules;
  if(layout!==null && (!layout||!Array.isArray(layout.order)||layout.order.length!==ids.length||
    new Set(layout.order).size!==ids.length||!layout.order.every(id=>ids.includes(id))||
    !themes(config).includes(layout.theme)||!layout.cards||Object.keys(layout.cards).length!==ids.length||
    !ids.every(id=>{const c=layout.cards[id];return c&&sizes.includes(c.width)&&heights.includes(c.height)&&typeof c.hidden==='boolean'&&typeof c.fold==='boolean';})))
    throw new Problem(400,'布局字段或模块清单无效');
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec('CREATE TABLE IF NOT EXISTS layouts(owner TEXT PRIMARY KEY,rev INTEGER NOT NULL,settings TEXT NOT NULL)');
    const before=layouts(db,config,canManage);
    if(versions?.team!==before.versions.team||versions?.personal!==before.versions.personal)throw new Problem(409,'布局已有新版，请重开编辑后核对');
    const key=scope==='team'?'team':personal, old=get(db,key);
    const parent=scope==='team'?before.preset:before.team;
    const inactive=id=>!ids.includes(id);
    const cards=Object.fromEntries(Object.entries(old.settings.cards??{}).filter(([id])=>inactive(id)));
    const hiddenOrder=(old.settings.order??[]).filter(inactive);
    const settings={cards};
    if(layout) {
      for(const id of ids){
        const diff=Object.fromEntries(Object.keys(parent.cards[id]).filter(k=>layout.cards[id][k]!==parent.cards[id][k]).map(k=>[k,layout.cards[id][k]]));
        if(Object.keys(diff).length)cards[id]=diff;
      }
      if(layout.theme!==parent.theme)settings.theme=layout.theme;
    }
    if(layout&&layout.order.join()!==parent.order.join() || hiddenOrder.length)settings.order=[...(layout?.order??parent.order),...hiddenOrder];
    db.prepare('INSERT INTO layouts VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET rev=excluded.rev,settings=excluded.settings').run(key,old.rev+1,JSON.stringify(settings));
    const result=layouts(db,config,canManage);db.exec('COMMIT');return result;
  }catch(error){db.exec('ROLLBACK');throw error;}
}
