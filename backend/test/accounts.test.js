// Comptes utilisateurs : connexion, rôles, gestion par l'administrateur,
// inscription, verrouillage, cookie de session, journal d'audit.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "fs";
import path from "path";
import { startServer } from "./helpers.js";

let s;
let admin;

before(async () => {
  s = await startServer({ PUBLIC_ACCESS: "0", LOGIN_MAX_PER_MINUTE: "100", LOGIN_MAX_FAILED: "3" });
});
after(async () => {
  await s.close();
});

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

async function login(username, password) {
  return s.json("POST", "/api/auth/login", { username, password });
}

test("le compte administrateur initial est créé depuis ADMIN_PASSWORD", async () => {
  const { res, data } = await login("admin", "mot-de-passe-test");
  assert.equal(res.status, 200);
  assert.equal(data.user.username, "admin");
  assert.equal(data.user.role, "admin");
  assert.equal(data.user.passwordHash, undefined);
  admin = bearer(data.token);

  // Le mot de passe n'est jamais stocké en clair.
  const raw = fs.readFileSync(path.join(s.dataDir, "users.json"), "utf-8");
  assert.ok(!raw.includes("mot-de-passe-test"));
  assert.match(raw, /scrypt\$/);
});

test("consultation : connexion obligatoire sans PUBLIC_ACCESS", async () => {
  assert.equal((await s.get("/api/guidance/categories")).status, 401);
  assert.equal((await s.get("/api/guidance/vent/image")).status, 401);
  assert.equal((await s.get("/api/guidance/categories", admin)).status, 200);
  assert.equal((await s.get("/api/health")).status, 200);
  const { data } = await s.json("GET", "/api/auth/config");
  assert.equal(data.publicAccess, false);
  assert.equal(data.registrationOpen, true);
});

test("cookie de session : accepté pour les lectures, refusé sans en-tête anti-CSRF pour les écritures", async () => {
  const { res } = await login("admin", "mot-de-passe-test");
  const cookie = res.headers.get("set-cookie").split(";")[0];
  assert.match(res.headers.get("set-cookie"), /HttpOnly/);
  assert.equal((await s.get("/api/guidance/vent/image", { Cookie: cookie })).status, 200);
  assert.equal((await s.get("/api/admin/users", { Cookie: cookie })).status, 200);
  const noHeader = await s.json("POST", "/api/admin/users", { username: "x" }, { Cookie: cookie });
  assert.equal(noHeader.res.status, 401);
  const withHeader = await s.json("POST", "/api/admin/users", { username: "x" }, { Cookie: cookie, "X-Requested-With": "rivotra" });
  assert.equal(withHeader.res.status, 400); // authentifié, mais données invalides
});

test("administrateur : création, validation des champs et doublons", async () => {
  const bad = async (body) => (await s.json("POST", "/api/admin/users", body, admin)).res.status;
  assert.equal(await bad({ username: "ab", password: "motdepasse1" }), 400);
  assert.equal(await bad({ username: "jean", password: "court1" }), 400);
  assert.equal(await bad({ username: "jean", password: "sanschiffre" }), 400);
  assert.equal(await bad({ username: "jean", password: "motdepasse1", role: "chef" }), 400);
  assert.equal(await bad({ username: "jean", password: "motdepasse1", email: "pas-un-mail" }), 400);

  const { res, data } = await s.json(
    "POST",
    "/api/admin/users",
    { username: "Jean.R", fullName: "Jean Rakoto", email: "jean@meteo.mg", password: "provisoire1", role: "previsionniste" },
    admin
  );
  assert.equal(res.status, 201);
  assert.equal(data.user.username, "jean.r");
  assert.equal(data.user.mustChangePassword, true);
  assert.equal(await bad({ username: "jean.r", password: "motdepasse1" }), 409);
  assert.equal(await bad({ username: "autre", password: "motdepasse1", email: "jean@meteo.mg" }), 409);
});

test("changement de mot de passe obligatoire à la première connexion", async () => {
  const { data } = await login("jean.r", "provisoire1");
  const jean = bearer(data.token);
  assert.equal(data.user.mustChangePassword, true);
  const blocked = await s.get("/api/guidance/categories", jean);
  assert.equal(blocked.status, 403);
  assert.equal((await blocked.json()).code, "PASSWORD_CHANGE_REQUIRED");
  assert.equal((await s.get("/api/auth/me", jean)).status, 200);

  assert.equal((await s.json("POST", "/api/auth/me/password", { currentPassword: "faux", newPassword: "nouveau123" }, jean)).res.status, 400);
  const ok = await s.json("POST", "/api/auth/me/password", { currentPassword: "provisoire1", newPassword: "nouveau123" }, jean);
  assert.equal(ok.res.status, 200);
  assert.equal(ok.data.user.mustChangePassword, false);
  // L'ancien jeton est invalidé, le nouveau fonctionne.
  assert.equal((await s.get("/api/auth/me", jean)).status, 401);
  assert.equal((await s.get("/api/guidance/categories", bearer(ok.data.token))).status, 200);
});

test("rôles : un prévisionniste consulte et actualise, mais n'administre pas", async () => {
  const { data } = await login("jean.r", "nouveau123");
  const jean = bearer(data.token);
  assert.equal((await s.get("/api/admin/settings", jean)).status, 403);
  assert.equal((await s.get("/api/admin/users", jean)).status, 403);
  assert.equal((await s.json("POST", "/api/guidance/refresh", undefined, jean)).res.status, 200);

  const prof = await s.json("PATCH", "/api/auth/me", { fullName: "Jean R.", role: "admin" }, jean);
  assert.equal(prof.data.user.fullName, "Jean R.");
  assert.equal(prof.data.user.role, "previsionniste"); // le rôle n'est pas modifiable soi-même
});

test("inscription : compte en attente jusqu'à validation par l'administrateur", async () => {
  const reg = await s.json("POST", "/api/auth/register", { username: "lova", fullName: "Lova R.", password: "inscription1", role: "admin" });
  assert.equal(reg.res.status, 201);
  assert.equal((await login("lova", "inscription1")).res.status, 403);

  const { data } = await s.json("GET", "/api/admin/users", undefined, admin);
  const lova = data.users.find((u) => u.username === "lova");
  assert.equal(lova.status, "pending");
  assert.equal(lova.role, "lecteur");

  await s.json("PATCH", `/api/admin/users/${lova.id}`, { status: "active" }, admin);
  const ok = await login("lova", "inscription1");
  assert.equal(ok.res.status, 200);
  const lecteur = bearer(ok.data.token);
  assert.equal((await s.get("/api/guidance/categories", lecteur)).status, 200);
  assert.equal((await s.json("POST", "/api/guidance/refresh", undefined, lecteur)).res.status, 403);
});

test("désactivation et changement de rôle invalident les sessions", async () => {
  const { data } = await login("lova", "inscription1");
  const lova = bearer(data.token);
  const id = data.user.id;
  await s.json("PATCH", `/api/admin/users/${id}`, { role: "previsionniste" }, admin);
  assert.equal((await s.get("/api/auth/me", lova)).status, 401);

  await s.json("PATCH", `/api/admin/users/${id}`, { status: "disabled" }, admin);
  assert.equal((await login("lova", "inscription1")).res.status, 403);
});

test("verrouillage après plusieurs échecs, puis déverrouillage par l'administrateur", async () => {
  for (let i = 0; i < 3; i++) assert.equal((await login("jean.r", "mauvais")).res.status, 401);
  assert.equal((await login("jean.r", "nouveau123")).res.status, 423);
  const users = (await s.json("GET", "/api/admin/users", undefined, admin)).data.users;
  const jean = users.find((u) => u.username === "jean.r");
  assert.equal(jean.locked, true);
  await s.json("PATCH", `/api/admin/users/${jean.id}`, { unlock: true }, admin);
  assert.equal((await login("jean.r", "nouveau123")).res.status, 200);
});

test("réinitialisation du mot de passe par l'administrateur", async () => {
  const users = (await s.json("GET", "/api/admin/users", undefined, admin)).data.users;
  const jean = users.find((u) => u.username === "jean.r");
  const r = await s.json("POST", `/api/admin/users/${jean.id}/reset-password`, { password: "temporaire9" }, admin);
  assert.equal(r.data.user.mustChangePassword, true);
  assert.equal((await login("jean.r", "nouveau123")).res.status, 401);
  assert.equal((await login("jean.r", "temporaire9")).res.status, 200);
});

test("garde-fous : pas d'auto-suppression ni de perte du dernier administrateur", async () => {
  const me = (await s.json("GET", "/api/auth/me", undefined, admin)).data.user;
  assert.equal((await s.json("DELETE", `/api/admin/users/${me.id}`, undefined, admin)).res.status, 400);
  assert.equal((await s.json("PATCH", `/api/admin/users/${me.id}`, { role: "lecteur" }, admin)).res.status, 400);
  assert.equal((await s.json("PATCH", `/api/admin/users/${me.id}`, { status: "disabled" }, admin)).res.status, 400);

  const users = (await s.json("GET", "/api/admin/users", undefined, admin)).data.users;
  const lova = users.find((u) => u.username === "lova");
  assert.equal((await s.json("DELETE", `/api/admin/users/${lova.id}`, undefined, admin)).res.status, 204);
  assert.equal((await s.json("DELETE", `/api/admin/users/${lova.id}`, undefined, admin)).res.status, 404);
});

test("journal d'audit", async () => {
  const { data } = await s.json("GET", "/api/admin/audit?limit=200", undefined, admin);
  const actions = new Set(data.entries.map((e) => e.action));
  for (const a of ["login", "login_failed", "user_created", "user_approved", "password_changed", "password_reset", "user_deleted", "register"]) {
    assert.ok(actions.has(a), `action « ${a} » absente du journal`);
  }
});

test("déconnexion : le cookie est effacé", async () => {
  const { res } = await s.json("POST", "/api/auth/logout", undefined, admin);
  assert.equal(res.status, 204);
  assert.match(res.headers.get("set-cookie"), /Max-Age=0/);
});
