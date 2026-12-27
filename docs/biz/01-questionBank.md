# 01 - question bank

> 核心描述: 题库业务完整设计思路. ai agent 需要严格按照设计进行实现.
>
> ai agent 只能同步追加到末尾的 `## 细节` 段下.

## 思路

考虑如下:
- 题库是规范不是实现, 依赖解析器对题库索引的创建和管理.
- 题库不绑定任何固定位置, 通过导入导出形式管理.
- 题库不具备业务语义, 纯题库数据存储, 可插拔, 应用解耦.
- 题库是最小可能集合, 只包含必要的字段.

将题库抽离语义关联后得到的共性:
1. 上文: 题目的材料, 与题目弱关联, 可以与题目形成多种关系
2. 题目: 能得到明确的可校验结果的问题
3. 下文: 与题目关联, 通常可以为 [ 选项, 提示, 附注等 ]
4. 答案: 与题目关联, 作为校验参考

对常规题目类型进行如下字符串编码(dns编码规范):

```
单选: single.choice
多选: multiple.choice
判断: judgement.choice
填空: fill
表述(包含: 简答, 计算, 证明等以用户输入为主): descriptive
编程: program
```

至少要解决:
1. 基本结构
2. i18n
3. 外部资源
4. 关联关系
5. 拓展

> 基本结构

- 题库(question bank): 可被解析器解析的具名目录, 目录名称不要求唯一. 内部包含多个题源.
- 题源(question source): 题目的实际来源. 在一个题库下的所有题源都为一个题型, 题源做题库内的不同尺度的章节性划分.
- 题块(question chunk): 四元组表示一个完整的题.
  - 上文(preceding): 符合 preceding schema 的 json document.
  - 题目(question): 符合 question schema 的 json document.
  - 下文(following): 符合 following schema 的 json documemt.
  - 答案(answer): 符合 answer schema 的 json document.

补充:
- 解析器从题库根开始向下解析, 构建合适的索引. 持久化到数据库属于 biz 层行为. biz 层补充题库相关的业务状态.

> i18n

核心通过语义化节点协同 lang 属性机制实现.
- I18nGroup: i18n 选择渲染分组节点
- I18nParagraph: i18n 段落
- I18nText: i18n 文本
- I18n<node_name>: i18n 节点

> 外部资源

考虑:
- 上文可能存在: 图像(多种格式), video, audio, 文件(常规文件, 压缩包等).
- 题目不可能存在特殊资源, 通常为题目描述文本.
- 下文可能存在: 图像(多种格式)
- 答案可能存在: 图像(多种格式), video, audio.
- 不同题源不可能共享资源目录.
- 同一题源下的题块允许存在资源共享.

对于资源节点而言, 在代码中通过 src 等进行引用, 资源通常有如下位置:
- 题库内
  + 题源子目录下各自独立
  + 不同题块部分资源隔离
- 题库外
  + oss 对象存储服务
  + ftp 服务端点
  + 静态资源服务器

核心就如下几点:
- 对于题库内通常无须进行资源缓存, 应用依赖本地题库进行加载, 资源存在本地, 有访问权限即可.
- 题库外在处理资源时会对资源缓存, 缓存被应用管理, 可以进行清除. 命中缓存时效果与题库内资源类似处理.
- 无须共享的资源通过 assets 借助层级 fs 进行隔离.
- 共享的资源通过 题块组 处理.

设计思路:
- 所有的资源无一例外都在 assets/** 下, 不同 assets/ 的层级可以不同, 用于不同题源的题块专属资源隔离.
- assets/ 下可以通过子目录进一步对资源进行隔离, 可以以资源类型为分类
- 同一题源下的题块通过题块组进行题块部分共享, 包含资源.

> 关联关系

通过 题块组 进行关联.

> 拓展

依赖解析器实现. 应当统一解析器抽象以便拓展题库渲染格式.

## 前端

## 后端

暴露到前端的服务能力:
- 导入题库
- 导出题库
- 重载题库
- 校验题库
- 同步题库
- 获取题库列表
- 获取题库元信息
- 获取题源列表
- 获取题块列表
- 题块收藏
- 题块标记
- 刷题分析
- 业务题库参数管理

后端核心聚焦:
- 题库解析
- 题库索引管理

## 细节

- 题库分析不同 group 的持久化紧凑json结构:
```json
/* 
group: sync.sync_and_verification.analysis
func:
- RecordSyncState(dto SyncStateDto{State, Timestamp int})
- RetrieveSyncState(ro <domain>RetrieveOptionDto{...}) []SyncStateDto
  - ro 不加前缀可以定义无业务语义取回选项, 例如: since, count, limit等.
  - ro 加前缀可以定义业务特定取回选项, 例如: 加 SyncState 前缀可以用于筛选等高级控制.
调用时机:
- 记录: 导入题库; 手动同步; 导出题库.
- 取回: 展开指定group.
处理:
1. 同步状态设置可以直接在后端同步函数内调用, 无需前端调用(注意无须修改记录接口的暴露性), 在合适位置调用对应 Record 方法即可. 理由: 避免不必要的参数传递冗余.
2. 如果前端控件定长显示状态(即总是固定显示30个状态节点), 有如下:
- 最右侧始终为今天.
- 记录不足控件固定长度时, 左侧使用 0 状态填充.
- timestamp 在同一天的记录以最后一次的为准.
- 实现时, 以 since = now - len*scan 为基准返回 created_at > since 的记录, 将这些记录根据 ui 控件时间尺度映射到指定 len slot 中, 无 record 映射的槽位默认为 0 状态. 例如: 通过合适的 dto 传递必要的参数后(假设为 now, len, scan), 后端先计算出 since(int 时间戳, 记录左边界), repo 层通过 since 返回记录, sql 层只返回原始所有行, service 层解析映射到 len 长的列表中, 最后返回 len 长的列表, ui 层直接使用 len 长的列表绑定到控件.
- service 在任何基于时间尺度的映射都使用解析 record 后的 timestamp 字段. timestamp 字段和created_at的关系毫无疑问一定是: timestamp <= created_at, 原则上甚至不可能等于.
3. 几个要点解释:
- 为什么 since 一定是合理的: timestamp 设置的时间戳在数值上一定小于数据库该条记录的created_at, 这可以保证 since 是理论一定正确左边界, 因为是基于公式计算的, 语义上一定能够精确计算到基于今天向前推n天的某个时间.
*/
{
  "state": {
    "type": "number",
    "value": <0..=3>
  },
  "timestamp": {
    "type": "number",
    "value": <time.now>
  }
}
/* 
group: verification.sync_and_verification.analysis
func:
~(与sync类似结构)
调用时机:
- 记录: 导入题库, 导出题库, 手动同步, 手动校验.
- 取回: 展开指定group.
处理:
~(与sync处理类似)
*/
{
  "state": {
    "type": "number",
    "value": <0..=3>
  },
  "timestamp": {
    "type": "number",
    "value": <time.now>
  }
}
/* 
group: practice_last_week.analysis
func:
~(与sync类似结构)
调用时机:
- 记录: 无须额外记录, 与passed_per_source.pass_rate.analysis共用记录.
- 取回: 展开指定group.
处理:
- 通过 since 将周内的 passed_per_source.pass_rate.analysis 记录全部返回.
- 通过 7*24 slots 对记录分组, 分组内统计计数.
- 将分组返回前端 ui 控件消费.
*/
{}
/* 
group: practice_last_year.analysis
func:
~(与sync类似结构)
调用时机:
- 记录: 无须额外记录, 与passed_per_source.pass_rate.analysis共用记录.
- 取回: 展开指定group.
处理:
- 通过 since 将年内的 passed_per_source.pass_rate.analysis 记录全部返回.
- 通过 366 slots 对记录分组, 分组内统计计数.
- 将分组返回前端 ui 控件消费.
*/
{}
/* 
group: practised_sources.source_courage.analysis
func:
~(与sync类似结构)
detail:
- 该 group 依赖 question_sources 和 question_chunks 表联合即可得到需要的数据.
- 该 group 语义解释为每题源已刷题块数(单题源下, practiced_count > 0 的题块数).
调用时机:
- 记录: 无须额外记录
- 取回: 展开指定group.
处理:
- question_sources 和 question_chunks 表的字段通过 sql 可以实现返回每个 question source 的已练习chunk数.
*/
{}
/* 
group: practised_vs_unpractised.source_courage.analysis
func:
~(与sync类似结构)
detail:
- 该 group 依赖 question_sources 和 question_chunks 表联合即可得到需要的数据.
- 该 group 语义解释为该题库下已刷vs未刷(本题库全题源下, practiced_count > 0 题块数 vs practiced_count = 0 题块数).
调用时机:
- 记录: 无须额外记录
- 取回: 展开指定group.
处理:
- question_sources 和 question_chunks 表的字段通过 sql 可以实现返回指定题库下已练习chunk数和chunk总数
- 未练习chunk数 = chunk总数 - 已练习chunk数.
*/
{}
/* 
group: passed_per_source.pass_rate.analysis
func:
~(与sync结构类似)
detail:
- 该 group 语义解释为校验记录.
调用时机:
- 记录: 非校验状态下的题目有效校验.
- 取回: 展开指定group.
处理:
- 该 group 记录至少可以用于得到指定时间范围内的: 不同题源的已刷题块数, 不同题源的题块通过数, 刷题数, 刷题通过数, 刷题通过率.
- 该 group 通常用于其他 group 引用记录, 递推计算. 例如:
  - 通过时间戳范围(可以以不同尺度进行, 比如: h, day, week, month, year)限定得到该时间范围内的: 练习题目量, 练习题目正确率, 练习题源分布情况.
*/
{
  "qsource": {
    "type": "number",
    "value": <1..> // question source id
  },
  "qchunk": {
    "type": "number",
    "value": <1..> // question chunk id
  },
  "verifiedState": {
    "type": "number",
    "value": <0..3> // 采用和标准 verification state 一致的映射
  },
  "timestamp": {
    "type": "number",
    "value": <time.now>
  }
}
/* 
group: average_pass_rate.pass_rate.analysis
func:
~(与sync结构类似)
调用时机:
- 记录: 无须额外记录
- 取回: 展开指定group.
处理:
- 通过 pass_rate_per_source.pass_rate.analysis 的处理可以得到每个题源的通过率
- 题库平均通过率 = 题源(有记录)通过率求和/题源(有记录)总数
*/
{}
/* 
group: pass_rate_per_source.pass_rate.analysis
func:
~(与sync结构类似)
调用时机:
- 记录: 无须额外记录
- 取回: 展开指定group.
处理:
- 通过 passed_per_source.pass_rate.analysis 获取所有练习记录, 解析结构.
- 通过 question_sources 和 question_chunks 表可以得到每个题源的总 chunk 数.
- 题源的通过率 = 本题源校验成功数/本题源练习总数.
*/
{}
```
