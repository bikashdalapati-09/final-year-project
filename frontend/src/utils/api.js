import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data || {};

    return Promise.reject({
      status,
      message:
        data.message ||
        error.message ||
        "Something went wrong while talking to the server.",
      retryAfterSec:
        typeof data.retryAfterSec === "number" ? data.retryAfterSec : null,
      raw: error,
    });
  }
);

export default api;