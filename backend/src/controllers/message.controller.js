import mongoose from "mongoose";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(String(id || ""));
}

export async function listChatPeers(req, res) {
  try {
    const search = String(req.query.q || "").trim().toLowerCase();

    const users = await User.find({ _id: { $ne: req.userId } })
      .select("name headline role skills targetDomain preferences.preferredLocation")
      .sort({ name: 1 })
      .limit(100)
      .lean();

    const filtered = search
      ? users.filter(
          (u) =>
            u.name?.toLowerCase().includes(search) ||
            u.headline?.toLowerCase().includes(search) ||
            (Array.isArray(u.skills) &&
              u.skills.some((s) => String(s).toLowerCase().includes(search)))
        )
      : users;

    return res.status(200).json({ users: filtered });
  } catch (error) {
    console.error("Error in listChatPeers:", error);
    return res.status(500).json({ message: "Failed to load registered users" });
  }
}

export async function getConversations(req, res) {
  try {
    const userIdStr = String(req.userId);

    const conversations = await Conversation.find({ participants: req.userId })
      .populate("participants", "name headline role skills")
      .populate("startedFromPost", "title category")
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();

    const formatted = conversations.map((conv) => {
      const otherUser =
        (conv.participants || []).find((p) => String(p._id) !== userIdStr) ||
        null;

      let unreadCount = 0;
      if (conv.unreadCounts instanceof Map) {
        unreadCount = Number(conv.unreadCounts.get(userIdStr) || 0);
      } else if (conv.unreadCounts && typeof conv.unreadCounts === "object") {
        unreadCount = Number(conv.unreadCounts[userIdStr] || 0);
      }

      return {
        ...conv,
        otherUser,
        unreadCount,
      };
    });

    return res.status(200).json({ conversations: formatted });
  } catch (error) {
    console.error("Error in getConversations:", error);
    return res.status(500).json({ message: "Failed to load conversations" });
  }
}

export async function getMessagesWithUser(req, res) {
  try {
    const { recipientId } = req.params;
    if (!isValidObjectId(recipientId)) {
      return res.status(400).json({ message: "Invalid recipient ID" });
    }

    if (String(recipientId) === String(req.userId)) {
      return res.status(400).json({ message: "Cannot start a DM with yourself" });
    }

    const recipient = await User.findById(recipientId)
      .select("name headline role skills targetDomain preferences.preferredLocation")
      .lean();

    if (!recipient) {
      return res.status(404).json({ message: "Recipient user not found" });
    }

    const pairKey = Conversation.buildPairKey(req.userId, recipientId);
    const conversation = await Conversation.findOne({ participantPairKey: pairKey }).lean();

    if (!conversation) {
      return res.status(200).json({
        conversation: null,
        recipient,
        messages: [],
      });
    }

    const messages = await Message.find({ conversation: conversation._id })
      .populate("sender", "name headline")
      .populate("receiver", "name headline")
      .sort({ createdAt: 1 })
      .limit(200)
      .lean();

    // Mark incoming messages as read and reset unread count for current user
    const userIdStr = String(req.userId);
    await Message.updateMany(
      {
        conversation: conversation._id,
        receiver: req.userId,
        readAt: null,
      },
      { $set: { readAt: new Date() } }
    );

    await Conversation.findByIdAndUpdate(conversation._id, {
      $set: { [`unreadCounts.${userIdStr}`]: 0 },
    });

    return res.status(200).json({
      conversation,
      recipient,
      messages,
    });
  } catch (error) {
    console.error("Error in getMessagesWithUser:", error);
    return res.status(500).json({ message: "Failed to load messages" });
  }
}

export async function sendMessageToUser(req, res) {
  try {
    const { recipientId } = req.params;
    if (!isValidObjectId(recipientId)) {
      return res.status(400).json({ message: "Invalid recipient ID" });
    }

    if (String(recipientId) === String(req.userId)) {
      return res.status(400).json({ message: "Cannot send a message to yourself" });
    }

    const recipient = await User.findById(recipientId).select("_id name headline");
    if (!recipient) {
      return res.status(404).json({ message: "Recipient user not found" });
    }

    const cleanText = String(req.body?.text || "").trim();
    if (!cleanText) {
      return res.status(400).json({ message: "Message text is required" });
    }

    const postContext =
      req.body?.postContext && isValidObjectId(req.body.postContext)
        ? req.body.postContext
        : null;

    const pairKey = Conversation.buildPairKey(req.userId, recipientId);
    const senderIdStr = String(req.userId);
    const recipientIdStr = String(recipientId);

    let conversation = await Conversation.findOne({ participantPairKey: pairKey });
    if (!conversation) {
      conversation = await Conversation.create({
        participants: [req.userId, recipientId],
        participantPairKey: pairKey,
        startedFromPost: postContext,
        unreadCounts: {
          [senderIdStr]: 0,
          [recipientIdStr]: 0,
        },
      });
    }

    const createdMessage = await Message.create({
      conversation: conversation._id,
      sender: req.userId,
      receiver: recipientId,
      text: cleanText,
      postContext,
    });

    const currentRecipientUnread = Number(
      conversation.unreadCounts?.get?.(recipientIdStr) ??
        conversation.unreadCounts?.[recipientIdStr] ??
        0
    );

    conversation.lastMessage = {
      text: cleanText,
      sender: req.userId,
      sentAt: createdMessage.createdAt,
    };
    conversation.unreadCounts.set(senderIdStr, 0);
    conversation.unreadCounts.set(recipientIdStr, currentRecipientUnread + 1);
    if (!conversation.startedFromPost && postContext) {
      conversation.startedFromPost = postContext;
    }
    await conversation.save();

    const populatedMessage = await Message.findById(createdMessage._id)
      .populate("sender", "name headline")
      .populate("receiver", "name headline")
      .lean();

    // Optional Socket.IO broadcast if attached to app
    const io = req.app?.get?.("io");
    if (io) {
      io.to(`user:${recipientIdStr}`).emit("new_direct_message", {
        conversationId: String(conversation._id),
        message: populatedMessage,
      });
      io.to(`user:${senderIdStr}`).emit("new_direct_message", {
        conversationId: String(conversation._id),
        message: populatedMessage,
      });
    }

    return res.status(201).json({
      message: "Message sent",
      conversationId: conversation._id,
      data: populatedMessage,
    });
  } catch (error) {
    console.error("Error in sendMessageToUser:", error);
    return res.status(500).json({ message: "Failed to send message" });
  }
}