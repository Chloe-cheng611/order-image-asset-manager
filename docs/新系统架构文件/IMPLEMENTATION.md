# IMPLEMENTATION.md

> 当前仓库 V2 改造实施计划。  
> 本文档不再指导创建新 Next.js 项目，而是指导在现有 `order-image-asset-manager` 上增量实现新系统。

---

## 0. 当前仓库事实

当前已经具备：

- Next.js App Router。
- Supabase Auth。
- Supabase Storage `image-assets`。
- 私有图片 signed URL。
- `/auth` 登录。
- `/orders/[orderNo]` 单订单工作台。
- `lib/actions.ts` Server Actions。
- `/api/assets/upload` Route Handler。
- `set_hero_image` / `review_image_asset` RPC。
- `ImageAssetsPanel`、`CandidatesPanel`、`AuditLogPanel` 等现有组件。

因此 V2 不是 bootstrap，而是 staged refactor。

---

## 1. 开发前检查

```bash
npm run lint
npm run build
```

当前已知：

- build 应通过。
- lint 可能存在少量 warning，需要在相关阶段顺手清理。
- 核实 `set_hero_image`、`review_image_asset`、`recalculate_order_asset_status` 的真实返回类型；若 `recalculate_order_asset_status` 仍是 `RETURNS void`，必须在 Phase 1 迁移里改为 `RETURNS TEXT`。

不要在 V2 第一阶段引入大量新依赖。当前已有 `lucide-react`、Radix UI、Uppy、recharts、React 19、Next 16，足够支撑首版。

---

## 2. 分支与迁移策略

建议：

```bash
git checkout -b codex/v2-workspace-architecture
```

迁移原则：

1. 不编辑已经存在且可能应用过的 migration。
2. 只追加 `20260511xxxx_v2_*.sql`。
3. 先本地 reset 验证，再 push remote。
4. App 代码依赖新字段前，先保证迁移已应用。

---

## 3. Phase 0：清理与对齐

目标：让当前系统作为 V2 起点更干净。

任务：

- 清理 lint warning，例如 `LinkColumn` 未使用的 `description`。
- 删除无关 `.DS_Store`。
- 确认 `.env.local`、Supabase local/remote 能正常连接。
- 确认 `npm run build` 通过。
- 确认上传、设置主图、审核状态、候选接受仍可用。

验收：

- build 通过。
- 当前 `/orders/[orderNo]` 不回归。

---

## 4. Phase 1：V2 数据模型兼容迁移

目标：在不破坏当前页面的前提下补齐 V2 需要的字段和表。

迁移文件：

```text
20260511000100_v2_profiles.sql
20260511000200_v2_orders_extend.sql
20260511000300_v2_image_assets_extend.sql
20260511000400_v2_candidates_extend.sql
20260511000500_v2_order_links_extend.sql
20260511000600_v2_audit_logs_extend.sql
20260511000700_v2_review_tables.sql
20260511000800_v2_rpc_candidate_and_review.sql
20260511000900_v2_relation_graph.sql
20260511001000_v2_views.sql
20260511001100_v2_rls_role_policies.sql
20260511001200_v2_seed_rejection_reasons.sql
20260511001300_v2_rpc_links_and_transition.sql
```

参考 `DATA_MODEL.md`。

注意：

- 不新建 `assets`。
- 不新建 `activity_log`。
- 不新建 `link_candidates`。
- 不新建 `order-assets` bucket。

验收：

- 当前 `getOrderData` 还能读取旧订单。
- 当前 `getImageAssetsForOrder` 能继续返回图片。
- 当前 `setHeroImage` / `reviewImageAsset` 能继续调用。
- `v_orders_with_summary` 可查询。
- `submit_asset_review`、`resolve_candidate`、`get_relation_graph` 可执行。
- `create_link_with_audit`、`remove_link_with_audit`、`transition_order_review_status` 可执行。

---

## 5. Phase 2：类型与 Server Actions

目标：先把 API 层稳定下来，再做页面。

任务：

1. 扩展 `lib/types.ts`：
   - `Order.reviewStatus`
   - assignee/reviewer/priority/brand/season/category/channel/dueAt
   - Candidate `status`
   - AuditLogEntry `eventName/entityType/entityId/before/after`
2. 在 `lib/actions.ts` 新增：
   - `getOrderListData`
   - `getWorkbenchData`
   - `getAssetStudioData`
   - `getReviewQueueData`
   - `getRelationMapData`
   - `getActivityLogData`
   - `submitAssetReview`
   - `resolveCandidate`
3. 保留旧函数：
   - `getOrderData`
   - `acceptCandidate`
   - `removeCandidate`
   - `reviewImageAsset`
4. 旧函数可逐步改为包装新函数/RPC。

验收：

- 新 actions 有基本错误处理。
- 旧页面仍可运行。
- 所有跨表写入走 RPC 或明确补偿逻辑。

---

## 6. Phase 3：Shared Shell 与路由

目标：建立 V2 页面骨架。

任务：

- 新增 `/orders/page.tsx`。
- 新增：
  - `/orders/[orderNo]/studio/page.tsx`
  - `/orders/[orderNo]/review/page.tsx`
  - `/orders/[orderNo]/relations/page.tsx`
  - `/orders/[orderNo]/activity/page.tsx`
- 将当前 `app/page.tsx` 登录后 redirect 改为 `/orders`。
- 抽出 shared rail/topbar：
  - `components/workspace/workspace-shell.tsx`
  - `components/workspace/workspace-rail.tsx`
  - `components/workspace/workspace-topbar.tsx`

验收：

- 登录后进入 `/orders`。
- 从列表可进入 Workbench。
- 单订单深页都有正确 breadcrumb。
- 未登录仍 redirect `/auth`。

---

## 7. Phase 4：Order List

目标：让系统从单订单 demo 变成资源驱动系统。

任务：

- 使用 `getOrderListData`。
- 做 KPI cards。
- 做 status tabs。
- 做 search/filter。
- 做 table。
- 操作列链接到 Workbench/Studio/Review/Relations。
- 分页。

可延后：

- 新建订单。
- 批量操作。
- 保存筛选。

验收：

- `/orders` 可浏览全部订单。
- 不再依赖硬编码首个订单。
- 搜索和筛选可用。

---

## 8. Phase 5：Workbench 改造

目标：把当前 `/orders/[orderNo]` 从“大杂烩页面”收敛为总览。

任务：

- 保留现有数据获取，逐步切换为 `getWorkbenchData`。
- 把 connections、assets、candidates、audit 从主页面弱化为 summary。
- 右侧 rail 保留 quick actions。
- 深操作跳转到 dedicated pages。

验收：

- Workbench 一屏能看到订单状态、素材状态、关系状态、最近活动。
- 上传/审核/关系详细操作主要在深页完成。

---

## 9. Phase 6：Asset Studio

目标：把当前 `ImageAssetsPanel` 升级为独立资产管理页。

任务：

- 拆 `ImageAssetsPanel`：
  - asset stats。
  - asset grid。
  - asset detail drawer。
  - metadata form。
  - workflow controls。
- 复用 `AssetUploadDialog`。
- 复用 `AssetMetaForm`。
- 复用 `AssetWorkflowControls`。
- 保存元数据仍调用 `updateImageAssetMeta`。
- 主图仍调用 `setHeroImage`。

验收：

- `/studio` 可上传图片。
- 上传后 grid 更新。
- 可设置主图。
- 可编辑 tags/note/asset_role。
- 相关操作写 `audit_logs`。

---

## 10. Phase 7：Review Queue

目标：实现真正审核流程，而不只是改状态。

任务：

- 使用 `getReviewQueueData`。
- 左侧 asset list。
- 中间 preview。
- 右侧 review action panel。
- 接 `rejection_reasons`。
- 写入 `asset_reviews`。
- 投影到 `image_assets.review_status`。
- 更新 `orders.asset_status`。
- 写 `audit_logs`。

验收：

- 承認/差戻し/却下/保留都可用。
- 差戻し/却下必须选择或输入理由。
- 切换资产时保留状态正确。
- Workbench/Studio 能看到最新状态。

---

## 11. Phase 8：Relation Map

目标：把当前关系三列升级为关系深页。

任务：

- 使用 `getRelationMapData`。
- 初期先做 grouped list，不强行上复杂图。
- 接 `get_relation_graph` RPC。
- 处理候选：
  - accepted
  - rejected
  - dismissed
- 创建/删除关系走 RPC。
- 修复 same/relations 无向关系查询。

验收：

- A-B same 在 A 和 B 页面都能正确出现。
- 接受候选创建 link 并保留 candidate 历史。
- 拒绝/忽略候选不再删除行。
- 关系操作写日志。

---

## 12. Phase 9：Activity Log

目标：把当前 `AuditLogPanel` 扩为完整日志页面。

任务：

- 使用 `getActivityLogData`。
- 筛选：
  - keyword
  - event_name
  - actor
  - date range
- timeline/table。
- detail panel 展示 before/after/metadata。
- export 可延后。

验收：

- `/activity` 可分页查看当前订单日志。
- 资产、审核、关系、候选事件可区分。
- 日志不可被普通用户删除。

---

## 13. Phase 10：权限与 RLS 强化

目标：从“authenticated 可写”升级到“角色可控”。

任务：

- profiles role。
- Server Actions 做 UX 级权限判断。
- RLS 做真正权限判断。
- 至少限制：
  - `asset_reviews` insert 只给 reviewer/manager/admin。
  - `candidates` resolve 只给 producer/manager/admin。
  - `audit_logs` 不允许 update/delete。

验收：

- 非登录用户不能访问业务数据。
- 非授权用户写操作失败。
- UI 上对应按钮隐藏或 disabled。

---

## 14. Phase 11：Realtime 与体验增强

放到最后。

任务：

- Activity Log 页面订阅 `audit_logs`。
- Studio/Review 订阅 `image_assets`。
- Workbench 订阅当前订单相关活动。
- 收到事件后重新拉取当前页数据。

验收：

- 多窗口操作能在 1-2 秒内反映。
- 卸载页面时清理 channel。

---

## 15. 测试策略

### 15.1 每阶段通用

```bash
npm run lint
npm run build
```

### 15.2 DB smoke

扩展 `scripts/smoke-test-supabase.mjs`：

- 读取 `v_orders_with_summary`。
- 调用 `get_relation_graph`。
- 插入一条 `asset_reviews` 测试数据后 rollback 或用测试订单。
- 验证 `audit_logs` 不允许普通 delete。

### 15.3 手动 E2E

1. 登录。
2. 进入 `/orders`。
3. 进入订单 Workbench。
4. 上传图片。
5. 设置主图。
6. 到 Review Queue 承認。
7. 到 Relation Map 接受候选。
8. 到 Activity Log 查到所有事件。

---

## 16. 交付顺序建议

如果时间有限，优先交付：

1. DB 兼容迁移。
2. `/orders` 订单列表。
3. Workbench 总览。
4. Asset Studio。
5. Review Queue。

Relation Map 和 Activity Log 可以随后，但文档和 schema 要先留好接口。

---

## 17. 明确不要做

这些会扩大风险，不进入 V2 初版。当前版本的完整边界以 `NEXT_EXPANSION_TODO.md` 为准；其中「多 tenant」已经因为 Portfolio Demo Guard 被改判定为轻量实现，但不扩张为开放 SaaS。

- 重建项目。
- 换 UI 框架。
- 重命名 `image_assets` 为 `assets`。
- 重命名 `audit_logs` 为 `activity_log`。
- 更换 Storage bucket。
- 一次性引入所有原文档依赖。
- 一次性实现评论、通知、完整 workspace SaaS、AI worker。
