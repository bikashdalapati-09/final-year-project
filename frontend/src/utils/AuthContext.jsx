import { createContext, useContext, useState, useEffect, useCallback } from "react";
import api from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    try {
      const { data } = await api.get("/users/profile");
      setUser(data.user || data.data || data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const login = async (credentials) => {
    const { data } = await api.post("/users/login", credentials);
    const loggedInUser = data.user || data.data || null;
    if (loggedInUser) {
      setUser(loggedInUser);
    } else {
      await fetchProfile();
    }
    return data;
  };

  const register = async (payload) => {
    const { data } = await api.post("/users/register", payload);
    const registeredUser = data.user || data.data || null;
    if (registeredUser) {
      setUser(registeredUser);
    } else {
      await fetchProfile();
    }
    return data;
  };

  const logout = async () => {
    try {
      await api.post("/users/logout");
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        refreshUser: fetchProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}