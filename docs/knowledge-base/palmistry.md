# 手相知识库 (Palmistry Knowledge Base)

> 本文档是应用手相分析功能的理论依据与算法映射说明。所有可计算特征都映射到
> `packages/rule-engine/src/palmistry` 中的具体公式；LLM 叙事层只能引用这里
> 定义并由规则引擎实际测量出的 `featureRef`（palm.* 命名空间），引用校验由
> Convergence citation-validator 强制执行。
>
> 定位声明：手相内容与面相一致，属于传统文化/娱乐性质的性格特质叙事，
> **禁止**输出医疗健康诊断、寿命预测、决定论式命运断言（policy.ts 七类禁止
> 声明同样适用于手相叙事）。

## 1. 理论体系总览

手相学（掌相学）在中西方均有独立传统：

- **中国手相**：以「天、地、人」三才纹（感情线=天纹、智慧线=人纹、生命线=地纹）
  为核心，辅以五行手型分类（金木水火土形手）、五指主属、掌丘气色。
  经典文献：《麻衣神相》《神相全编》（宋明相学集大成，与面相共用五行框架）。
- **西方手相 (Chiromancy)**：四大主线（Life/Head/Heart/Fate line）+ 八大掌丘
  （以行星命名）+ 手型四元素分类（土/风/火/水手）。

本应用采用「中国五行框架为主、掌丘八丘为辅」的混合体系，使手相的五行手型
可以与面相的五行脸型在**同一个相生相克循环**中做合参与两人匹配。

## 2. 掌纹主线（三大主线 + 两条副线）

| 线 | 中式名 | 走向（解剖参照） | 传统主属 | 应用叙事域（正面框架） |
|---|---|---|---|---|
| 生命线 Life Line | 地纹 | 拇指与食指之间起，环绕金星丘弧行向腕部 | 生命力、精力状态 | 活力与生活节奏特质 |
| 智慧线 Head Line | 人纹 | 拇指食指间起，横向/斜向月丘延伸 | 思维方式、应变与创造力 | 思考风格（直线=务实条理，弧线=创意发散） |
| 感情线 Heart Line | 天纹 | 小指下方起，弧行向食指/中指方向 | 情感表达、亲密关系态度 | 情感表达风格与人际温度 |
| 命运线 Fate Line | 事业线/玉柱纹 | 腕部向中指方向纵行（并非人人可见） | 事业投入度、目标感 | 目标驱动力（无命运线≠无事业，传统上解读为灵活多元路径） |
| 婚姻线 Marriage Line | 结婚线 | 小指根部与感情线之间的短横线 | 亲密关系 | **小程序端禁用此词**；仅在 direct 文案面（Web/App）以"亲密关系风格"表述 |

**重要边界**：生命线长短与寿命无关（现代手相文献亦明确否认此关联），策略层
（policy.ts `deterministic_fate` / `medical_claim` 类目）禁止任何寿命/健康结论。

### 可计算特征（视觉服务 CV 掌纹提取 → rule-engine 归一化）

MediaPipe Hand Landmarker 只输出 21 个骨骼关键点，掌纹本身需经典 CV 提取
（掌心 ROI 内 Canny/形态学 + 主线方向滤波；学界报告主线提取率可达 ~95%，
见文末引用）。每条主线归一化为：

- `palm.{life|head|heart|fate}_line_detected` — 是否可靠检出（score 0/1）
- `palm.{...}_line_length` — 线长 / 掌长 归一化比值 (ratio)
- `palm.{...}_line_clarity` — 对比度/连续性得分 (score 0..1)

## 3. 八大掌丘（Mounts）

| 丘 | 位置（关键点参照） | 传统主属 |
|---|---|---|
| 金星丘 | 拇指根部（THUMB_CMC 周围） | 活力、亲和 |
| 木星丘 | 食指根部 (INDEX_MCP) | 进取心、领导欲 |
| 土星丘 | 中指根部 (MIDDLE_MCP) | 审慎、责任感 |
| 太阳丘 | 无名指根部 (RING_MCP) | 审美、表达 |
| 水星丘 | 小指根部 (PINKY_MCP) | 机智、沟通 |
| 月丘 | 掌缘近腕（小指侧） | 想象力、直觉 |
| 第一火星丘 | 金星丘与木星丘之间 | 行动勇气 |
| 第二火星丘 | 水星丘与月丘之间 | 冷静自持 |

掌丘的「隆起程度」需要 3D/光影信息，单目照片测不可靠 —— v1 **不输出**掌丘
饱满度数值，只把掌丘作为掌纹线起止位置的解剖参照系（例如感情线终点落在
木星丘 vs 土星丘区域 → `palm.heart_line_end_region`，离散特征，Phase 后续）。
这是「测不准就不测」原则：绝不伪造测量值。

## 4. 五行手型（核心可计算分类）

与面相五行脸型同框架，由 21 关键点纯几何计算（`packages/rule-engine/src/palmistry`）：

基础测量：
- 掌长 `palmLength` = WRIST(0) → MIDDLE_MCP(9) 距离
- 掌宽 `palmWidth` = INDEX_MCP(5) → PINKY_MCP(17) 距离
- 指长 = 各指 MCP→PIP→DIP→TIP 分段折线长之和（拇指 CMC→MCP→IP→TIP）

派生特征（featureRef）：
- `palm.aspect_ratio` = 掌长/掌宽（方掌 ≈1.0–1.1，长掌 ≥1.3）
- `palm.finger_palm_ratio` = 中指长/掌长（短指 ≈0.70，长指 ≥0.85）
- `palm.digit_ratio_2d4d` = 食指长/无名指长（文献中真实存在的形态测量学指标）
- `palm.thumb_palm_ratio` = 拇指长/掌长
- `palm.pinky_ring_ratio` = 小指长/无名指长（传统「小指过三关」的量化代理）

五行手型原型（最近原型 + softmax 置信度，温度 0.15，与 wuxing 脸型同法）：

| 手型 | 传统描述 | aspect_ratio 原型 | finger_palm_ratio 原型 |
|---|---|---|---|
| 木形手 | 掌长指长、瘦而露节（哲学手） | 1.40 | 0.88 |
| 火形手 | 掌长指相对短、指尖锐（精神手） | 1.35 | 0.72 |
| 土形手 | 掌厚方、指粗短（篦形手） | 1.02 | 0.68 |
| 金形手 | 掌方正、指匀称（方形手） | 1.08 | 0.80 |
| 水形手 | 掌圆润、指丰圆细长（圆锥手） | 1.22 | 0.85 |

原型值为基于典型人手比例（中指长约为掌长 0.7–0.8、掌长宽比约 1.0–1.4）
的工程标定，标定依据与局限（皮肤纹理、软硬、露骨程度不可由关键点测量）
在此明示 —— 分类置信度随特征偏离原型而下降，harness Context 会携带
`shapeConfidence` 供叙事层弱化低置信结论。

## 5. 五指主属（指相）

| 指 | 相学名 | 传统主属 | featureRef |
|---|---|---|---|
| 拇指 | — | 意志、幼年基础 | palm.thumb_palm_ratio |
| 食指 | 木星指 | 进取、自尊 | palm.digit_ratio_2d4d（相对无名指） |
| 中指 | 土星指 | 自控、审慎 | palm.finger_palm_ratio |
| 无名指 | 太阳指 | 审美、冒险 | palm.digit_ratio_2d4d |
| 小指 | 水星指 | 表达、机变 | palm.pinky_ring_ratio |

标准参照：无名指/食指通常达中指第一节中部，小指达无名指第一关节
（`pinky_ring_ratio` ≈ 0.8 为传统「标准」，过之为长）。

## 6. 手面相合参（Combined Analysis）

传统相术强调「整体结合才达上乘」——面相与手相不是两套独立结论，而是互为
印证。应用的合参规则（deterministic，在 rule-engine 完成，LLM 只做叙事）：

1. **五行合参**：脸型五行与手型五行放入同一相生相克循环 ——
   - 同气（同element）：特质自洽、表里一致 → 合参置信度提升
   - 相生：内外互补（如木形脸+水形手 = 水生木，滋养型组合）
   - 相克：张力型组合，叙事必须走「差异带来适应力」的建设性框架
     （Convergence tone-checker 同样约束单人合参叙事）
2. **维度并集**：单人合参报告 = 面部特征（三庭五眼/十二宫/五行脸型）∪
   手部特征（五行手型/指比/掌纹线），每条 trait 仍必须引用具体 featureRef。
3. **两人匹配扩展**：在原有 wuxing_cycle（脸）、santing_balance、
   temperament_complement 三维度上，双方都有手相数据时增加第四维度
   `wuxing_hand_cycle`（手型五行相生相克），按关系类型加权（见下节）。

## 7. 关系类型（Relationship Modes）

多人匹配必须先声明关系类型；不同关系对各维度的权重不同（权重是确定性
规则引擎参数，写入 Harness Context，可审计）：

| mode | 中文 | wuxing_cycle(脸) | santing_balance | temperament_complement | wuxing_hand_cycle(手,若有) |
|---|---|---|---|---|---|
| new_acquaintance | 新人/初识 | 0.20 | 0.20 | 0.40 | 0.20 |
| friend | 朋友 | 0.20 | 0.25 | 0.35 | 0.20 |
| colleague | 同事 | 0.15 | 0.25 | 0.40 | 0.20 |
| classmate | 同学 | 0.20 | 0.25 | 0.35 | 0.20 |
| romantic | 恋人 | 0.35 | 0.20 | 0.25 | 0.20 |
| spouse | 夫妻 | 0.40 | 0.20 | 0.20 | 0.20 |
| sibling | 兄弟姐妹 | 0.25 | 0.35 | 0.20 | 0.20 |

设计依据：亲密关系（恋人/夫妻）传统上最重五行相生（「相生相成」）；协作
关系（同事）更重气质互补；同源关系（兄弟姐妹）重三停均衡的相似性。无手相
数据时第四维权重按比例归一到前三维。**所有模式的低分结果都必须经过
constructiveClosing 建设性重构**（tone-checker 无关系类型豁免）。

> 微信小程序端合规注意：romantic/spouse 在 weixin-mp 文案面渲染为
> 「默契洞察」类中性表述，禁用「姻缘/婚配」词汇（lintWeixinMpCopy 校验）。

## 8. 落地映射

| 知识点 | 代码位置 |
|---|---|
| 21 关键点契约 | `packages/schema/src/palm.ts` |
| 手型五行/指比几何 | `packages/rule-engine/src/palmistry/` |
| 掌纹 CV 提取 | `apps/vision-service/app/palm/`（MediaPipe Hand Landmarker + 掌心 ROI 主线提取） |
| 合参/关系加权 | `packages/rule-engine/src/compatibility/` |
| 关系类型契约 | `packages/schema/src/compatibility.ts` |

## 引用来源

- [手相三大主线：生命线、智慧线、感情线详解（好赞易学）](https://www.howzan.com/shou-xiang-san-da-zhu-xian-sheng-ming-xian-zhi-hui-xian-gan-qing-xian-xiang-jie/)
- [【手相篇】如何正确认识你的生命线、智慧线、感情线（知乎）](https://zhuanlan.zhihu.com/p/703932211)
- [手掌五大线的意义和作用（易经堂/搜狐）](https://m.sohu.com/n/472412318/)
- [透过手相八大丘探索命运的秘密（知乎）](https://zhuanlan.zhihu.com/p/409515750)
- [掌丘（百度百科）](https://baike.baidu.com/item/%E6%8E%8C%E4%B8%98/1709639)
- [史上最精准五种手型五行分类（知乎）](https://zhuanlan.zhihu.com/p/719319722)
- [五行对应五种手型（知乎）](https://zhuanlan.zhihu.com/p/413196344)
- [手诊特辑：手形中的五行（知乎）](https://zhuanlan.zhihu.com/p/106274113)
- [手相学：五指分别代表什么（许少锋风水）](http://www.unfengshui.com/arc/zhouyi/shou/5357.html)
- [手相指相学：手指形状与长度的含义（好赞易学）](http://www.howzan.com/shou-xiang-zhi-xiang-xue-shou-zhi-xing-zhuang-yu-chang-du-de-han-yi-zhuan-ye-shou-xiang/)
- [Palmistry: The Four Major Lines (Ryland Peters)](https://rylandpeters.com/blogs/health-mind-body-and-spirit/palmistry-the-four-major-lines)
- [How To Read Palms: A Beginner's Guide (Almanac)](https://www.almanac.com/how-read-palms-beginners-guide-pictures)
- [Palmistry Basics: Understand Your Palm Lines & Mounts (Palmyst)](https://palmyst.com/blog/palmistry-101-understanding-the-basics)
- [MediaPipe Hand Landmarker（21 关键点官方文档）](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
- [Palm-line detection (Liu & Zhang, 学术论文)](https://www.semanticscholar.org/paper/Palm-line-detection-Liu-Zhang/da000a2ce4e85745adb13629262cf2001980fd04)
- [Palmprint recognition based on principal line features (PMC)](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12453761/)
- [相学（百度百科，手面相合参传统）](https://baike.baidu.com/item/%E7%9B%B8%E5%AD%A6/7570780)
