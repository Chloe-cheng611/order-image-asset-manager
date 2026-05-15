# DATA_MODEL.md

> 当前系统兼容版数据模型。  
> 本文档不再描述从零创建的新 schema，而是描述如何在现有表上增量演进到 V2。

---

## 0. 设计原则

当前数据库已有：

```text
orders
order_links
image_assets
candidates
audit_logs
storage bucket: image-assets
```

V2 必须沿用这些表和 bucket。新系统文档里的命名映射如下：

| 原新系统概念 | 当前/V2 实际使用 |
| --- | --- |
| `assets` | `image_assets` |
| `activity_log` | `audit_logs` |
| `link_candidates` | `candidates` |
| `order-assets` bucket | `image-assets` bucket |
| `users` app table | `profiles`，避免和 Supabase Auth 概念混淆 |

除非明确写为“新增表”，否则都应通过 `ALTER TABLE` 增量演进。

---

## 1. 当前表现状

### 1.1 `orders`

当前字段核心：

```text
id
order_no
title
status
asset_status
created_at
updated_at
```

当前 `asset_status` 已由迁移补齐：

```text
missing / partial / ready
```

### 1.2 `image_assets`

当前字段核心：

```text
id
order_id
storage_path
filename
tags text[]
note
uploaded_at
asset_role
review_status
is_hero
uploaded_by
reviewed_by
reviewed_at
```

当前已具备：

- 私有 Storage signed URL 展示。
- 单订单唯一 hero index。
- `set_hero_image` RPC。
- `review_image_asset` RPC。

#### 现有 RPC 签名

V2 的新增 RPC 依赖当前三条已存在函数的返回值。对照当前迁移后，真实签名如下：

```sql
recalculate_order_asset_status(p_order_id UUID) RETURNS TEXT

set_hero_image(p_asset_id UUID)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  audit_log_id UUID,
  asset_status TEXT,
  audit_details TEXT
)

review_image_asset(p_asset_id UUID, p_status TEXT)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  audit_log_id UUID,
  asset_status TEXT,
  audit_details TEXT
)
```

如果未来发现旧环境中的 `recalculate_order_asset_status` 是 `RETURNS void`，必须先通过迁移改造为 `RETURNS TEXT`，否则 `submit_asset_review` 无法拿到计算后的 `asset_status`。

### 1.3 `order_links`

当前字段核心：

```text
id
source_order_id
target_order_id
link_type
group_name
created_at
```

当前问题：

- `same` / `relations` 业务上更像无向关系，但数据库是有向边。
- 缺少 `created_by`、`source`、`confidence`、`note`。
- 创建关系和写日志不是强事务。

### 1.4 `candidates`

当前字段核心：

```text
id
source_order_id
target_order_id
reason
confidence
suggested_column
created_at
```

当前问题：

- 没有状态生命周期。
- 接受/忽略通常通过删除行表达，不利于审计。

### 1.5 `audit_logs`

当前字段核心：

```text
id
order_id
action
entry_type
target_order_no
column_name
details
created_at
actor_user_id
event_name
entity_type
entity_id
metadata
```

当前问题：

- 缺 `before` / `after`。
- `action` 只支持 `added / removed / updated`，可继续保留为粗分类。
- 需要更明确的事件命名规范。

---

## 2. V2 新增/扩展枚举策略

当前表多用 `TEXT CHECK`，不是 Postgres enum。为了减少迁移风险，V2 继续用 `TEXT CHECK`，暂不强制迁移到 enum。

### 2.1 新增状态值

```sql
-- orders.review_status
'new', 'in_review', 'reviewed', 'blocked'

-- candidates.status
'pending', 'accepted', 'rejected', 'dismissed'

-- asset_reviews.judgment
'approved', 'needs_update', 'rejected', 'on_hold'

-- profiles.role
'designer', 'reviewer', 'producer', 'manager', 'admin'
```

---

## 3. 新增表

### 3.1 `profiles`

用于承接角色、显示名、头像和 locale。它引用 `auth.users`，不替代 Supabase Auth。

```sql
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'designer'
    CHECK (role IN ('designer', 'reviewer', 'producer', 'manager', 'admin')),
  avatar_url TEXT,
  locale TEXT NOT NULL DEFAULT 'ja'
    CHECK (locale IN ('ja', 'en')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

V2 采用允许 `email` 为 `NULL` 的方案，避免 OAuth / 手机登录等无 email 用户被 `''` 撞上 unique 约束。

建议同步 Auth 用户：

```sql
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name)
  VALUES (
    NEW.id,
    NULLIF(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(COALESCE(NEW.email, 'user'), '@', 1))
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();
```

### 3.2 `rejection_reasons`

审核拒绝/差戻し理由模板。

```sql
CREATE TABLE IF NOT EXISTS rejection_reasons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z][A-Z0-9_]*$'),
  label_ja TEXT NOT NULL,
  label_en TEXT NOT NULL,
  description_ja TEXT,
  description_en TEXT,
  severity TEXT NOT NULL DEFAULT 'major'
    CHECK (severity IN ('minor', 'major', 'blocker')),
  display_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.3 `asset_reviews`

不要只把审核结果覆盖到 `image_assets.review_status`。V2 新增 append-only 历史表，同时把最新结果投影回 `image_assets`。

```sql
CREATE TABLE IF NOT EXISTS asset_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES image_assets(id) ON DELETE CASCADE,
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  judgment TEXT NOT NULL
    CHECK (judgment IN ('approved', 'needs_update', 'rejected', 'on_hold')),
  reason_id UUID REFERENCES rejection_reasons(id) ON DELETE SET NULL,
  reason_text TEXT,
  comment_text TEXT,
  asset_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    judgment IN ('approved', 'on_hold')
    OR reason_id IS NOT NULL
    OR NULLIF(TRIM(reason_text), '') IS NOT NULL
  )
);
```

`image_assets` 一律 soft delete，禁止业务路径硬删。`asset_reviews.asset_id ON DELETE CASCADE` 只作为物理清理兜底；正常审核历史必须长期保留。

### 3.4 可延后表

下面这些先不要放进 V2 初始迁移，除非对应 UI 已经要做：

```text
comments
tags
image_asset_tags
saved_filters
notifications
```

当前 `image_assets.tags text[]` 足够支撑 MVP。

---

## 4. 现有表扩展

### 4.1 `orders`

```sql
ALTER TABLE orders
ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'new'
  CHECK (review_status IN ('new', 'in_review', 'reviewed', 'blocked')),
ADD COLUMN IF NOT EXISTS assignee_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS reviewer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS priority INT NOT NULL DEFAULT 3 CHECK (priority BETWEEN 1 AND 5),
ADD COLUMN IF NOT EXISTS brand TEXT,
ADD COLUMN IF NOT EXISTS season TEXT,
ADD COLUMN IF NOT EXISTS category TEXT,
ADD COLUMN IF NOT EXISTS channel TEXT,
ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS reviewed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_orders_review_status
ON orders(review_status)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_assignee
ON orders(assignee_id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_reviewer
ON orders(reviewer_id)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_orders_updated_active
ON orders(updated_at DESC)
WHERE deleted_at IS NULL;
```

### 4.2 `image_assets`

> 注意：`asset_role = 'hero'` 只表示“该图属于主图类别”。订单唯一主图始终由 `is_hero = TRUE` 决定，且只能通过 `set_hero_image` 设置；`updateImageAssetMeta` 不得修改 `is_hero`。

```sql
ALTER TABLE image_assets
ADD COLUMN IF NOT EXISTS file_size_bytes BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes > 0),
ADD COLUMN IF NOT EXISTS mime_type TEXT CHECK (mime_type IS NULL OR mime_type LIKE 'image/%'),
ADD COLUMN IF NOT EXISTS width INT CHECK (width IS NULL OR width > 0),
ADD COLUMN IF NOT EXISTS height INT CHECK (height IS NULL OR height > 0),
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS replaced_count INT NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS last_replaced_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_image_assets_order_active
ON image_assets(order_id, uploaded_at DESC)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_image_assets_review_active
ON image_assets(order_id, review_status, asset_role)
WHERE deleted_at IS NULL;
```

如果已有唯一 hero index 没有过滤 deleted rows，建议替换为：

```sql
DROP INDEX IF EXISTS uniq_image_assets_one_hero_per_order;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_image_assets_one_hero_per_order_active
ON image_assets(order_id)
WHERE is_hero = TRUE AND deleted_at IS NULL;
```

### 4.3 `candidates`

```sql
ALTER TABLE candidates
ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'pending'
  CHECK (status IN ('pending', 'accepted', 'rejected', 'dismissed')),
ADD COLUMN IF NOT EXISTS resolved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS model_version TEXT,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_candidates_source_pending
ON candidates(source_order_id, created_at DESC)
WHERE status = 'pending';
```

旧 UI 查询候选时必须加：

```sql
WHERE status = 'pending'
```

### 4.4 `order_links`

```sql
ALTER TABLE order_links
ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual'
  CHECK (source IN ('manual', 'candidate', 'system')),
ADD COLUMN IF NOT EXISTS candidate_id UUID REFERENCES candidates(id) ON DELETE SET NULL,
ADD COLUMN IF NOT EXISTS confidence NUMERIC(4,3)
  CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
ADD COLUMN IF NOT EXISTS note TEXT,
ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_order_links_source_active
ON order_links(source_order_id, link_type)
WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_links_target_active
ON order_links(target_order_id, link_type)
WHERE deleted_at IS NULL;
```

#### 无向关系规范

`same` 和 `relations` 应按无向关系处理。为了兼容当前字段，使用 trigger 在写入时规范 UUID 顺序：

```sql
CREATE OR REPLACE FUNCTION normalize_order_link_pair()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  tmp UUID;
BEGIN
  IF NEW.source_order_id = NEW.target_order_id THEN
    RAISE EXCEPTION 'Self link is not allowed';
  END IF;

  IF NEW.link_type IN ('same', 'relations')
     AND NEW.source_order_id > NEW.target_order_id THEN
    tmp := NEW.source_order_id;
    NEW.source_order_id := NEW.target_order_id;
    NEW.target_order_id := tmp;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_normalize_order_link_pair ON order_links;
CREATE TRIGGER trg_normalize_order_link_pair
BEFORE INSERT OR UPDATE OF source_order_id, target_order_id, link_type
ON order_links
FOR EACH ROW EXECUTE FUNCTION normalize_order_link_pair();
```

`candidates` 不做物理方向规范化，但所有读取（列表 KPI、关系图、Workbench summary）一律按 `source_order_id = order_id OR target_order_id = order_id` 双向查询，避免 Order List 和 Relation Map 数字不一致。

唯一约束需要兼容 soft delete。Postgres 不能直接 `UNIQUE WHERE` 用 `IF NOT EXISTS` 约束语法，使用 partial unique index：

```sql
ALTER TABLE order_links
DROP CONSTRAINT IF EXISTS order_links_source_order_id_target_order_id_link_type_key;

CREATE UNIQUE INDEX IF NOT EXISTS uniq_order_links_active_pair
ON order_links(source_order_id, target_order_id, link_type)
WHERE deleted_at IS NULL;
```

### 4.5 `audit_logs`

```sql
ALTER TABLE audit_logs
ADD COLUMN IF NOT EXISTS before JSONB,
ADD COLUMN IF NOT EXISTS after JSONB,
ADD COLUMN IF NOT EXISTS actor_ip INET,
ADD COLUMN IF NOT EXISTS actor_user_agent TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_order_created
ON audit_logs(order_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event_created
ON audit_logs(event_name, created_at DESC)
WHERE event_name IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
ON audit_logs(entity_type, entity_id, created_at DESC)
WHERE entity_type IS NOT NULL AND entity_id IS NOT NULL;
```

事件命名规范：

```text
order.created
order.updated
order.review_status_changed
asset.uploaded
asset.updated
asset.deleted
asset.hero_set
asset.reviewed
link.created
link.deleted
candidate.accepted
candidate.rejected
candidate.dismissed
system.exported
```

---

## 5. 核心 RPC

所有 `SECURITY DEFINER` 的写操作 RPC 必须在函数体内自行做角色校验，不能依赖表级 RLS。`is_role_in` 的定义见 §7.1；迁移顺序必须保证 role helper 先于这些 RPC 可用。

### 5.1 `submit_asset_review`

新增审核历史，并更新 `image_assets.review_status`。

```sql
CREATE OR REPLACE FUNCTION submit_asset_review(
  p_asset_id UUID,
  p_judgment TEXT,
  p_reason_id UUID DEFAULT NULL,
  p_reason_text TEXT DEFAULT NULL,
  p_comment_text TEXT DEFAULT NULL
)
RETURNS TABLE (
  asset_id UUID,
  order_id UUID,
  order_no TEXT,
  review_id UUID,
  asset_status TEXT,
  audit_log_id UUID
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  target_asset image_assets%ROWTYPE;
  target_order orders%ROWTYPE;
  inserted_review_id UUID;
  inserted_audit_id UUID;
  next_review_status TEXT;
  next_asset_status TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_judgment NOT IN ('approved', 'needs_update', 'rejected', 'on_hold') THEN
    RAISE EXCEPTION 'Invalid review judgment';
  END IF;

  IF p_judgment IN ('needs_update', 'rejected')
     AND p_reason_id IS NULL
     AND NULLIF(TRIM(COALESCE(p_reason_text, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Reason required';
  END IF;

  SELECT * INTO target_asset
  FROM image_assets
  WHERE id = p_asset_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Asset not found';
  END IF;

  SELECT * INTO target_order
  FROM orders
  WHERE id = target_asset.order_id
  FOR UPDATE;

  next_review_status :=
    CASE p_judgment
      WHEN 'approved' THEN 'approved'
      WHEN 'needs_update' THEN 'needs_update'
      WHEN 'rejected' THEN 'rejected'
      ELSE target_asset.review_status
    END;

  INSERT INTO asset_reviews (
    asset_id,
    order_id,
    reviewer_id,
    judgment,
    reason_id,
    reason_text,
    comment_text,
    asset_snapshot
  )
  VALUES (
    p_asset_id,
    target_asset.order_id,
    actor_id,
    p_judgment,
    p_reason_id,
    p_reason_text,
    p_comment_text,
    to_jsonb(target_asset)
  )
  RETURNING id INTO inserted_review_id;

  UPDATE image_assets
  SET review_status = next_review_status,
      reviewed_by = actor_id,
      reviewed_at = NOW()
  WHERE id = p_asset_id;

  next_asset_status := recalculate_order_asset_status(target_asset.order_id);

  INSERT INTO audit_logs (
    order_id,
    action,
    entry_type,
    target_order_no,
    details,
    actor_user_id,
    event_name,
    entity_type,
    entity_id,
    metadata,
    before,
    after
  )
  VALUES (
    target_asset.order_id,
    'updated',
    'asset',
    target_order.order_no,
    'Reviewed asset: ' || target_asset.filename || ' -> ' || p_judgment,
    actor_id,
    'asset.reviewed',
    'image_asset',
    p_asset_id,
    jsonb_build_object('review_id', inserted_review_id, 'judgment', p_judgment),
    jsonb_build_object('review_status', target_asset.review_status),
    jsonb_build_object('review_status', next_review_status)
  )
  RETURNING id INTO inserted_audit_id;

  RETURN QUERY
  SELECT p_asset_id, target_asset.order_id, target_order.order_no, inserted_review_id, next_asset_status, inserted_audit_id;
END;
$$;

GRANT EXECUTE ON FUNCTION submit_asset_review(UUID, TEXT, UUID, TEXT, TEXT) TO authenticated;
```

### 5.2 `resolve_candidate`

候选处理不再 delete，而是更新状态；接受时创建 `order_links`。

```sql
CREATE OR REPLACE FUNCTION resolve_candidate(
  p_candidate_id UUID,
  p_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  c candidates%ROWTYPE;
  inserted_link_id UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_status NOT IN ('accepted', 'rejected', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid candidate status';
  END IF;

  SELECT * INTO c
  FROM candidates
  WHERE id = p_candidate_id AND status = 'pending'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Candidate not found or already resolved';
  END IF;

  UPDATE candidates
  SET status = p_status,
      resolved_by = actor_id,
      resolved_at = NOW()
  WHERE id = p_candidate_id;

  IF p_status = 'accepted' THEN
    INSERT INTO order_links (
      source_order_id,
      target_order_id,
      link_type,
      source,
      candidate_id,
      confidence,
      created_by
    )
    VALUES (
      c.source_order_id,
      c.target_order_id,
      c.suggested_column,
      'candidate',
      c.id,
      CASE c.confidence
        WHEN 'high' THEN 0.900
        WHEN 'medium' THEN 0.600
        ELSE 0.300
      END,
      actor_id
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO inserted_link_id;
  END IF;

  INSERT INTO audit_logs (
    order_id,
    action,
    entry_type,
    target_order_no,
    details,
    actor_user_id,
    event_name,
    entity_type,
    entity_id,
    metadata
  )
  SELECT
    c.source_order_id,
    'updated',
    'candidate',
    o.order_no,
    'Candidate ' || p_status,
    actor_id,
    'candidate.' || p_status,
    'candidate',
    c.id,
    jsonb_build_object('link_id', inserted_link_id, 'suggested_column', c.suggested_column)
  FROM orders o
  WHERE o.id = c.source_order_id;

  RETURN jsonb_build_object('status', p_status, 'link_id', inserted_link_id);
END;
$$;

GRANT EXECUTE ON FUNCTION resolve_candidate(UUID, TEXT) TO authenticated;
```

### 5.3 `get_relation_graph`

为 Relation Map 一次性返回节点、边、候选。

```sql
CREATE OR REPLACE FUNCTION get_relation_graph(p_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  result JSONB;
BEGIN
  WITH links AS (
    SELECT *
    FROM order_links
    WHERE deleted_at IS NULL
      AND (source_order_id = p_order_id OR target_order_id = p_order_id)
  ),
  pending_candidates AS (
    SELECT *
    FROM candidates
    WHERE status = 'pending'
      AND (source_order_id = p_order_id OR target_order_id = p_order_id)
  ),
  node_ids AS (
    SELECT p_order_id AS id
    UNION SELECT source_order_id FROM links
    UNION SELECT target_order_id FROM links
    UNION SELECT source_order_id FROM pending_candidates
    UNION SELECT target_order_id FROM pending_candidates
  ),
  nodes AS (
    SELECT id, order_no, title, status, review_status, asset_status
    FROM orders
    WHERE id IN (SELECT id FROM node_ids)
      AND deleted_at IS NULL
  )
  SELECT jsonb_build_object(
    'nodes', COALESCE((SELECT jsonb_agg(to_jsonb(nodes)) FROM nodes), '[]'::jsonb),
    'links', COALESCE((SELECT jsonb_agg(to_jsonb(links)) FROM links), '[]'::jsonb),
    'candidates', COALESCE((SELECT jsonb_agg(to_jsonb(pending_candidates)) FROM pending_candidates), '[]'::jsonb)
  )
  INTO result;

  RETURN result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_relation_graph(UUID) TO authenticated;
```

### 5.4 `create_link_with_audit`

创建关系并在同一事务中写入审计日志。`same` / `relations` 的无向规范仍交给 `normalize_order_link_pair` trigger。

```sql
CREATE OR REPLACE FUNCTION create_link_with_audit(
  p_source_order_id UUID,
  p_target_order_no TEXT,
  p_link_type TEXT,
  p_group_name TEXT DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  source_order orders%ROWTYPE;
  target_order orders%ROWTYPE;
  existing_link order_links%ROWTYPE;
  link_id UUID;
  norm_source UUID;
  norm_target UUID;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_link_type NOT IN ('same', 'relations', 'references') THEN
    RAISE EXCEPTION 'Invalid link type';
  END IF;

  SELECT * INTO source_order
  FROM orders
  WHERE id = p_source_order_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Source order not found';
  END IF;

  SELECT * INTO target_order
  FROM orders
  WHERE order_no = p_target_order_no AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target order not found';
  END IF;

  IF source_order.id = target_order.id THEN
    RAISE EXCEPTION 'Self link is not allowed';
  END IF;

  IF p_link_type IN ('same', 'relations') AND source_order.id > target_order.id THEN
    norm_source := target_order.id;
    norm_target := source_order.id;
  ELSE
    norm_source := source_order.id;
    norm_target := target_order.id;
  END IF;

  SELECT * INTO existing_link
  FROM order_links
  WHERE source_order_id = norm_source
    AND target_order_id = norm_target
    AND link_type = p_link_type;

  IF FOUND AND existing_link.deleted_at IS NULL THEN
    RAISE EXCEPTION 'Duplicate link';
  ELSIF FOUND AND existing_link.deleted_at IS NOT NULL THEN
    UPDATE order_links
    SET deleted_at = NULL,
        group_name = COALESCE(p_group_name, group_name),
        note = COALESCE(p_note, note),
        created_by = actor_id,
        source = 'manual'
    WHERE id = existing_link.id
    RETURNING id INTO link_id;
  ELSE
    INSERT INTO order_links (
      source_order_id, target_order_id, link_type,
      group_name, note, created_by, source
    )
    VALUES (
      p_source_order_id, target_order.id, p_link_type,
      p_group_name, p_note, actor_id, 'manual'
    )
    RETURNING id INTO link_id;
  END IF;

  INSERT INTO audit_logs (
    order_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata
  )
  VALUES (
    p_source_order_id, 'added', 'link', target_order.order_no,
    'Created ' || p_link_type || ' link to ' || target_order.order_no,
    actor_id, 'link.created', 'order_link', link_id,
    jsonb_build_object('link_type', p_link_type, 'group_name', p_group_name)
  );

  RETURN jsonb_build_object('link_id', link_id, 'link_type', p_link_type);
END;
$$;

GRANT EXECUTE ON FUNCTION create_link_with_audit(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
```

### 5.5 `remove_link_with_audit`

关系删除采用 soft delete，不直接 `DELETE` 行。

```sql
CREATE OR REPLACE FUNCTION remove_link_with_audit(p_link_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  l order_links%ROWTYPE;
  tgt_order_no TEXT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT is_role_in('producer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  SELECT * INTO l
  FROM order_links
  WHERE id = p_link_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Link not found or already removed';
  END IF;

  UPDATE order_links SET deleted_at = NOW() WHERE id = p_link_id;
  SELECT order_no INTO tgt_order_no FROM orders WHERE id = l.target_order_id;

  INSERT INTO audit_logs (
    order_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata, before
  )
  VALUES (
    l.source_order_id, 'removed', 'link', tgt_order_no,
    'Removed ' || l.link_type || ' link',
    actor_id, 'link.deleted', 'order_link', l.id,
    jsonb_build_object('link_type', l.link_type),
    to_jsonb(l)
  );

  RETURN jsonb_build_object('link_id', l.id, 'deleted', true);
END;
$$;

GRANT EXECUTE ON FUNCTION remove_link_with_audit(UUID) TO authenticated;
```

### 5.6 `transition_order_review_status`

订单审核状态推进必须检查候选和素材状态。进入 `reviewed` 前，pending candidates 使用 `source OR target` 双向条件。

```sql
CREATE OR REPLACE FUNCTION transition_order_review_status(
  p_order_id UUID,
  p_next_status TEXT,
  p_override_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  actor_id UUID := auth.uid();
  o orders%ROWTYPE;
  prev_status TEXT;
  pending_count INT;
BEGIN
  IF actor_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT is_role_in('reviewer', 'manager', 'admin') THEN
    RAISE EXCEPTION 'Permission denied';
  END IF;

  IF p_next_status NOT IN ('new', 'in_review', 'reviewed', 'blocked') THEN
    RAISE EXCEPTION 'Invalid review status';
  END IF;

  SELECT * INTO o
  FROM orders
  WHERE id = p_order_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;

  prev_status := o.review_status;

  IF prev_status = p_next_status THEN
    RETURN jsonb_build_object('order_id', p_order_id, 'review_status', p_next_status, 'changed', false);
  END IF;

  IF p_next_status = 'reviewed' THEN
    SELECT COUNT(*) INTO pending_count
    FROM candidates
    WHERE status = 'pending'
      AND (source_order_id = p_order_id OR target_order_id = p_order_id);

    IF pending_count > 0
       AND NULLIF(TRIM(COALESCE(p_override_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Pending candidates must be resolved or an override reason is required';
    END IF;

    IF o.asset_status <> 'ready' THEN
      RAISE EXCEPTION 'Asset status must be ready before review completion';
    END IF;
  END IF;

  UPDATE orders
  SET review_status = p_next_status,
      reviewed_by = CASE WHEN p_next_status = 'reviewed' THEN actor_id ELSE reviewed_by END,
      reviewed_at = CASE WHEN p_next_status = 'reviewed' THEN NOW() ELSE reviewed_at END,
      updated_at = NOW()
  WHERE id = p_order_id;

  INSERT INTO audit_logs (
    order_id, action, entry_type, target_order_no, details,
    actor_user_id, event_name, entity_type, entity_id, metadata, before, after
  )
  VALUES (
    p_order_id, 'updated', 'order', o.order_no,
    'Review status: ' || prev_status || ' -> ' || p_next_status,
    actor_id, 'order.review_status_changed', 'order', p_order_id,
    jsonb_build_object('override_reason', p_override_reason),
    jsonb_build_object('review_status', prev_status),
    jsonb_build_object('review_status', p_next_status)
  );

  RETURN jsonb_build_object('order_id', p_order_id, 'review_status', p_next_status, 'changed', true);
END;
$$;

GRANT EXECUTE ON FUNCTION transition_order_review_status(UUID, TEXT, TEXT) TO authenticated;
```

---

## 6. Views

### 6.1 `v_orders_with_summary`

用于 Order List。

新增 `orders` 列时需同步更新此视图，避免 `SELECT o.*` 导致视图输出形状静默变化。

```sql
CREATE OR REPLACE VIEW v_orders_with_summary
WITH (security_invoker = true) AS
SELECT
  o.id,
  o.order_no,
  o.title,
  o.status,
  o.created_at,
  o.updated_at,
  o.asset_status,
  o.review_status,
  o.assignee_id,
  o.reviewer_id,
  o.priority,
  o.brand,
  o.season,
  o.category,
  o.channel,
  o.due_at,
  o.reviewed_by,
  o.reviewed_at,
  o.deleted_at,
  o.metadata,
  COALESCE(asset_stats.total_assets, 0) AS total_assets,
  COALESCE(asset_stats.pending_assets, 0) AS pending_assets,
  COALESCE(asset_stats.approved_assets, 0) AS approved_assets,
  COALESCE(asset_stats.needs_update_assets, 0) AS needs_update_assets,
  COALESCE(asset_stats.rejected_assets, 0) AS rejected_assets,
  COALESCE(asset_stats.has_hero, false) AS has_hero_image,
  COALESCE(link_stats.total_links, 0) AS total_links,
  COALESCE(candidate_stats.pending_candidates, 0) AS pending_candidates,
  COALESCE(activity_stats.latest_activity_at, o.updated_at) AS latest_activity_at
FROM orders o
LEFT JOIN LATERAL (
  SELECT
    COUNT(*) AS total_assets,
    COUNT(*) FILTER (WHERE review_status = 'pending') AS pending_assets,
    COUNT(*) FILTER (WHERE review_status = 'approved') AS approved_assets,
    COUNT(*) FILTER (WHERE review_status = 'needs_update') AS needs_update_assets,
    COUNT(*) FILTER (WHERE review_status = 'rejected') AS rejected_assets,
    BOOL_OR(is_hero) AS has_hero
  FROM image_assets ia
  WHERE ia.order_id = o.id AND ia.deleted_at IS NULL
) asset_stats ON true
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS total_links
  FROM order_links ol
  WHERE ol.deleted_at IS NULL
    AND (ol.source_order_id = o.id OR ol.target_order_id = o.id)
) link_stats ON true
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS pending_candidates
  FROM candidates c
  WHERE c.status = 'pending'
    AND (c.source_order_id = o.id OR c.target_order_id = o.id)
) candidate_stats ON true
LEFT JOIN LATERAL (
  SELECT MAX(created_at) AS latest_activity_at
  FROM audit_logs al
  WHERE al.order_id = o.id
) activity_stats ON true
WHERE o.deleted_at IS NULL;
```

### 6.2 `v_image_assets_with_latest_review`

```sql
CREATE OR REPLACE VIEW v_image_assets_with_latest_review AS
SELECT
  ia.*,
  (
    SELECT to_jsonb(ar)
    FROM asset_reviews ar
    WHERE ar.asset_id = ia.id
    ORDER BY ar.created_at DESC
    LIMIT 1
  ) AS latest_review
FROM image_assets ia
WHERE ia.deleted_at IS NULL;
```

### 6.3 `v_audit_logs_enriched`

```sql
CREATE OR REPLACE VIEW v_audit_logs_enriched AS
SELECT
  al.*,
  p.display_name AS actor_name,
  p.avatar_url AS actor_avatar_url,
  p.role AS actor_role,
  o.order_no,
  o.title AS order_title
FROM audit_logs al
LEFT JOIN profiles p ON p.id = al.actor_user_id
LEFT JOIN orders o ON o.id = al.order_id;
```

---

## 7. RLS 策略

当前迁移已经把核心写权限收紧到 authenticated。V2 的下一步是角色约束。

### 7.1 Helper

```sql
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION is_role_in(VARIADIC roles TEXT[])
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT current_user_role() = ANY(roles);
$$;
```

### 7.2 建议策略

```sql
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY profiles_select ON profiles FOR SELECT TO authenticated USING (is_active = TRUE);
CREATE POLICY profiles_update_self ON profiles FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role = (SELECT role FROM profiles WHERE id = auth.uid())
);

ALTER TABLE asset_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY asset_reviews_select ON asset_reviews FOR SELECT TO authenticated USING (true);
CREATE POLICY asset_reviews_insert ON asset_reviews FOR INSERT TO authenticated
WITH CHECK (reviewer_id = auth.uid() OR is_role_in('reviewer', 'manager', 'admin'));

ALTER TABLE rejection_reasons ENABLE ROW LEVEL SECURITY;
CREATE POLICY rejection_reasons_select ON rejection_reasons FOR SELECT TO authenticated
USING (is_active = TRUE);
```

`audit_logs` 不提供 UPDATE / DELETE policy。

---

## 8. Storage

继续使用当前 bucket：

```text
image-assets
```

路径保持当前 Route Handler 格式：

```text
orders/{orderId}/{assetId}/{filename}
```

要求：

- bucket private。
- 前端展示 signed URL。
- 上传仍走 `/api/assets/upload`。
- Route Handler 写入 `image_assets`、`audit_logs`、更新 `orders.asset_status`。
- 如果 DB 写失败，删除已上传 object。

---

## 9. 迁移顺序

建议新增迁移文件，不修改已上线迁移：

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

`20260511001300_v2_rpc_links_and_transition.sql` 包含 `create_link_with_audit`、`remove_link_with_audit`、`transition_order_review_status`，并补上 role-checked `submit_asset_review` / `resolve_candidate`、双向 candidate summary view 与 `profiles.email` 边界修正。

---

## 10. 种子数据

```sql
INSERT INTO rejection_reasons (code, label_ja, label_en, severity, display_order) VALUES
  ('LIGHTING', '照明・露出に問題', 'Lighting/exposure issue', 'major', 10),
  ('COMPOSITION', '構図に修正必要', 'Composition needs adjustment', 'major', 20),
  ('COLOR_BALANCE', '色調整が必要', 'Color balance issue', 'minor', 30),
  ('RESOLUTION', '解像度が低い', 'Resolution too low', 'blocker', 40),
  ('BACKGROUND', '背景に違和感', 'Background issue', 'minor', 50),
  ('PRODUCT_VISIBILITY', '商品が見えにくい', 'Product visibility issue', 'major', 60),
  ('BRAND_GUIDE', 'ブランドガイド違反', 'Brand guideline violation', 'blocker', 70),
  ('OTHER', 'その他', 'Other', 'minor', 999)
ON CONFLICT (code) DO NOTHING;
```

---

## 11. TypeScript 类型策略

当前项目手写了 `lib/types.ts`。短期继续保留，但要扩展字段：

```ts
export interface Order {
  id: string
  orderNo: string
  title: string
  status: string
  reviewStatus: "new" | "in_review" | "reviewed" | "blocked"
  assetStatus: "missing" | "partial" | "ready"
  assigneeId?: string | null
  reviewerId?: string | null
  priority?: number
  brand?: string | null
  season?: string | null
  category?: string | null
  channel?: string | null
  dueAt?: string | null
  createdDate: string
  updatedDate: string
}
```

中期可增加 Supabase generated types，但不要在一次 V2 改造中同时重写所有 actions。

---

## 12. 明确不做

V2 初始版不做。当前版本的完整边界以 `NEXT_EXPANSION_TODO.md` 为准；Portfolio Demo Guard 已经补入轻量 tenant 隔离，但不扩张为完整 workspace SaaS。

- 把 `image_assets` rename 成 `assets`。
- 把 `audit_logs` rename 成 `activity_log`。
- 把 `candidates` rename 成 `link_candidates`。
- 新建 `order-assets` bucket。
- 全量替换为 PostgREST 前端直连。
- 一次性引入完整 workspace / billing / onboarding。
