import {Problem} from './store.mjs';
import {nextTargets} from './task-state.mjs';
export function nativeTaskNext(map,read,mode){
 if(map===undefined)return undefined;
 const suffix=mode==='json'?'Pointer':'Column',keys=['target'+suffix,'actor'+suffix,'action'+suffix,'reason'+suffix,'targets'];
 if(!map||typeof map!=='object'||Array.isArray(map)||Object.keys(map).some(key=>!keys.includes(key))||keys.slice(0,3).some(key=>typeof map[key]!=='string'||!map[key]||map[key].length>500)||map[keys[3]]!==undefined&&(typeof map[keys[3]]!=='string'||!map[keys[3]]||map[keys[3]].length>500)||!map.targets||typeof map.targets!=='object'||Array.isArray(map.targets)||!Object.keys(map.targets).length||Object.keys(map.targets).length>50||Object.values(map.targets).some(value=>!nextTargets.includes(value)))throw new Problem(409,'原任务下一行动映射无效');
 const sourceTarget=read(map[keys[0]]);if(!Object.hasOwn(map.targets,sourceTarget))throw new Problem(409,'原任务下一执行者未登记映射：'+sourceTarget);
 const target=map.targets[sourceTarget],actor=read(map[keys[1]]),action=read(map[keys[2]]),reason=map[keys[3]]?read(map[keys[3]]):'';
 if(actor.length>180||action.length>2000||reason.length>2000||target!=='unknown'&&(!actor.trim()||!action.trim()))throw new Problem(409,'原任务下一执行者或动作缺失／过长');
 return {status:target==='unknown'?'unknown':'current',target,actor,action,reason,sourceTarget,source:'original'};
}
