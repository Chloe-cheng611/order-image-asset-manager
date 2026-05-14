# API_SPEC.md

> 当前系统兼容版 API 合同。  
> V2 仍以 Next.js Server Actions + Route Handler + Postgres RPC 为主，不改成前端大量直连 PostgREST。

---

## 0. API 分层原则

当前仓库已经有稳定模式：

```text
Server Components
  -> lib/actions.ts Server Actions
  -> Supabase DB / Storage / RPC

Client Components
  -> 调用 Server Actions 或 fetch Route Handler
  -> 管理交互状态 / toast / 乐观更新

Upload
  -> POST /api/assets/upload
  -> Supabase Storage image-assets
  -> image_assets + audit_logs + orders.asset_status
```

V2 继续沿用。

---

## 1. 命名映射

API 文档必须使用当前系统真实命名：

| 领域名 | DB/API 实名 |
| --- | --- |
| Asset | `image_assets` |
| Activity Log | `audit_logs` |
| Link Candidate | `candidates` |
| Main image | `is_hero` |
| Asset kind | `asset_role` |
| Storage bucket | `image-assets` |

不要在 API 中引入 `assets`、`activity_log`、`link_candidates`、`order-assets` 作为主资源名。

---

## 2. 认证

当前认证方式继续保留：

- Supabase Auth。
- Server side `getCurrentUser()`。
- `proxy.ts` 刷新 session。
- 未登录访问业务页面 redirect `/auth`。

### 2.1 当前必须保留的服务端检查

所有业务 Server Actions / Route Handlers 开头都要做：

```ts
const supabase = await createClient()
const { data: { user }, error } = await supabase.auth.getUser()

if (error || !user) {
  return { success: false, error: "Authentication required" }
}
```

读取页面也可继续使用当前 `getCurrentUser()`。

---

## 3. 读取 API：Server Actions

### 3.1 当前已有

| 函数 | 当前用途 | V2 去向 |
| --- | --- | --- |
| `getOrderByOrderNo(orderNo)` | 单订单基础信息 | 保留，补字段 |
| `getAllOrders()` | 下拉候选 | 保留，但大数据时改搜索 |
| `getLinksForOrder(orderId)` | Same/Relations/References | 保留，支持无向查询 |
| `getCandidatesForOrder(orderId)` | 推荐候选 | 只返回 `status = pending`，支持无向查询（`source OR target`） |
| `getImageAssetsForOrder(orderId)` | 图片资产 + signed URL | 保留，补 latest review |
| `getAuditLogForOrder(orderId)` | 近期日志 | 保留，补筛选分页 |
| `getOrderData(orderNo)` | 当前页面聚合数据 | 改名或封装为 Workbench 数据 |

### 3.2 V2 新增

#### `getOrderListData(input)`

用于 `/orders`。

```ts
type GetOrderListInput = {
  query?: string
  status?: string
  reviewStatus?: "new" | "in_review" | "reviewed" | "blocked"
  assetStatus?: "missing" | "partial" | "ready"
  assigneeId?: string
  page?: number
  pageSize?: number
}

type GetOrderListResult = {
  orders: OrderListRow[]
  total: number
  kpis: {
    pendingReview: number
    inReview: number
    blocked: number
    withAlerts: number
    completedThisMonth: number
    total: number
  }
}
```

数据来源：`v_orders_with_summary` 或等价 SQL 查询。

KPI 精确定义：

| 字段 | SQL 口径 |
| --- | --- |
| `pendingReview` | `review_status IN ('new','blocked') OR EXISTS(pending candidate)` |
| `inReview` | `review_status = 'in_review'` |
| `blocked` | `review_status = 'blocked' OR EXISTS(image_assets.review_status = 'needs_update')` |
| `withAlerts` | 无 hero / 已逾期（`due_at < now()`）/ 存在 rejected asset |
| `completedThisMonth` | `review_status = 'reviewed' AND reviewed_at >= date_trunc('month', now())` |
| `total` | `COUNT(*) WHERE deleted_at IS NULL` |

#### `getWorkbenchData(orderNo)`

用于 `/orders/[orderNo]`。

```ts
type GetWorkbenchDataResult = {
  currentOrder: Order
  assetSummary: AssetSummary
  reviewSummary: ReviewSummary
  relationSummary: RelationSummary
  recentActivity: AuditLogEntry[]
  previewAssets: ImageAsset[]
}
```

短期可以直接复用当前 `getOrderData(orderNo)`，再逐步拆 summary。

#### `getAssetStudioData(orderNo, filters)`

用于 `/orders/[orderNo]/studio`。

```ts
type GetAssetStudioDataResult = {
  order: Order
  assets: ImageAsset[]
  stats: {
    total: number
    heroCount: number
    pending: number
    approved: number
    needsUpdate: number
    rejected: number
  }
}
```

#### `getReviewQueueData(orderNo, filters)`

用于 `/orders/[orderNo]/review`。

```ts
type GetReviewQueueDataResult = {
  order: Order
  assets: ImageAsset[]
  rejectionReasons: RejectionReason[]
  progress: {
    total: number
    done: number
    byRole: Array<{ assetRole: string; total: number; done: number }>
  }
}
```

#### `getRelationMapData(orderNo)`

用于 `/orders/[orderNo]/relations`。

内部优先调用 RPC `get_relation_graph(orderId)`。

```ts
type RelationMapData = {
  center: Order
  nodes: RelationNode[]
  links: RelationLink[]
  candidates: Candidate[]
}
```

#### `getActivityLogData(orderNo, filters)`

用于 `/orders/[orderNo]/activity`。

```ts
type ActivityFilter = {
  query?: string
  eventName?: string
  actorId?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  pageSize?: number
}

type GetActivityLogDataResult = {
  entries: AuditLogEntry[]
  total: number
  stats: {
    totalEvents: number
    assetEvents: number
    reviewEvents: number
    linkEvents: number
    candidateEvents: number
  }
}
```

---

## 4. 写入 API：当前函数改造

### 4.1 关系创建

当前：

```ts
addLink(sourceOrderId, targetOrderNo, linkType, groupName?)
```

V2 目标：

```ts
createLinkWithAudit(input)
```

```ts
type CreateLinkInput = {
  sourceOrderId: string
  targetOrderNo: string
  linkType: "same" | "relations" | "references"
  groupName?: string
  note?: string
}
```

实现策略：

1. Server Action 做表单校验和目标订单查询。
2. 调用 RPC `create_link_with_audit`。
3. RPC 内部完成：
   - 关系去重。
   - `same / relations` 无向规范。
   - 插入 `order_links`。
   - 插入 `audit_logs`。

短期可保留当前 `addLink`，但内部应改为调用 RPC。

### 4.2 关系删除

当前：

```ts
removeLink(linkId)
```

V2：

```ts
removeLinkWithAudit(linkId)
```

推荐 soft delete：

```sql
UPDATE order_links SET deleted_at = NOW() WHERE id = p_link_id;
```

而不是直接 `DELETE`。如果初期仍硬删除，必须在同一 RPC 写日志。

### 4.3 候选处理

当前：

```ts
acceptCandidate(candidateId, sourceOrderId)
removeCandidate(candidateId)
```

V2：

```ts
resolveCandidate(candidateId, status)
```

```ts
type CandidateDecision = "accepted" | "rejected" | "dismissed"
```

实现：

```ts
const { data, error } = await supabase.rpc("resolve_candidate", {
  p_candidate_id: candidateId,
  p_status: status,
})
```

行为：

- `accepted`：更新 `candidates.status`，创建 `order_links`，写 `audit_logs`。
- `rejected`：更新状态，写日志，不创建 link。
- `dismissed`：更新状态，写日志，不创建 link。

UI 不再通过删除行表达忽略。

### 4.4 资产元数据

当前：

```ts
updateImageAssetMeta(assetId, { assetRole, note, tags })
```

V2 保留。

增强项：

- 写 `before` / `after`。
- 如果 `assetRole = hero`，不要直接把它当主图；主图仍由 `setHeroImage` 控制。
- 支持 `metadata` 字段，例如尺寸、色彩空间、来源。

注意：`asset_role = 'hero'` 只表示“该图属于主图类别”。订单唯一主图始终由 `is_hero = TRUE` 决定，且只能通过 `set_hero_image` 设置；`updateImageAssetMeta` 不得修改 `is_hero`。

### 4.5 设置主图

当前：

```ts
setHeroImage(assetId)
```

V2 保留现有 RPC `set_hero_image`。不要改名为 `rpc_set_main_asset`，否则会和当前迁移冲突。

返回：

```ts
type AssetWorkflowActionResult = {
  success: boolean
  error?: string
  asset?: ImageAsset
  assetStatus?: Order["assetStatus"]
  auditLogEntry?: AuditLogEntry
}
```

### 4.6 资产快速审核

当前：

```ts
reviewImageAsset(assetId, reviewStatus)
```

V2 可以保留作“快速审核”。但 Review Queue 页面应使用新接口：

```ts
submitAssetReview(input)
```

```ts
type SubmitAssetReviewInput = {
  assetId: string
  judgment: "approved" | "needs_update" | "rejected" | "on_hold"
  reasonId?: string
  reasonText?: string
  commentText?: string
}
```

实现：

```ts
const { data, error } = await supabase.rpc("submit_asset_review", {
  p_asset_id: input.assetId,
  p_judgment: input.judgment,
  p_reason_id: input.reasonId ?? null,
  p_reason_text: input.reasonText ?? null,
  p_comment_text: input.commentText ?? null,
})
```

### 4.7 订单审核状态推进

新增：

```ts
transitionOrderReviewStatus(orderId, nextStatus, overrideReason?)
```

```ts
type OrderReviewStatus = "new" | "in_review" | "reviewed" | "blocked"
```

约束：

- 进入 `reviewed` 前，pending candidates 应为 0，或允许带 override reason。
- 进入最终完成状态前，`asset_status` 必须为 `ready`。
- 每次状态变化写 `audit_logs`。

---

## 5. 上传 API

当前 Route Handler：

```text
POST /api/assets/upload
```

V2 保留。

### 5.1 Request

`multipart/form-data`

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `file` | yes | image file |
| `orderId` | yes | `orders.id` |
| `assetRole` | no | `hero/detail/lifestyle/reference` |
| `tags` | no | comma-separated |
| `note` | no | 500 chars max |

### 5.2 Response

```ts
type UploadAssetResponse = {
  success: true
  asset: ImageAsset
  auditLogEntry: AuditLogEntry
  assetStatus: "missing" | "partial" | "ready"
}
```

失败：

```ts
type UploadAssetError = {
  success: false
  error: string
}
```

### 5.3 V2 增强

Route Handler 内部应补：

- `file_size_bytes = file.size`
- `mime_type = file.type`
- `width / height`，可先由前端传入，后续服务端解析。
- `metadata.original_filename`
- `audit_logs.before = null`
- `audit_logs.after = uploaded asset snapshot`

仍使用当前路径格式：

```text
orders/{orderId}/{assetId}/{filename}
```

仍使用当前 bucket：

```text
image-assets
```

---

## 6. 每个页面 API 合同

### 6.1 `/orders`

读取：

```ts
getOrderListData({
  query,
  reviewStatus,
  assetStatus,
  assigneeId,
  page,
  pageSize,
})
```

写入：

- `createOrder` 可延后。
- 初期只做进入详情和筛选。

Realtime：

- 可延后。
- 初期刷新列表即可。

### 6.2 `/orders/[orderNo]`

读取：

```ts
getWorkbenchData(orderNo)
```

写入：

- `transitionOrderReviewStatus`
- `updateOrderMeta` 可延后。

### 6.3 `/orders/[orderNo]/studio`

读取：

```ts
getAssetStudioData(orderNo, filters)
```

写入：

- `POST /api/assets/upload`
- `updateImageAssetMeta`
- `setHeroImage`
- `deleteImageAssetWithAudit` 可延后

### 6.4 `/orders/[orderNo]/review`

读取：

```ts
getReviewQueueData(orderNo, filters)
```

写入：

- `submitAssetReview`
- 快捷模式可调用 `reviewImageAsset`

### 6.5 `/orders/[orderNo]/relations`

读取：

```ts
getRelationMapData(orderNo)
```

写入：

- `createLinkWithAudit`
- `removeLinkWithAudit`
- `resolveCandidate`

### 6.6 `/orders/[orderNo]/activity`

读取：

```ts
getActivityLogData(orderNo, filters)
```

写入：

- 普通用户没有直接写入。
- 导出动作可写 `system.exported`。

---

## 7. RPC 清单

### 7.1 已有并保留

| RPC | 用途 |
| --- | --- |
| `recalculate_order_asset_status(orderId)` | 计算并更新订单素材状态 |
| `set_hero_image(assetId)` | 设置唯一主图 |
| `review_image_asset(assetId, status)` | 快速改资产审核状态 |

### 7.2 V2 新增

| RPC | 用途 |
| --- | --- |
| `submit_asset_review` | 新增审核历史并投影到 `image_assets` |
| `resolve_candidate` | 接受/拒绝/忽略候选 |
| `get_relation_graph` | Relation Map 聚合读取 |
| `create_link_with_audit` | 创建关系并写日志 |
| `remove_link_with_audit` | 删除/soft-delete 关系并写日志 |
| `transition_order_review_status` | 推进订单审核状态 |

### 7.3 后续可选

| RPC | 用途 |
| --- | --- |
| `get_order_kpis` | 大数据时替代 Server Action 聚合 |
| `get_review_progress` | Review Queue 底部进度 |
| `get_activity_stats` | Activity Log 统计卡 |
| `replace_image_asset_file` | 资产文件替换 |

---

## 8. 错误规范

Server Action 返回：

```ts
type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; code?: string }
```

现有部分函数直接返回 `{ success, asset, auditLogEntry }`，可以保留；新函数优先统一到 `data` 包装。

推荐错误码：

| code | 说明 |
| --- | --- |
| `AUTH_REQUIRED` | 未登录 |
| `NOT_FOUND` | 资源不存在 |
| `PERMISSION_DENIED` | 权限不足 |
| `DUPLICATE_LINK` | 关系重复 |
| `INVALID_STATUS` | 状态不合法 |
| `REASON_REQUIRED` | 差戻し/拒绝需要理由 |
| `UPLOAD_FAILED` | Storage 上传失败 |
| `AUDIT_FAILED` | 主动作成功但日志失败，原则上应 rollback |

---

## 9. 性能策略

### 9.1 订单列表

- 使用 `v_orders_with_summary`。
- 分页，默认 20。
- 搜索用 `order_no/title`，初期 `ilike`，后续加 trigram。

### 9.2 资产列表

- 不要每个 asset 单独请求 signed URL。
- 可用 `createSignedUrls` 批量生成。
- 初期每页 24。

### 9.3 Activity Log

- 必须分页。
- 默认最近 50 条。
- `order_id + created_at desc` 索引必须存在。

### 9.4 Realtime

- 一个页面一个 channel。
- Activity Log 页面订阅当前订单 `audit_logs`。
- Studio / Review 页面订阅当前订单 `image_assets`。
- Workbench 订阅当前订单相关 `audit_logs` 后重新拉取摘要。
- `orders` 表订阅放到后续，不进首版。
- 收到事件后重新调用对应 Server Action，不做复杂本地合并。

---

## 10. API 实施顺序

1. 扩展 `lib/types.ts`。
2. 新增 `getOrderListData`。
3. 拆 `getOrderData` 为 `getWorkbenchData`，保留旧函数兼容。
4. 新增 `getAssetStudioData`，复用 `getImageAssetsForOrder`。
5. 新增 `submitAssetReview` RPC + Server Action。
6. 新增 `resolveCandidate` RPC + 替换 UI accept/dismiss。
7. 新增 `getRelationMapData`。
8. 新增 `getActivityLogData`。
9. 最后才加 Realtime。

---

## 11. 不采用的原文档设计

以下原设计不适用于当前系统初版：

- 前端直接对 `assets` 表做 CRUD。
- 新建 `activity_log` 替代 `audit_logs`。
- 新建 `link_candidates` 替代 `candidates`。
- 使用 `order-assets` bucket。
- 一次性接入 TanStack Query 作为所有读取主路径。
- 一次性做批量审核、批量标签、复杂导出。
