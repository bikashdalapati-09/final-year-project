import { Router } from "express";
import {
  recommendJobs,
  searchJobs,
  getSkillRoadmap,
  getJobPitch,
} from "../controllers/job.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";

const router = Router();
router.post("/recommend", isAuth, recommendJobs);
router.get("/search", isAuth, searchJobs);
router.post("/roadmap", isAuth, getSkillRoadmap);
router.post("/pitch", isAuth, getJobPitch);

export default router;