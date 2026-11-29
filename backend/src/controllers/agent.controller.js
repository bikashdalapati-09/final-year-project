import { runCareerCopilot } from "../services/copilotAgent.service.js";

export async function chatWithCopilot(req, res) {
  try {
    const message = String(req.body?.message || "").trim();

    if (!message) {
      return res.status(400).json({ message: "message is required" });
    }

    const result = await runCareerCopilot({
      userId: req.userId,
      message,
    });

    return res.status(200).json({
      message: "Copilot response generated",
      reply: result.reply,
      actionsTaken: result.actionsTaken,
    });
  } catch (error) {
    console.log("Error in chatWithCopilot:", error);
    return res.status(500).json({
      message: error.message || "Failed to run Career Copilot",
    });
  }
}