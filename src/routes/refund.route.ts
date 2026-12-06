import { Hono } from "hono";
import { createRefund } from "../controllers/refund.controller";

export const refundRoutes = new Hono();

refundRoutes.post("/", createRefund);