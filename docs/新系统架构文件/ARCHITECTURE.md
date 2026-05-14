# ARCHITECTURE.md

> 注文アセット管理 Workspace V2 架构说明。  
> 这份文档已经按当前仓库现状重写：V2 是在现有 Next.js + Supabase 系统上演进，不是新建项目。

---

## 0. 当前系统基线

当前仓库已经不是空项目。V2 设计必须尊重这些既有资产：

| 层级 | 当前实现 | V2 策略 |
| --- | --- | --- |
| 前端 | Next.js App Router / React / TypeScript / Tailwind / Radix UI | 继续使用，不重建工程 |
| 入口 | `/` 登录后跳到某个订单详情 | 改为跳到 `/orders` 订单列表 |
| 当前主页面 | `/orders/[orderNo]` + `ImageAssetManagement` 单订单工作台 | 保留并拆成 Workbench + 子页面 |
| 认证 | Supabase Auth + `proxy.ts` 会话刷新 | 继续使用，补 profile/role |
| 数据读取 | `lib/actions.ts` Server Actions 聚合数据 | 继续以 Server Actions 为主 |
| 上传 | `POST /api/assets/upload` | 保留 Route Handler，内部加强事务/审计 |
| Storage | Supabase bucket `image-assets`，已改私有 | 保留 bucket 名，不改成 `order-assets` |
| 核心表 | `orders`, `order_links`, `image_assets`, `candidates`, `audit_logs` | 原表增量扩展，不直接替换 |
| 现有 RPC | `set_hero_image`, `review_image_asset`, `recalculate_order_asset_status` | 保留，新增 V2 RPC |

**重要原则**：新文档里的 `assets`、`activity_log`、`link_candidates` 概念需要映射到当前表，不能原样新增一套平行模型。

---

## 1. 系统定位

V2 的定位是：

> 面向商品运营、设计、审核与制作协作的「订单图片资产审核工作台」。

它解决三件事：

1. 从订单列表快速识别需要处理的订单。
2. 在单个订单上下文里管理图片、关系、审核、活动日志。
3. 让关键动作可追踪、可回滚、可解释。

当前系统已经具备单订单管理的雏形，V2 的任务是把它扩展成完整工作流，而不是重写为另一个系统。

---

## 2. 页面架构

### 2.1 目标路由

```text
/auth
/orders
/orders/[orderNo]
/orders/[orderNo]/studio
/orders/[orderNo]/review
/orders/[orderNo]/relations
/orders/[orderNo]/activity
```

### 2.2 路由演进

| 路由 | 当前状态 | V2 处理 |
| --- | --- | --- |
| `/` | 选择 `ORD-2024-001` 或首个订单后 redirect | 改为 authenticated 后 redirect `/orders` |
| `/orders/[orderNo]` | 当前唯一业务主页面 | 改为 Order Workbench |
| `/orders` | 不存在 | 新增 Order List |
| `/orders/[orderNo]/studio` | 不存在 | 从当前 `ImageAssetsPanel` 拆出 |
| `/orders/[orderNo]/review` | 不存在 | 复用 `image_assets.review_status`，新增 `asset_reviews` 历史 |
| `/orders/[orderNo]/relations` | 不存在 | 基于 `order_links` + `candidates` |
| `/orders/[orderNo]/activity` | 不存在 | 基于 `audit_logs` 扩展 |

### 2.3 页面职责

| 页面 | 主要职责 | 数据来源 |
| --- | --- | --- |
| Order List | 总览、筛选、进入订单 | `orders`, `image_assets`, `order_links`, `candidates`, `audit_logs` |
| Workbench | 单订单摘要与导航 | `getOrderData` 扩展版 |
| Asset Studio | 上传、主图、元数据、批量轻操作 | `image_assets` |
| Review Queue | 针对资产逐项审核 | `image_assets`, `asset_reviews`, `rejection_reasons` |
| Relation Map | 订单关系图与候选确认 | `order_links`, `candidates`, `orders` |
| Activity Log | 结构化活动追踪与导出 | `audit_logs` |

---

## 3. 导航与外壳

所有业务页面共享 workspace shell：

- 左侧 rail：Orders / Workbench / Studio / Review / Relations / Activity。
- 顶部栏：面包屑、订单上下文、搜索、语言、用户菜单。
- 单订单页面始终显示当前 `orderNo` 和状态，防止跨订单操作误判。

当前 `ImageAssetManagement` 内部的左侧导航可以作为视觉起点，但需要抽到 route layout，避免每个页面重复。

---

## 4. 领域对象映射

### 4.1 当前表到 V2 概念

| V2 概念 | 使用当前表 | 是否新增 |
| --- | --- | --- |
| User/Profile | 新增 `profiles`，引用 `auth.users` | 新增 |
| Order | `orders` | 扩展字段 |
| Asset | `image_assets` | 扩展字段，不新建 `assets` |
| Review Judgment | 新增 `asset_reviews` | 新增 |
| Rejection Reason | 新增 `rejection_reasons` | 新增 |
| Order Link | `order_links` | 扩展字段 + 无向关系规范 |
| Link Candidate | `candidates` | 扩展字段，不新建 `link_candidates` |
| Activity Log | `audit_logs` | 扩展字段，不新建 `activity_log` |
| Comment | 可延后新增 `comments` | Phase 2 |
| Tag Dictionary | 可延后新增 `tags` / `image_asset_tags` | Phase 2 |

### 4.2 命名约束

为避免前后端大规模重命名：

- DB 保持 `image_assets`。
- TypeScript 可把 `image_assets` 映射成领域类型 `Asset`。
- DB 保持 `audit_logs`。
- UI 可显示为 Activity Log。
- DB 保持 `candidates`。
- UI 可显示为 Link Candidates / Suggested candidates。

---

## 5. 状态模型

### 5.1 订单状态

当前 `orders.status` 仍是 `active / pending / completed` 这类宽泛值。V2 不应一次替换为完整日文工作流，而是先新增两个业务维度：

```text
orders.status         -- 订单生命周期 / 兼容旧数据
orders.review_status  -- 关系/内容审核状态
orders.asset_status   -- 当前已存在：missing / partial / ready
```

推荐 V2 枚举：

```text
review_status: new / in_review / reviewed / blocked
asset_status: missing / partial / ready
```

综合展示状态由前端组合得出：

| 条件 | 展示状态 |
| --- | --- |
| `review_status = new` | 準備中 |
| `review_status = in_review` | 進行中 |
| `review_status = reviewed` 且 `asset_status != ready` | レビュー待ち / 素材不足 |
| `review_status = blocked` | 差戻し |
| `review_status = reviewed` 且 `asset_status = ready` | 完了候选 |

### 5.2 资产状态

现有字段：

```text
image_assets.asset_role: hero / detail / lifestyle / reference
image_assets.review_status: pending / approved / rejected / needs_update
image_assets.is_hero: boolean
```

注意：`asset_role = 'hero'` 只表示“主图类别”，订单唯一主图以 `is_hero = TRUE` 为准，并且只能通过 `set_hero_image` RPC 修改。

V2 继续使用，不切换成 `kind / is_main` 命名。UI 可显示为：

| DB | UI JP |
| --- | --- |
| `hero` | メイン画像 |
| `detail` | 詳細画像 |
| `lifestyle` | 利用シーン |
| `reference` | 参照画像 |
| `pending` | レビュー待ち |
| `approved` | 承認済み |
| `needs_update` | 差戻し |
| `rejected` | 却下 |

### 5.3 候选关系状态

当前 `candidates` 没有生命周期字段。V2 必须新增：

```text
candidate_status: pending / accepted / rejected / dismissed
resolved_by
resolved_at
```

不再用删除候选来表示处理完成。删除会破坏审计和关系图解释能力。

---

## 6. API 风格

V2 不采用“前端直接大量 PostgREST 操作”的新项目写法。当前仓库更适合：

1. Server Components / Server Actions 负责聚合读取。
2. Route Handler 处理文件上传。
3. Postgres RPC 处理多步骤写操作和状态机。
4. 客户端只做交互、乐观更新、toast、局部刷新。

### 6.1 必须保留的当前接口

| 接口 | 用途 |
| --- | --- |
| `getOrderData(orderNo)` | 当前 Workbench 基础数据 |
| `addLink` / `removeLink` | 关系操作，后续改为 RPC 内部调用 |
| `acceptCandidate` / `removeCandidate` | 候选操作，后续改为 resolve 状态 |
| `updateImageAssetMeta` | 资产元数据保存 |
| `setHeroImage` | 现有 RPC 包装 |
| `reviewImageAsset` | 现有 RPC 包装 |
| `/api/assets/upload` | 上传入口 |

### 6.2 V2 新增接口

| 接口 | 类型 | 用途 |
| --- | --- | --- |
| `getOrderListData` | Server Action | 订单列表 + KPI |
| `getWorkbenchData` | Server Action | 单订单摘要 |
| `getAssetStudioData` | Server Action | 资产网格与统计 |
| `getReviewQueueData` | Server Action | 审核列表、理由、进度 |
| `getRelationMapData` | Server Action / RPC | 关系图节点与边 |
| `getActivityLogData` | Server Action | 活动日志、筛选、分页 |
| `resolveCandidate` | RPC 包装 | 接受/拒绝/忽略候选 |
| `createLinkWithAudit` | RPC 包装 | 创建关系并写审计 |
| `submitAssetReview` | RPC 包装 | 创建审核记录并投影到 `image_assets.review_status` |
| `transitionOrderReviewStatus` | RPC 包装 | 推进订单审核状态 |

---

## 7. 权限模型

当前系统只验证 authenticated，V2 需要补角色，但不要一开始做多工作区。

### 7.1 Phase 1 角色

```text
admin
manager
designer
reviewer
producer
```

### 7.2 表层策略

| 资源 | 读取 | 写入 |
| --- | --- | --- |
| `orders` | authenticated | admin/manager/producer，或被指派人/审核人本人对自己负责订单的有限字段更新 |
| `image_assets` | authenticated | assignee/designer/manager/admin |
| `asset_reviews` | authenticated | reviewer/manager/admin |
| `order_links` | authenticated | producer/manager/admin |
| `candidates` | authenticated | resolve: producer/manager/admin |
| `audit_logs` | authenticated | 仅 RPC/Server Action 插入，不允许用户更新/删除 |

完整 workspace/tenant 权限放到 Phase 3。

注意：`producer` 等是 profile role；`assignee_id` / `reviewer_id` 是订单上的责任关系。两者是不同维度，不能把“被指派人”当成一种全局 role。

---

## 8. 审计策略

继续使用 `audit_logs`，不要新建 `activity_log`。

V2 对 `audit_logs` 的要求：

- 每个变更事件必须有 `actor_user_id`。
- 必须有 `event_name`，如 `asset.uploaded`, `asset.reviewed`, `link.created`。
- 必须有 `entity_type` / `entity_id`。
- 复杂变更写入 `metadata`。
- 重要更新补 `before` / `after` JSONB。
- 不允许普通用户 UPDATE / DELETE。

短期可以由 Server Actions/RPC 显式写日志；长期再考虑统一 trigger。

---

## 9. Realtime 策略

Realtime 是增强体验，不是 V2 首要依赖。

优先级：

1. 先完成可用的数据读取和写入闭环。
2. Activity Log 页面订阅当前订单 `audit_logs`。
3. Studio / Review 页面订阅当前订单 `image_assets`。
4. Workbench 订阅当前订单相关 `audit_logs` 后重新拉取摘要。
5. `orders` 表订阅放到后续，不进首版；大列表页面使用刷新/重新拉取，不做复杂前端增量合并。

---

## 10. MVP 范围

### V2 必做

- `/orders` 订单列表。
- `/orders/[orderNo]` Workbench。
- `/studio` 资产管理深页。
- `/review` 审核深页。
- `/relations` 关系图/分组图。
- `/activity` 活动日志。
- `profiles` + 基础 role。
- `asset_reviews` + `rejection_reasons`。
- `candidates.status` 生命周期。
- `order_links` 无向关系规范。
- `audit_logs` 结构化增强。

### V2 暂缓

- 评论 mention。
- 完整 tag dictionary。
- 批量审核。
- 保存筛选。
- AI 自动推荐 worker。
- 多 workspace / tenant。
- 资产版本历史。
- 邮件/Slack 通知。

---

## 11. 实施原则

1. 先兼容现有数据，再新增能力。
2. 优先加字段/视图/RPC，少做 destructive rename。
3. 任何跨表写操作必须 RPC 化。
4. 任何用户可见状态变化必须写 `audit_logs`。
5. 新页面先复用现有组件，再逐步拆组件。
6. 文档中所有 `assets` 均映射为当前 DB 的 `image_assets`。
7. 文档中所有 `activity_log` 均映射为当前 DB 的 `audit_logs`。
8. 文档中所有 `link_candidates` 均映射为当前 DB 的 `candidates`。

---

## 12. 文档阅读顺序

1. `ARCHITECTURE.md`：系统边界和兼容策略。
2. `DATA_MODEL.md`：当前表上的增量迁移方案。
3. `API_SPEC.md`：Server Actions / RPC / Route Handler 合同。
4. `UI_SPEC.md`：六个页面如何落地到当前系统。
5. `IMPLEMENTATION.md`：按阶段实施与验收。
