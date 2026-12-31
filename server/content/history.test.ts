import { describe, expect, it } from "vitest";
import {
  historyRecords,
  historySections,
  validateHistoryRecords,
  historyBatches,
  validateHistoryBatches,
  historyProfileTemplate,
  profileHistoryRefs,
} from "../../content/history";
import { sources } from "../../content/ja/guides/guideUpdateHistory";
import {
  staticHistoryEvents,
  batchHistoryTemplates,
  profileHistoryEvent,
} from "./history";
import { adoptHistoryRecords } from "../../scripts/content/adoptHistoryRecords";

describe("fixed history authoring", () => {
  it("keeps every event and later paragraph attached to its stable references", () => {
    expect(historyRecords).toHaveLength(53);
    const projected = staticHistoryEvents();
    expect(projected.siteEvents).toHaveLength(44);
    expect(projected.siteEvents.slice(0, 4).map(event => event.date)).toEqual([
      "2026-12-31T10:30:00+09:00",
      "2026-12-12T09:00:00+09:00",
      "2026-12-11T18:00:00+09:00",
      "2026-12-11T12:00:00+09:00",
    ]);
    expect(projected.siteEvents[0]).toMatchObject({ title: "銀狼Lv.999の最新化と3ゲームの推奨編成見直し", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[1]).toMatchObject({ title: "用語集の関連情報を追加", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[2]).toMatchObject({ title: "用語集に600件を追加", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[3]).toMatchObject({ title: "原神用語集の記載を4件修正", games: ["genshin"] });
    expect(projected.siteEvents[4]).toMatchObject({ title: "用語集を3作品で拡充", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[5]).toMatchObject({ title: "用語集に300件を追加", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[6]).toMatchObject({ title: "用語集の組織・勢力に関係者を追加", games: ["hsr", "zzz"], changes: ["組織・勢力の用語53件（スターレイル22件、ゼンレスゾーンゼロ31件）の関連キャラクターを拡充しました。", "図鑑にいない人物の名前も、関連キャラクター欄に表示するようにしました。"] });
    expect(projected.siteEvents[7]).toMatchObject({ title: "原神の用語集を更新", games: ["genshin"], changes: ["原神に100件を追加し、収録数はスターレイル1327件、原神1865件、ゼンレスゾーンゼロ1111件になりました。"] });
    expect(projected.siteEvents.slice(23, 27).map(event => event.date)).toEqual([
      "2026-11-18T08:32:00+09:00",
      "2026-11-17T23:48:00+09:00",
      "2026-11-15T13:56:00+09:00",
      "2026-11-15T10:57:00+09:00",
    ]);
    expect(projected.siteEvents[25]).toMatchObject({ title: "用語集を公開", games: ["hsr"] });
    expect(projected.siteEvents[21]).toMatchObject({ title: "3ゲームの用語集を更新", games: ["hsr", "genshin", "zzz"] });
    expect(projected.siteEvents[22]).toMatchObject({ title: "用語集の収録内容を拡充", games: ["hsr", "genshin", "zzz"], changes: ["原神の用語を20件追加し、3ゲームの用語集を利用できます。"] });
    expect(
      Object.values(projected.characterEvents)
        .flatMap(game => Object.values(game!))
        .flat()
    ).toHaveLength(9);
    const sections = historySections();
    for (const record of historyRecords) {
      const section = sections.find(
        section => section.id === record.content.eventId
      )!;
      expect(section.section.status).toBe("registered");
      if (section.section.status === "registered")
        expect(section.section.data.map(ref => ref.id)).toEqual([
          record.content.title.id,
          record.content.summary.id,
          ...record.content.changes.map(block => block.text.id),
          record.content.rationale.id,
        ]);
    }
    expect(Object.keys(projected.siteEvents[0]!)).toEqual(
      historyRecords[0]!.legacyFieldOrder
    );
  });
  it("rejects ID collisions, unknown display fields, dangling refs and invalid scope", () => {
    const first = structuredClone(historyRecords[0]!);
    expect(() => validateHistoryRecords([first, first], sources)).toThrow(
      "history event ID"
    );
    expect(() =>
      validateHistoryRecords(
        [{ ...first, extra: "new display" } as typeof first],
        sources
      )
    ).toThrow("record field");
    expect(() =>
      validateHistoryRecords(
        [
          {
            ...first,
            content: {
              ...first.content,
              changes: [first.content.changes[0]!, first.content.changes[0]!],
            },
          },
        ],
        sources
      )
    ).toThrow("block ID");
    expect(() =>
      validateHistoryRecords(
        [
          {
            ...first,
            content: {
              ...first.content,
              title: { kind: "textRef", id: "history.unknown" },
            },
          },
        ],
        sources
      )
    ).toThrow("source reference");
    expect(() =>
      validateHistoryRecords(
        [
          {
            ...first,
            content: {
              ...first.content,
              extra: "new display",
            } as typeof first.content,
          },
        ],
        sources
      )
    ).toThrow("Unclassified content field");
    expect(() =>
      validateHistoryRecords([{ ...first, scope: "character" }], sources)
    ).toThrow("character metadata");
    expect(() =>
      validateHistoryRecords(
        [{ ...first, legacyFieldOrder: ["date"] }],
        sources
      )
    ).toThrow("compatibility field order");
  });
  it("never evaluates unsupported authoring code during adoption", () => {
    const event =
      '{date:"2026-01-01",scope:"site",games:["hsr"],title:_content.ja("history.title"),summary:_content.ja("history.summary"),changes:[_content.ja("history.first"),_content.ja("history.second")],rationale:_content.ja("history.why")}';
    const fixture = `const SITE_EVENTS=[${event}]; const CHARACTER_CHANGE_EVENTS={};`;
    const migrated = adoptHistoryRecords(fixture);
    expect(
      migrated.records[0]!.content.changes.map(block => block.text.id)
    ).toEqual(["history.first", "history.second"]);
    expect(adoptHistoryRecords(fixture).records).toEqual(migrated.records);
    expect(() =>
      adoptHistoryRecords(fixture.replace('"2026-01-01"', "execute()"))
    ).toThrow("Unclassified history expression");
    expect(() =>
      adoptHistoryRecords(
        fixture.replace('scope:"site"', 'extra:"hidden",scope:"site"')
      )
    ).toThrow("event field");
  });
  it("validates every batch template and binds only the existing name/profile variables", () => {
    expect(historyBatches).toHaveLength(30);
    const templates = batchHistoryTemplates();
    expect(templates[1]!.summary("テスト名")).toContain("テスト名");
    expect(profileHistoryEvent("hsr", "2026-01-01", "crit").summary).toBe(
      "採用プロファイル: crit。公開プロフィールで比較可能な戦闘外の目標値を設定しました。"
    );
    const first = structuredClone(historyBatches[0]!);
    expect(() => validateHistoryBatches([first, first], sources)).toThrow(
      "batch ID"
    );
    expect(() =>
      validateHistoryBatches(
        [
          {
            ...first,
            summaryBindings: { v0: "wrong" },
          } as unknown as typeof first,
        ],
        sources
      )
    ).toThrow("binding contract");
    expect(() =>
      validateHistoryBatches(
        [first],
        sources.map(source =>
          source.id === first.content.summary.id
            ? { ...source, placeholders: {} }
            : source
        )
      )
    ).toThrow("binding contract");
    expect(() =>
      profileHistoryRefs({
        ...historyProfileTemplate,
        extra: "hidden",
      } as typeof historyProfileTemplate)
    ).toThrow("profile template");
    expect(() =>
      profileHistoryRefs({
        ...historyProfileTemplate,
        summaryBindings: { v0: "wrong" },
      } as unknown as typeof historyProfileTemplate)
    ).toThrow("profile binding");
  });
});
