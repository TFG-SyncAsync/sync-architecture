import { Hono } from "hono";

const app = new Hono();

app.get("/", (c) => {
    return c.json({ status: "ok" });
});

export default {
    port: 3000,
    fetch: app.fetch,
};