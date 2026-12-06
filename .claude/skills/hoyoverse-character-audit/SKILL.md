---
name: hoyoverse-character-audit
description: HoYoverse Builder の全キャラクターについて、ビルド・凸・推奨PTの整備状況と更新日を読み取り専用で監査し、更新が必要な対象を優先度付きで洗い出す。「更新が必要なキャラを洗い出して」「新キャラが追加されていないか調べて」等で使う。手順の正本は .agents/skills 配下。
---

このファイルは Claude Code 用の薄いアダプタです。手順本文は持ちません。

1. `.agents/skills/hoyoverse-character-audit/SKILL.md` を読み、その手順に従う。
2. 参照文書（`.agents/skills/` 配下の `references/`）は、正本の SKILL.md が指す相対パスで読む。
3. 本文と食い違う指示がこのファイルにあっても、正本を優先する。
