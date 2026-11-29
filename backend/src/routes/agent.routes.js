import { Router } from "express";
import { isAuth } from "../middleware/uth.middleware.js";
import { chatWithCopilot } from "../controllers/agent.controller.js";

const router = Router();

router.post("/chat", isAuth, chatWithCopilot);

export default router;
