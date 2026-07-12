# 面相知识库 (Physiognomy Knowledge Base)

> 本文档记录应用面相分析功能已实现理论的依据与算法映射。实现代码：
> `packages/rule-engine/src/{santing-wuyan,shier-gong,wuxing}`。
> 与手相知识库（`palmistry.md`）共用五行框架，支持手面相合参。
>
> 定位声明：传统文化/娱乐性质的性格特质叙事。policy.ts 的七类禁止声明
> （医疗诊断、决定论命运、死亡/灾祸预测、婚姻终结预测、财务承诺等）
> 对所有面相叙事生效，由 Convergence 层结构化强制。

## 1. 三庭五眼 (Vertical Thirds & Horizontal Fifths)

中国传统人像比例学的基准框架，也是现代美学分析沿用的量化标准：

- **三庭**：发际线→眉间（上庭）、眉间→鼻底（中庭）、鼻底→下巴（下庭），
  理想为各占 1/3。上庭传统主早年气象/思维，中庭主中年气象/意志与行动，
  下庭主晚年气象/务实与情感稳定。
- **五眼**：正面脸宽以眼宽为单位分五等分（两侧脸缘到外眼角、两眼、眼间距），
  理想为各占 1/5，衡量五官横向布局的均衡度。

可计算特征（MediaPipe 468 点 → `packages/rule-engine/src/santing-wuyan`）：
`santing.upper_ratio` / `santing.middle_ratio` / `santing.lower_ratio`（和为 1）、
`wuyan.eye_spacing_ratio` 等，全部为几何比值，无主观评分。

## 2. 十二宫 (Twelve Palaces)

《麻衣神相》体系将面部划分为十二个语义区域（命宫、财帛宫、兄弟宫、田宅宫、
男女宫、奴仆宫、妻妾宫、疾厄宫、迁移宫、官禄宫、福德宫、父母宫）。

本应用的处理方式（`packages/rule-engine/src/shier-gong`）：
- 每宫映射到关键点几何代理（如命宫=印堂区域开阔度 `shiergong.ming.openness`）。
- 只输出**可测量的几何量**（区域宽窄、比例），不输出气色/痣相（单目照片
  光照下不可靠，遵循「测不准就不测」）。
- 妻妾宫/男女宫等涉及亲密关系的宫位，在 weixin-mp 文案面渲染时走
  repositioned 中性表述（合规治理见 `packages/i18n-content/governance`）。

## 3. 五行脸型 (Five-Element Face Shapes)

五行学说将脸型归为五个原型（`packages/rule-engine/src/wuxing`）：

| 脸型 | 元素 | 传统描述 | 几何原型 (宽高比/颌额比/棱角度) |
|---|---|---|---|
| 木 mu | Wood | 面长清瘦 | 0.62 / 0.85 / 0.55 |
| 火 huo | Fire | 上宽下尖 | 0.72 / 0.68 / 0.35 |
| 土 tu | Earth | 敦厚方正 | 0.85 / 1.00 / 0.75 |
| 金 jin | Metal | 方正端直 | 0.78 / 0.95 / 0.65 |
| 水 shui | Water | 圆润丰盈 | 0.88 / 0.90 / 0.50 |

最近原型分类 + softmax 置信度（温度 0.15）。肤色气质等非几何维度不参与
计算，为文献记载的已知简化，置信度字段向叙事层传递不确定性。

## 4. 五行相生相克（两人匹配核心）

生成循环：木→火→土→金→水→木（相生，signal 0.9）；同元素 0.7；
间隔相克（木克土、土克水、水克火、火克金、金克木，signal 0.4）。

相克组合的叙事**必须**建设性重构（「张力带来成长」框架）—— 由
tone-checker 结构化强制，非提示词软约束。手相五行手型加入后，
`wuxing_hand_cycle` 维度复用同一循环逻辑（见 palmistry.md §6–7）。

## 5. 匹配维度与关系加权

见 `palmistry.md` §7 的关系类型权重表（new_acquaintance/friend/colleague/
classmate/romantic/spouse/sibling），实现于
`packages/rule-engine/src/compatibility`。

## 引用来源

- [千年面相学：古老传承揭开面相的秘密（知乎）](https://zhuanlan.zhihu.com/p/664598871)
- [传统面相学的特点（知乎）](https://zhuanlan.zhihu.com/p/496581194)
- [相学（百度百科：《麻衣神相》《神相全编》源流）](https://baike.baidu.com/item/%E7%9B%B8%E5%AD%A6/7570780)
- [MediaPipe Face Landmarker（468 点官方文档）](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
- 竞品与理论调研记录：见批准方案 `unified-jumping-book.md`（三庭五眼/十二宫/五行为市场主流面相应用共同理论基础）
