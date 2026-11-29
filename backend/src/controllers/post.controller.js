import Post from "../models/post.model.js";
import {
  isCloudinaryConfigured,
  uploadImageBufferToCloudinary,
} from "../services/cloudinary.service.js";

function formatPost(post, currentUserId) {
  const likes = Array.isArray(post.likes) ? post.likes : [];
  return {
    ...post,
    likesCount: likes.length,
    isLiked: likes.some((id) => String(id) === String(currentUserId)),
  };
}

function fileToDataUrl(file) {
  if (!file || !file.buffer) return "";
  const mime = file.mimetype || "image/jpeg";
  return `data:${mime};base64,${file.buffer.toString("base64")}`;
}

export async function getFeedPosts(req, res) {
  try {
    const category = String(req.query.category || "").trim();
    const filter = { isPublished: true };
    if (category && category !== "all") {
      filter.category = category;
    }

    const posts = await Post.find(filter)
      .populate(
        "author",
        "name headline role skills preferences.preferredLocation"
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const formatted = posts.map((p) => formatPost(p, req.userId));

    return res.status(200).json({
      total: formatted.length,
      posts: formatted,
    });
  } catch (error) {
    console.error("Error in getFeedPosts:", error);
    return res.status(500).json({ message: "Failed to load feed posts" });
  }
}

export async function createPost(req, res) {
  try {
    const {
      title = "",
      content = "",
      category = "career_tip",
      tags = "",
    } = req.body || {};

    const cleanTitle = String(title).trim();
    const cleanContent = String(content).trim();

    if (!cleanTitle || !cleanContent) {
      return res
        .status(400)
        .json({ message: "title and content are required" });
    }

    let parsedTags = [];
    if (Array.isArray(tags)) {
      parsedTags = tags.map((t) => String(t).trim()).filter(Boolean);
    } else if (typeof tags === "string" && tags.trim()) {
      parsedTags = tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
    }

    let imageUrl = "";
    if (req.file?.buffer) {
      if (isCloudinaryConfigured()) {
        imageUrl = await uploadImageBufferToCloudinary(
          req.file.buffer,
          "careertwin/posts"
        );
      } else {
        imageUrl = fileToDataUrl(req.file);
      }
    } else if (typeof req.body?.imageUrl === "string") {
      imageUrl = req.body.imageUrl.trim();
    }

    const created = await Post.create({
      author: req.userId,
      title: cleanTitle,
      content: cleanContent,
      category,
      imageUrl,
      tags: parsedTags.slice(0, 8),
    });

    const populated = await Post.findById(created._id)
      .populate(
        "author",
        "name headline role skills preferences.preferredLocation"
      )
      .lean();

    return res.status(201).json({
      message: "Community post published",
      post: formatPost(populated, req.userId),
    });
  } catch (error) {
    console.error("Error in createPost:", error);
    return res.status(500).json({ message: "Failed to create post" });
  }
}

export async function toggleLikePost(req, res) {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    const userIdStr = String(req.userId);
    const existsIndex = post.likes.findIndex((id) => String(id) === userIdStr);

    if (existsIndex >= 0) {
      post.likes.splice(existsIndex, 1);
    } else {
      post.likes.push(req.userId);
    }

    await post.save();

    return res.status(200).json({
      postId: post._id,
      likesCount: post.likes.length,
      isLiked: existsIndex < 0,
    });
  } catch (error) {
    console.error("Error in toggleLikePost:", error);
    return res.status(500).json({ message: "Failed to toggle like" });
  }
}




export async function deletePost(req, res) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id || ""))) {
      return res.status(400).json({ message: "Invalid post ID" });
    }

    const post = await Post.findById(id).select("author");
    if (!post) {
      return res.status(404).json({ message: "Post not found" });
    }

    if (String(post.author) !== String(req.userId)) {
      return res
        .status(403)
        .json({ message: "You can only delete your own posts" });
    }

    await Post.findByIdAndDelete(id);

    return res.status(200).json({
      message: "Post deleted",
      postId: id,
    });
  } catch (error) {
    console.error("Error in deletePost:", error);
    return res.status(500).json({ message: "Failed to delete post" });
  }
}