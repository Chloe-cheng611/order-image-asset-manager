# PRD / MVP 清单

## 项目名称

**主场景：商品订单关联审核台**  
**子模块：上新素材准备台**

---

## 1. 产品定位

这是一个面向商品运营 / 商品企划 / 内容运营的内部系统。  
目标不是做“通用资产后台”，而是聚焦一个最简但成熟的业务闭环：

1. 审核某个订单与其他订单之间的关系
2. 处理系统推荐的候选关联
3. 检查该订单的图片素材是否齐全
4. 留下清晰可追踪的审核记录
5. 将订单推进到“可上新 / 可交付”状态

一句话定义：

> 它是一个“订单关系审核 + 上新素材准备”的运营工作台。

---

## 2. 背景问题

在真实业务里，商品订单在上新前通常会遇到这些问题：

- 同一商品可能存在重复单、变体单、历史延续单
- 新订单往往需要参考历史订单或关联搭配订单
- 系统可能能推荐候选关联，但人工需要最终确认
- 图片资产是否齐全、是否选定主图，直接影响上新效率
- 如果没有清晰日志，团队很难知道是谁做了什么决策

当前系统已经有这些雏形：

- `Same / Relations / References`
- `Candidates`
- `Image library`
- `Audit log`

所以最合理的方向不是推倒重来，而是把它收束成一个成熟的最简业务场景。

---

## 3. 目标用户

## 核心用户

- 商品运营
- 商品企划
- 内容运营 / 素材运营

## 非核心用户

- 管理员
- 拍摄 / 设计协作方

## MVP 阶段默认角色

先只保留 2 类：

- `reviewer`：能审核订单关系、处理候选、管理素材
- `admin`：拥有 reviewer 全权限，并可查看所有数据

---

## 4. 产品目标

## MVP 目标

- 支持审核一个订单的关联关系
- 支持处理推荐候选：接受 / 拒绝 / 稍后处理
- 支持查看并维护订单素材状态
- 支持将订单状态推进到 `ready`
- 支持审计留痕

## 不在 MVP 范围内

- 自动推荐算法优化
- 批量审核
- 多工作区 / 多租户管理后台
- 文件版本管理
- 评论协作 / mention / 通知中心

---

## 5. 核心业务对象

## 5.1 Order

代表一个待审核的商品订单。

关键字段建议：

- `id`
- `order_no`
- `title`
- `status`
- `review_status`
- `asset_status`
- `created_at`
- `updated_at`
- `reviewed_by`
- `reviewed_at`

## 5.2 Order Link

表示当前订单与其他订单之间的关系。

关系类型：

- `same`
- `relations`
- `references`

建议补充字段：

- `source_order_id`
- `target_order_id`
- `link_type`
- `created_by`
- `created_at`
- `reason` 可选

## 5.3 Candidate

表示系统推荐给审核人的候选关系。

建议状态：

- `pending`
- `accepted`
- `rejected`
- `dismissed`

关键字段建议：

- `source_order_id`
- `target_order_id`
- `suggested_column`
- `reason`
- `confidence`
- `status`
- `reviewed_by`
- `reviewed_at`

## 5.4 Image Asset

表示某订单下的图片素材。

建议补充字段：

- `order_id`
- `filename`
- `storage_path`
- `asset_role`
- `is_hero`
- `tags`
- `note`
- `uploaded_by`
- `uploaded_at`

其中 `asset_role` 最简枚举：

- `hero`
- `detail`
- `lifestyle`
- `reference`

## 5.5 Audit Log

记录操作轨迹。

关键字段建议：

- `order_id`
- `actor_user_id`
- `event_name`
- `entity_type`
- `entity_id`
- `details`
- `created_at`

---

## 6. 主业务场景

## 主场景：商品订单关联审核台

### 业务目标

帮助审核人判断某个订单：

- 是否与其他订单重复
- 是否与其他订单有关联
- 是否应参考历史订单
- 是否可以进入下一步上新准备

### 核心业务流

1. 审核人打开“待审核订单列表”
2. 进入某个订单详情页
3. 查看该订单基础信息
4. 查看已有 `Same / Relations / References`
5. 查看系统推荐的 `Candidates`
6. 对每个 candidate 执行：
   - 接受
   - 拒绝
   - 稍后处理
7. 手动新增或删除订单关系
8. 系统记录 audit log
9. 当关系审核完成后，订单 `review_status` 变为 `reviewed`

### 业务规则

- `same` 必须是对称关系
- 同一对订单不能重复出现在同一关系类型里
- 一个 candidate 处理后不能继续保持 `pending`
- 审核动作必须记录 `actor`
- 未完成关系审核的订单不能进入 `ready`

---

## 子模块：上新素材准备台

### 业务目标

帮助审核人确认当前订单是否具备上新所需的素材条件。

### 核心业务流

1. 审核人进入订单详情右侧素材区
2. 查看已有图片资产
3. 上传图片
4. 编辑 tags / note
5. 设置 `hero image`
6. 检查素材是否满足最小要求
7. 满足条件后，`asset_status` 变为 `ready`

### 业务规则

- 一个订单至少要有 1 张 `hero` 图
- 最少需要 1 张图片资产才可进入 `ready`
- 删除资产必须写日志
- 同一订单只能有 1 张 `hero` 图

---

## 7. 订单状态设计

建议将状态拆成两个维度，而不是一个字段硬塞所有语义。

## 7.1 关系审核状态 `review_status`

- `new`
- `in_review`
- `reviewed`

## 7.2 素材准备状态 `asset_status`

- `missing`
- `partial`
- `ready`

## 7.3 综合展示状态

前端可组合展示：

- `New`
- `Reviewing`
- `Awaiting assets`
- `Ready`
- `Archived`

## 状态推进规则

- 创建订单时：`review_status = new`
- 审核人开始处理时：`in_review`
- candidate 与关系处理完：`reviewed`
- 素材不全：`asset_status = missing / partial`
- 素材满足最小规则：`asset_status = ready`
- 仅当 `review_status = reviewed` 且 `asset_status = ready` 时，订单才显示为 `ready`

---

## 8. 页面清单

## MVP 必须页面

### 1. 待审核订单列表页

目标：

- 展示当前需要处理的订单
- 支持点击进入详情

最少字段：

- 订单号
- 标题
- review_status
- asset_status
- 更新时间

### 2. 订单详情审核页

目标：

- 完成主要审核操作

区域结构：

- 头部：订单信息 + 状态
- 中间：`Same / Relations / References`
- 右侧：`Image library / Review queue / Audit log`

### 3. 登录页

目标：

- reviewer / admin 登录进入系统

---

## 9. MVP 功能清单

## 9.1 必做功能

- 登录
- 订单列表
- 订单详情页
- 查看已有订单关系
- 手动新增订单关系
- 删除订单关系
- candidate 接受
- candidate 拒绝
- candidate 稍后处理
- 查看素材列表
- 上传素材
- 编辑 tags / note
- 设定 hero image
- 查看 audit log
- 状态推进到 `reviewed / ready`

## 9.2 可延后功能

- 批量操作
- 复杂筛选
- 评论系统
- 文件版本
- Realtime 协作

---

## 10. MVP 验收标准

## 主场景验收

- 能从订单列表进入任一订单详情
- 能看到该订单的三类关系
- 能新增 `same / relations / references`
- 能删除关系
- `same` 在目标订单侧也能正确表现
- candidate 能被接受 / 拒绝 / 稍后处理
- 所有关联动作都会写 audit log

## 素材模块验收

- 能查看素材
- 能上传图片
- 能编辑 tags / note
- 能设置唯一 hero image
- 未满足素材条件时不能标记为 `ready`

## 状态验收

- 关系未审完时不能 `ready`
- 素材未齐时不能 `ready`
- 满足审核与素材条件后能进入 `ready`

---

## 11. 建议补充的数据表 / 字段

## 现有表建议补充

### `orders`

- `review_status`
- `asset_status`
- `reviewed_by`
- `reviewed_at`

### `order_links`

- `created_by`
- `reason`

### `candidates`

- `status`
- `reviewed_by`
- `reviewed_at`

### `image_assets`

- `asset_role`
- `is_hero`
- `uploaded_by`

### `audit_logs`

- `actor_user_id`
- `event_name`
- `entity_type`
- `entity_id`
- `metadata JSONB`

## 建议新增

### `order_reviews`

用于记录一次订单审核的聚合信息，可选。

字段建议：

- `order_id`
- `review_status`
- `asset_status`
- `completed_at`
- `completed_by`

如果你想保持 schema 简单，MVP 阶段也可以不建，先挂在 `orders` 上。

---

## 12. 推荐 API / Server Action 清单

## 订单相关

- `getOrdersForReview()`
- `getOrderReviewDetail(orderNo)`
- `updateOrderReviewStatus(orderId, status)`

## 关系相关

- `addOrderLink()`
- `removeOrderLink()`
- `syncSameLinkPair()` 或 `createSameLinkPair()`

## candidate 相关

- `acceptCandidate()`
- `rejectCandidate()`
- `dismissCandidate()`

## 资产相关

- `uploadImageAsset()`
- `updateImageAssetMeta()`
- `setHeroImage()`
- `removeImageAsset()`

## 审计相关

- `appendAuditLog()`

建议把 `acceptCandidate`、`createSameLinkPair`、`setHeroImage` 这种关键动作做成事务型 RPC，而不是多次分散写库。

---

## 13. 最小权限模型

## MVP 权限规则

### reviewer

- 可读取订单、关系、素材、日志
- 可处理 candidate
- 可新增/删除关系
- 可上传和编辑素材

### admin

- 拥有全部 reviewer 权限
- 可查看全部订单

## 最小数据边界

MVP 即使不做完整 workspace，也至少要做到：

- 匿名用户不可写
- 未登录用户不可读核心后台数据
- 所有审计日志能记录真实操作者

---

## 14. MVP 里程碑

## 里程碑 1：把主场景做闭环

- 订单列表页
- 订单详情页
- 三类关系 CRUD
- candidate 接受 / 拒绝 / 稍后处理
- audit log with actor

## 里程碑 2：把素材模块补成可用

- 上传
- tags / note 编辑
- hero image
- asset status 校验

## 里程碑 3：把状态机做完整

- review_status
- asset_status
- ready 判定

---

## 15. 你这个项目最适合的作品集讲法

别把它讲成“通用后台系统”，而要讲成：

> 我把一个订单关系审核 + 上新素材准备的内部运营流程，收敛成了一个最简但完整的业务系统。  
> 核心价值不在于页面多，而在于围绕一个订单完成了：关系审核、候选决策、素材准备、状态推进和审计留痕。

这个讲法会比“我做了个资产管理 dashboard”更成熟，也更像真实业务项目。
