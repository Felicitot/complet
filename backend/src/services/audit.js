// Journal d'audit des comptes : connexions, échecs, créations, modifications,
// suppressions, changements de mot de passe. Consultable par l'administrateur
// (page « Utilisateurs »). Les 500 dernières entrées sont conservées.
import crypto from "crypto";
import { dataPath, readJson, writeJson } from "./jsonStore.js";

const FILE = () => dataPath("audit.json");
const MAX = 500;
let queue = Promise.resolve();

export function audit(action, { actor = null, target = null, ip = null, details = null } = {}) {
  const entry = { id: crypto.randomUUID(), time: new Date().toISOString(), action, actor, target, ip, details };
  queue = queue
    .then(async () => {
      const list = await readJson(FILE(), []);
      list.unshift(entry);
      await writeJson(FILE(), list.slice(0, MAX));
    })
    .catch((err) => console.error("[audit]", err));
  return queue;
}

export async function listAudit(limit = 100) {
  await queue;
  const list = await readJson(FILE(), []);
  return list.slice(0, Math.min(Math.max(Number(limit) || 100, 1), MAX));
}
