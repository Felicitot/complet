import { Router } from "express";
import {
  adminConfigured,
  issueToken,
  setSessionCookie,
  clearSessionCookie,
  requireSession,
  publicAccess,
  registrationOpen,
} from "../services/auth.js";
import { authenticate, createUser, toPublic, updateProfile, changeOwnPassword, ROLE_LABELS } from "../services/users.js";
import { audit } from "../services/audit.js";
import { HttpError, ah } from "../utils/http.js";
import { rateLimit } from "../utils/rateLimit.js";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 60000,
  max: Number(process.env.LOGIN_MAX_PER_MINUTE ?? 10),
  message: "Trop de tentatives de connexion, réessayez dans une minute.",
});
const registerLimiter = rateLimit({
  windowMs: 3600000,
  max: Number(process.env.REGISTER_MAX_PER_HOUR ?? 5),
  message: "Trop de demandes de compte depuis cette adresse, réessayez plus tard.",
});

const session = (user) => ({ user: toPublic(user), ...issueToken(user) });

// Configuration publique utile à l'écran de connexion.
router.get("/config", (req, res) =>
  res.json({ configured: adminConfigured(), publicAccess: publicAccess(), registrationOpen: registrationOpen(), roles: ROLE_LABELS })
);

router.post("/login", loginLimiter, ah(async (req, res) => {
  if (!adminConfigured()) throw new HttpError(503, "Aucun compte configuré : définissez ADMIN_PASSWORD pour créer le premier administrateur.");
  // Compatibilité : { password } seul = compte administrateur initial.
  const username = req.body?.username ?? process.env.ADMIN_USERNAME ?? "admin";
  try {
    const user = await authenticate(username, req.body?.password);
    const s = session(user);
    setSessionCookie(res, s.token, s.expiresAt);
    audit("login", { actor: user.username, ip: req.ip });
    res.json(s);
  } catch (err) {
    audit("login_failed", { target: String(username).slice(0, 40), ip: req.ip, details: err.message });
    throw err;
  }
}));

router.post("/logout", requireSession, (req, res) => {
  clearSessionCookie(res);
  audit("logout", { actor: req.user.username, ip: req.ip });
  res.status(204).end();
});

// Demande de compte : créée « en attente », à valider par un administrateur.
router.post("/register", registerLimiter, ah(async (req, res) => {
  if (!registrationOpen()) throw new HttpError(403, "Les demandes de compte sont fermées. Contactez un administrateur.");
  const user = await createUser(req.body || {}, { selfRegistration: true });
  audit("register", { target: user.username, ip: req.ip });
  res.status(201).json({ status: "pending", message: "Demande enregistrée. Un administrateur doit valider votre compte avant la première connexion." });
}));

router.get("/me", requireSession, (req, res) => res.json({ user: toPublic(req.user) }));

router.patch("/me", requireSession, ah(async (req, res) => {
  const user = await updateProfile(req.user.id, req.body || {});
  audit("profile_updated", { actor: req.user.username, ip: req.ip });
  res.json({ user });
}));

// Changement de son propre mot de passe : les anciennes sessions sont
// invalidées, un nouveau jeton est renvoyé pour rester connecté.
router.post("/me/password", requireSession, ah(async (req, res) => {
  const user = await changeOwnPassword(req.user.id, req.body?.currentPassword, req.body?.newPassword);
  const s = session(user);
  setSessionCookie(res, s.token, s.expiresAt);
  audit("password_changed", { actor: req.user.username, ip: req.ip });
  res.json(s);
}));

export default router;
