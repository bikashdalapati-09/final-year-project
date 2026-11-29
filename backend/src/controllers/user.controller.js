import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import User from "../models/user.model.js";
import { analyzeResumeWithAI } from "../services/resumeAi.service.js";

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function checkPassword(password, stored) {
  const [salt, original] = String(stored).split(":");
  if (!salt || !original) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return derived === original;
}

function sendToken(res, userId) {
  const token = jwt.sign({ userId: String(userId) }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });

  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return token;
}

export async function registerUser(req, res) {
  try {
    const { name, email, password, skills, experienceYears, preferences } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "name, email, and password are required" });
    }

    const exists = await User.findOne({ email: email.toLowerCase().trim() });
    if (exists) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const user = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password: hashPassword(password),
      skills: Array.isArray(skills) ? skills : [],
      experienceYears: experienceYears || 0,
      preferences: preferences || {},
    });

    const token = sendToken(res, user._id);

    const userObj = user.toObject();
    delete userObj.password;

    return res.status(201).json({
      message: "Registered successfully",
      token,
      user: userObj,
    });
  } catch (error) {
    console.log("Error in registerUser:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function loginUser(req, res) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "email and password are required" });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !checkPassword(password, user.password)) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = sendToken(res, user._id);

    const userObj = user.toObject();
    delete userObj.password;

    return res.status(200).json({
      message: "Login successful",
      token,
      user: userObj,
    });
  } catch (error) {
    console.log("Error in loginUser:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function logoutUser(req, res) {
  try {
    res.clearCookie("token");
    return res.status(200).json({ message: "Logged out successfully" });
  } catch (error) {
    console.log("Error in logoutUser:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function getProfile(req, res) {
  try {
    const user = await User.findById(req.userId).select("-password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({ user });
  } catch (error) {
    console.log("Error in getProfile:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function updateProfile(req, res) {
  try {
    const update = { ...req.body };
    if (update.targetRole !== undefined) {
      update["preferences.preferredRole"] = update.targetRole;
      delete update.targetRole;
    }
    if (update.preferredLocation !== undefined) {
      update["preferences.preferredLocation"] = update.preferredLocation;
      delete update.preferredLocation;
    }

    const user = await User.findByIdAndUpdate(req.userId, update, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    return res.status(200).json({ message: "Profile updated", user });
  } catch (error) {
    console.log("Error in updateProfile:", error);
    return res.status(500).json({ message: "Server error" });
  }
}

export async function analyzeResume(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Upload a PDF file with field name 'resume'" });
    }

    const existingUser = await User.findById(req.userId);
    if (!existingUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const result = await analyzeResumeWithAI(req.file.buffer);

    const freshSkills = Array.from(
      new Set(
        (result.extractedSkills || [])
          .map((s) => String(s || "").trim())
          .filter(Boolean)
      )
    );

    const updateFields = {
      skills: freshSkills,
      atsScore: typeof result.atsScore === "number" ? result.atsScore : existingUser.atsScore || 0,
      resumeFileName: req.file.originalname,
      isResumeUploaded: true,
      isProfileCompleted: freshSkills.length > 0,
      resumeDetails: {
        name: req.file.originalname,
        size: req.file.size,
        atsScore: result.atsScore,
        extractedSkills: freshSkills,
        projects: result.projects,
        strengths: result.strengths,
        improvements: result.improvements,
      },
    };

    if (typeof result.experienceYears === "number" && result.experienceYears >= 0) {
      updateFields.experienceYears = Math.round(result.experienceYears);
    }

    const user = await User.findByIdAndUpdate(req.userId, updateFields, {
      new: true,
    }).select("-password");

    return res.status(200).json({
      message: "Resume analyzed successfully",
      resumeFileName: req.file.originalname,
      atsScore: result.atsScore,
      skills: freshSkills,
      extractedSkills: freshSkills,
      projects: result.projects,
      strengths: result.strengths,
      improvements: result.improvements,
      user,
    });
  } catch (error) {
    console.log("Error in analyzeResume:", error);
    return res.status(500).json({ message: error.message || "Failed to analyze resume" });
  }
}