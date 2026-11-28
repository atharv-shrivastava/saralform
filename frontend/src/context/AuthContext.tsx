import React, { createContext, useContext, useState, useEffect } from "react";
import { User } from "@/types";
import apiClient, { unwrapData } from "@/lib/api";

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: User) => void;
  logout: () => Promise<void>;
  updateUser: (user: Partial<User>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearSession = () => {
    localStorage.removeItem("saralform_token");
    localStorage.removeItem("saralform_user");
    setToken(null);
    setUser(null);
  };

  const logout = async () => {
    try {
      if (localStorage.getItem("saralform_token")) {
        await apiClient.post("/auth/logout");
      }
    } catch {
      // Clear local session even if token already expired
    } finally {
      clearSession();
    }
  };

  const refreshUser = async () => {
    try {
      const response = await apiClient.get("/auth/me");
      const userData = unwrapData<User>(response.data);
      setUser(userData);
      localStorage.setItem("saralform_user", JSON.stringify(userData));
    } catch (err: any) {
      if (err.response?.status === 401) {
        clearSession();
      }
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      const savedToken = localStorage.getItem("saralform_token");
      const savedUser = localStorage.getItem("saralform_user");

      if (savedToken && savedUser) {
        try {
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
          await refreshUser();
        } catch {
          clearSession();
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const login = (newToken: string, newUser: User) => {
    localStorage.setItem("saralform_token", newToken);
    localStorage.setItem("saralform_user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  };

  const updateUser = (updatedFields: Partial<User>) => {
    if (!user) return;
    const updated = { ...user, ...updatedFields };
    setUser(updated);
    localStorage.setItem("saralform_user", JSON.stringify(updated));
  };

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, updateUser, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
