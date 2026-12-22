import {save} from './store.mjs';
export function seedDiscussion(db,catalog){
  const put=(id,kind,title,note,refs=[])=>save(db,catalog,{id,kind,expected:0,requestId:'seed-'+id,patch:{title,note,refs}});
  const session=put('dock-session','sessions','暗门提示要给到什么程度？','下次判断：怎样兼顾静音试玩和探索感？');
  const refs=[{id:session.id,rev:session.rev}];
  put('dock-flash','ideas','轮廓闪光','在玩家接近时点亮门边，静音时仍能发现。',refs);
  put('dock-sound','ideas','环境音','用近处水声引导方向，需要能听到声音。',refs);
  put('dock-both','ideas','声光叠加','声音和闪光同时提示，线索更直接。',refs);
}
