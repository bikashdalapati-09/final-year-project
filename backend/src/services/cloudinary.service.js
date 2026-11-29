import "dotenv/config";
import { v2 as cloudinary } from "cloudinary";

function getCloudinaryConfig() {
  return {
    cloud_name: (process.env.CLOUDINARY_CLOUD_NAME || "").trim(),
    api_key: (process.env.CLOUDINARY_API_KEY || "").trim(),
    api_secret: (process.env.CLOUDINARY_API_SECRET || "").trim(),
  };
}

export function isCloudinaryConfigured() {
  const { cloud_name, api_key, api_secret } = getCloudinaryConfig();
  return Boolean(cloud_name && api_key && api_secret);
}

export function uploadImageBufferToCloudinary(buffer, folder = "careertwin/posts") {
  const cfg = getCloudinaryConfig();
  cloudinary.config(cfg);

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result?.secure_url || "");
      }
    );
    stream.end(buffer);
  });
}