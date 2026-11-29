import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ImagePlus,
  Heart,
  MessageSquare,
  Send,
  X,
  Loader2,
  Maximize2,
  Sparkles,
  Tag,
  Trash2,
} from "lucide-react";
import PostFeedSkeleton from "./PostFeedSkeleton.jsx";

const API_URL = "http://localhost:5000/api";

const CATEGORY_META = {
  all: {
    label: "All Posts",
    badge: "bg-stone-100 text-stone-700 border-stone-200",
  },
  hiring: {
    label: "Hiring",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  referral: {
    label: "Referral",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
  },
  project: {
    label: "Project Showcase",
    badge: "bg-orange-50 text-orange-800 border-orange-200",
  },
  interview_exp: {
    label: "Interview Exp",
    badge: "bg-sky-50 text-sky-800 border-sky-200",
  },
  career_tip: {
    label: "Career Tip",
    badge: "bg-violet-50 text-violet-800 border-violet-200",
  },
};

function normalizeId(val) {
  if (!val) return "";
  if (typeof val === "string") return val.trim();
  return String(val._id || val.id || val.userId || "").trim();
}

function formatRelativeTime(dateInput) {
  if (!dateInput) return "Recently";
  const diffSec = Math.max(
    1,
    Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000)
  );
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(dateInput).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function getInitials(name = "") {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "M";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function CommunityFeed({ onStartMessage, currentUserId }) {
  const [resolvedUserId, setResolvedUserId] = useState(() =>
    normalizeId(currentUserId)
  );
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [lightboxImage, setLightboxImage] = useState(null);

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("project");
  const [tags, setTags] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  useEffect(() => {
    const fromProp = normalizeId(currentUserId);
    if (fromProp) {
      setResolvedUserId(fromProp);
      return;
    }

    let active = true;
    axios
      .get(`${API_URL}/users/profile`, { withCredentials: true })
      .then(({ data }) => {
        const u = data?.user || data?.data || data;
        const id = normalizeId(u);
        if (active && id) setResolvedUserId(id);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUserId]);

  const fetchPosts = useCallback(async (cat = "all") => {
    setLoading(true);
    try {
      const params = cat && cat !== "all" ? { category: cat } : {};
      const { data } = await axios.get(`${API_URL}/posts`, {
        params,
        withCredentials: true,
      });
      setPosts(Array.isArray(data?.posts) ? data.posts : []);
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to load feed");
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPosts(selectedCategory);
  }, [fetchPosts, selectedCategory]);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be smaller than 5 MB");
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setImageFile(null);
    setImagePreview("");
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      toast.error("Please add both a headline and description");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("content", content.trim());
      formData.append("category", category);
      formData.append("tags", tags.trim());
      if (imageFile) {
        formData.append("image", imageFile);
      }

      const { data } = await axios.post(`${API_URL}/posts`, formData, {
        withCredentials: true,
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (data?.post) {
        setPosts((prev) => [data.post, ...prev]);
      } else {
        await fetchPosts(selectedCategory);
      }

      setTitle("");
      setContent("");
      setTags("");
      clearImage();
      toast.success("Post published to community feed");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to publish post");
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (postId) => {
    try {
      const { data } = await axios.post(
        `${API_URL}/posts/${postId}/like`,
        {},
        { withCredentials: true }
      );
      setPosts((prev) =>
        prev.map((p) =>
          p._id === postId
            ? { ...p, likesCount: data.likesCount, isLiked: data.isLiked }
            : p
        )
      );
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update like");
    }
  };

  const handleDeletePost = async (postId) => {
    const cleanId = normalizeId(postId);
    if (!cleanId || deletingPostId === cleanId) return;
    setDeletingPostId(cleanId);
    try {
      await axios.delete(`${API_URL}/posts/${cleanId}`, {
        withCredentials: true,
      });
      setPosts((prev) => prev.filter((p) => normalizeId(p._id) !== cleanId));
      toast.success("Post deleted");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to delete post");
    } finally {
      setDeletingPostId("");
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <form
        onSubmit={handleCreatePost}
        className="rounded-3xl border border-stone-200/90 bg-white p-5 sm:p-6 space-y-4 shadow-[0_8px_30px_-16px_rgba(28,25,23,0.08)]"
      >
        <div className="flex items-center justify-between gap-2 pb-1">
          <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
            <Sparkles className="w-4 h-4 text-orange-600" />
            <span>Share with the CareerTwin Network</span>
          </div>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-stone-800 outline-none focus:border-orange-500 cursor-pointer"
          >
            <option value="project">Project Showcase</option>
            <option value="hiring">Hiring Opening</option>
            <option value="referral">Referral Offer</option>
            <option value="interview_exp">Interview Experience</option>
            <option value="career_tip">Career Tip</option>
          </select>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Headline — e.g. Built a real-time RAG assistant or Referral open for SDE-1..."
          className="w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-2.5 text-sm font-semibold text-stone-900 placeholder:font-normal placeholder:text-stone-400 outline-none focus:border-orange-500 focus:bg-white transition"
        />

        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your update, project architecture notes, or role details..."
          className="w-full rounded-2xl border border-stone-200 bg-[#FAF8F5] px-4 py-3 text-xs sm:text-sm text-stone-800 placeholder:text-stone-400 outline-none focus:border-orange-500 focus:bg-white transition leading-relaxed"
        />

        {imagePreview && (
          <div className="relative rounded-2xl border border-stone-200 bg-stone-100/75 p-2 overflow-hidden">
            <img
              src={imagePreview}
              alt="Upload preview"
              className="w-full max-h-80 rounded-xl object-contain mx-auto block"
            />
            <button
              type="button"
              onClick={clearImage}
              className="absolute top-3.5 right-3.5 h-8 w-8 rounded-full bg-stone-900/85 hover:bg-stone-900 text-white flex items-center justify-center shadow-md cursor-pointer transition"
              title="Remove image"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1">
            <label className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-stone-100 px-3.5 py-2 text-xs font-semibold text-stone-800 cursor-pointer transition">
              <ImagePlus className="w-4 h-4 text-orange-600" />
              <span>{imageFile ? "Replace Photo" : "Add Photo"}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="hidden"
              />
            </label>

            <div className="flex items-center gap-1.5 flex-1 min-w-[180px] rounded-xl border border-stone-200 bg-[#FAF8F5] px-3 py-2 focus-within:border-orange-500 focus-within:bg-white transition">
              <Tag className="w-3.5 h-3.5 text-stone-400 shrink-0" />
              <input
                type="text"
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="Tags: react, node.js, hiring"
                className="w-full bg-transparent text-xs text-stone-800 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !title.trim() || !content.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 hover:bg-orange-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{submitting ? "Publishing..." : "Publish Post"}</span>
          </button>
        </div>
      </form>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {Object.entries(CATEGORY_META).map(([key, meta]) => {
          const active = selectedCategory === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedCategory(key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                active
                  ? "bg-stone-900 text-white shadow-2xs"
                  : "bg-white border border-stone-200/90 text-stone-600 hover:text-stone-900 hover:border-stone-300"
              }`}
            >
              {meta.label}
            </button>
          );
        })}
      </div>

      {loading || posts.length === 0 ? (
        <PostFeedSkeleton count={3} />
      ) : (
        <div className="space-y-5">
          {posts.map((post) => {
            const postId = normalizeId(post._id || post.id);
            const authorId = normalizeId(post.author);
            const isAuthor =
              Boolean(resolvedUserId) && authorId === resolvedUserId;
            const authorName = post.author?.name || "Community Member";
            const authorHeadline =
              post.author?.headline ||
              (Array.isArray(post.author?.skills) &&
              post.author.skills.length > 0
                ? post.author.skills.slice(0, 4).join(" • ")
                : "CareerTwin Member");
            const catInfo =
              CATEGORY_META[post.category] || CATEGORY_META.career_tip;
            const isDeleting = deletingPostId === postId;

            return (
              <article
                key={postId}
                className="rounded-3xl border border-stone-200/90 bg-white overflow-hidden shadow-[0_8px_28px_-16px_rgba(28,25,23,0.08)] transition hover:border-stone-300"
              >
                <div className="p-5 sm:p-6 pb-3 flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-stone-900 to-stone-700 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs">
                      {getInitials(authorName)}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-stone-900 truncate">
                          {authorName}
                        </span>
                        <span className="text-[11px] text-stone-400 shrink-0">
                          • {formatRelativeTime(post.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 truncate mt-0.5">
                        {authorHeadline}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold shrink-0 ${catInfo.badge}`}
                  >
                    {catInfo.label}
                  </span>
                </div>

                <div className="px-5 sm:px-6 pb-4 space-y-2">
                  <h3 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
                    {post.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-700 whitespace-pre-line leading-relaxed">
                    {post.content}
                  </p>
                </div>

                {post.imageUrl && (
                  <div className="px-5 sm:px-6 pb-4">
                    <div
                      onClick={() =>
                        setLightboxImage({
                          url: post.imageUrl,
                          title: post.title,
                          author: authorName,
                        })
                      }
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setLightboxImage({
                            url: post.imageUrl,
                            title: post.title,
                            author: authorName,
                          });
                        }
                      }}
                      className="group relative rounded-2xl border border-stone-200/90 bg-stone-100/80 overflow-hidden cursor-zoom-in"
                    >
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        loading="lazy"
                        className="w-full max-h-[520px] object-contain mx-auto block transition duration-300 group-hover:scale-[1.01]"
                      />
                      <span className="opacity-0 group-hover:opacity-100 transition absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-stone-900/80 text-white px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-xs">
                        <Maximize2 className="w-3 h-3" />
                        <span>View full image</span>
                      </span>
                    </div>
                  </div>
                )}

                {Array.isArray(post.tags) && post.tags.length > 0 && (
                  <div className="px-5 sm:px-6 pb-4 flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg border border-stone-200/90 bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-medium text-stone-700"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="px-5 sm:px-6 py-3.5 bg-[#FAF8F5]/75 border-t border-stone-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleLike(postId)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      post.isLiked
                        ? "bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs"
                        : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                    }`}
                  >
                    <Heart
                      className={`w-3.5 h-3.5 ${
                        post.isLiked ? "fill-rose-600 text-rose-600" : ""
                      }`}
                    />
                    <span>
                      {post.likesCount || 0}{" "}
                      {post.likesCount === 1 ? "Like" : "Likes"}
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    {isAuthor && (
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDeletePost(postId)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 px-3 py-1.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                        title="Delete post"
                      >
                        {isDeleting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                        <span>{isDeleting ? "Deleting..." : "Delete"}</span>
                      </button>
                    )}

                    {!isAuthor && post.author?._id && onStartMessage && (
                      <button
                        type="button"
                        onClick={() => onStartMessage(post.author, postId)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-stone-900 hover:bg-orange-600 px-4 py-1.5 text-xs font-semibold text-white transition cursor-pointer shadow-2xs"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message {authorName.split(" ")[0]}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-stone-950/85 backdrop-blur-xs flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between text-white px-1">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {lightboxImage.title}
                </p>
                <p className="text-xs text-stone-300">
                  Shared by {lightboxImage.author}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="h-9 w-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition"
                aria-label="Close image preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <img
              src={lightboxImage.url}
              alt={lightboxImage.title}
              className="max-h-[82vh] w-auto max-w-full rounded-2xl object-contain shadow-2xl bg-stone-900"
            />
          </div>
        </div>
      )}
    </div>
  );
}