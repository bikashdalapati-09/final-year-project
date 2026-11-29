import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      default: "",
    },
    techStack: {
      type: [String],
      default: [],
    },
    summary: {
      type: String,
      default: "",
    },
    impact: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const resumeSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      default: "",
    },
    size: {
      type: Number,
      default: 0,
    },
    atsScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    extractedSkills: {
      type: [String],
      default: [],
    },
    projects: {
      type: [projectSchema],
      default: [],
    },
    strengths: {
      type: [String],
      default: [],
    },
    improvements: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const preferencesSchema = new mongoose.Schema(
  {
    preferredRole: {
      type: String,
      default: "Full Stack Developer",
    },
    preferredLocation: {
      type: String,
      default: "India",
    },
    workArrangement: {
      type: String,
      enum: ["all", "remote", "hybrid", "onsite"],
      default: "all",
    },
    minMatchScore: {
      type: Number,
      min: 0,
      max: 1,
      default: 0.3,
    },
    directApplyOnly: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    headline: {
      type: String,
      default: "",
      trim: true,
      maxlength: 140,
    },
    role: {
      type: String,
      enum: ["user", "creator", "recruiter", "admin"],
      default: "user",
    },
    canPost: {
      type: Boolean,
      default: false,
    },
    skills: {
      type: [String],
      default: [],
    },
    experienceYears: {
      type: Number,
      min: 0,
      max: 50,
      default: 0,
    },
    targetDomain: {
      type: String,
      default: "Software Engineering",
    },
    preferences: {
      type: preferencesSchema,
      default: () => ({}),
    },
    theme: {
      type: String,
      enum: ["light", "dark", "glass", "neon"],
      default: "dark",
    },
    totalSearches: {
      type: Number,
      default: 0,
    },
    savedJobsCount: {
      type: Number,
      default: 0,
    },
    isProfileCompleted: {
      type: Boolean,
      default: false,
    },
    isResumeUploaded: {
      type: Boolean,
      default: false,
    },
    resumeFileName: {
      type: String,
      default: "",
    },
    atsScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    highFitAlerts: {
      type: Boolean,
      default: true,
    },
    resumeDetails: {
      type: resumeSchema,
      default: null,
    },
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
export default User;