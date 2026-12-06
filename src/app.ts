import { Hono } from "hono";
import { refundRoutes } from "./routes/refund.route";
import { purchaseRoutes } from "./routes/purchase.route";

const app = new Hono();

app.route("/purchases", purchaseRoutes);
app.route("/refunds", refundRoutes);

export default app;