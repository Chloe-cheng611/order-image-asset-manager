# Professional Demo Seed

作品集展示用の专业测试数据生成脚本。默认会下载精选商品摄影图，转成 PNG 后上传到 Supabase Storage，并在 `image_assets.metadata` 中记录来源与许可信息。若网络不可用，脚本会自动回退到本地合成 SVG，避免 seed 整体失败。

## 生成内容

| 类型 | 数量 | 说明 |
| --- | ---: | --- |
| Demo team users | 5 | manager / designer / reviewer / producer / admin |
| Orders | 18 | `PRO-2026-*` 命名空间，覆盖 active / pending / completed、new / in_review / blocked / reviewed |
| Image assets | 104 | 默认真实感 PNG 商品图；hero / detail / lifestyle / reference，含 approved / pending / needs_update / rejected |
| Asset reviews | 45 | 审查历史、差戻し理由、审批コメント |
| Relation links | 12 | same / relations / references |
| Candidates | 10 | pending / accepted / rejected / dismissed |
| Comments | 47 | order / asset / review / link comments，含 mentions |
| Review drafts | 10 | Review Queue autosave 场景 |
| Audit logs | 162 | order / asset / review / link / candidate / comment |
| Saved views | 4 | Order List / Asset Studio / Activity Log |

## 前提环境变量

脚本会读取 `.env.local` 与 `.env.cli`。

```bash
NEXT_PUBLIC_SUPABASE_URL=...
SUPABASE_SERVICE_ROLE_KEY=...
DEMO_USER_EMAIL=...
DEMO_USER_PASSWORD=...
```

`DEMO_TENANT_ID` 可选；未设置时使用默认的 Portfolio Demo tenant：

```bash
00000000-0000-4000-8000-000000000001
```

`DEMO_REALISTIC_ASSETS` 可选；默认启用真实感 PNG。若要强制使用纯本地 SVG：

```bash
DEMO_REALISTIC_ASSETS=0 npm run demo:seed:professional
```

## 操作步骤

1. 确保远端 DB migration 已经 push 完。

```bash
npx supabase db push --yes
```

2. 确保 demo login 用户存在。已有也可以重复执行。

```bash
npm run demo:setup
```

3. 写入专业测试数据。

```bash
npm run demo:seed:professional
```

4. 做 Supabase smoke test。

```bash
npm run smoke:supabase
```

5. 本地查看。

```bash
npm run dev
```

打开 `/auth`，点击 `Try Demo`，进入订单列表后查看 `PRO-2026-*` 订单。

## 可重复执行策略

脚本每次执行前会清理同一批 `PRO-2026-*` seeded orders 及其相关资产、关系、候选、评论、草稿、审计日志和保存视图，然后重新生成。因此它适合：

- 展示前刷新 demo workspace
- 修改 UI 后重新铺数据检查视觉密度
- relation map / review queue / activity log 回归测试

脚本不会清理非 `PRO-2026-*` 的手工订单。

## 数据来源策略

默认图片来自精选 Unsplash 商品/场景摄影图，脚本下载后用 macOS `sips` 转为 PNG，再写入 `image-assets` bucket。每个 asset 会记录：

- `metadata.visual_source`
- `metadata.source_url`
- `metadata.source_title`
- `metadata.license`
- `metadata.license_url`

当前外部图源使用 Unsplash License。业务文案、虚构品牌名和订单关系仍为合成数据，目标是模拟真实运营密度，而不是复刻真实客户数据。

如果外部图片下载失败，单个 asset 会回退到本地 synthetic SVG，并把 `metadata.visual_source` 标记为 `synthetic-svg-fallback`。
