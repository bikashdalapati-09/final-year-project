import { Router } from "express";
import {
  listChatPeers,
  getConversations,
  getMessagesWithUser,
  sendMessageToUser,
} from "../controllers/message.controller.js";
import { isAuth } from "../middleware/uth.middleware.js";

const router = Router();

router.get("/peers", isAuth, listChatPeers);
router.get("/conversations", isAuth, getConversations);
router.get("/:recipientId", isAuth, getMessagesWithUser);
router.post("/:recipientId", isAuth, sendMessageToUser);

export default router;