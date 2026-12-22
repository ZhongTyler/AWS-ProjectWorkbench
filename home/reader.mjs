export const reader={
 project:'项目',manual:'项目手册',story:'设计演变',assets:'在用资源',motion:'动作室',owner:'项目联系人',
 play:'开始试玩',exit:'退出试玩',full:'全屏',refresh:'刷新',close:'关闭',game:'雾港信号',title:'雾港信号',live:'可以试玩',
 intro:'雾太浓，船靠不了岸。跟着灯塔发出的信号，敲开北码头的三道闸门。',known:'请核对构建',synced:true,
 base:'码头场景',done:'已完成',dag:'闸门谜题',hammer:'守卫动作',working:'待审阅',team:'靠岸演出',later:'计划中',milestones:'项目进度',next:'查看计划',
 todo:'待审阅',ask:'能分辨举锤示意和下击吗？',reason:'对照两个动作，记下最早能看清意图的时刻。',open:'进入动作室',
 design:'设计',config:'参数',plan:'计划',draft:'草案',core:'信号',feedback:'反馈',arms:'守卫',live2:'当前',original:'查看原始决定',before:'提案',qq:'选择依据',
 find:'搜索项目手册',findStory:'搜索设计演变',empty:'没有匹配的内容',seeNow:'看当前设计',err:'读取失败',ee:'预览不可用',
 items:[
 ['design','core','三道闸门','按东、北、西的顺序敲门，暗门才会打开。'],
 ['design','feedback','敲错以后','清空已亮的闸门，让玩家从第一个方向重新尝试。'],
 ['config','core','通关条件','连续敲对 3 次。没有时间限制。'],
 ['plan','plan','先验证判断时机','用动作室对照示意与下击。守卫还没有接入试玩版。'],
 ['draft','draft','声音能否替代灯光？','下一版可以试试让不同方向的雾笛给出线索。']
 ],
 history:[
 ['core','从计时改为顺序','取消倒计时，保留信号顺序。','先试限时敲门。','希望先看懂信号，再考虑节奏压力。'],
 ['feedback','让失误看得见','敲错后熄灭所有灯。','只提示失败。','重新开始时，亮灯数量要与实际进度一致。']
 ]
};
