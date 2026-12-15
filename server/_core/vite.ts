import express, { type Express } from "express";
import fs from "fs";
import { randomUUID } from "crypto";
import { type Server } from "http";
import path from "path";

export async function setupVite(app: Express, server: Server) {
  // vite 本体と vite.config は開発時（setupVite を呼ぶとき）にしか使わないため、ここで初めて読み込む。
  // ファイル先頭で静的 import すると、本番API（API_ONLY=true）でも起動時に vite が読み込まれて常駐してしまう。
  const { createServer: createViteServer } = await import("vite");
  // vite.config はパスを組み立てて動的 import する。文字列リテラルの動的 import だと、本番 bundle
  // （esbuild・単一ファイル）で config 側の import（vite 本体とプラグイン）が bundle 先頭の静的 import に
  // 巻き上げられ、結局は起動時に読み込まれてしまうため。
  const configPath = path.resolve(import.meta.dirname, "../..", "vite.config.ts");
  const { default: viteConfig } = await import(configPath);

  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${randomUUID()}"`
      );
      const page = await vite.transformIndexHtml(url, template);
      res.status(200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
