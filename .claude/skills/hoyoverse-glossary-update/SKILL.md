---
name: hoyoverse-glossary-update
description: HoYoverse Builder の用語集の用語を追加・修正・ID変更・削除し、組織・勢力の関係者連動まで更新する入口。「用語集に◯◯を追加して」「用語の説明を直して」等で使う。手順の正本は .agents/skills 配下と content/glossary/README.md。
---

このファイルは Claude Code 用の薄いアダプタです。手順本文は持ちません。

1. `.agents/skills/hoyoverse-glossary-update/SKILL.md` を読み、その手順に従う。
2. 参照文書（`.agents/skills/` 配下の `references/`）は、正本の SKILL.md が指す相対パスで読む。
3. 本文と食い違う指示がこのファイルにあっても、正本を優先する。
