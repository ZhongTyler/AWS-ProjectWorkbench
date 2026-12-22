import {existsSync,lstatSync,realpathSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
const readJSON=f=>JSON.parse(readFileSync(f,'utf8'));
export function profile(ledger){
const baseData=()=>({v:1,rev:0,stars:[],picked:[],lists:[],notes:[],drafts:[]});
function current(){
 if(!existsSync(ledger))return baseData();
 if(lstatSync(ledger).isSymbolicLink()||realpathSync(ledger)!==ledger)throw Error('Profile unavailable');
 const value=readJSON(ledger);
 if(!valid(value))throw Error('Profile version or format not supported');
 return value
}
function valid(data){
 const array=(x,max=2000)=>Array.isArray(x)&&x.length<=max,vector=a=>array(a)&&new Set(a).size===a.length&&a.every(id=>typeof id==='string'&&id.length<160&&/^[a-zA-Z0-9-]+$/.test(id));
 return data.v===1&&Number.isSafeInteger(data.rev)&&data.rev>=0&&vector(data.picked)&&vector(data.stars)&&array(data.lists)&&data.lists.every(r=>r&&vector(r.items)&&typeof r.title==='string'&&r.title.length<=72)&&array(data.notes,1000)&&data.notes.every(n=>n&&typeof n.text==='string'&&n.text.length<4000&&n.pose&&Array.isArray(n.pose.sides)&&n.pose.sides.length<=2)&&array(data.drafts)&&data.drafts.every(r=>r&&typeof r.text==='string'&&r.text.length<=10000)
}

return {current,save(b){
 const prev=current();
 if(!valid(b))throw Error('内容不完整');
 if(b.rev!==prev.rev)return null;
 const tmp=ledger+'.'+randomUUID();
 b.rev++;writeFileSync(tmp,JSON.stringify(b),{flag:'wx'});renameSync(tmp,ledger);return b;
}};
}
