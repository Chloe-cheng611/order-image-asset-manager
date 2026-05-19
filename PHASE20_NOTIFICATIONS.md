# Phase 20: In-App Notification System

## ✅ 实现完成

### 数据库迁移
- `supabase/migrations/20260519000400_phase20_notifications.sql`
  - ✅ `notifications` 表（recipient_id, trigger_type='mention', entity/order/comment关联）
  - ✅ Postgres 触发器（comments 插入时自动为 mention_ids 中的用户创建 notifications）
  - ✅ RLS 策略（仅能访问自己的通知）
  - ✅ RPC 函数：`mark_notification_read(id)` + `mark_all_notifications_read()`

### 类型定义
- `lib/types.ts`
  - ✅ `NotificationTriggerType = "mention"`
  - ✅ `Notification` 接口（含作者、订单、时间戳等）

### Server Actions
- `lib/actions.ts`
  - ✅ `getUnreadNotificationCount()` — 获取未读通知数
  - ✅ `getNotificationsForCurrentUser(limit?)` — 获取用户通知列表（带作者/订单信息）
  - ✅ `markNotificationRead(id)` — 标记单条为已读
  - ✅ `markAllNotificationsRead()` — 标记全部为已读

### UI 组件
- `components/workspace/notification-bell.tsx` （新）
  - ✅ "use client" 客户端组件
  - ✅ 通知钟图标 + 未读数徽章
  - ✅ Supabase Realtime 订阅（INSERT 事件实时更新 unreadCount）
  - ✅ Popover 下拉面板显示通知列表
  - ✅ 点击打开时自动全部标记为已读
  - ✅ 列表项点击跳转至 `/orders/[orderNo]/activity`

- `components/workspace/workspace-topbar.tsx` （修改）
  - ✅ 导入 `<NotificationBell />`
  - ✅ 插入到右侧 actions 区域（LanguageSwitcher 前）

---

## 🧪 验证方法

### 前提
1. 已运行 `supabase/migrations/20260519000400_phase20_notifications.sql` 迁移
2. Phase 19 comments 系统已完全就位

### 测试场景

#### 1. 创建 Mention 自动生成通知
```
1. 以 User A 身份登录
2. 在某个 order 下创建评论，@mention User B 的邮箱
3. 切换到 User B 身份（新浏览器/无痕）
4. 进入任意 order 页面
5. ✅ 右上角通知钟应显示红点 + 数字徽章 "1"
```

#### 2. 打开通知面板自动标记已读
```
1. 继续上面 User B 的会话
2. 点击通知钟打开 Popover
3. ✅ 面板显示 "User A mentioned you in [ORDER_NO]"
4. ✅ 刷新页面，钟的徽章消失（已读）
5. ✅ Popover 中列表项失去蓝色高亮背景（已读）
```

#### 3. 点击通知跳转
```
1. 继续上面的测试
2. 在通知面板中点击任意通知条目
3. ✅ 跳转至该 order 的 Activity Log 页面 (`/orders/[orderNo]/activity`)
```

#### 4. 多个通知 + Realtime
```
1. User A 再创建 1-2 条 mention User B 的评论（不同 order/entity）
2. 观察 User B 的浏览器，无需刷新
3. ✅ 通知钟徽章实时增长（"2" → "3"）
4. ✅ 打开 Popover 看到所有新通知列表
```

#### 5. 非 Mention 评论无通知
```
1. User A 创建评论但**不** mention 任何人
2. ✅ 其他用户的通知钟不变
```

---

## 📊 实现细节

### 数据流
```
User A creates comment with mention_ids=[User_B_UUID]
  ↓
Postgres trigger: create_notifications_for_mentions()
  ↓
notifications 表: INSERT {recipient_id=User_B_UUID, comment_id=..., is_read=false}
  ↓
User B's browser: Realtime subscription fires (INSERT event)
  ↓
NotificationBell: unreadCount++ (local state)
  ↓
User B opens popover
  ↓
markAllNotificationsRead() RPC
  ↓
notifications 表: UPDATE {is_read=true, read_at=NOW()}
```

### 架构特点
- **Server-side trigger** — 避免竞态条件，确保不重复创建通知
- **Client-side realtime** — 减少轮询，低延迟体验
- **1-hour soft-delete** — Comment 编辑/删除窗口，notification 不受影响（独立数据）
- **No email** — 仅站内通知，符合 Phase 19 "不发邮件" 要求
- **Mention-only** — 只有 @mention 才触发通知，防止垃圾

---

## 🚀 后续扩展空间
- 邮件摘要通知（Phase 21+）
- 通知首选项/静音（某用户/某 order）
- 通知分组（by order / by author）
- 钉钉/Slack 集成
