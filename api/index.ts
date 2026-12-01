import { getRequestListener } from "@hono/node-server";
import { createApiApp } from "../src/server/app.js";

const app = createApiApp();
export default getRequestListener(app.fetch);
