# 変更履歴

agkan-skills プラグインの主な変更をこのファイルに記録します。

この形式は [Keep a Changelog](https://keepachangelog.com/ja/1.0.0/) に基づき、
本プロジェクトは [Semantic Versioning](https://semver.org/lang/ja/spec/v2.0.0.html) に準拠しています。

0.21.0 以前の変更履歴は [英語版 CHANGELOG](./CHANGELOG.md#0210---2026-10-16) を参照してください。

## [Unreleased]

## [0.23.0] - 2026-12-23

### 追加

- **agkan-subtask / agkan-subtask-direct**: 中断したタスクを再開するとき、既存のブランチをタスク ID で探して再利用するようにした。`agkan-subtask` では、オープン中の PR も head ブランチで探す。検索に失敗した場合や候補が複数ある場合は、タスクを `in_progress` のまま残す (#113)

### 変更

- **agkan-subtask / agkan-subtask-direct**: 完了前に検証の証拠を残すことを必須にした。記録先は、`agkan-subtask` が PR の本文、`agkan-subtask-direct` がタスクの本文。必要な確認を実行できない場合は `in_progress` のまま残す (#113)
- **agkan-subtask / agkan-subtask-direct**: 以前のセッションの分も含め、タスクの全コミットをレビューするようにした。major の指摘は修正するか理由を記録し、修正後の再レビューは最大2回とする (#113)

### 修正

- **agkan-run-direct**: コミットがあるだけでタスクを `done` にしないよう修正。`agkan-subtask-direct` の完了条件をすべて満たす必要がある (#113)
- **agkan-subtask**: 独自のコミットがないタスクブランチを、ベースブランチが進んだ後でも再開できるよう修正 (#113)

## [0.22.0] - 2026-12-23

### 追加

- **env-guard**: 環境変数の一覧を表示するシェルコマンドを拒否する hook を、Antigravity CLI に加えて Claude Code・Codex CLI・Grok Build Terminal UI でも使えるようにした。Codex CLI と Grok Build では、導入後に hook またはプラグインを信頼する操作が必要 (#111)

### 変更

- **agkan-run**: 未完了の blocker がすべて `review` の Ready タスクも選択し、blocker の PR に積み上げられるようにした (#110)

### 修正

- **agkan-run**: 実装手順を `agkan-subtask` に委譲し、チェックリストの更新、積み上げ先の判定、セルフレビューを済ませてから `review` へ移すよう修正 (#110)
- **agkan-run / agkan-subtask**: `closed` の blocker を解消済みとして扱い、後続のタスクを選択できるよう修正 (#110)

## [0.21.3] - 2026-12-21

### 変更

- GitHub の PR・Issue のタイトル、本文、コメントに agkan タスク ID を記載しないよう明記。

## [0.21.2] - 2026-12-04

### 変更

- **agkan**: 文章中のタスク参照を `agkan#<id>` に統一し、GitHub の PR・Issue 番号との混同を防ぐ

## [0.21.1] - 2026-10-27

### 修正

- **agkan-planning / agkan-planning-subtask**: 計画時に未解決の要件をユーザーへ質問し、回答後に同じタスクの計画を再開するよう修正。未回答の質問だけを理由に先送りと判定しないように変更。サブエージェントから親エージェントへの質問の引き継ぎと、Codex の質問ツールが使用できない場合に会話で直接質問する手順を明確化。Ready へ移行する際に `will-do-later` タグを解除
