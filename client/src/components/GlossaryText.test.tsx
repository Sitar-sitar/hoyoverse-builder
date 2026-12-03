// @vitest-environment jsdom
import React from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import GlossaryText from "./GlossaryText";
import type { GlossaryNode } from "@shared/content/glossary";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

afterEach(cleanup);

describe("GlossaryText first-occurrence term linking (§3.2)", () => {
  it("初出の別用語のみリンク化し、同一段落・後続段落の2回目以降および自己リンクは平文にする", () => {
    const paragraphs: GlossaryNode[][] = [
      [
        { type: "term", id: "break-effect", label: "撃破特効" },
        { type: "text", text: "を上げると" },
        { type: "term", id: "break-effect", label: "撃破特効" },
        { type: "text", text: "ダメージが伸び、" },
        { type: "term", id: "self-term", label: "超撃破" },
        { type: "text", text: "にも影響する。" },
      ],
      [
        { type: "text", text: "2段落目の" },
        { type: "term", id: "break-effect", label: "撃破特効" },
        { type: "text", text: "と、初登場の" },
        { type: "term", id: "speed", label: "速度" },
        { type: "text", text: "。" },
      ],
    ];

    render(
      <TooltipProvider>
        <GlossaryText
          paragraphs={paragraphs}
          currentTermId="self-term"
          hrefFor={(id) => `/glossary?game=hsr&term=${id}`}
          summaryFor={(id) => `summary:${id}`}
        />
      </TooltipProvider>
    );

    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(2);
    expect(links[0]?.getAttribute("data-term")).toBe("break-effect");
    expect(links[0]?.textContent).toBe("撃破特効");
    expect(links[1]?.getAttribute("data-term")).toBe("speed");
    expect(links[1]?.textContent).toBe("速度");

    const breakElements = screen.getAllByText(/撃破特効/);
    expect(breakElements.length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole("link", { name: "超撃破" })).toBeNull();
    expect(screen.getByText(/超撃破/)).toBeTruthy();
  });
});
