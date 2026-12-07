// Gestion des comptes utilisateurs (fichier data/users.json).
//
// Rôles :
//  - "admin"          : tout, y compris Paramètres, Scripts & Tâches, Utilisateurs ;
//  - "previsionniste" : consultation + bouton « Actualiser » ;
//  - "lecteur"        : consultation seule.
//
// Statuts : "active", "pending" (demande d'inscription à valider), "disabled".
//
// Les mots de passe sont hachés avec scrypt (sel aléatoire par compte), jamais
// stockés en clair. `tokenVersion` est incrémenté à chaque changement de mot de
// passe, désactivation ou changement de rôle : les jetons déjà émis deviennent
// alors invalides (déconnexion forcée).
import crypto from "crypto";
import { promisify } from "util";
import { dataPath, readJson, writeJson } from "./jsonStore.js";
import { HttpError } from "../utils/http.js";

const scrypt = promisify(crypto.scrypt);
const FILE = () => dataPath("users.json");

export const ROLES = ["admin", "previsionniste", "lecteur"];
export const ROLE_LABELS = { admin: "Administrateur", previsionniste: "Prévisionniste", lecteur: "Lecteur" };
export const STATUSES = ["active", "pending", "disabled"];

const MAX_FAILED = Number(process.env.LOGIN_MAX_FAILED ?? 5);
const LOCK_MS = Number(process.env.LOGIN_LOCK_MINUTES ?? 15) * 60000;
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

// ---------------------------------------------------------------------------
// Mots de passe

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const [algo, N, r, p, salt, hash] = stored.split("$");
  if (algo !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const key = await scrypt(password, Buffer.from(salt, "base64"), expected.length, { N: Number(N), r: Number(r), p: Number(p) });
  return crypto.timingSafeEqual(key, expected);
}

// Haché factice : un identifiant inconnu coûte le même temps qu'un mauvais
// mot de passe (on ne révèle pas quels comptes existent).
let dummyHash = null;
const getDummyHash = async () => (dummyHash ??= await hashPassword(crypto.randomBytes(12).toString("hex")));

export function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8) throw new HttpError(400, "Le mot de passe doit contenir au moins 8 caractères.");
  if (password.length > 128) throw new HttpError(400, "Mot de passe trop long (128 caractères maximum).");
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/\d/.test(password)) throw new HttpError(400, "Le mot de passe doit contenir au moins une lettre et un chiffre.");
}

// ---------------------------------------------------------------------------
// Validation des champs

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

function normUsername(v) {
  const u = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!USERNAME_RE.test(u)) throw new HttpError(400, "Identifiant invalide : 3 à 32 caractères parmi a-z, 0-9, « . », « _ », « - ».");
  return u;
}

function normText(v, label, max = 80) {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new HttpError(400, `${label} invalide.`);
  const t = v.trim();
  if (t.length > max) throw new HttpError(400, `${label} trop long (${max} caractères maximum).`);
  return t;
}

function normEmail(v) {
  const e = normText(v, "Adresse e-mail", 254).toLowerCase();
  if (e && !EMAIL_RE.test(e)) throw new HttpError(400, "Adresse e-mail invalide.");
  return e;
}

function normRole(v) {
  if (!ROLES.includes(v)) throw new HttpError(400, `Rôle invalide (${ROLES.join(", ")}).`);
  return v;
}

function normStatus(v) {
  if (!STATUSES.includes(v)) throw new HttpError(400, `Statut invalide (${STATUSES.join(", ")}).`);
  return v;
}

// ---------------------------------------------------------------------------
// Stockage (écritures sérialisées pour éviter les mises à jour perdues)

let cache = null;
let queue = Promise.resolve();

async function load() {
  if (!cache) cache = await readJson(FILE(), []);
  return cache;
}

function mutate(fn) {
  const run = queue.then(async () => {
    const users = structuredClone(await load());
    const result = await fn(users);
    await writeJson(FILE(), users);
    cache = users;
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

// Version publique d'un compte (sans haché ni compteurs internes).
export function toPublic(u) {
  if (!u) return null;
  return {
    id: u.id,
    username: u.username,
    fullName: u.fullName,
    email: u.email,
    role: u.role,
    status: u.status,
    mustChangePassword: Boolean(u.mustChangePassword),
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt || null,
    locked: Boolean(u.lockedUntil && Date.parse(u.lockedUntil) > Date.now()),
  };
}

const activeAdmins = (users) => users.filter((u) => u.role === "admin" && u.status === "active");

function findIndex(users, id) {
  const i = users.findIndex((u) => u.id === id);
  if (i < 0) throw new HttpError(404, "Compte introuvable.");
  return i;
}

// ---------------------------------------------------------------------------
// Initialisation : premier compte administrateur

let hasUsersCache = false;
export const hasUsers = () => hasUsersCache;

// Crée le compte administrateur initial à partir de ADMIN_USERNAME (défaut
// « admin ») et ADMIN_PASSWORD si aucun compte n'existe encore.
export async function initUsers() {
  const users = await load();
  if (!users.length && process.env.ADMIN_PASSWORD) {
    await mutate(async (list) => {
      if (list.length) return;
      const now = new Date().toISOString();
      list.push({
        id: crypto.randomUUID(),
        username: normUsername(process.env.ADMIN_USERNAME || "admin"),
        fullName: "Administrateur",
        email: "",
        role: "admin",
        status: "active",
        passwordHash: await hashPassword(process.env.ADMIN_PASSWORD),
        // Mot de passe d'exemple : changement obligatoire à la 1re connexion.
        mustChangePassword: process.env.ADMIN_PASSWORD === "change-me",
        tokenVersion: 0,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      });
    });
  }
  hasUsersCache = (await load()).length > 0;
  return hasUsersCache;
}

// ---------------------------------------------------------------------------
// Lecture

export async function getUser(id) {
  return (await load()).find((u) => u.id === id) || null;
}

export async function listUsers() {
  return (await load()).map(toPublic).sort((a, b) => a.username.localeCompare(b.username));
}

// ---------------------------------------------------------------------------
// Connexion

// Renvoie le compte si identifiant et mot de passe sont corrects ; sinon lève
// une HttpError avec un message volontairement générique.
export async function authenticate(username, password) {
  const uname = typeof username === "string" ? username.trim().toLowerCase() : "";
  const user = (await load()).find((u) => u.username === uname);
  const invalid = new HttpError(401, "Identifiant ou mot de passe incorrect.");

  if (!user) {
    await verifyPassword(String(password ?? ""), await getDummyHash());
    throw invalid;
  }
  if (user.lockedUntil && Date.parse(user.lockedUntil) > Date.now()) {
    const minutes = Math.ceil((Date.parse(user.lockedUntil) - Date.now()) / 60000);
    throw new HttpError(423, `Compte temporairement verrouillé après plusieurs échecs. Réessayez dans ${minutes} min.`);
  }

  const ok = await verifyPassword(String(password ?? ""), user.passwordHash);
  if (!ok) {
    await mutate((list) => {
      const u = list.find((x) => x.id === user.id);
      if (!u) return;
      u.failedAttempts = (u.failedAttempts || 0) + 1;
      if (u.failedAttempts >= MAX_FAILED) {
        u.lockedUntil = new Date(Date.now() + LOCK_MS).toISOString();
        u.failedAttempts = 0;
      }
    });
    throw invalid;
  }

  // Mot de passe correct : on peut alors indiquer pourquoi l'accès est refusé.
  if (user.status === "pending") throw new HttpError(403, "Votre demande de compte est en attente de validation par un administrateur.");
  if (user.status === "disabled") throw new HttpError(403, "Ce compte est désactivé. Contactez un administrateur.");

  return mutate((list) => {
    const u = list.find((x) => x.id === user.id);
    u.failedAttempts = 0;
    u.lockedUntil = null;
    u.lastLoginAt = new Date().toISOString();
    return { ...u };
  });
}

// ---------------------------------------------------------------------------
// Création / modification

export async function createUser(input, { selfRegistration = false } = {}) {
  const username = normUsername(input.username);
  const fullName = normText(input.fullName, "Nom complet");
  const email = normEmail(input.email);
  validatePassword(input.password);
  const role = selfRegistration ? "lecteur" : normRole(input.role ?? "lecteur");
  const status = selfRegistration ? "pending" : normStatus(input.status ?? "active");
  if (selfRegistration && !fullName) throw new HttpError(400, "Indiquez votre nom complet.");
  const passwordHash = await hashPassword(input.password);

  const created = await mutate((users) => {
    if (users.some((u) => u.username === username)) throw new HttpError(409, "Cet identifiant est déjà utilisé.");
    if (email && users.some((u) => u.email === email)) throw new HttpError(409, "Cette adresse e-mail est déjà utilisée.");
    const now = new Date().toISOString();
    const user = {
      id: crypto.randomUUID(),
      username,
      fullName,
      email,
      role,
      status,
      passwordHash,
      mustChangePassword: selfRegistration ? false : input.mustChangePassword !== false,
      tokenVersion: 0,
      failedAttempts: 0,
      lockedUntil: null,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
    users.push(user);
    return user;
  });
  hasUsersCache = true;
  return toPublic(created);
}

// Modification par un administrateur (rôle, statut, nom, e-mail, déverrouillage).
export async function updateUser(id, patch, actorId) {
  return toPublic(
    await mutate((users) => {
      const u = users[findIndex(users, id)];
      const before = { role: u.role, status: u.status };
      if (patch.fullName !== undefined) u.fullName = normText(patch.fullName, "Nom complet");
      if (patch.email !== undefined) {
        const email = normEmail(patch.email);
        if (email && users.some((x) => x.id !== id && x.email === email)) throw new HttpError(409, "Cette adresse e-mail est déjà utilisée.");
        u.email = email;
      }
      if (patch.role !== undefined) u.role = normRole(patch.role);
      if (patch.status !== undefined) u.status = normStatus(patch.status);
      if (patch.unlock) {
        u.lockedUntil = null;
        u.failedAttempts = 0;
      }

      if (id === actorId && (u.role !== "admin" || u.status !== "active")) {
        throw new HttpError(400, "Vous ne pouvez pas retirer vos propres droits d'administrateur ni désactiver votre compte.");
      }
      if (!activeAdmins(users).length) throw new HttpError(400, "Il doit rester au moins un administrateur actif.");

      if (u.role !== before.role || (before.status === "active" && u.status !== "active")) u.tokenVersion++;
      u.updatedAt = new Date().toISOString();
      return u;
    })
  );
}

// Profil modifiable par l'utilisateur lui-même (nom et e-mail uniquement).
export async function updateProfile(id, patch) {
  return updateUser(id, { fullName: patch.fullName, email: patch.email }, null);
}

export async function changeOwnPassword(id, currentPassword, newPassword) {
  const user = await getUser(id);
  if (!user) throw new HttpError(404, "Compte introuvable.");
  if (!(await verifyPassword(String(currentPassword ?? ""), user.passwordHash))) throw new HttpError(400, "Mot de passe actuel incorrect.");
  validatePassword(newPassword);
  if (currentPassword === newPassword) throw new HttpError(400, "Le nouveau mot de passe doit être différent de l'actuel.");
  const passwordHash = await hashPassword(newPassword);
  return mutate((users) => {
    const u = users[findIndex(users, id)];
    u.passwordHash = passwordHash;
    u.mustChangePassword = false;
    u.tokenVersion++;
    u.updatedAt = new Date().toISOString();
    return { ...u };
  });
}

// Réinitialisation par un administrateur : mot de passe provisoire, à changer
// à la prochaine connexion.
export async function resetPassword(id, newPassword) {
  validatePassword(newPassword);
  const passwordHash = await hashPassword(newPassword);
  return toPublic(
    await mutate((users) => {
      const u = users[findIndex(users, id)];
      u.passwordHash = passwordHash;
      u.mustChangePassword = true;
      u.lockedUntil = null;
      u.failedAttempts = 0;
      u.tokenVersion++;
      u.updatedAt = new Date().toISOString();
      return u;
    })
  );
}

export async function deleteUser(id, actorId) {
  if (id === actorId) throw new HttpError(400, "Vous ne pouvez pas supprimer votre propre compte.");
  return toPublic(
    await mutate((users) => {
      const i = findIndex(users, id);
      const [removed] = users.splice(i, 1);
      if (!activeAdmins(users).length) throw new HttpError(400, "Il doit rester au moins un administrateur actif.");
      return removed;
    })
  );
}

// Pour les tests : oublie le cache en mémoire.
export function _resetCacheForTests() {
  cache = null;
  hasUsersCache = false;
}
