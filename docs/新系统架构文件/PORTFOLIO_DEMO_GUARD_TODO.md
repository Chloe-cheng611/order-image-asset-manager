# Portfolio Demo Guard TODO

> 目标：让作品集可以被访客查看和试用，但避免部署后变成免费 SaaS，消耗 Supabase Auth / DB / Storage / Realtime 额度。

## 0. 基本方针

- [x] 作品集定位为 `public demo / sandbox`，不是开放注册 SaaS。
- [x] 默认关闭自由注册；访客使用固定 demo account 或只读公开演示。
- [x] demo tenant 数据可被重置，任何访客改动都不能污染正式展示数据。
- [x] 所有写操作都经过 Server Action / RPC，不允许前端直接绕过 quota。
- [x] demo 环境允许体验核心流程，但限制上传、创建、删除、批量操作和 Realtime 使用量。

## 1. P0：上线前必须做

### 1.1 Supabase 项目设置

- [ ] 确认 Supabase Dashboard 的 Cost Control / Spend Cap 状态。
- [ ] 确认 Usage 页面能看到 DB、Storage、Auth、Realtime 使用量。
- [ ] 关闭 public signup，改成 invite-only / admin-created users。
- [ ] 若保留公开登录入口，启用 Bot / Abuse Protection：hCaptcha 或 Cloudflare Turnstile。
- [x] 不使用默认邮件登录给所有访客发 magic link；默认 SMTP 有强限制，不适合作品集公开访客登录。
- [x] 确认 `.env.local` / `.env.cli` / Vercel env 不泄露 `SUPABASE_SERVICE_ROLE_KEY`。
- [x] 确认 Storage bucket policy 不允许匿名大文件写入。

### 1.2 Demo Account

- [x] 创建固定 demo 用户，例如 `demo@order-asset.local`。
- [x] demo 用户角色建议为 `manager` 或新增 `demo_manager`。
- [x] Auth UI 增加 `Try Demo` 按钮。
- [x] `Try Demo` 不使用 service role 在客户端登录。
- [x] 优先方案：启用 Supabase password auth，demo 用户用固定密码通过普通 client 登录。
- [ ] 备选方案：保留 magic link，只给白名单邮箱，不给任意访客发邮件。
- [x] 登录后显示 demo banner：`Demo sandbox resets daily. Uploads and writes are limited.`

### 1.3 Tenant 隔离

- [x] 确认现有多住户模型的主表：`tenants` / `tenant_members` / `profiles.tenant_id` / `orders.tenant_id`。
- [x] 所有核心表必须能按 tenant 过滤：`orders`、`image_assets`、`order_links`、`candidates`、`audit_logs`、`asset_reviews`。
- [x] RLS policy 全部增加 tenant 约束。
- [x] Server Actions 获取数据时必须从当前用户的 active tenant 解析，不接受客户端传来的任意 tenant id。
- [x] Demo 用户只能访问 demo tenant。
- [x] 非 demo tenant 不允许 demo 用户写入。

### 1.4 Quota / Rate Limit 表

- [x] 新增 `demo_quota_events` 表，记录 demo 写操作：
  - `id`
  - `tenant_id`
  - `user_id`
  - `action`
  - `weight`
  - `metadata`
  - `created_at`
- [x] 新增 `demo_quota_limits` 或写入 `tenants.metadata.demo_limits`：
  - `upload_per_day`
  - `upload_bytes_per_day`
  - `review_per_day`
  - `link_mutation_per_day`
  - `order_mutation_per_day`
  - `asset_delete_per_day`
- [x] 新增 RPC：`assert_demo_quota(p_action text, p_weight int default 1)`。
- [x] 所有写 Server Actions 调用 quota guard：
  - `uploadImageAsset`
  - `submitAssetReview`
  - `addLink`
  - `removeLink`
  - `resolveCandidate`
  - order create / edit / delete
  - asset metadata update / hero image set

### 1.5 推荐默认限制

- [x] Demo upload：每用户每天 5 个文件。
- [x] Demo upload size：单文件 3 MB，总量每天 20 MB。
- [x] Demo review：每用户每天 50 次。
- [x] Demo link mutation：每用户每天 30 次。
- [x] Demo order create：默认禁用；如开放，每用户每天 3 次。
- [x] Demo delete：默认禁用；如开放，只软删除并且每天 3 次。
- [ ] Demo export：只允许导出当前页，不允许大批量导出。
- [x] Demo Realtime：只在登录页面启用，公开页禁用。

## 2. P1：让 demo 像真实产品

### 2.1 Demo Seed Data

- [ ] 新增 `scripts/seed-demo-tenant.mjs`。
- [x] 准备一个固定 demo tenant：
  - 8-12 个 orders
  - 20-40 个 image assets
  - 至少 1 个完整 Relation Map
  - 5-10 条 pending candidates
  - 10-20 条 asset reviews
  - 30-80 条 audit logs
- [x] Demo 数据覆盖所有主流程：
  - Order List
  - Workbench
  - Asset Studio
  - Review Queue
  - Relation Map
  - Activity Log
- [x] 图片资源使用小体积压缩样本，避免 Storage 快速膨胀。

### 2.2 Demo Reset

- [x] 新增 `scripts/reset-demo-tenant.mjs`。
- [x] reset 内容：
  - 删除 demo tenant 新上传 assets / storage objects
  - 还原 links / candidates / reviews / audit logs
  - 还原 order status / asset status
- [x] 支持手动执行：`npm run demo:reset`。
- [ ] 支持部署后定时执行：
  - Vercel Cron
  - GitHub Actions cron
  - 或 Supabase scheduled job
- [x] reset 记录写入 `demo_reset_runs`。

### 2.3 UI 防护

- [ ] 所有 demo 写按钮在 quota 用完时 disabled。
- [ ] Tooltip / toast 显示剩余额度。
- [ ] 上传区显示剩余上传次数和单文件限制。
- [ ] 删除按钮在 demo 模式默认隐藏或二次确认。
- [x] Auth 页面明确显示：`Portfolio demo, data resets periodically.`
- [x] Header 或 WorkspaceShell 显示 demo tenant badge。

## 3. P2：监控和运营

### 3.1 使用量看板

- [ ] 新增 admin-only page：`/admin/demo-usage`。
- [ ] 显示：
  - 今日 demo 登录用户数
  - 今日上传次数 / bytes
  - 今日 review 次数
  - 今日 link mutation 次数
  - Storage 总量
  - Realtime active pages 粗略统计
- [ ] 超过阈值时显示 warning。

### 3.2 自动降级

- [ ] 新增 `demo_mode` 开关：
  - `normal`
  - `read_only`
  - `closed`
- [ ] 如果某天写操作或上传量异常，自动切到 `read_only`。
- [ ] `read_only` 时仍允许浏览完整数据，但所有写操作禁用。
- [ ] 管理员可以手动恢复。

### 3.3 安全细节

- [ ] Middleware 或 Server Action 中记录粗粒度 IP hash，用于滥用排查。
- [ ] 不保存原始 IP，避免不必要隐私风险。
- [ ] 对频繁失败登录 / OTP 请求显示冷却提示。
- [ ] Service role 只在 server script / trusted route 使用。
- [ ] 审计日志不可被普通用户删除。

## 4. 测试 TODO

- [x] `npm run lint`
- [x] `npm run build`
- [x] `npm run smoke:supabase`
- [x] 新增 smoke：demo user 只能访问 demo tenant。
- [x] 新增 smoke：demo user 无法访问其他 tenant order。
- [x] 新增 smoke：quota 到达后 `uploadImageAsset` 返回限制错误。
- [ ] 新增 smoke：quota 到达后 `addLink` / `submitAssetReview` 返回限制错误。
- [x] 新增 smoke：reset 后 demo tenant 回到 seed 状态。
- [ ] Browser 手动确认：
  - Try Demo 登录
  - Relation Map 可浏览
  - Review Queue 可体验
  - 上传超过限制会被拦截
  - demo banner 显示

## 5. 实装顺序建议

1. [x] 先确认 / 补齐 tenant schema 与 RLS。
2. [x] 新增 demo user + demo tenant seed。
3. [x] 新增 quota 表和 `assert_demo_quota` RPC。
4. [x] 把 quota guard 接到所有写 Server Actions。
5. [x] 做 `Try Demo` 登录按钮和 demo banner。
6. [x] 做 reset script。
7. [x] 做 smoke tests。
8. [ ] 上线前打开 Supabase Spend Cap / CAPTCHA / signup 限制。

## 6. 参考

- Supabase Cost Control / Spend Cap: https://supabase.com/docs/guides/platform/cost-control
- Supabase Auth Rate Limits: https://supabase.com/docs/guides/auth/rate-limits
- Supabase CAPTCHA Protection: https://supabase.com/docs/guides/auth/auth-captcha
- Supabase Custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
