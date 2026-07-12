# 算法与理论依据 (Algorithm & Theory)

> 深度理论知识库（含引用出处）见 `docs/knowledge-base/physiognomy.md`（面相）
> 与 `docs/knowledge-base/palmistry.md`（手相）。本文档聚焦"理论 → 公式 →
> 代码"的映射与数值出处，保证每个数值可追溯。

## 0. 输入

- 面部：MediaPipe Face Landmarker，478 点输出**截断为经典 468 点拓扑**
  （`apps/vision-service/app/mediapipe_runner.py`；规则引擎全部索引基于 468
  拓扑，见 CLAUDE.md 不可变更约束）。
- 手部：MediaPipe Hand Landmarker 21 点 + 掌心 ROI 经典 CV 掌纹提取
  （`apps/vision-service/app/palm/line_extractor.py`）。
- 坐标均为归一化 [0,1]；所有比值特征与图像分辨率无关。

## 1. 三庭五眼 (`packages/rule-engine/src/santing-wuyan/`)

- 三庭：`发际(10)→印堂(8)`、`印堂→鼻底(2)`、`鼻底→下巴(152)` 三段垂直距离
  归一化为和为 1 的三个比值（featureRef `santing.upper/middle/lower_ratio`）。
  理想值各 1/3（经典人像比例学标准，测试基准
  `test/fixtures.ts buildIdealFaceLandmarks` 构造精确 1/3 几何）。
- 五眼：脸缘(234/454)与内外眼角把脸宽分五段，各段/总宽为比值，理想各 1/5。

## 2. 十二宫 (`shier-gong/`)

十二宫位映射为可测几何代理（例：命宫=印堂开阔度=眉间距/脸宽）。只输出几何
量，不输出气色/痣相（单目照片下不可靠——"测不准就不测"原则）。每个特征带
`palace` 标签供叙事层引用。

## 3. 五行脸型 (`wuxing/`)

三个几何轴：宽高比（脸宽/脸高）、颌额比（下颌宽/额宽）、下颌棱角度
（下巴顶点夹角/π）。五个原型向量（木/火/土/金/水，数值见代码
`PROTOTYPES`，标定依据为传统五行脸型的形态描述），最近原型分类 +
softmax(-d/T) 置信度，温度 T=0.15。肤色气质不参与（文档化的已知简化）。

## 4. 五行手型与指相 (`palmistry/`)

- 掌长=腕(0)→中指MCP(9)；掌宽=食指MCP(5)→小指MCP(17)；指长=各指分段折线和。
- 特征：`palm.aspect_ratio`、`palm.finger_palm_ratio`、
  `palm.digit_ratio_2d4d`（食指/无名指，形态测量学中真实存在的 2D:4D 指标）、
  `palm.thumb_palm_ratio`、`palm.pinky_ring_ratio`（"小指过三关"量化代理，
  传统标准≈0.8）。
- 五行手型原型（aspect_ratio × finger_palm_ratio 二维最近原型 + softmax，
  T=0.15）：木(1.40,0.88) 火(1.35,0.72) 土(1.02,0.68) 金(1.08,0.80)
  水(1.22,0.85)。标定基于典型人手比例区间（中指/掌长≈0.7–0.8、掌长宽比
  ≈1.0–1.4），与传统"掌长指长为木、掌方指短为土…"的定性描述对齐；
  皮肤纹理/软硬/露节不可由关键点测量，已在知识库明示为局限。

## 5. 掌纹线提取（经典 CV）

流程：CLAHE 对比度归一 → 黑帽形态学（纹线比周围皮肤暗）→ 掌心凸包 ROI 内
Otsu 二值化 → 连通域 → PCA 主轴方向/长度 → 归一化掌坐标系
（u=拇指侧→尺侧, v=腕→指根）分类：

| 线 | 判据（centroid/主轴角） |
|---|---|
| 感情线 heart | v∈[0.55,1.1] 且横向（<40°） |
| 智慧线 head | v∈[0.28,0.62) 且横向 |
| 生命线 life | u<0.48、v∈[0.05,0.8]、陡向（≥35°） |
| 命运线 fate | u∈[0.32,0.68]、纵向（>55°）——传统上并非人人可见 |

护栏：组件长度≥0.22×掌长、清晰度（黑帽均值缩放）≥0.3——CLAHE 放大的传感器
噪声会被 Otsu 二值化成大连通域，清晰度下限阻止把噪声当纹线；检不出一律
`detected=false`，长度/清晰度归零，不编造。学术参考（主线提取率 ~95% 的
方法族）见知识库引用。

## 6. 两人匹配信号 (`compatibility/`)

- **五行相生相克**（脸型与手型共用同一循环）：生成序 木→火→土→金→水→木；
  相生 0.9 / 同元素 0.7 / 相克 0.4。数值语义：信号供叙事层参考，相克≠"不合"
  ——语气检查强制建设性重构。
- **三停均衡**：双方三庭比值平均差 → `clamp01(1-3·meanDiff)`。
- **性情互补**：下颌棱角度差 → `clamp01(1-|Δ|)`。
- **掌型互动**（双方都有掌照才计算）：手型五行同循环打分。

### 关系类型加权

7 种关系（新认识/朋友/同事/同学/恋人/夫妻/兄弟姐妹）各有确定性权重向量
（`RELATIONSHIP_MODE_WEIGHTS`，行和=1，见知识库 §7 表）。设计依据：亲密
关系最重五行相生（夫妻 0.40），协作关系最重性情互补（同事 0.40），同源
关系最重结构相似（兄弟姐妹三停 0.35）。缺失维度（无掌照）权重按比例重归一
（`computeWeightedOverallSignal`）。加权总分作为
`compatibility.overall_weighted` 进入 Context——**LLM 只叙述这个分数，
从不自行计算**。

## 7. 叙事层的边界

规则引擎输出全部为确定性数值信号；主观解读文本由 Harness 管线生成并受
Convergence 四道检查约束（结构、引用、政策、语气），详见
`docs/architecture.md` §3 与 `docs/compliance-content-governance.md` §3。
