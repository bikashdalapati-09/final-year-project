import { Router } from "express";
import multer from "multer";
import {
  getFeedPosts,
  createPost,
  toggleLikePost,
  deletePost,
} from "../controllers/post.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";

const router = Router();

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files are allowed"));
    }
  },
});

router.get("/", isAuth, getFeedPosts);
router.post("/", isAuth, imageUpload.single("image"), createPost);
router.post("/:id/like", isAuth, toggleLikePost);
router.delete("/:id", isAuth, deletePost);

export default router;