import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApiApp } from "./app.js";

const app = createApiApp();
const clientDistPath = resolve(process.cwd(), "dist/client");

if (existsSync(clientDistPath)) {
  app.use("/*", serveStatic({ root: "./dist/client" }));
  app.get("*", (c) => {
    const indexHtml = readFileSync(resolve(clientDistPath, "index.html"), "utf-8");
    return c.html(indexHtml);
  });
}

const port = Number(process.env.PORT || 8080);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`DRISHTI-EO listening on http://localhost:${info.port}`);
});
