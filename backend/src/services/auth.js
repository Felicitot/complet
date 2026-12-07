// Authentification multi-comptes.
//
// Après connexion, le serveur émet un jeton signé (HMAC-SHA256) valable 12 h,
// renvoyé à la fois :
//  - dans le corps de la réponse (utilisable en en-tête Authorization: Bearer) ;
//  - dans un cookie HttpOnly « rivotra_session », envoyé automatiquement par le
//    navigateur, y compris pour les balises <img> et les téléchargements ZIP.
//
// Le jeton contient l'identifiant du compte, son rôle et sa « version » : un
// changement de mot de passe, de rôle ou une désactivation invalide les jetons
// déjà émis.
import crypto from "crypto";
import { HttpError } from "../utils/http.js";
import { getUser, hasUsers } from "./users.js";

const SECRET = process.env.TOKEN_SECRET || crypto.randomBytes(32).toString("hex");
const TTL_MS = Number(process.env.SESSION_HOURS ?? 12) * 3600 * 1000;
export const COOKIE_NAME = "rivotra_session";

const b64 = (s) => Buffer.from(s).toString("base64url");
const sign = (payload) => crypto.createHmac("sha256", SECRET).update(payload).digest("base64url");

// Vrai si au moins un compte existe (ou peut être créé depuis ADMIN_PASSWORD).
export function adminConfigured() {
  return hasUsers() || Boolean(process.env.ADMIN_PASSWORD);
}

// Consultation des guidances sans connexion (PUBLIC_ACCESS=1). Par défaut, le
// portail entier exige une connexion.
export const publicAccess = () => process.env.PUBLIC_ACCESS === "1";
export const registrationOpen = () => process.env.ALLOW_REGISTRATION !== "0";

export function issueToken(user) {
  const exp = Date.now() + TTL_MS;
  const payload = b64(JSON.stringify({ sub: user.id, role: user.role, ver: user.tokenVersion || 0, exp }));
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(exp).toISOString() };
}

// Renvoie le contenu du jeton s'il est authentique et non expiré, sinon null.
export function verifyToken(token) {
  if (typeof token !== "string") return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Cookies

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function cookieAttributes(maxAgeSeconds) {
  const attrs = [`Path=/`, `HttpOnly`, `SameSite=Lax`, `Max-Age=${maxAgeSeconds}`];
  if (process.env.COOKIE_SECURE === "1") attrs.push("Secure");
  return attrs.join("; ");
}

export function setSessionCookie(res, token, expiresAt) {
  const maxAge = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  res.append("Set-Cookie", `${COOKIE_NAME}=${encodeURIComponent(token)}; ${cookieAttributes(maxAge)}`);
}

export function clearSessionCookie(res) {
  res.append("Set-Cookie", `${COOKIE_NAME}=; ${cookieAttributes(0)}`);
}

// ---------------------------------------------------------------------------
// Middlewares

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

// Identifie l'utilisateur (s'il y en a un) et le place dans req.user.
// N'échoue jamais : c'est requireAuth / requireRole qui refusent l'accès.
export async function identify(req, res, next) {
  try {
    if (req.user !== undefined) return next();
    req.user = null;
    const header = req.get("Authorization") || "";
    let token = header.startsWith("Bearer ") ? header.slice(7) : null;
    let viaCookie = false;
    if (!token) {
      token = readCookie(req, COOKIE_NAME);
      viaCookie = Boolean(token);
    }
    const data = verifyToken(token);
    if (!data) return next();

    // Protection CSRF : une requête qui modifie des données en s'appuyant sur
    // le cookie doit porter l'en-tête X-Requested-With (impossible à ajouter
    // depuis un autre site sans autorisation CORS).
    if (viaCookie && !SAFE_METHODS.has(req.method) && !req.get("X-Requested-With")) return next();

    const user = await getUser(data.sub);
    if (!user || user.status !== "active" || (user.tokenVersion || 0) !== data.ver) return next();
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

function needLogin(req, next) {
  if (!adminConfigured()) return next(new HttpError(503, "Aucun compte configuré : définissez ADMIN_PASSWORD pour créer le premier administrateur."));
  if (!req.user) return next(new HttpError(401, "Authentification requise."));
  return null;
}

// Connexion obligatoire (tout rôle). Un compte qui doit changer son mot de
// passe n'a accès qu'aux routes de son propre compte.
export const requireAuth = [
  identify,
  (req, res, next) => {
    if (needLogin(req, next) !== null) return;
    if (req.user.mustChangePassword && !req.allowPasswordChangePending) {
      return next(new HttpError(403, "Vous devez changer votre mot de passe avant de continuer.", { code: "PASSWORD_CHANGE_REQUIRED" }));
    }
    next();
  },
];

// Variante qui laisse passer un compte devant changer son mot de passe
// (routes /api/auth/me...).
export const requireSession = [
  (req, res, next) => {
    req.allowPasswordChangePending = true;
    next();
  },
  ...requireAuth,
];

export function requireRole(...roles) {
  return [
    ...requireAuth,
    (req, res, next) => {
      if (!roles.includes(req.user.role)) return next(new HttpError(403, "Vous n'avez pas les droits nécessaires pour cette action."));
      next();
    },
  ];
}

// Même nom qu'avant : les routes /api/admin restent protégées de la même façon.
export const requireAdmin = requireRole("admin");

// Consultation des guidances : connexion requise sauf si PUBLIC_ACCESS=1.
export const requireViewer = [
  identify,
  (req, res, next) => {
    if (publicAccess()) return next();
    return requireAuth[1](req, res, next);
  },
];
