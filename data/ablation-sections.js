window.ABLATION_SECTIONS = [
  {
    "key": "execution",
    "factor": "执行与批量",
    "title": "执行路径与训练预算",
    "cases": [
      ["V1", "加参考预取"], ["V2", "批量 FK 与奖励"], ["V3", "扩大编译与融合 Adam"],
      ["V4", "合用批量 FK、编译与预取"], ["V5", "仅加 Critic 与世界模型 CUDA Graph"], ["V10", "仅捕获完整 Actor 更新"],
      ["V6", "Actor 与世界模型批量降至 2048"], ["V7", "Critic 拟合减至 2 轮"], ["V11", "世界模型批量降至 2048"]
    ]
  },
  {
    "key": "observations",
    "factor": "观测与参考",
    "title": "参考窗口与观测字段",
    "cases": [
      ["A1", "加未来根姿态"], ["A2", "加历史根姿态"], ["A3", "已有未来根姿态的基础上加历史根姿态"],
      ["A5", "加未来根位移"], ["K23", "参考每 5 帧采样"],
      ["K24", "Actor 参考精简至 640 维"], ["K33", "去掉 Critic 的 4 维误差"],
      ["K35", "Critic 参考精简至 640 维"], ["K36", "给精简后的 Critic 参考加 30 维相对位置"]
    ]
  },
  {
    "key": "world",
    "factor": "世界模型",
    "title": "世界模型的容量、目标与更新量",
    "cases": [
      ["B4", "世界模型预热 500 轮"], ["B4-control", "只采集 1250 轮"],
      ["V8", "世界模型宽度 2048 → 1024"], ["V9", "每轮拟合 10 → 5 批"],
      ["W7", "直接预测状态增量"], ["W10", "世界模型加在线归一化"],
      ["K8", "每轮五批时将世界模型宽度降至 1024"], ["K32", "世界模型加 LayerNorm"]
    ]
  },
  {
    "key": "networks",
    "factor": "Actor 与 Critic",
    "title": "策略与价值网络的结构",
    "cases": [
      ["L2", "有界潜变量改成 FSQ"], ["L3", "FSQ 潜变量 32 → 40 维"],
      ["W12", "未加 LayerNorm 时换用 GELU"], ["W13", "Actor 和 Critic 加 LayerNorm"],
      ["K12", "Actor 和 Critic 已有 LayerNorm 时换用 GELU"], ["K19", "移除 Actor LayerNorm"], ["K20", "移除 Critic LayerNorm"],
      ["K39", "Actor 输入加在线归一化"], ["K40", "Critic 输入加在线归一化"]
    ]
  },
  {
    "key": "optimizer",
    "factor": "优化器",
    "title": "优化器与学习率",
    "cases": [
      ["U4", "Actor 改为全 Adam"], ["U5", "世界模型改为全 Adam"],
      ["U6", "Critic 改为全 Adam"], ["U7", "三个网络改为全 Adam"],
      ["K14", "Actor 用 Muon 和 Adam"],
      ["K16", "世界模型改用 Muon 和 Adam"],
      ["K51", "固定 Critic 学习率"], ["K62", "使用参考直连时固定 Critic 学习率"]
    ]
  },
  {
    "key": "objectives",
    "factor": "奖励、终止与动作接口",
    "title": "跟踪目标、想象终止与动作接口",
    "cases": [
      ["B3", "加入骨盆位姿奖励"], ["W4", "加入根位姿终止"],
      ["W5", "加失败惩罚"], ["K27", "骨盆位置权重提高到 1.0"],
      ["K28", "位置核收窄到 0.2 m"], ["K29", "骨盆位置权重为 1.0 时收窄位置核"],
      ["K31", "加参考动作直连"], ["K55", "Actor 和世界模型用 Muon 时加参考动作直连"],
      ["K63", "根姿态核 0.4 → 0.3 rad"]
    ]
  },
  {
    "key": "sampling",
    "factor": "采样与随机化",
    "title": "参考起点采样",
    "cases": [
      ["U8", "取消官方采样的历史保留配额"], ["U9", "官方采样改为均匀抽帧"],
      ["S2", "对低回报分箱设概率上限"], ["K21", "Actor 用 Adam 时改为均匀抽帧"],
      ["K22", "Actor 用 Muon 时改为均匀抽帧"]
    ]
  }
];
