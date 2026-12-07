// Gestion des comptes par l'administrateur : /api/admin/users et /api/admin/audit.
import { Router } from "express";
import { requireAdmin } from "../services/auth.js";
import { listUsers, createUser, updateUser, resetPassword, deleteUser, getUser } from "../services/users.js";
import { audit, listAudit } from "../services/audit.js";
import { HttpError, ah } from "../utils/http.js";

const router = Router();
router.use(requireAdmin);

const nameOf = async (id) => (await getUser(id))?.username || id;

router.get("/users", ah(async (req, res) => res.json({ users: await listUsers() })));

router.post("/users", ah(async (req, res) => {
  const user = await createUser(req.body || {});
  audit("user_created", { actor: req.user.username, target: user.username, ip: req.ip, details: `rôle : ${user.role}` });
  res.status(201).json({ user });
}));

router.patch("/users/:id", ah(async (req, res) => {
  const before = await getUser(req.params.id);
  if (!before) throw new HttpError(404, "Compte introuvable.");
  const user = await updateUser(req.params.id, req.body || {}, req.user.id);
  const changes = [];
  if (before.role !== user.role) changes.push(`rôle : ${before.role} → ${user.role}`);
  if (before.status !== user.status) changes.push(`statut : ${before.status} → ${user.status}`);
  if (req.body?.unlock) changes.push("déverrouillé");
  const action = before.status === "pending" && user.status === "active" ? "user_approved" : "user_updated";
  audit(action, { actor: req.user.username, target: user.username, ip: req.ip, details: changes.join(", ") || null });
  res.json({ user });
}));

router.post("/users/:id/reset-password", ah(async (req, res) => {
  const user = await resetPassword(req.params.id, req.body?.password);
  audit("password_reset", { actor: req.user.username, target: user.username, ip: req.ip });
  res.json({ user });
}));

router.delete("/users/:id", ah(async (req, res) => {
  const name = await nameOf(req.params.id);
  await deleteUser(req.params.id, req.user.id);
  audit("user_deleted", { actor: req.user.username, target: name, ip: req.ip });
  res.status(204).end();
}));

router.get("/audit", ah(async (req, res) => res.json({ entries: await listAudit(req.query.limit) })));

export default router;
