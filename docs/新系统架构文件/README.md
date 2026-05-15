# V2 架构文件索引

注文アセット管理 Workspace V2 是在当前 Next.js + Supabase 项目上增量演进的订单图片资产审核工作台。

## 文档职责

| 文件 | 负责内容 |
| --- | --- |
| `ARCHITECTURE.md` | 系统定位、页面架构、领域边界、权限与审计原则 |
| `DATA_MODEL.md` | 当前 DB 兼容模型、迁移顺序、核心 RPC / View / RLS |
| `API_SPEC.md` | Server Actions、Route Handler、RPC、页面 API 合同 |
| `UI_SPEC.md` | 页面信息架构、组件职责、交互口径 |
| `IMPLEMENTATION.md` | 分阶段实施计划、验收标准、测试策略 |
| `PORTFOLIO_DEMO_GUARD_TODO.md` | 作品集 demo 防滥用、quota、reset、上线护栏 |
| `NEXT_EXPANSION_TODO.md` | 当前明确不做清单、边界改判定、下一轮扩张 TODO |
| `系统项目管理.md` | 实装 log、memo、风险与下一步 |

## 推荐阅读顺序

1. `ARCHITECTURE.md`
2. `DATA_MODEL.md`
3. `API_SPEC.md`
4. `UI_SPEC.md`
5. `IMPLEMENTATION.md`
6. `PORTFOLIO_DEMO_GUARD_TODO.md`
7. `NEXT_EXPANSION_TODO.md`
8. `系统项目管理.md`

## 补丁状态

`V2_SPEC_PATCH.md` 已应用到架构文件，并通过 `20260511001300_v2_rpc_links_and_transition.sql` 补齐实现侧缺失的 role-checked RPC、candidate 双向计数、profile email 边界修正。
