import { handle } from "hono/vercel";
import { createApiApp } from "../src/server/app.js";

export default handle(createApiApp());
