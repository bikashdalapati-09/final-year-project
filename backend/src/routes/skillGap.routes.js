import { Router } from "express";
import { getSkillGapRoi } from "../controllers/skillGap.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";

const router = Router();

router.post("/skill-gap", isAuth, getSkillGapRoi);

export default router;