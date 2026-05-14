# UI_SPEC.md

> 当前系统兼容版 UI 规格。  
> 以用户提供的 6 张画面方向为目标，但按现有项目组件、数据模型和路由能力落地。

---

## 0. 总体原则

1. V2 首屏是实际工作界面，不做营销页。
2. 设计图中的左侧“编号解释”、右侧“设计ポイント/Tips”适合文档，不适合真实产品常驻显示。
3. 真实产品中只保留必要帮助入口、空状态、tooltip 和 keyboard shortcut。
4. 页面信息密度可以高，但必须可扫描、可筛选、可一步进入操作。
5. 所有页面复用当前项目的视觉语言：浅色工作台、深色左 rail、indigo 主色、状态色。
6. 文案继续走当前 i18n 体系，不在组件硬编码 JP/EN。

---

## 1. Shared Shell

### 1.1 桌面布局

```text
┌────────┬──────────────────────────────────────────────┐
│ Rail   │ Top bar                                      │
│ 64px   ├──────────────────────────────────────────────┤
│        │ Page content                                 │
└────────┴──────────────────────────────────────────────┘
```

### 1.2 左侧 Rail

导航项：

| Icon | Route | Label |
| --- | --- | --- |
| List | `/orders` | 注文一覧 |
| Layers | `/orders/[orderNo]` | ワークベンチ |
| Image | `/orders/[orderNo]/studio` | アセット |
| ClipboardCheck | `/orders/[orderNo]/review` | レビュー |
| GitBranch | `/orders/[orderNo]/relations` | 関連 |
| FileClock | `/orders/[orderNo]/activity` | ログ |

当前 `ImageAssetManagement` 中的 rail 可作为起点，但要抽到共享 layout。

### 1.3 Top Bar

必含：

- breadcrumb：`注文 > ORD-2024-001 > アセットスタジオ`
- 当前订单状态 pill。
- 全局搜索入口。
- 语言切换。
- 用户菜单/退出。

### 1.4 移动端

- 左 rail 折叠为 bottom nav 或 drawer。
- Top bar 保留 breadcrumb 的最后两级。
- 深工作页面（Studio/Review/Relations）优先支持 tablet；手机可以降级为纵向堆叠。

---

## 2. Auth Screen `/auth`

当前登录页已有较完整 UI，V2 不重做，只补：

- 登录成功默认进入 `/orders`，不是 `/`。
- Magic Link / OTP 继续保留。
- 错误消息继续通过 query params + i18n 显示。

---

## 3. Order List `/orders`

### 3.1 目的

从所有订单中快速找到需要处理的对象，并进入对应工作流。

### 3.2 页面区域

```text
Header: title + primary action
KPI cards: 6 cards
Filters: status tabs + search + custom filters
Table: orders
Pagination
```

### 3.3 KPI Cards

| Card | 数据 |
| --- | --- |
| 対応待ち | `kpis.pendingReview`（pending candidates 为双向计数） |
| レビュー待ち | `kpis.inReview` |
| 差戻し | `kpis.blocked` |
| 警告あり | `kpis.withAlerts` |
| 完了(今月) | `kpis.completedThisMonth` |
| すべての注文 | `kpis.total` |

### 3.4 Table Columns

| 列 | 内容 |
| --- | --- |
| checkbox | 批量操作可延后，先只显示 |
| 注文番号 | `order_no` |
| タイトル | `title` + category tag |
| ステータス | composite status |
| 画像 | `approved / total` + warning count |
| レビュー | pending / needs_update |
| 関連 | link count / candidate count |
| 最終更新 | relative time |
| 担当者 | profile avatar |
| 操作 | Workbench / Studio / Review / Relations icons |

### 3.5 交互

- 点击行进入 Workbench。
- 点击操作 icon 进入对应深页。
- KPI card 点击应用筛选。
- 搜索支持 `order_no/title/tag`。
- 自定义筛选保存可延后。

### 3.6 空/加载/错误

- Loading：表格 skeleton。
- Empty：说明当前筛选无结果，提供清空筛选。
- Error：可重试，不自动跳转。

### 3.7 数据

读取：`getOrderListData`。  
初期不需要 Realtime，操作后刷新即可。

---

## 4. Order Workbench `/orders/[orderNo]`

### 4.1 目的

单订单总览和行动入口，不承担所有细节操作。

### 4.2 页面区域

```text
Header: order title, status, edit/upload quick actions
Progress stepper
Tabs: Overview / Assets / Review / Relations / Activity / Settings
Main summary cards
Recent activity
Right context rail
```

### 4.3 Summary Cards

- Asset summary：total、hero、pending、warnings。
- Review summary：approved、needs_update、pending。
- Relation summary：same、relations、references、candidates。
- Alerts：missing hero、blocked assets、pending candidates。

### 4.4 Right Rail

保留设计图里的上下文 rail，但内容必须可操作：

- 注文サマリー。
- クイックアクション。
- アセットプレビュー。
- 関連注文プレビュー。

### 4.5 交互

- “アセットスタジオを開く” → `/studio`。
- “レビューキューを開く” → `/review`。
- “関連マップを開く” → `/relations`。
- “アクティビティログを開く” → `/activity`。
- tab 可先作为摘要入口，深工作仍用独立 route。

### 4.6 数据

读取：`getWorkbenchData(orderNo)`。  
可短期复用当前 `getOrderData(orderNo)` 的返回结构。

---

## 5. Asset Studio `/orders/[orderNo]/studio`

### 5.1 目的

把当前右侧 `ImageAssetsPanel` 扩展成独立的资产工作台。

### 5.2 页面区域

```text
Header: breadcrumb + search/filter + upload
Stats strip
Filter tabs
Asset grid
Right drawer: selected asset detail
Upload dropzone/card
```

### 5.3 Asset Grid

卡片信息：

- thumbnail。
- filename。
- asset_role badge。
- review_status badge。
- hero 标记。
- file size / uploaded date。
- selection checkbox。

### 5.4 Detail Drawer

Tabs：

| Tab | 内容 |
| --- | --- |
| 詳細 | preview、文件信息、主图状态 |
| メタデータ | asset_role、tags、note |
| 履歴 | 当前资产相关 audit logs |

当前 `AssetMetaForm` 和 `AssetWorkflowControls` 可复用，但从 panel 移到 drawer。

注意：`asset_role = 'hero'` 只表示“该图属于主图类别”。订单唯一主图始终由 `is_hero = TRUE` 决定，且只能通过 `set_hero_image` 设置；元数据表单不得直接修改 `is_hero`。

### 5.5 操作

- Upload：继续调用 `AssetUploadDialog`。
- Save metadata：`updateImageAssetMeta`。
- Set hero：`setHeroImage`。
- Send to review：初期可只是切到 Review 页面。
- Delete：V2 可延后；如果做，必须写 audit。

### 5.6 数据

读取：`getAssetStudioData(orderNo, filters)`。  
上传：`POST /api/assets/upload`。

---

## 6. Review Queue `/orders/[orderNo]/review`

### 6.1 目的

审核人集中处理当前订单的待审核资产。

### 6.2 页面区域

```text
Header + filters
Stats strip
Left asset list
Center preview
Right review action panel
Bottom progress strip
```

### 6.3 Asset List

支持筛选：

- all
- pending
- approved
- needs_update
- rejected

列表项显示：

- thumbnail。
- filename。
- role。
- status。
- uploader。
- updated time。

### 6.4 Preview

- 大图。
- filename。
- tags。
- role。
- upload info。
- latest comments/review notes。

### 6.5 Review Action Panel

动作：

- 承認する → `submitAssetReview(approved)`。
- 差戻し → 必选 reason。
- 却下 → 必选 reason。
- 保留 → reason optional。

表单：

- rejection reason select。
- comment textarea。
- reviewer selector 显示当前 reviewer，初期只读。

### 6.6 Progress Strip

显示：

- overall progress。
- by asset_role progress。

### 6.7 数据

读取：`getReviewQueueData(orderNo, filters)`。  
写入：`submitAssetReview`。  
当前快速审核 `reviewImageAsset` 可继续用于 Workbench/Studio 的轻操作。

---

## 7. Relation Map `/orders/[orderNo]/relations`

### 7.1 目的

把当前 Same / Relations / References 三列扩展为可视关系图，同时保持列表可读。

### 7.2 视图模式

初期推荐两种模式：

| 模式 | 说明 |
| --- | --- |
| Grouped List | 按 same / relations / references / candidates 分组 |
| Map | 节点关系图，可后续接 React Flow |

不要第一版就强依赖复杂图引擎。先保证数据关系正确。

### 7.3 页面区域

```text
Header + search/filter
Relation summary cards
Main relation canvas/list
Right node detail panel
Quick actions
History mini timeline
```

### 7.4 交互

- 点击节点显示详情。
- 点击 “注文ワークベンチを開く” 跳转对应订单。
- 接受候选：`resolveCandidate(candidateId, 'accepted')`。
- 拒绝候选：`resolveCandidate(candidateId, 'rejected')`。
- 忽略候选：`resolveCandidate(candidateId, 'dismissed')`。
- 新增 link：`createLinkWithAudit`。
- 删除 link：`removeLinkWithAudit`。

### 7.5 数据

读取：`getRelationMapData(orderNo)`，内部调用 `get_relation_graph` RPC。  
当前 `LinkColumn` 可作为 grouped list 的起点。

---

## 8. Activity Log `/orders/[orderNo]/activity`

### 8.1 目的

把当前右侧 `AuditLogPanel` 扩展成完整追踪页面。

### 8.2 页面区域

```text
Header + search/filter
Stats cards
Event type tabs
Timeline/table
Right detail panel
Export / retention actions
```

### 8.3 Event Tabs

- all
- upload
- review
- metadata
- relation
- candidate
- comment
- system

### 8.4 Event Row

显示：

- time。
- event_name。
- actor。
- target。
- summary/details。
- status badge。

### 8.5 Detail Panel

如果有 `before/after`：

- 字段名。
- before。
- after。

如果只有 metadata：

- JSON 摘要，不直接暴露大块原始 JSON。

### 8.6 数据

读取：`getActivityLogData(orderNo, filters)`。  
写入：普通用户没有直接写入。导出可写 `system.exported`。

---

## 9. Upload Modal

沿用当前 `AssetUploadDialog`，但视觉上应服务 Asset Studio。

### 9.1 字段

- asset_role。
- tags。
- note。
- files。

### 9.2 约束

- image only。
- max 10MB。
- 上传失败逐文件显示。
- 成功后更新 grid 和 audit。

### 9.3 后续增强

- 读取图片尺寸。
- 批量相同 metadata。
- 上传完成后自动选中新资产。

---

## 10. 响应式策略

| 宽度 | 策略 |
| --- | --- |
| >= 1280 | 完整 shell + 多列布局 |
| 1024-1279 | rail 保留，右侧 detail 可抽 drawer |
| 768-1023 | rail 收缩，Studio/Review 改上下布局 |
| < 768 | 仅保证浏览和轻操作；深工作功能使用 drawer/bottom sheet |

Review Queue 的三列在小屏改为：

```text
Asset list
Preview
Action panel
```

---

## 11. 当前组件复用表

| 当前组件 | V2 去向 |
| --- | --- |
| `ImageAssetManagement` | 拆成 Workbench client + shared handlers |
| `ImageAssetsPanel` | 拆为 Asset Studio 的 grid + drawer |
| `AssetUploadDialog` | 保留 |
| `AssetMetaForm` | 保留，放入 drawer |
| `AssetWorkflowControls` | 保留，Studio 轻操作 / Review 可复用部分 |
| `CandidatesPanel` | Relation Map candidate section |
| `AuditLogPanel` | Activity Log timeline item 基础 |
| `LinkColumn` | Relation grouped list |
| `LanguageSwitcher` | Shared top bar |
| `PanelErrorBoundary` | 继续用于每个页面区域 |

---

## 12. 不进入产品 UI 的图解元素

用户提供的设计图里这些内容适合文档/讲解，不应常驻真实产品：

- 左侧编号说明卡。
- 右侧“この画面でできること”长列表。
- 右侧“画面の使い方 Tips”长列表。
- 底部完整流程图常驻。

替代方案：

- 首次进入页面显示一次 help popover。
- `?` 快捷键打开帮助。
- 空状态写清楚下一步。
- 不熟悉的 icon 用 tooltip。
