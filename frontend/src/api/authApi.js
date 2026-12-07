import { request } from "./client.js";

// --- Session et compte personnel ---
export const getAuthConfig = () => request("/auth/config");
export const login = (username, password) => request("/auth/login", { method: "POST", body: { username, password } });
export const logout = (token) => request("/auth/logout", { method: "POST", token });
export const getMe = (token) => request("/auth/me", { token });
export const updateMe = (token, patch) => request("/auth/me", { method: "PATCH", body: patch, token });
export const changeMyPassword = (token, currentPassword, newPassword) =>
  request("/auth/me/password", { method: "POST", body: { currentPassword, newPassword }, token });
export const register = (form) => request("/auth/register", { method: "POST", body: form });

// --- Gestion des comptes (administrateur) ---
export const listUsers = (token) => request("/admin/users", { token });
export const createUser = (token, user) => request("/admin/users", { method: "POST", body: user, token });
export const updateUser = (token, id, patch) => request(`/admin/users/${id}`, { method: "PATCH", body: patch, token });
export const resetUserPassword = (token, id, password) => request(`/admin/users/${id}/reset-password`, { method: "POST", body: { password }, token });
export const deleteUser = (token, id) => request(`/admin/users/${id}`, { method: "DELETE", token });
export const getAudit = (token, limit = 100) => request(`/admin/audit?limit=${limit}`, { token });
