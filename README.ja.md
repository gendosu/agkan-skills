# agkan-skills

agkan CLI ツールを使用した、Claude Code での タスク管理ワークフロー用の包括的なスキルコレクション。

## 概要

agkan-skills プラグインは、agkan という SQLite ベースのタスク管理ツールを使用して開発ワークフローを管理するための8つの強力なスキルを提供します。agkan は AI エージェントのコラボレーションに最適化されており、構造化されたカンバンワークフローを通じて効率的なタスク計画、実行、進捗追跡を実現します。

## 機能

- **タスク管理**: タスクの作成、一覧表示、更新、階層的な関係での整理
- **計画ワークフロー**: バックログタスクの確認と評価、分解と準備状態の確認
- **タスク実行**: 優先度の高いタスクを選択し、実装してプルリクエストを作成
- **ブロッキング関係**: タスク依存関係とブロッキング関係の定義
- **メタデータサポート**: タスクに優先度レベルとカスタムメタデータを付与
- **JSON出力**: プログラム処理用の機械可読出力

## スキル

### 1. agkan

agkan CLI ツールを使用したタスク管理のコアスキル。

**用途:**
- タスクの作成、一覧表示、更新
- タスク階層管理（親タスク・子タスク関係）
- タスクステータスの設定（backlog → ready → in_progress → review → done → closed）
- タグとブロッキング関係の管理
- カンバンボードによるプロジェクト進捗の追跡

**主要コマンド:**
```bash
# タスク操作
agkan task add "タイトル" "本文"
agkan task list --status ready
agkan task update <id> status in_progress
agkan task get <id> --json

# タグとメタデータ
agkan task tag add "feature"
agkan task meta set <id> priority high
```

### 2. agkan-planning

開発開始前に、バックログタスクを確認し、分解度、実装準備状態、優先順位の順序を評価します。

**用途:**
- バックログタスクの内容確認と完全性の確認
- タスクのさらなる細分化が必要かどうかの判断
- 準備完了したタスクを「ready」ステータスに移行
- 保留すべきタスクに「いつかやる」タグを付与
- タスク要件を理解するためのコード調査

**典型的なフロー:**
1. すべてのバックログタスクを取得
2. 各タスクについて:
   - 内容が明確か確認する（必要に応じてコードを調査）
   - 未解決の要件はその場でユーザーに質問し、回答後に同じタスクの計画を再開する。サブエージェントからの質問は親が引き継ぐ
   - 分解が必要かどうか評価する（1タスク = 1PR = 1機能）
   - ブロッカーの解消後に実装できることが明確なら、「ready」ステータスに移行
   - 保留可能な場合、「いつかやる」タグを付与。未回答だけを理由に保留しない

### 3. agkan-run

「ready」キューから実行候補のうち最も優先度の高いタスクを選択し、実装してプルリクエストを作成し、「review」に移行します。

**用途:**
- ready キューから最も優先度の高い次のタスクを選択
- 単一の焦点を絞ったタスクで開発セッションを開始
- 構造化された実行ワークフローに従う

**優先度の基準:**
1. 重要度レベル（高 → 中 → 低）
2. タグ優先度（bug → security → improvement → test → performance → refactor → docs）
3. 子タスクとブロッカーが優先化される

**典型的なフロー:**
1. すべての ready タスクを取得
2. 重要度とタグ階層を使用して優先度を評価
3. 未完了のブロッカーがないか、すべて「review」のタスクから、最も優先度の高いものを選択
4. サブエージェントに実装を委譲し、agkan-subtask の手順に従わせる
5. タスクの状態を確認し、次の実行候補に進む

### 4. agkan-subtask

選択されたタスクを単独で実装し、in_progress ステータスの更新、ブランチ作成、実装、プルリクエスト作成、完了処理を行います。

**用途:**
- 特定の選択されたタスクを実装
- 完全な開発ライフサイクル管理（ブランチ作成から PR まで）
- コード変更、コミット、プルリクエスト作成の処理
- 開発ワークフロー全体を通じてタスクステータスを更新

**重要:**
- このスキルはユーザーが直接呼び出すことはできません
- agkan-run スキルにより内部的に使用されます
- タスクが事前に選択されていることが前提です

**典型的なフロー:**
1. タスクステータスを「in_progress」に更新
2. 記録済みのブランチで再開するか、タスク ID で探すか、新規に作成。ブランチが未記録の場合は、引き継ぎ・作成の前にスタックの条件を確認
3. タスクを実装し、コミット前に検証
4. 既存の open PR を再利用するか新規作成し、検証結果を記載
5. 完了したチェック項目を更新し、PR の差分全体をレビュー
6. タスクステータスを「review」に更新

### 5. agkan-run-direct

「ready」キューから最も優先度の高いタスクを選択し、PR を作成せずにタスク用ブランチに直接実装して完了とします。

**用途:**
- ready キューから最も優先度の高い次のタスクを選択
- PRワークフローなしで直接実装する開発セッションを開始
- PR の管理なしで構造化された実行ワークフローに従う

**優先度の基準:**
1. 重要度レベル（高 → 中 → 低）
2. タグ優先度（bug → security → improvement → test → performance → refactor → docs）
3. 子タスクとブロッカーが優先化される

**典型的なフロー:**
1. 最新の変更をpull
2. すべての ready タスクを取得
3. 重要度とタグ階層を使用して優先度を評価
4. 最も優先度の高いタスクを選択して in_progress に更新
5. サブエージェント（agkan-subtask-direct）に実装を委譲
6. タスクを done に更新

### 6. agkan-subtask-direct

選択されたタスクをタスク用ブランチに直接実装し、PR を作成せずに完了とします。

**用途:**
- PRワークフローなしで特定の選択されたタスクを実装
- 変更をタスク用ブランチに直接コミット
- 実装後にタスクステータスを done に更新

**重要:**
- このスキルはユーザーが直接呼び出すことはできません
- agkan-run-direct スキルにより内部的に使用されます
- タスクが事前に選択されていることが前提です

**典型的なフロー:**
1. 記録済みのブランチで再開するか、タスク ID で探すか、新規に作成
2. タスクを実装し、コミット前に検証
3. 変更をコミット・push し、検証結果をタスク本文に記録してタスクの差分全体をレビュー
4. タスクステータスを「done」に更新

### 7. agkan-review

「review」ステータスのタスクを GitHub PR ステータスと照合し、自動的に done または closed に変更します。

**用途:**
- レビュー待ちタスクの PR マージ・クローズ状況を確認
- PR 結果に基づいてタスクステータスを自動更新
- 複数のレビュータスクのバッチ処理

**典型的なフロー:**
1. すべての review タスクを取得
2. 各タスクのボディから PR URL を抽出
3. GitHub CLI で PR ステータスを確認
4. PR がマージ済みなら「done」、クローズ（マージなし）なら「closed」に移行

### 8. agkan-planning-subtask

単一のバックログタスクを確認し、分解度、実装準備状態、優先順位の順序を評価します。

**用途:**
- 単一のバックログタスクの内容確認と完全性の確認
- タスクのさらなる細分化が必要かどうかの判断
- 準備完了したタスクを「ready」ステータスに移行
- 保留すべきタスクのタグ付け

**重要:**
- このスキルはユーザーが直接呼び出すことはできません
- agkan-planning スキルにより内部的に使用されます
- タスクが事前に選択されていることが前提です

**典型的なフロー:**
1. タスク内容を確認し、調査結果を補足。ユーザー判断が必要な要件は親に質問を渡し、回答後に計画を再開
2. タスクの分解が必要かどうか判断（1タスク = 1PR = 1機能）
3. ブロッカーの解消後に実装できることが明確なら、「ready」ステータスに移行
4. 保留可能な場合、「will-do-later」タグを付与。回答待ちだけでは付与せず、「ready」移行時には解除

### 9. release

バージョンアップ、CHANGELOG 更新、タグ打ち、プッシュ、オプションで npm publish までのリリースプロセス全体を自動化します。

**用途:**
- プロジェクトのバージョンリリースを実施
- バージョンバンプ、git タグ、プッシュを一連のワークフローで自動化
- リリースノートの生成と CHANGELOG の更新
- デプロイの終端として npm publish を実行

**バージョン種別:**
- **patch**: バグ修正と後方互換の改善
- **minor**: 後方互換の新機能追加
- **major**: 破壊的変更

**典型的なフロー:**
1. バージョンバンプ種別を決定（patch/minor/major）
2. テストとビルドを実行してプロジェクトの健全性を確認
3. CHANGELOG.md を更新（Unreleased セクションをバージョンセクションに移動）
4. `npm version <type> --no-git-tag-version` で `package.json` のバージョンを更新
5. `package.json` と `CHANGELOG.md` をコミット
6. 注釈付き git タグを作成（`v1.2.0`）
7. コミットとタグを origin にプッシュ
8. オプションで `npm publish` を実行

## インストール

### マーケットプレイスを追加

まず、gendosu マーケットプレイスを Claude Code に追加します:

```bash
/plugin marketplace add gendosu/gendosu-claude-plugins
```

### プラグインをインストール

agkan-skills プラグインをインストールします:

```bash
/plugin install agkan-skills@gendosu-claude-plugins
```

マーケットプレイスが既に追加されている場合:

```bash
/plugin install agkan-skills
```

### agy（Antigravity CLI）向けインストール

このリポジトリは agy（Antigravity CLI）プラグインとしても利用できます。クローンしたディレクトリをそのままインストールします:

```bash
git clone https://github.com/gendosu/agkan-skills.git
agy plugin install ./agkan-skills
```

これで全スキルと `agkan-env-guard` フックが一度に登録されます。以前 `~/.agents/skills/agkan*` に手動コピーしたスキルがある場合は、プラグインと二重登録になるため削除してください。

### 環境変数ガード（`agkan-env-guard`）

プラグインには `PreToolUse` フック（`hooks/env-guard.mjs`）が同梱されており、環境変数一式をモデルに送ってしまうシェルコマンド（`env`、`printenv`、`env | grep`、`export -p`、`declare -x`、引数なしの `set`、`/proc/*/environ` の読み出し、`process.env` を丸ごと出力する `node -e`、`os.environ` を丸ごと出力する `python -c` など。`$(...)`・バッククォート・`eval`・`sh -c` の内側も検査します）を deny します。`printenv NAME`、`echo $NAME`、`env FOO=1 cmd`、`#!/usr/bin/env node` のような個別参照・通常利用は各 CLI の許可フローに従います。deny 時にはエージェントへ「必要な変数は `printenv NAME` で個別に参照すること」という理由を返します。`PATH` 上に `node` が必要です。

- **agy（Antigravity CLI）** はインストール済みプラグインのルートにある `hooks.json` を読み込みます。通常のコマンドには `{"decision":"ask"}` を返し、agy の許可フローに委ねます。
- **Claude Code** は有効なプラグインの `hooks/hooks.json` を読み込みます。
- **Codex CLI** は有効なプラグインの `hooks/hooks.json` を読み込みます。ローカルまたは設定済みのマーケットプレイス経由でインストールし、`/hooks` で同梱フックを確認して信頼します。[Codex のマーケットプレイス設定](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli)
- **Grok Build（Terminal UI）** は有効なプラグインの `hooks/hooks.json` を読み込みます。`grok plugin install ./agkan-skills` でインストールし、プラグインを確認して信頼したうえで、`/hooks` でフックを確認します。

ガードのテストは次で実行できます:

```bash
node --test hooks/env-guard.test.mjs
```

## 使用方法

### 基本的なタスク管理

ready 状態のすべてのタスクを一覧表示:
```bash
/agkan list --status ready
```

新しいタスクを作成:
```bash
/agkan add "ユーザー認証を実装" "ログインページと認証フローを追加"
```

タスクステータスを更新:
```bash
/agkan update 1 status in_progress
```

### 計画セッション

バックログタスクを確認して実装に向けて準備:
```
agkan-planning スキルを使用して、バックログタスクを確認し、実装に向けて準備してください。
```

### 実行セッション

最優先度のタスクで開発セッションを開始:
```
実行セッションを開始 - 最優先度の ready タスクを選択し、実装してプルリクエストを作成してください。
```

### タスク詳細

タスクの詳細情報を取得:
```bash
/agkan get 1 --json
```

タスク階層を表示:
```bash
/agkan list --tree
```

## ステータスワークフロー

タスクは以下のステートを通過します:

| ステータス | 説明 | 次の状態 |
|----------|------|--------|
| `icebox` | 計画前の保留アイデア | `backlog` |
| `backlog` | 新規の未確認タスク | `ready` または `closed` |
| `ready` | 明確で実装準備完了 | `in_progress` |
| `in_progress` | 実装中 | `review` |
| `review` | PR作成済み、レビュー・マージ待ち | `done` |
| `done` | 完了・マージ済み | `closed`（オプション） |
| `closed` | アーカイブ・完了済み | - |

## タグ優先度

タグはタスクの分類と優先度付けに役立ちます。複数のタスクが同じ重要度レベルを持つ場合、これらのタグ優先度を使用してください:

| 優先度 | タグ | 用途 |
|--------|------|------|
| 1 | `bug` | 緊急のバグ修正 |
| 2 | `security` | セキュリティの問題 |
| 3 | `improvement` | 機能改善 |
| 4 | `test` | テストとテストカバレッジ |
| 5 | `performance` | パフォーマンス最適化 |
| 6 | `refactor` | コードリファクタリング |
| 7 | `docs` | ドキュメント |

## 設定

プロジェクトルートの `.agkan.yml` を使用して agkan データベースパスを設定:

```yaml
path: ./.agkan/data.db
```

または環境変数を設定:

```bash
export AGENT_KANBAN_DB_PATH=/custom/path/data.db
```

## プロジェクト構成

```
agkan-skills/
├── .claude-plugin/
│   └── plugin.json           # Claude Code プラグイン設定
├── plugin.json               # agy プラグインマニフェスト
├── hooks.json                # agy ライフサイクルフック（agkan-env-guard）
├── hooks/
│   ├── env-guard.mjs         # 環境変数一覧表示を deny する PreToolUse フック
│   ├── env-guard.test.mjs    # フックのテスト（node --test）
│   └── hooks.json           # Claude Code、Codex CLI、Grok Build Terminal UI のフック
├── skills/
│   ├── agkan/
│   │   └── SKILL.md          # コアタスク管理スキル
│   ├── agkan-add/
│   │   └── SKILL.md          # タスク作成スキル
│   ├── agkan-icebox/
│   │   └── SKILL.md          # iceboxレビューワークフロースキル
│   ├── agkan-icebox-subtask/
│   │   └── SKILL.md          # 単一iceboxタスクレビュースキル
│   ├── agkan-planning/
│   │   └── SKILL.md          # 計画ワークフロースキル
│   ├── agkan-planning-subtask/
│   │   └── SKILL.md          # 単一タスク計画スキル
│   ├── agkan-run/
│   │   └── SKILL.md          # タスク実行スキル（PR あり）
│   ├── agkan-run-direct/
│   │   └── SKILL.md          # タスク実行スキル（直接実装・PR なし）
│   ├── agkan-subtask/
│   │   └── SKILL.md          # サブタスク実装スキル（PR あり）
│   ├── agkan-subtask-direct/
│   │   └── SKILL.md          # サブタスク実装スキル（直接実装・PR なし）
│   ├── agkan-review/
│   │   └── SKILL.md          # PRレビューステータス確認スキル
│   └── release/
│       └── SKILL.md          # リリース管理スキル
├── README.md                 # このファイル（英語版）
├── README.ja.md              # 日本語ドキュメント
├── CHANGELOG.md              # バージョン履歴
└── LICENSE                   # MIT ライセンス
```

## ドキュメント

- [英語ドキュメント](./README.md) - English Documentation
- [更新履歴](./CHANGELOG.md) - バージョン履歴と変更内容

## ライセンス

MIT ライセンス - 詳細は [LICENSE](./LICENSE) を参照

## 作成者

**Gendosu**

## リポジトリ

https://github.com/gendosu/gendosu-claude-plugins

## バージョン

0.5.0
