import "dotenv/config";
import http from "node:http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import app from "./src/app.js";
import connectDB from "./src/config/db.js";

const PORT = Number(process.env.PORT) || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: CLIENT_ORIGIN,
    credentials: true,
  },
});

app.set("io", io);

function extractTokenFromSocket(socket) {
  const authToken = socket.handshake?.auth?.token;
  if (authToken) {
    return String(authToken).replace(/^Bearer\s+/i, "").trim();
  }

  const queryToken = socket.handshake?.query?.token;
  if (queryToken) {
    return String(queryToken).replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake?.headers?.authorization;
  if (headerAuth && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  const cookieHeader = socket.handshake?.headers?.cookie || "";
  const match = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("token="));

  if (match) {
    return decodeURIComponent(match.slice("token=".length));
  }

  return "";
}

io.use((socket, next) => {
  try {
    const token = extractTokenFromSocket(socket);
    if (!token) {
      console.error("[Socket Auth] Missing token on connection attempt");
      return next(new Error("Authentication required"));
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const userId = String(
      payload.userId || payload.id || payload._id || payload.sub || ""
    ).trim();

    if (!userId) {
      console.error("[Socket Auth] Token missing user identifier:", payload);
      return next(new Error("Invalid token payload"));
    }

    socket.userId = userId;
    return next();
  } catch (err) {
    console.error("[Socket Auth] JWT verification failed:", err.message);
    return next(new Error("Invalid or expired token"));
  }
});

io.on("connection", (socket) => {
  const room = `user:${socket.userId}`;
  socket.join(room);
  console.log(`[Socket Connected] userId=${socket.userId} joined ${room}`);

  socket.on("disconnect", (reason) => {
    socket.leave(room);
    console.log(`[Socket Disconnected] userId=${socket.userId} (${reason})`);
  });
});

connectDB()
  .then(() => {
    httpServer.listen(PORT, () => {
      console.log(`Backend running on ${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });