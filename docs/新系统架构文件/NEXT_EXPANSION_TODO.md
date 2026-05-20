# Next Expansion TODO

> 目的：把当前 V2 / Portfolio Demo Guard 之后的边界、明确不做事项、以及下一轮扩张实装顺序固定下来。  
> 当前基准日期：2026-05-16。

---

## 1. 当前边界判断

V2 已经从「单订单图片资产管理」扩张到「订单列表 + Workbench + Asset Studio + Review Queue + Relation Map + Activity Log + Demo Guard」。后续可以继续扩张，但不应该突然变成开放 SaaS 或重建项目。

### 1.1 已经改判定的事项

| 旧判断 | 当前判断 | 说明 |
| --- | --- | --- |
| V2 初始版不做多 workspace / tenant | 已做轻量 tenant 隔离 | 这是为了作品集 demo 防滥用，不等于要做 SaaS onboarding / billing / workspace 管理 |
| Relation Map 可后置 | 已进入核心展示面 | 现在是作品集视觉亮点，后续应继续打磨交互和数据完整性 |
| Activity Log 可后置 | 已进入核心审计面 | 后续重点是筛选、分页、导出限制和审计可信度 |
| 评论 / 通知不做 | 仍不进当前核心，但可进入后续扩张 | 先补 comments 数据模型，再考虑 mentions / notifications |

---

## 2. 明确不做清单

这些不是永远不能做，而是当前项目阶段不要做，避免把作品集项目扩成烧钱、难维护、讲不清的产品。

### 2.1 架构与工程

- 不重建项目，不迁移到另一套前端框架。
- 不替换当前 Next.js App Router / Supabase / Tailwind / Radix UI 基线。
- 不一次性引入 TanStack Query 作为所有读取主路径。
- 不把所有 Server Actions 一次性重写成 generated Supabase types 驱动。
- 不让前端直接对核心表做 PostgREST CRUD，写操作继续走 Server Action / RPC。
- 不做复杂 Realtime 本地增量合并；收到事件后刷新对应 Server Action 数据。

### 2.2 DB 与 Storage

- 不把 `image_assets` rename 成 `assets`。
- 不把 `audit_logs` rename 成 `activity_log`。
- 不把 `candidates` rename 成 `link_candidates`。
- 不新建 `order-assets` bucket，继续使用私有 `image-assets`。
- 不新建一套和现有表平行的模型。
- 不物理规范化 `candidates` 方向；读取侧继续双向查询。
- 不把 demo reset / seed 逻辑当成正式数据生命周期。

### 2.3 产品范围

- 不开放 public signup，把项目变成任何人可注册的免费 SaaS。
- 不做完整 workspace 邀请、成员管理、计费、套餐、billing portal。
- 不做大批量导出、全库导出、后台批处理下载。
- 不做一次性批量审核 / 批量标签 / 批量删除的完整重操作。
- 不做 AI worker、自动生成候选关系、自动审核，直到核心工作流和审计稳定。
- 不做邮件通知、站内通知中心、mention 通知，直到 comments 模型落地。
- 不在客户端暴露 `SUPABASE_SERVICE_ROLE_KEY` 或任何 service-role 能力。

---

## 3. 扩张原则

1. 先补「真实作品集上线风险」，再补「产品功能厚度」。
2. 每个新功能都必须回答：是否会增加 Supabase 额度风险、是否需要 RLS、是否要写 audit log。
3. 可视化页面优先做完整闭环，不为了功能堆叠牺牲可解释性。
4. DB 继续增量迁移，避免 destructive rename。
5. demo tenant 可以体验核心流程，但必须可限流、可重置、可降级为只读。

---

## 4. 接下来扩张实装 TODO

### Phase 16：Demo Guard 上线收口

目标：让作品集可公开试用，但不会被当免费 SaaS 消耗额度。

- [ ] 手动确认 Supabase Dashboard：Cost Control / Spend Cap / Usage 页面。
- [ ] 手动确认 Auth 设置：关闭 public signup，必要时启用 CAPTCHA / Turnstile。
- [ ] 部署环境设置 `DEMO_USER_EMAIL` / `DEMO_USER_PASSWORD`。
- [ ] Browser 手动验证 `Try Demo` 登录、退出、再次进入。
- [ ] 新增 quota remaining 读取 RPC 或 Server Action。
- [ ] Auth / Workspace / Upload UI 显示剩余额度。
- [ ] quota 用尽时禁用对应写按钮，并显示 tooltip / toast。
- [ ] 上传区显示单文件 3 MB、每日 5 文件、每日 20 MB 限制。
- [ ] demo 模式下删除按钮隐藏或强二次确认。
- [ ] 导出限制为当前页 / 当前订单，不做全量导出。
- [ ] smoke 增加 `addLink` quota 到达后的失败验证。
- [ ] smoke 增加 `submitAssetReview` quota 到达后的失败验证。
- [ ] 设置部署后的定时 reset：Vercel Cron / GitHub Actions / Supabase scheduled job 三选一。
- [ ] reset 后 Browser 验证 demo seed 数据恢复。

### Phase 17：数据读取与规模化硬化

目标：让当前页面在数据量扩大时仍然能讲得通。

- [x] Order List 改为服务端分页、搜索、状态筛选。
- [x] Activity Log 改为服务端分页、日期 / 用户 / 类型筛选。
- [x] Review Queue 支持服务端状态筛选和分页。
- [x] 补齐 `v_orders_with_summary` 的 assignee profile join。
- [x] 为常用筛选补索引：tenant + status、tenant + updated_at、order + created_at。
- [x] 把读取型 Server Actions 的返回格式逐步统一为 `{ data, error }`。
- [x] 引入 Supabase generated types，但只作为类型辅助，不重写所有 actions。
- [x] 清理旧 `getOrderData` 兼容路径，确认没有页面依赖旧聚合结构。

### Phase 18：Asset Studio / Review Queue 产品厚度

目标：把目前 UI 里已有但还是 stub 的操作补成真功能。

- [x] 批量设置 asset_role。
- [x] 批量添加 / 移除 tags。
- [x] 批量送入 Review Queue。
- [x] Review Queue 草稿保存从 UI stub 改为真实草稿。
- [x] Review Queue 差戻し template 管理。
- [x] Asset Studio 履历 tab 接入真实 asset-scoped audit logs。
- [x] 支持 saved views：Order List / Studio / Activity 至少各 1 套。
- [x] 导出当前筛选结果，但保留 demo 限制。

### Phase 19：Comments 与协作闭环

目标：让 Activity Log 和 Review 不只是记录动作，也能承载判断过程。

- [x] 新增 `comments` 表，支持 order / asset / review / link 上下文。
- [x] 评论写入 audit log。
- [x] Activity Log 右侧评论框接入真实 comments。
- [x] Review Queue 差戻し理由与 comment 关联。
- [x] 支持 mention 字符串记录。
- [x] 站内 mention notifications 已补齐；不接邮件发送。

### Phase 20：Admin / Demo Usage 运营面

目标：给作品集一个可解释的后台护栏。

- [ ] 新增 admin-only `/admin/demo-usage`。
- [ ] 显示今日 demo 登录、上传次数、上传 bytes、review、link mutation。
- [ ] 显示 demo reset runs 历史。
- [ ] 显示 Storage object 数与总大小。
- [ ] 新增 `tenant.mode`: `normal` / `read_only` / `closed` 的 UI 控制。
- [ ] 超过阈值自动切到 `read_only`。
- [ ] 记录粗粒度 IP hash 用于滥用排查，不保存原始 IP。

### Phase 21：Relation Map 继续打磨

目标：让 Relation Map 既像预期图，也像真实工具。

- [ ] 对大关系图增加 zoom / fit / reset 控件。
- [x] 节点布局按关系类型固定象限，避免视觉漂移。
- [x] 候选关系用虚线并显示置信度 / 来源。
- [x] 右侧详情支持直接跳 Workbench / Studio / Review。
- [x] 添加 link 时先搜索订单，再选择关系类型。
- [ ] 删除 link 前展示影响范围和 audit 提示。
- [ ] Browser 截图对照预期图做桌面 / 窄屏回归。

### Phase 22：作品集完成度 polish

目标：让面试官打开就能明白系统价值。

- [ ] README 增加 demo account 使用说明和安全边界说明。
- [ ] 增加一组稳定 demo seed 截图。
- [ ] 补 Playwright e2e：login、orders、studio upload limit、review、relation map。
- [ ] 首屏空状态 / 错误状态 / loading skeleton 全部过一遍。
- [ ] 清理无用旧组件和未使用 imports。
- [ ] 整理 commit：V2 phases、Relation Map、Demo Guard、docs 分组。

---

## 5. 推荐下一步顺序

最现实的下一步不是继续造大功能，而是先做这 5 件：

1. Phase 16 手动 Supabase Dashboard 确认。
2. Try Demo Browser 全流程 QA。
3. quota remaining UI + disabled states。
4. addLink / submitAssetReview quota smoke。
5. 部署后的 demo reset cron。

这 5 件做完，作品集就从「能跑」进入「敢公开给人玩」的状态。
