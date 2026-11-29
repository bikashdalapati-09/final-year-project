import mongoose from "mongoose";

const savedJobSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    jobId: {
      type: String,
      default: "",
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    company: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: String,
      default: "India",
    },
    workArrangement: {
      type: String,
      default: "all",
    },
    applyUrl: {
      type: String,
      default: "",
    },
    isDirectApply: {
      type: Boolean,
      default: false,
    },
    fitScore: {
      type: Number,
      default: 0,
    },
    readinessLabel: {
      type: String,
      default: "",
    },
    matchedSkills: {
      type: [String],
      default: [],
    },
    missingSkills: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["saved", "applied", "interview", "offer", "rejected"],
      default: "saved",
    },
    notes: {
      type: String,
      default: "",
    },
    appliedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

const SavedJob = mongoose.model("SavedJob", savedJobSchema);

export default SavedJob;