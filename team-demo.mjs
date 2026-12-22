import {save} from './store.mjs';
export function seedTeam(db,catalog){
  const record=(kind,id,patch)=>save(db,catalog,{kind,id,patch,expected:0,requestId:'seed-'+id});
  record('budget','harbor-budget',{title:'信标交付预算',capacityMinutes:480});
  record('tasks','beacon-art-task',{title:'交回远景信标灯色',owner:'美术',estimateMinutes:240,budgetId:'harbor-budget',note:'交回 JSON，包含 variant（A 或 B）及 color（六位十六进制颜色）。'});
  record('tasks','beacon-code-task',{title:'接入远景信标',owner:'程序',estimateMinutes:240,budgetId:'harbor-budget',requiresDelivery:['beacon-art-task']});
}
