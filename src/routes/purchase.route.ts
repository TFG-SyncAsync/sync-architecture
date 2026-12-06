import { Hono } from "hono";
import { createPurchase } from "../controllers/purchase.controller";

export const purchaseRoutes = new Hono();

purchaseRoutes.post("/", createPurchase);