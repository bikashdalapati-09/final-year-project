import { Router } from "express";
import {
  getSavedJobs,
  removeSavedJob,
  saveJob,
  updateJobStage,
} from "../controllers/savedJobs.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";

const router = Router();

router.post("/", isAuth, saveJob);
router.get("/", isAuth, getSavedJobs);
router.patch("/:id", isAuth, updateJobStage);
router.delete("/:id", isAuth, removeSavedJob);

export default router;