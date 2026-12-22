// Local, host-reviewed reading editions. The adapter rechecks its own source files.
// Only these public-to-the-reader fields may cross the authenticated pilot boundary.
const isId=s=>typeof s==='string'&&/^bs-\d{8}-\d{6}-[a-f0-9]{6}$/.test(s);
const labels=['kind','title','line','scene','agreed','later','question'];
export function findings(readEdition,visible){
 if(!readEdition)return {cards:[],available:false};
 const cards=[],seen=new Set();
 let raw;
 try{raw=readEdition();}catch{return {cards,available:false};}
 if(!Array.isArray(raw))return {cards,available:false};
 for(const r of raw.slice(0,240)){
  if(!r||!isId(r.id)||seen.has(r.id))continue;
  seen.add(r.id);
  let rev;
  try{rev=visible(r.id);}catch{continue;}
  if(!rev)continue;
  if(r.stale||rev!==r.sha||!labels.every(k=>typeof r[k]==='string'&&r[k].trim()&&r[k].length<3000)){
   cards.push({id:r.id,stale:true});continue;
  }
  const linked=!r.projectChanged&&r.linked===true&&typeof r.via==='string'&&r.via.length>0&&r.via.length<2000;
  const stage=['project','prototype','study','concept','draft'].includes(r.stage)?r.stage:'draft';
  const walk=Array.isArray(r.walk)&&r.walk.length===3&&r.walk.every(t=>typeof t==='string'&&t.length<900)?r.walk:null;
  cards.push({id:r.id,rev,walk,art:typeof r.art==='string'&&/^[a-z]{2,15}$/.test(r.art)?r.art:'note',
   stage:!linked&&['project','prototype'].includes(stage)?'concept':stage,
   ...Object.fromEntries(labels.map(k=>[k,r[k]])),later:r.projectChanged?'':r.later,
   linked,projectChanged:!!r.projectChanged,via:linked?r.via:''});
 }
 return {cards,available:true};
}
