import SavedJob from "../models/savedJob.model.js";
import User from "../models/user.model.js";

const ALLOWED_STATUSES = ["saved", "applied", "interview", "offer", "rejected"];

export async function saveJob(req, res) {
  try {
    const {
      jobId,
      title,
      company,
      location,
      workArrangement,
      applyUrl,
      isDirectApply,
      fitScore,
      readinessLabel,
      matchedSkills,
      missingSkills,
      notes,
    } = req.body || {};

    if (!title || !company) {
      return res.status(400).json({ message: "title and company are required" });
    }

    const existing = jobId
      ? await SavedJob.findOne({ userId: req.userId, jobId })
      : null;

    if (existing) {
      return res.status(409).json({ message: "Job already saved", savedJob: existing });
    }

    const savedJob = await SavedJob.create({
      userId: req.userId,
      jobId: jobId || "",
      title: String(title).trim(),
      company: String(company).trim(),
      location: location || "India",
      workArrangement: workArrangement || "all",
      applyUrl: applyUrl || "",
      isDirectApply: Boolean(isDirectApply),
      fitScore: Number(fitScore) || 0,
      readinessLabel: readinessLabel || "",
      matchedSkills: Array.isArray(matchedSkills) ? matchedSkills : [],
      missingSkills: Array.isArray(missingSkills) ? missingSkills : [],
      notes: notes || "",
      status: "saved",
    });

    await User.findByIdAndUpdate(req.userId, { $inc: { savedJobsCount: 1 } });

    return res.status(201).json({
      message: "Job saved successfully",
      savedJob,
    });
  } catch (error) {
    console.log("Error in saveJob:", error);
    return res.status(500).json({ message: "Failed to save job" });
  }
}

export async function getSavedJobs(req, res) {
  try {
    const filter = { userId: req.userId };
    if (req.query.status && ALLOWED_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const jobs = await SavedJob.find(filter).sort({ createdAt: -1 });

    const summary = {
      total: jobs.length,
      saved: jobs.filter((j) => j.status === "saved").length,
      applied: jobs.filter((j) => j.status === "applied").length,
      interview: jobs.filter((j) => j.status === "interview").length,
      offer: jobs.filter((j) => j.status === "offer").length,
      rejected: jobs.filter((j) => j.status === "rejected").length,
    };

    return res.status(200).json({
      summary,
      jobs,
    });
  } catch (error) {
    console.log("Error in getSavedJobs:", error);
    return res.status(500).json({ message: "Failed to fetch saved jobs" });
  }
}

export async function updateJobStage(req, res) {
  try {
    const { id } = req.params;
    const { status, notes } = req.body || {};

    const updateFields = {};

    if (status !== undefined) {
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `status must be one of: ${ALLOWED_STATUSES.join(", ")}`,
        });
      }
      updateFields.status = status;
      if (status === "applied") {
        updateFields.appliedAt = new Date();
      }
    }

    if (notes !== undefined) {
      updateFields.notes = String(notes);
    }

    const updatedJob = await SavedJob.findOneAndUpdate(
      { _id: id, userId: req.userId },
      updateFields,
      { new: true }
    );

    if (!updatedJob) {
      return res.status(404).json({ message: "Saved job not found" });
    }

    return res.status(200).json({
      message: "Job status updated",
      savedJob: updatedJob,
    });
  } catch (error) {
    console.log("Error in updateJobStage:", error);
    return res.status(500).json({ message: "Failed to update job stage" });
  }
}

export async function removeSavedJob(req, res) {
  try {
    const { id } = req.params;

    const deleted = await SavedJob.findOneAndDelete({
      _id: id,
      userId: req.userId,
    });

    if (!deleted) {
      return res.status(404).json({ message: "Saved job not found" });
    }

    await User.findByIdAndUpdate(req.userId, { $inc: { savedJobsCount: -1 } });

    return res.status(200).json({ message: "Saved job removed" });
  } catch (error) {
    console.log("Error in removeSavedJob:", error);
    return res.status(500).json({ message: "Failed to remove saved job" });
  }
}