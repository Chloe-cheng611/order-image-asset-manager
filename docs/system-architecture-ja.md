# 注文アセット管理システム 技術ドキュメント

## 1. システム概要

このシステムは、**注文同士の関連付け**と**画像アセット管理**を 1 つのワークスペースで行うための、Next.js + Supabase ベースの業務アプリです。  
主な利用シーンは、EC / ブランド運用 / クリエイティブ運用における以下の作業です。

- 同一注文 (`Same`) の整理
- 関連注文 (`Relations`) の接続
- 参考注文 (`References`) の管理
- 画像アセットの確認
- 推薦候補 (`Candidates`) の承認
- 監査ログ (`Audit log`) の記録

## 2. 採用技術

| 項目 | 内容 |
| --- | --- |
| フロントエンド | Next.js App Router / React / TypeScript / Tailwind CSS |
| 認証 | Supabase Auth (Magic Link / OTP) |
| DB | Supabase Postgres |
| ストレージ | Supabase Storage (`image-assets`) |
| サーバー処理 | Server Actions (`lib/actions.ts`) |
| セッション維持 | `proxy.ts` + `lib/supabase/proxy.ts` |
| 多言語対応 | Cookie ベース i18n (`dashboard-locale`) |

## 3. 全体システム構成図

```text
┌────────────────────────────┐
│         ユーザー            │
│  Browser / Desktop / Mobile│
└─────────────┬──────────────┘
              │
              ▼
┌─────────────────────────────────────────────┐
│               Next.js アプリ                 │
│---------------------------------------------│
│ app/page.tsx                                 │
│ app/auth/page.tsx                            │
│ app/auth/callback/page.tsx                   │
│ app/auth/confirm/route.ts                    │
│ components/image-asset-management.tsx        │
│ components/auth/*                            │
│ proxy.ts                                     │
└─────────────┬───────────────────────┬────────┘
              │                       │
              │                       │
              ▼                       ▼
┌──────────────────────┐   ┌──────────────────────┐
│ Server Actions       │   │ Locale / Session     │
│ lib/actions.ts       │   │ lib/auth.ts          │
│ - 取得               │   │ lib/i18n/*           │
│ - 追加/削除/承認      │   │ lib/supabase/proxy.ts│
│ - アセットメタ更新     │   │                      │
│ - Hero/レビュー更新    │   │                      │
└─────────────┬────────┘   └───────────┬──────────┘
              │                        │
              └────────────┬───────────┘
                           ▼
               ┌───────────────────────────┐
               │         Supabase          │
               │---------------------------│
               │ Auth                       │
               │ Postgres                   │
               │ Storage                    │
               └─────────────┬─────────────┘
                             │
                             ▼
               ┌───────────────────────────┐
               │ orders / order_links      │
               │ image_assets / candidates │
               │ audit_logs                │
               │ image-assets bucket       │
               └───────────────────────────┘
```

## 4. 責務分離図

```text
[プレゼンテーション層]
  - app/page.tsx
  - app/auth/page.tsx
  - components/image-asset-management.tsx
  - components/link-column.tsx
  - components/image-assets-panel.tsx
  - components/candidates-panel.tsx
  - components/audit-log-panel.tsx
  - components/auth/*
  役割:
    * 画面表示
    * 入力受付
    * 楽観更新
    * キーボードショートカット
    * ローカル UI 状態管理

[アプリケーション層]
  - lib/actions.ts
  役割:
    * 注文データ取得
    * リンク追加 / 削除
    * 候補承認
    * 画像アセットメタデータ更新
    * メイン画像設定 / アセットレビュー
    * 監査ログ追加
    * Supabase との通信統合

[認証 / セッション層]
  - lib/auth.ts
  - proxy.ts
  - lib/supabase/proxy.ts
  - app/auth/confirm/route.ts
  役割:
    * ログイン状態の確認
    * セッション更新
    * 認証済み / 未認証の画面遷移制御
    * Magic Link / OTP 検証

[国際化層]
  - lib/i18n/messages.ts
  - lib/i18n/server.ts
  - components/providers/locale-provider.tsx
  - components/language-switcher.tsx
  役割:
    * EN / 日本語メッセージの切り替え
    * Cookie による言語保持
    * 日付 / 相対時刻のローカライズ

[インフラ層]
  - lib/supabase/client.ts
  - lib/supabase/server.ts
  - supabase/migrations/*
  - supabase/config.toml
  役割:
    * Supabase クライアント生成
    * DB / Storage 接続
    * マイグレーション管理
    * RLS 適用
```

## 5. 主要機能と責務の対応

| 機能 | 主担当 | 補助 |
| --- | --- | --- |
| ログイン画面表示 | `app/auth/page.tsx` | `components/auth/auth-panel.tsx` |
| Magic Link / OTP 送信 | `components/auth/auth-panel.tsx` | `lib/supabase/client.ts` |
| 認証完了後の遷移 | `app/auth/confirm/route.ts` | `app/auth/callback/page.tsx` |
| セッション維持 | `proxy.ts` | `lib/supabase/proxy.ts` |
| ダッシュボード表示 | `app/page.tsx` | `components/image-asset-management.tsx` |
| 注文データの集約取得 | `lib/actions.ts:getOrderData` | `orders / order_links / candidates / image_assets / audit_logs` |
| リンク追加 | `components/image-asset-management.tsx` | `lib/actions.ts:addLink` |
| リンク削除 | `components/image-asset-management.tsx` | `lib/actions.ts:removeLink` |
| 候補承認 | `components/image-asset-management.tsx` | `lib/actions.ts:acceptCandidate` |
| 監査ログ追加 | `lib/actions.ts:addAuditLogEntry` | `components/audit-log-panel.tsx` |
| 画像アセット表示 | `components/image-assets-panel.tsx` | `image_assets` / Storage |
| 画像メタデータ編集 | `components/assets/asset-meta-form.tsx` | `lib/actions.ts:updateImageAssetMeta` |
| メイン画像 / レビュー更新 | `components/assets/asset-workflow-controls.tsx` | `set_hero_image` / `review_image_asset` RPC |
| 日英切替 | `components/language-switcher.tsx` | `LocaleProvider` |

## 6. 画面遷移フローチャート

### 6.1 初回アクセス

```text
[ユーザーが / にアクセス]
        │
        ▼
[app/page.tsx]
        │
        ▼
[getCurrentUser()]
        │
   ┌────┴────┐
   │         │
   ▼         ▼
[未認証]   [認証済み]
   │         │
   ▼         ▼
[/authへ]  [getOrderData()]
redirect    │
            ▼
      [ダッシュボード描画]
```

### 6.2 ログイン画面

```text
[ユーザーが /auth にアクセス]
        │
        ▼
[getCurrentUser()]
        │
   ┌────┴────┐
   │         │
   ▼         ▼
[未認証]   [認証済み]
   │         │
   ▼         ▼
[ログイン画面] [ / へ redirect ]
```

## 7. 認証の状態遷移図

```text
[未認証]
   │
   │ メールアドレス入力
   ▼
[送信中]
   │
   ├─ 失敗 ───────────────► [未認証]
   │                         (エラーメッセージ表示)
   │
   └─ 成功
       ▼
[認証リンク待ち / OTP待ち]
   │
   ├─ リンク期限切れ / 不正トークン ─► [未認証]
   │                                    (再送案内)
   │
   └─ verifyOtp 成功
       ▼
[セッション確立]
   │
   ▼
[ダッシュボード表示]
   │
   └─ サインアウト
       ▼
[未認証]
```

## 8. 注文リンク追加の状態遷移図

このシステムでは、`Relations` / `References` への追加時に**楽観更新**を行います。

```text
[待機]
   │
   │ ユーザーが注文を追加
   ▼
[ローカル即時反映]
   - 一時リンクを一覧へ追加
   - 一時監査ログを追加
   │
   ▼
[Server Action 実行中]
   │
   ├─ 成功 ───────────────► [確定]
   │                        - temp ID を DB の ID に置換
   │                        - 監査ログを正式保存
   │
   └─ 失敗 ───────────────► [ロールバック]
                            - 一時リンク削除
                            - 一時監査ログ削除
                            - Toast 表示
```

## 9. 機能フローチャート

### 9.1 注文リンク追加

```text
[列で注文を選択]
        │
        ▼
[重複チェック]
        │
   ┌────┴────┐
   │         │
   ▼         ▼
[重複あり]  [重複なし]
   │         │
   ▼         ▼
[Toast表示] [UIへ即時追加]
             │
             ▼
        [addLink()]
             │
        ┌────┴────┐
        │         │
        ▼         ▼
     [失敗]     [成功]
        │         │
        ▼         ▼
   [UIロールバック] [addAuditLogEntry()]
   [Toast表示]         │
                       ▼
                  [完了 Toast]
```

### 9.2 候補承認

```text
[Review Queue で候補を承認]
          │
          ▼
[acceptCandidate()]
          │
     ┌────┴────┐
     │         │
     ▼         ▼
   [失敗]     [成功]
     │         │
     ▼         ▼
[Toast表示] [対応列へリンク追加]
            [候補一覧から削除]
            [監査ログ追加]
            [完了 Toast]
```

### 9.3 リンク削除

```text
[削除ボタン押下]
       │
       ▼
[確認ダイアログ表示]
       │
  ┌────┴────┐
  │         │
  ▼         ▼
[キャンセル] [削除確定]
  │           │
  ▼           ▼
[終了]     [removeLink()]
              │
         ┌────┴────┐
         │         │
         ▼         ▼
       [失敗]     [成功]
         │         │
         ▼         ▼
    [Toast表示] [一覧から削除]
                [監査ログ追加]
                [完了 Toast]
```

## 10. データ構成

### 10.1 テーブル一覧

| テーブル | 用途 |
| --- | --- |
| `orders` | 注文の基本情報 |
| `order_links` | 注文間リンク (`same` / `relations` / `references`) |
| `image_assets` | 画像アセットのメタデータ |
| `candidates` | 推薦候補 |
| `audit_logs` | 操作履歴 |

### 10.2 ストレージ

| 項目 | 内容 |
| --- | --- |
| Bucket | `image-assets` |
| 用途 | 画像ファイルの保存 |
| 表示方法 | `image_assets` の情報と Storage 公開 URL を組み合わせて表示 |

## 11. UI コンポーネント構成

```text
ImageAssetManagement
├─ LanguageSwitcher
├─ KeyboardShortcutsHint
├─ ExportDropdown
├─ SignOutButton
├─ LinkColumn (Same)
├─ LinkColumn (Relations)
├─ LinkColumn (References)
├─ ImageAssetsPanel
├─ CandidatesPanel
├─ AuditLogPanel
├─ RemoveLinkDialog
└─ PanelErrorBoundary
```

## 12. 非機能要件の実装ポイント

### 12.1 可用性 / 回復性

- 右側パネルは `PanelErrorBoundary` で局所的に保護
- 一部パネルは Skeleton UI を利用し、初期フェッチ時の視認性を向上
- 監査ログや候補一覧の障害が起きても、ページ全体は白画面にならない

### 12.2 UX / 操作性

- 楽観更新により操作の待ち時間を体感上短縮
- `/` キーで検索バーへフォーカス
- `Esc` キーで選択解除 / ダイアログ終了
- `focus-visible` ベースのアクセシビリティ対応

### 12.3 セキュリティ

- Supabase Auth でセッション管理
- `proxy.ts` によりリクエスト単位でセッションを更新
- RLS マイグレーションでテーブル保護を段階適用

### 12.4 国際化

- `dashboard-locale` Cookie で言語保持
- 日本語 / 英語の文言辞書を `lib/i18n/messages.ts` で管理
- 日付 / 相対時刻は locale に応じて表示形式を切り替え

## 13. 運用時の確認ポイント

### ローカル開発

```bash
npm run dev
```

### 型チェック

```bash
npx tsc --noEmit
```

### 本番ビルド確認

```bash
npm run build
```

### Supabase 疎通確認

```bash
npm run smoke:supabase
```

## 14. 今後の拡張候補

- ユーザーロール別権限管理
- 監査ログのフィルタ / 検索
- 画像アセットのタグ検索
- ダッシュボード KPI の追加
- 多言語辞書の外部化

---

## 付録: 重要ファイル一覧

| ファイル | 役割 |
| --- | --- |
| `app/page.tsx` | 認証済みトップページ |
| `app/auth/page.tsx` | ログインページ |
| `app/auth/callback/page.tsx` | 認証後クライアント遷移補助 |
| `app/auth/confirm/route.ts` | `token_hash` 検証 |
| `components/image-asset-management.tsx` | メイン業務画面 |
| `lib/actions.ts` | Server Actions の集約 |
| `lib/auth.ts` | 現在ユーザー取得 |
| `proxy.ts` | セッション更新の入口 |
| `lib/supabase/client.ts` | クライアント側 Supabase |
| `lib/supabase/server.ts` | サーバー側 Supabase |
| `lib/i18n/messages.ts` | 日英文言辞書 |
| `components/providers/locale-provider.tsx` | locale 配布 |
| `supabase/migrations/*` | DB / RLS マイグレーション |
