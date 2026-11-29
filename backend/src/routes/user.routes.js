import { Router } from "express";
import {
  getProfile,
  loginUser,
  logoutUser,
  registerUser,
  updateProfile,
  analyzeResume,
} from "../controllers/user.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";
import { uploadResumePdf } from "../middleware/upload.middleware.js";
import { authLimiter, aiActionLimiter } from "../middleware/rateLimiter.middleware.js";

const router = Router();

router.post("/register", authLimiter, registerUser);
router.post("/login", authLimiter, loginUser);
router.post("/logout", isAuth, logoutUser);
router.get("/profile", isAuth, getProfile);
router.patch("/profile", isAuth, updateProfile);
router.post("/resume", isAuth, aiActionLimiter, uploadResumePdf, analyzeResume);

export default router;