# 上新素材准备台 最优落地技术方案

目标：在现有 **商品订单关联审核台** 基础上，把右侧的 `Image library` 从“图片预览区”升级为一个最小但成熟的 **上新素材准备台**。

这份方案强调可落地，不做大而全 DAM，不重写整套系统，只补齐真实业务闭环。

---

## 1. 最终推荐方案

## 1.1 方案一句话

使用 **Uppy 做上传体验**，使用 **Supabase 私有 Storage 做文件保存**，使用 **Postgres 表记录素材元数据和审核状态**，用 **Server Action / Route Handler 统一做权限校验、写库、写日志和状态推进**。

最终能力：

- 上传图片
- 查看图片
- 编辑 `tags / note`
- 设置唯一主图
- 标记素材角色：`hero / detail / lifestyle / reference`
- 审核素材状态：`pending / approved / rejected / needs_update`
- 自动计算订单素材准备状态：`missing / partial / ready`
- 所有动作写入 audit log
- Storage 改为私有，前端只拿短期 signed URL

## 1.2 为什么这是最优

这个系统不是通用 DAM，而是订单审核里的一个业务子模块。  
所以最优解不是搬一个完整 DAM，而是抽取成熟 DAM 的关键能力：

- 上传体验借 Uppy
- 私有文件访问借 Supabase Storage 最佳实践
- 素材信息架构借 UnoPIM DAM
- 审核状态借 FreeFrame 这类 review workflow

这样项目仍然轻，但面试时可以讲出完整业务闭环。

---

## 2. 开源轮子选型

## 2.1 最终采用：Uppy

GitHub: https://github.com/transloadit/uppy

用途：

- 多文件上传
- 上传进度
- 拖拽上传
- 文件预览
- 错误重试
- metadata 输入
- i18n / a11y 基础能力

推荐使用：

- `@uppy/core`
- `@uppy/react`
- `@uppy/dashboard`
- `@uppy/xhr-upload`

上传方式：

```text
Uppy Dashboard
  -> POST /api/assets/upload
  -> Next.js Route Handler
  -> Supabase Storage
  -> image_assets
  -> audit_logs
```

不要让 Uppy 直接写公开 bucket。  
前端只负责选择文件和展示上传进度，真正的权限和写库要在服务端完成。

## 2.2 参考实现：nextjs-supabase-storage

GitHub: https://github.com/hirunaofficial/nextjs-supabase-storage

参考点：

- 私有 bucket
- signed URL
- 文件列表
- 删除
- 文件校验
- Supabase Storage 封装方式

不建议整套照搬，因为项目体量小、star 少，更适合借结构和局部思路。

## 2.3 业务模型参考：UnoPIM DAM

GitHub: https://github.com/unopim/unopim-digital-asset-management

参考点：

- Asset Gallery
- tags
- custom properties
- linked resources
- history tracking
- export

不直接搬代码，因为技术栈不是 Next.js + Supabase。

## 2.4 审核流参考：FreeFrame

GitHub: https://github.com/Techiebutler/freeframe

参考点：

- reviewer workflow
- approval status
- version/review 思路
- 外部 reviewer 分享思路

MVP 阶段只借 “素材审核状态” 这个概念，不做完整协作系统。

---

## 3. 不做什么

MVP 阶段明确不做：

- 文件版本管理
- 评论和批注
- 多人实时协作
- AI 自动打标
- 外部分享链接
- 大型文件转码
- 视频审核
- 完整 DAM 文件夹树

原因：

- 这些会把项目从订单审核系统拖成完整 DAM
- 面试作品集更重要的是“业务闭环清晰”，不是功能堆满

---

## 4. 业务闭环

## 4.1 素材准备流程

```text
[订单进入审核]
       |
       v
[查看素材状态]
       |
       v
[上传图片]
       |
       v
[填写 tags / note / asset_role]
       |
       v
[设置 hero image]
       |
       v
[审核素材]
       |
       +--> [approved]
       |
       +--> [rejected]
       |
       +--> [needs_update]
       |
       v
[系统计算 asset_status]
       |
       v
[asset_status = ready]
```

## 4.2 ready 判定规则

一个订单的素材准备状态这样计算：

```text
missing:
  没有任何素材

partial:
  有素材，但没有 hero image
  或者 hero image 未 approved
  或者存在 needs_update / rejected 但未处理

ready:
  至少有 1 张素材
  且只有 1 张 hero image
  且 hero image 状态为 approved
  且所有 required role 满足最低要求
```

MVP 阶段 required role 可以非常简单：

- 必须有 `hero`
- 可选有 `detail`
- 可选有 `lifestyle`
- 可选有 `reference`

---

## 5. 数据模型改造

## 5.1 `orders` 补字段

当前订单需要能表达素材准备状态。

建议新增：

```sql
alter table orders
add column if not exists asset_status text not null default 'missing'
check (asset_status in ('missing', 'partial', 'ready'));
```

后续可选：

```sql
alter table orders
add column if not exists asset_checked_at timestamptz,
add column if not exists asset_checked_by uuid references auth.users(id);
```

## 5.2 `image_assets` 补字段

当前 `image_assets` 只有文件元数据，不够表达业务状态。

建议新增：

```sql
alter table image_assets
add column if not exists asset_role text not null default 'reference'
check (asset_role in ('hero', 'detail', 'lifestyle', 'reference')),
add column if not exists review_status text not null default 'pending'
check (review_status in ('pending', 'approved', 'rejected', 'needs_update')),
add column if not exists is_hero boolean not null default false,
add column if not exists uploaded_by uuid references auth.users(id),
add column if not exists reviewed_by uuid references auth.users(id),
add column if not exists reviewed_at timestamptz;
```

## 5.3 唯一 hero 约束

同一个订单只能有一张主图。

```sql
create unique index if not exists uniq_image_assets_one_hero_per_order
on image_assets(order_id)
where is_hero = true;
```

## 5.4 `audit_logs` 补字段

目前 audit log 更像活动时间线，缺少操作者和结构化事件。

建议新增：

```sql
alter table audit_logs
add column if not exists actor_user_id uuid references auth.users(id),
add column if not exists event_name text,
add column if not exists entity_type text,
add column if not exists entity_id uuid,
add column if not exists metadata jsonb not null default '{}'::jsonb;
```

素材模块最少事件：

- `asset.uploaded`
- `asset.updated`
- `asset.deleted`
- `asset.hero_set`
- `asset.approved`
- `asset.rejected`
- `asset.needs_update`
- `order.asset_status_changed`

---

## 6. Storage 改造

## 6.1 现状问题

当前 bucket 是公开的，而且匿名用户可以上传和删除。  
这对“素材准备台”是硬伤。

## 6.2 目标状态

- `image-assets` bucket 改成 private
- 只有登录用户能上传
- 只有有权限的用户能读取对应订单素材
- 前端展示图片使用 signed URL
- signed URL 短期有效，例如 10 分钟

## 6.3 路径设计

推荐路径：

```text
orders/{order_id}/{asset_id}/{original_filename}
```

如果后面引入 workspace：

```text
workspaces/{workspace_id}/orders/{order_id}/{asset_id}/{original_filename}
```

MVP 阶段可以先用第一种。

---

## 7. 权限模型

## 7.1 MVP 最小权限

MVP 阶段先做：

- 未登录用户不可读写订单素材
- 登录用户可以读写素材
- 所有写操作记录 actor

这比现在的匿名读写已经强很多。

## 7.2 更成熟的权限

如果要更像真实业务系统，建议加：

```sql
profiles
workspace_members
```

然后让订单、素材、候选、日志都挂 `workspace_id`。

最终 RLS 目标：

```text
用户只能访问自己所属 workspace 下的 orders / image_assets / audit_logs。
```

MVP 可以先不做完整 workspace，但技术文档和面试讲法里要说明这是下一步。

---

## 8. 接口设计

## 8.1 Route Handler

### `POST /api/assets/upload`

用途：

- 接收 Uppy 上传的文件
- 校验用户登录
- 校验 `orderId`
- 上传到 Supabase Storage
- 写入 `image_assets`
- 写入 `audit_logs`
- 重新计算 `orders.asset_status`

输入：

```text
file
orderId
assetRole
tags
note
```

输出：

```ts
{
  success: true,
  asset: ImageAsset
}
```

失败：

```ts
{
  success: false,
  error: string
}
```

## 8.2 Server Actions

### `getImageAssetsForOrder(orderId)`

职责：

- 查询 `image_assets`
- 为每个 asset 生成 signed URL
- 返回前端展示用数据

### `updateImageAssetMeta(assetId, input)`

职责：

- 更新 `tags`
- 更新 `note`
- 更新 `asset_role`
- 写 audit log
- 重新计算 `asset_status`

### `setHeroImage(orderId, assetId)`

职责：

- 在事务中清空该订单其他 `is_hero`
- 将目标 asset 设置为 `is_hero = true`
- 同步 `asset_role = hero`
- 写 audit log
- 重新计算 `asset_status`

### `reviewImageAsset(assetId, status)`

职责：

- 设置素材审核状态
- status 只能是：
  - `approved`
  - `rejected`
  - `needs_update`
- 写 audit log
- 重新计算 `asset_status`

### `deleteImageAsset(assetId)`

职责：

- 删除 Storage object
- 删除 `image_assets`
- 写 audit log
- 重新计算 `asset_status`

---

## 9. 为什么关键动作要用 RPC

这些动作必须尽量原子化：

- `setHeroImage`
- `reviewImageAsset`
- `deleteImageAsset`
- `upload asset + insert metadata + audit log`

特别是 `setHeroImage`，不能在客户端先取消 A 再设置 B。  
应该由服务端事务保证：

```text
begin
  unset all hero images for this order
  set selected asset as hero
  write audit log
  recalculate asset_status
commit
```

Supabase 最稳的做法是写 Postgres function，然后通过 `supabase.rpc()` 调用。

---

## 10. 前端组件设计

## 10.1 新组件结构

建议将当前 `ImageAssetsPanel` 拆成：

```text
components/assets/
  asset-library-panel.tsx
  asset-upload-dialog.tsx
  asset-grid.tsx
  asset-preview.tsx
  asset-meta-form.tsx
  asset-status-badge.tsx
  hero-image-button.tsx
```

## 10.2 UI 行为

### Asset library panel

显示：

- 素材数量
- asset_status
- hero image
- 缩略图网格
- 当前选中素材详情

操作：

- 上传
- 编辑
- 删除
- 设置主图
- 审核通过
- 标记需修改
- 拒绝

### Upload dialog

使用 Uppy Dashboard。

默认 metadata：

- `assetRole`
- `tags`
- `note`

上传成功后：

- 关闭 dialog 或保留继续上传
- 重新拉取素材
- audit log 高亮新增记录

### Asset meta form

字段：

- `asset_role`
- `tags`
- `note`

保存后：

- Server Action 更新
- Toast 提示
- audit log 写入

---

## 11. 数据流

## 11.1 页面加载

```text
app/orders/[orderNo]/page.tsx
  -> getOrderReviewDetail(orderNo)
  -> getImageAssetsForOrder(orderId)
  -> image_assets + signed URL
  -> ImageAssetManagement
```

## 11.2 上传

```text
User selects files
  -> Uppy Dashboard
  -> POST /api/assets/upload
  -> validate session
  -> upload to private Storage
  -> insert image_assets
  -> append audit_logs
  -> recalc orders.asset_status
  -> return asset
  -> UI refreshes asset panel
```

## 11.3 设置主图

```text
User clicks Set hero
  -> setHeroImage(orderId, assetId)
  -> RPC transaction
  -> unset previous hero
  -> set selected hero
  -> write audit
  -> recalc asset_status
  -> UI updates
```

## 11.4 审核素材

```text
User clicks Approve / Needs update / Reject
  -> reviewImageAsset(assetId, status)
  -> update review_status
  -> write audit
  -> recalc asset_status
  -> UI updates order readiness
```

---

## 12. 状态机

## 12.1 单个素材状态

```text
[pending]
   |
   +--> [approved]
   |
   +--> [needs_update]
   |
   +--> [rejected]

[needs_update]
   |
   +--> [approved]
   |
   +--> [rejected]
```

## 12.2 订单素材状态

```text
[missing]
   |
   | 上传至少 1 个素材
   v
[partial]
   |
   | 有 approved hero image
   v
[ready]

[ready]
   |
   | hero 被删除 / rejected / needs_update
   v
[partial]
```

---

## 13. i18n 文案补充

需要在 `lib/i18n/messages.ts` 补这些 key：

```text
assets.upload
assets.uploadDialogTitle
assets.setHero
assets.hero
assets.role.hero
assets.role.detail
assets.role.lifestyle
assets.role.reference
assets.status.pending
assets.status.approved
assets.status.rejected
assets.status.needsUpdate
assets.actions.approve
assets.actions.reject
assets.actions.needsUpdate
assets.actions.editMeta
assets.actions.delete
assets.readiness.missing
assets.readiness.partial
assets.readiness.ready
```

日语也同步补：

```text
アップロード
メイン画像に設定
承認済み
差し戻し
要修正
素材不足
一部準備済み
準備完了
```

---

## 14. 依赖安装

推荐安装：

```bash
npm install @uppy/core @uppy/react @uppy/dashboard @uppy/xhr-upload
```

Uppy 样式可以在上传组件里局部引入：

```ts
import "@uppy/core/dist/style.min.css"
import "@uppy/dashboard/dist/style.min.css"
```

如果最终觉得 Uppy 视觉太重，可以退回轻量方案：

```bash
npm install react-dropzone
```

但最优成熟度方案仍然推荐 Uppy。

---

## 15. 实施顺序

## Phase 1：先补安全和数据模型

目标：

- 让素材模块从“公开图片列表”变成“受控业务数据”

任务：

- bucket 改 private
- `image_assets` 补 `asset_role / review_status / is_hero / uploaded_by`
- `orders` 补 `asset_status`
- `audit_logs` 补 `actor_user_id / event_name / entity_type / entity_id / metadata`
- 删除匿名写策略
- 改 signed URL 展示图片

验收：

- 未登录用户不能读写素材
- 图片不再使用 public URL
- 已登录用户能看到 signed URL 图片

## Phase 2：接 Uppy 上传

目标：

- 做出专业上传体验

任务：

- 新建 `AssetUploadDialog`
- 接 `Uppy Dashboard`
- 新建 `POST /api/assets/upload`
- 上传后写 `image_assets`
- 上传后写 audit log
- 上传后重新计算 `asset_status`

验收：

- 可以多图上传
- 可以看到上传进度
- 上传完成后图片出现在 panel
- audit log 出现 `asset.uploaded`

## Phase 3：补素材元数据编辑

目标：

- 让素材从“文件”变成“业务资产”

当前落地状态：

- 已新增 `components/assets/asset-meta-form.tsx`
- 已新增 `lib/actions.ts:updateImageAssetMeta`
- 已支持 `tags / note / asset_role` 保存
- 已写入 `audit_logs.event_name = asset.updated`

任务：

- 新建 `AssetMetaForm`
- 支持编辑 `tags`
- 支持编辑 `note`
- 支持修改 `asset_role`
- 写 audit log

验收：

- tags / note 可保存
- role 可切换
- audit log 有 `asset.updated`

## Phase 4：补 hero image 和审核流

目标：

- 完成素材准备闭环

当前落地状态：

- 已新增 Supabase RPC：`set_hero_image(asset_id)` / `review_image_asset(asset_id, status)`
- 已新增 `components/assets/asset-workflow-controls.tsx`
- 已支持唯一 hero image 设置
- 已支持 `approved / rejected / needs_update` 审核流
- 已自动计算 `orders.asset_status = missing / partial / ready`
- 已写入 `asset.hero_set`、`asset.approved`、`asset.rejected`、`asset.needs_update` 审计事件

任务：

- `setHeroImage`
- `reviewImageAsset`
- `asset_status` 自动计算
- UI 显示 `missing / partial / ready`

验收：

- 同一订单只能有 1 张 hero
- hero approved 后订单可变 ready
- rejected / needs_update 会让订单回到 partial

## Phase 5：收口体验和面试展示

目标：

- 让作品集讲起来像一个完整业务系统

任务：

- README 补业务说明
- 架构图补素材模块
- smoke test 覆盖 upload / set hero / review asset
- 截图或录屏准备

验收：

- `npm run build` 通过
- `npx tsc --noEmit` 通过
- 素材模块 smoke test 通过

---

## 16. 最小验收脚本建议

新增脚本：

```text
scripts/smoke-test-assets.mjs
```

测试内容：

- 登录态或测试用户存在
- 上传临时文件
- 写入 `image_assets`
- 生成 signed URL
- 设置 hero
- 审核为 approved
- 检查 `orders.asset_status`
- 删除临时文件和记录

---

## 17. 最终 MVP 验收清单

功能验收：

- 可以上传图片
- 可以查看私有图片
- 可以编辑 tags / note
- 可以设置唯一 hero image
- 可以 approve / reject / needs update
- 可以自动计算订单 `asset_status`
- 所有动作写 audit log

安全验收：

- 匿名用户不可上传
- 匿名用户不可删除
- 匿名用户不可读核心素材元数据
- Storage 不暴露 public URL

工程验收：

- build 通过
- typecheck 通过
- smoke test 通过
- README 有业务说明
- docs 有架构与业务流说明

---

## 18. 面试讲法

推荐这样讲：

> 这个模块不是单纯图片上传。  
> 我把素材上传、元数据管理、主图选择、审核状态和订单 ready 判定串成了一个最小业务闭环。  
> 上传体验借助 Uppy，文件安全交给 Supabase 私有 Storage，业务状态和审计记录落在 Postgres。  
> 这样既避免重复造上传轮子，也保留了业务规则、权限和审计的一致性。

这比“我做了一个图片库”成熟很多。

---

## 19. 推荐实现顺序总览

```text
1. 私有 bucket + signed URL
2. image_assets 补业务字段
3. orders 补 asset_status
4. upload API + Uppy
5. edit metadata
6. set hero image
7. approve / reject / needs_update
8. audit log with actor
9. smoke test
10. README / docs 收口
```

这 10 步做完，`上新素材准备台` 就不再是 UI 组件，而是一个可以讲清楚业务价值和工程边界的成熟子模块。
