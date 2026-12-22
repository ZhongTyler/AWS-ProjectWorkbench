export const samples = {
  goals:['交付灯塔码头第一段试玩','本轮判断：第一次进码头的人能否发现暗门。'],
  tasks:['安排暗门复验','试玩 v1，记录第一次寻找入口的位置；明确所评版本。'],
  knowledge:['码头暗门设计约定','暗门在右侧旧仓库。可检验的假设是轮廓闪光帮助定位。'],
  reviews:['在游戏内尺寸复查提示','记录观察、对应输入与修改范围，交回后由负责人复验。'],
  builds:['码头试玩 v1 与 v2','v1 保留环境光；v2 增加门框闪光。'],
  links:['暗门提示讨论的项目去向','项目试做轮廓闪光，另一个项目可独立保留候选。'],
  assets:['远景信标两种亮法','A 稳定亮光，B 双脉冲；在深色背景中按实际尺寸观察。'],
  compare:['信标 A / B','本次选择用于港口远景的动画。'],
  installs:['当前构建使用信标 A','选择 B 后，还需工程产物确认实际引用。'],
  owners:['美术与程序接力','美术负责候选 B；程序负责集成后返回安装依据。'],
  deps:['把信标接入码头','输入是通过远景审阅的版本，返回构建和接入凭据。'],
  budget:['安排一个工作日','美术半天，集成半天；额外返工半天后核对差额。'],
  level:['旧仓库触发范围','调整后从相同起点接近门框，记录可触发位置。'],
  checks:['记录相同输入的结果','保存输入、实际输出与所评版本。'],
  cases:['字幕第一句越过零点','输入 200–1200 毫秒，整体提前 500 毫秒，预期输出 0–700 毫秒。'],
  versions:['字幕工具修订对照','旧算法直接偏移；修订版把开始时间截到零。'],
  timeline:['三句字幕时间轴','按同一偏移检查零点、普通区间和末句。'],
  sessions:['继续讨论暗门提示','正在权衡可发现性与探索感，下一步选择试做方式。'],
  ideas:['轮廓闪光、环境音、两者叠加','保留各自适用条件，比较静音试玩与视觉提示。'],
  decisions:['把轮廓闪光交给项目','确认采用范围，建立试玩任务并保留候选来源。'],
  questions:['所有玩家都发现了提示吗？','问题范围限于样例的三份合成观察。'],
  sources:['三份观察原文','一：静音时发现闪光。二：回到码头时发现提示。三：首次经过时漏看。'],
  drafts:['核对“所有玩家都看到了提示”','审查量词与真实记录，保留能回到原句的依据。']
};
export function shiftInterval([start,end],offset,legacy=false){
  return [legacy?start+offset:Math.max(0,start+offset),Math.max(0,end+offset)];
}
export function captionRows(offset,legacy=false){
  if(!Number.isSafeInteger(offset)||Math.abs(offset)>60000)throw Error('偏移应为 ±60000 内整数毫秒');
  return [[200,1200],[2200,3200],[4200,5200]].map(([start,end])=>({
    original:[start,end],result:shiftInterval([start,end],offset,legacy)
  }));
}
