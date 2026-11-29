import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
    ],
    // Sorted "userIdA_userIdB" string to guarantee unique 1-on-1 threads
    participantPairKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    // Optional: tracks which post sparked the conversation
    startedFromPost: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Post",
      default: null,
    },
    lastMessage: {
      text: { type: String, default: "" },
      sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
      },
      sentAt: { type: Date, default: null },
    },
    // Map of userId -> unread message count
    unreadCounts: {
      type: Map,
      of: Number,
      default: {},
    },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });

// Helper to build a deterministic pair key for any two user IDs
conversationSchema.statics.buildPairKey = function (userIdA, userIdB) {
  return [String(userIdA), String(userIdB)].sort().join("_");
};

const Conversation = mongoose.model("Conversation", conversationSchema);
export default Conversation;