import {save} from './store.mjs';
export function seedResearch(db,catalog){
  const add=(id,kind,title,note,refs=[])=>save(db,catalog,{id,kind,expected:0,requestId:id,patch:{title,note,refs}});
  const q=add('guide-question','questions','首次经过码头的玩家都看到了提示吗？','范围为三次静音试玩的合成观察。');
  const sources=[
    ['visit-01','第一次经过时停在仓库门前。玩家指出了闪光的位置。'],
    ['visit-02','玩家在码头停下，看到门边一闪，随即走向仓库。'],
    ['visit-03','玩家第一次从仓库门前经过，继续前行。回看时说当时漏看了闪光。']
  ].map(([id,note],i)=>add(id,'sources','合成观察 '+(i+1)+' · 码头入口',note));
  add('guide-draft','drafts','暗门提示的可见性','所有玩家都看到了提示。',[q,...sources].map(({id,rev})=>({id,rev})));
}
