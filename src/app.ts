import { Hono } from "hono";
import { join } from "node:path";
import { swaggerUI } from "@hono/swagger-ui";
import { parse } from "yaml";
import { refundRoutes } from "./routes/refund.route";
import { purchaseRoutes } from "./routes/purchase.route";

export const app = new Hono();

app.route("/purchases", purchaseRoutes);
app.route("/refunds", refundRoutes);

if (Bun.env.ENABLE_DOCS !== "false") {
    const spec = parse(await Bun.file("docs/api/openapi.yaml").text());
    app.get("/openapi.json", (c) => c.json(spec));
    app.get("/api-docs", swaggerUI({ url: "/openapi.json" }));
}

export default app;