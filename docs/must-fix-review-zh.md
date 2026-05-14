# 作品集项目必须修问题清单

面向目标：**年薪 500 万日元左右的前端 / 全栈 / 产品工程岗位**

这份文档从“比较苛刻的技术面试官”和“高级工程师做上线评审”的双重视角整理。  
目标不是否定项目，而是明确哪些地方如果不修，会明显拉低你在面试中的可信度。

---

## 1. 结论先行

这个项目的优点很明显：

- UI 完成度高，产品感不错
- Next.js + Supabase + Auth + i18n 都接起来了
- 有本地 smoke test，也有技术文档

但如果站在更严格的工程视角，它现在更像：

> “一个完成度不错的单页面 demo”，  
> 而不是“一个权限、数据模型、业务流程都已经站稳的后台系统”。

如果要拿它冲击更稳的面试结果，至少要先把下面的 **P0 / P1 问题**收掉。

---

## 2. P0：必须优先修的致命问题

## P0-1. 现在的 Auth 不是真正的授权控制，匿名用户实际上可以直接改库

**证据**

- [20260414130200_enable_table_rls.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260414130200_enable_table_rls.sql:7)
- [20260414130200_enable_table_rls.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260414130200_enable_table_rls.sql:19)
- [20260414130200_enable_table_rls.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260414130200_enable_table_rls.sql:37)
- [20260414130200_enable_table_rls.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260414130200_enable_table_rls.sql:55)
- [20260414130200_enable_table_rls.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260414130200_enable_table_rls.sql:73)
- [smoke-test-supabase.mjs](/Users/chengchenghao/Desktop/order-image-asset-manager/scripts/smoke-test-supabase.mjs:29)

**问题本质**

- 表面上系统有登录页、有 Magic Link、有 `/auth`
- 但数据库策略当前允许 `anon` 对多个核心表直接 `select / insert / delete`
- 这意味着知道项目 URL 和 anon key 的人，不登录也能操作核心数据

**为什么这是致命问题**

- 面试官会直接判定：你做的是“认证 UI”，不是“授权系统”
- 这会让整个项目的“企业级”叙事站不住

**必须修的方向**

- 将写权限收紧到 `authenticated`
- 不止做到“登录后可写”，还要做到“只允许访问自己有权限的数据”
- 引入 `workspace_id` / `owner_user_id` / 成员关系表，而不是 `WITH CHECK (true)`

---

## P0-2. Storage 也是公开可写可删，图片资产没有任何真正保护

**证据**

- [20260412144148_create_storage_bucket.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260412144148_create_storage_bucket.sql:1)
- [20260412144148_create_storage_bucket.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260412144148_create_storage_bucket.sql:5)
- [20260412144148_create_storage_bucket.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260412144148_create_storage_bucket.sql:10)
- [20260412144148_create_storage_bucket.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/supabase/migrations/20260412144148_create_storage_bucket.sql:15)

**问题本质**

- `image-assets` bucket 是 `public`
- 任何人都能上传 / 删除对象
- 前端展示图片依赖的是公开 URL 拼接，而不是受控签名 URL

**为什么这是致命问题**

- 一旦项目对外可访问，图片资产就不是后台数据，而是公共 CDN 内容
- “资产管理系统”最核心的就是资产权限，这里正好最薄弱

**必须修的方向**

- Bucket 改为私有
- 用签名 URL 或受控读取策略
- 写入与删除必须绑定已认证身份和资源归属

---

## P0-3. `same / relations / references` 的核心数据模型不完整，关系方向性有严重漏洞

**证据**

- [001_create_tables.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/scripts/001_create_tables.sql:12)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:77)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:122)
- [components/image-asset-management.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/image-asset-management.tsx:117)

**问题本质**

- `order_links` 当前模型只有：
  - `source_order_id`
  - `target_order_id`
  - `link_type`
- 查询时只查 `source_order_id = 当前订单`
- 唯一约束只限制 `(source_order_id, target_order_id, link_type)`，并不限制反向重复

**导致的结果**

- A -> B 的 `same`，在 B 页面不一定能看到 A
- A -> B 和 B -> A 可以同时存在，形成重复脏数据
- `same` 这种按业务语义应当“无向 / 对称”的关系，现在被建成了“有向边”

**为什么这是致命问题**

- 这不是小 bug，而是领域建模错误
- 一旦数据量上来，关系网会越来越乱，后续很难修复

**必须修的方向**

- 明确三类关系的业务语义：
  - `same` 是否必须对称
  - `relations` 是否允许有方向
  - `references` 是否应当表示“当前订单引用某个参考”
- 如果 `same` 是无向关系，建议：
  - 存规范化 pair，例如 `least(order_a, order_b)` + `greatest(...)`
  - 或写入时双向同步，并在查询层统一去重

---

## P0-4. 关键写操作没有事务，一次动作会拆成多次独立写入，极易出现脏状态

**证据**

- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:155)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:280)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:295)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:431)
- [components/image-asset-management.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/image-asset-management.tsx:266)
- [components/image-asset-management.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/image-asset-management.tsx:348)
- [components/image-asset-management.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/image-asset-management.tsx:395)

**问题本质**

- 添加 link
- 接受 candidate
- 写 audit log

这些本来应该是一组“原子操作”，现在却是多次分开的数据库调用。

**典型坏状态**

- link 创建成功，但 audit log 写失败
- candidate 删除成功，但 link 创建失败
- UI 乐观更新成功，但数据库只完成了一半

**为什么这是致命问题**

- 后台系统最怕“用户以为成功了，但系统只成功了一半”
- 这类问题在 demo 数据里不明显，线上很恶心

**必须修的方向**

- 用 Postgres function / RPC 把复合业务动作包成一个事务
- 例如：
  - `accept_candidate(candidate_id, actor_user_id)`
  - `create_link_with_audit(...)`

---

## P0-5. 认证回调存在开放重定向风险

**证据**

- [app/auth/confirm/route.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/app/auth/confirm/route.ts:10)
- [app/auth/confirm/route.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/app/auth/confirm/route.ts:14)

**问题本质**

- `next` 参数直接参与构造 redirect URL
- 没有白名单校验，也没限制必须是站内路径

**为什么这是致命问题**

- 这是典型 auth flow 安全问题
- 面试官会继续追问：
  - “如果有人构造外链呢？”
  - “你为什么把登录成功后的跳转交给任意 query 参数控制？”

**必须修的方向**

- 只允许站内路径
- 对 `next` 做白名单或前缀校验
- 默认 fallback 到 `/`

---

## 3. P1：强烈建议修的高优先级问题

## P1-1. 项目本质上还是“单订单 demo”，不是资源驱动系统

**证据**

- [app/page.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/app/page.tsx:8)
- [app/page.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/app/page.tsx:20)
- [app/page.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/app/page.tsx:23)

**问题**

- 首页固定读 `ORD-2024-001`
- 没有 `/orders/[orderNo]`
- 没有真正的资源切换入口

**后果**

- 面试官会觉得你做的是“一张面板”，不是“一个系统”

**建议**

- 建立资源路由
- 支持按订单列表进入详情页
- 明确 dashboard 是“订单详情工作台”，不是“首页硬编码展示”

---

## P1-2. Candidate 生命周期设计不完整

**证据**

- [components/candidates-panel.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/candidates-panel.tsx:11)
- [components/candidates-panel.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/candidates-panel.tsx:112)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:310)

**问题本质**

- UI 只有 `Accept`
- 没有：
  - Reject
  - Dismiss
  - Snooze
  - Expired
  - Reviewed by whom
- `removeCandidate` 虽然存在，但 UI 不可达

**业务风险**

- 实际业务里，推荐项不可能只有“接受”
- 没有拒绝态，系统就无法学习，也无法区分“未处理”和“明确否决”

**建议**

- 给 `candidates` 增加状态机：
  - `pending`
  - `accepted`
  - `rejected`
  - `dismissed`
  - `expired`
- 所有状态变更都写 audit log

---

## P1-3. Candidate 去重分支会造成前后端状态不一致

**证据**

- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:274)
- [components/image-asset-management.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/image-asset-management.tsx:135)

**问题本质**

- 如果候选项对应 link 已存在，服务端会先把 candidate 删除
- 然后返回失败
- 客户端只 toast 报错，不会把 candidate 从本地列表删掉

**后果**

- 页面会出现“数据库已经不存在，但 UI 还挂着”的幽灵数据

**建议**

- 这类“重复但已自动清理”的结果应该返回结构化状态，例如：
  - `success: true, alreadyExists: true, candidateRemoved: true`
- 或者前端收到该错误时同步移除本地 candidate

---

## P1-4. 资产模型和链接模型没有真正打通

**证据**

- [lib/types.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/types.ts:1)
- [components/link-item.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/link-item.tsx:19)
- [components/export-dropdown.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/export-dropdown.tsx:52)
- [001_create_tables.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/scripts/001_create_tables.sql:12)
- [mock-data.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/mock-data.ts:13)

**问题本质**

- `Link` 类型里还有 `imageAssetId`
- UI 还在尝试按 `imageAssetId` 找图
- 但真实数据库 schema 根本没有这层关系
- 这是 mock 时代的模型残留

**后果**

- 业务上会出现“看起来支持 link 绑定 asset，实际上根本没落库”

**建议**

- 二选一：
  - 删除这套假关联能力
  - 或正式建表，例如 `order_link_assets`

---

## P1-5. Audit log 只是“展示型日志”，还不是合格的审计系统

**证据**

- [001_create_tables.sql](/Users/chengchenghao/Desktop/order-image-asset-manager/scripts/001_create_tables.sql:45)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:431)
- [components/audit-log-panel.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/audit-log-panel.tsx:107)

**缺失点**

- 没有 `actor_user_id`
- 没有 `workspace_id`
- 没有 `before / after`
- 没有 request id / trace id
- 没有失败审计
- 没有 reject candidate 的审计事件

**结果**

- 现在这块更像“活动时间线”
- 还不能算企业级审计日志

**建议**

- 最少补：
  - `actor_user_id`
  - `entity_type`
  - `entity_id`
  - `event_name`
  - `metadata JSONB`

---

## P1-6. 全量订单下发到前端，本地搜索，不适合真实数据规模

**证据**

- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:51)
- [lib/actions.ts](/Users/chengchenghao/Desktop/order-image-asset-manager/lib/actions.ts:486)
- [components/link-column.tsx](/Users/chengchenghao/Desktop/order-image-asset-manager/components/link-column.tsx:66)

**问题**

- 页面加载时拉全量订单
- 前端本地 fuzzy search
- 没有分页，没有 debounce，没有后端搜索 API

**建议**

- 将“添加关联订单”的输入改为远程搜索
- 限制返回条数
- 加最少 debounce 与后端索引策略

---

## P1-7. 工程护栏不够硬，生产构建在“容忍错误”

**证据**

- [next.config.mjs](/Users/chengchenghao/Desktop/order-image-asset-manager/next.config.mjs:2)
- [package.json](/Users/chengchenghao/Desktop/order-image-asset-manager/package.json:8)

**问题**

- `ignoreBuildErrors: true`
- `npm run lint` 存在，但 `eslint` 没装，命令实际失败

**为什么面试官会在意**

- 这会让人觉得项目能 build，不代表项目真的健康
- 更糟的是，你在用配置绕过本应暴露的问题

**建议**

- 去掉 `ignoreBuildErrors`
- 正式接入 ESLint
- 至少保证 `build / lint / typecheck / smoke` 四个基本护栏都可用

---

## 4. 架构不足：高级工程师视角下的核心短板

## 4.1 领域模型没有真正独立出来，业务规则散落在 UI 和 Server Actions 之间

当前结构是：

- UI 组件里判断重复、控制乐观更新、控制回滚
- Server Actions 里直接查表、插表、删表

这会带来两个问题：

- 规则分散，难维护
- 未来如果新增 API / batch job / webhook，很容易复写一套逻辑

**建议架构**

- `domain/` 层：放业务规则
- `repositories/` 层：放 DB 读写
- `actions/` 或 `use-cases/` 层：组织事务

---

## 4.2 Server Actions 直接操作底层表，缺少强输入校验和强业务封装

目前 `addLink / acceptCandidate / removeLink` 这些接口：

- 直接接参数
- 直接访问 Supabase
- 缺少统一 schema validation

**风险**

- 参数边界不清晰
- 不便于复用
- 不利于做审计、鉴权、幂等

**建议**

- 引入 `zod` 校验输入
- 将关键动作抽成 use-case：
  - `CreateOrderLink`
  - `AcceptCandidateSuggestion`
  - `DeleteOrderLink`

---

## 4.3 没有“资源归属”和“租户隔离”，所以整个系统天然无法多用户化

这个问题是架构层最关键的短板之一。

当前表结构中缺失：

- `workspace_id`
- `owner_user_id`
- `created_by`
- `updated_by`
- 成员关系表

这意味着：

- 你现在只能做一个“所有人共享一套数据”的 demo
- 一旦进入真实团队协作，就必须重构 schema

---

## 4.4 缺少可观测性和失败分析能力

当前项目有：

- toast
- audit log UI

但缺少：

- 服务器错误日志
- request tracing
- mutation 失败原因的结构化记录
- Sentry / Logtail / OpenTelemetry 等最基本的线上可观测性方案

**结论**

- 现在更适合本地展示，不适合上线后排障

---

## 5. 业务逻辑不全：这部分最容易在面试中被追着问

## 5.1 “Same” 的业务定义没有闭环

需要先回答清楚：

- `Same` 是“同款不同变体”？
- 还是“完全重复订单”？
- 如果 A same B，B 是否必须 same A？
- A same B，B same C，A 是否自动视为 same C？

当前系统没有给出明确答案，只做了一个列表列。

这在面试里会被认为：

> 你实现了 UI 分类，但还没有完成领域建模。

---

## 5.2 `Relations` 和 `References` 的方向性没有定义

这两个字段当前只是在 UI 上看起来不同，但数据层没有给出足够清晰的业务约束。

面试官会追问：

- `Relations` 是双向还是单向？
- `References` 是“我参考它”还是“它参考我”？
- 为什么同一个 `order_links` 表就能同时表达这三类语义？

如果答不上来，会显得系统只是视觉分类，不是业务系统。

---

## 5.3 图片资产生命周期不完整

当前资产能力有“展示”，但业务闭环不完整：

- 没有上传 UI
- 没有删除 UI
- 没有编辑 tags / note 的 UI
- 没有资产归档 / 替换 / 版本
- 没有资产和订单关联的批量操作

这意味着：

- “资产管理”现在更像只读预览，而不是完整模块

---

## 5.4 没有订单选择和订单导航闭环

系统名字是“订单资产管理”，但现在用户不能真正：

- 浏览订单列表
- 进入某个订单详情
- 从一个订单跳转到另一个订单

这会让面试官质疑：

> 为什么这是“系统”，而不是“单个状态页面”？

---

## 5.5 审核流缺少驳回、回退、复核

真实业务场景通常至少会有：

- 接受
- 拒绝
- 稍后处理
- 撤销
- 二次复核

现在你的流程只实现了“接受”。  
这会让业务看起来过于理想化。

---

## 6. 面试时最可能被问到的尖锐问题

你最好提前准备这些答案：

1. 你为什么让匿名用户可以改数据库？
2. 既然有 Auth，为什么没有真正的授权模型？
3. `same` 关系为什么是单向存储？
4. 如果两个用户同时编辑同一订单，会不会写出脏数据？
5. 为什么候选项没有 reject / dismiss？
6. 为什么 dashboard 只能看固定订单？
7. 你怎么证明这个系统不是“只做了 UI”？

---

## 7. 最小修复路线图

## 第一阶段：先把致命问题补上

- 修 RLS 和 Storage 权限
- 修 auth callback 的开放重定向
- 修 `same / relations / references` 的关系建模
- 把关键写操作收进事务

## 第二阶段：把系统从 demo 拉成应用

- 增加订单列表和资源路由
- 补 candidate 的 reject / dismiss
- 去掉假模型 `imageAssetId`，正式建资产关联
- 补完整 audit schema

## 第三阶段：把工程感补足

- 去掉 `ignoreBuildErrors`
- 补 ESLint
- 补 API / domain / repository 分层
- 补集成测试和 E2E

---

## 8. 最终评价

如果你现在就拿这个项目去面 500 万日元左右岗位：

- **UI / 产品感**：有加分
- **现代技术栈落地能力**：有加分
- **系统设计和业务建模**：明显短板
- **权限与数据一致性**：有硬伤
- **工程成熟度**：还没到“放心交付”

一句话总结：

> 这是一个“很有潜力的作品集项目”，  
> 但离“高级工程师会放心把业务系统交给你”还有一段距离。  
> 先把本文档里的 P0/P1 收掉，项目说服力会明显上一个台阶。
