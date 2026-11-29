import axios from "axios";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import jobRoutes from "./routes/job.routes.js";
import userRoutes from "./routes/user.routes.js";
import skillGapRoutes from "./routes/skillGap.routes.js";
import savedJobRoutes from "./routes/savedJobs.routes.js";
import agentRoutes from "./routes/agent.routes.js";
import postRoute from "./routes/post.routes.js"
import messageRoutes from './routes/message.routes.js'
import { generalApiLimiter } from "./middleware/rateLimiter.middleware.js";


const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json());
app.use("/api", generalApiLimiter);

app.get("/api/health", async (_req, res) => {
  const mlUrl = process.env.ML_SERVICE_URL || "http://127.0.0.1:8000";
  let mlStatus = "down";

  try {
    const { data } = await axios.get(`${mlUrl}/health`, { timeout: 3000 });
    if (data?.status === "ok") mlStatus = "up";
  } catch {
    mlStatus = "down";
  }

  res.status(200).json({
    status: "ok",
    backend: "up",
    ml_service: mlStatus,
  });
});

app.use("/api/users", userRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/jobs", skillGapRoutes);
app.use("/api/saved-jobs", savedJobRoutes);
app.use("/api/agent", agentRoutes);
app.use("/api/posts", postRoute)
app.use("/api/messages", messageRoutes);


app.use((err, _req, res, _next) => {
  console.error("[Backend Error]:", err.message);
  res.status(err.response?.status || 500).json({
    error: err.response?.data?.detail || err.message || "Internal server error",
  });
});

export default app;