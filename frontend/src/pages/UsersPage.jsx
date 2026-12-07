import { useCallback, useEffect, useMemo, useState } from "react";
import { UserPlus, KeyRound, Trash2, Check, X, Unlock, Search, History, Users } from "lucide-react";
import RequireAdmin from "../components/LoginForm.jsx";
import { useAuth, ROLE_LABELS } from "../context/AuthContext.jsx";
import { listUsers, createUser, updateUser, resetUserPassword, deleteUser, getAudit } from "../api/authApi.js";
import { Field, Message, PasswordInput, inputClass, PASSWORD_HINT } from "../components/AuthScreens.jsx";
import { fmtDateTimeLong } from "../lib/format.js";

const STATUS_META = {
  active: { label: "Actif", cls: "bg-pluies/10 text-pluies" },
  pending: { label: "En attente", cls: "bg-houles/10 text-houles" },
  disabled: { label: "Désactivé", cls: "bg-inkmuted/10 text-inkmuted" },
};

const ACTION_LABELS = {
  login: "Connexion",
  login_failed: "Échec de connexion",
  logout: "Déconnexion",
  register: "Demande de compte",
  user_created: "Compte créé",
  user_updated: "Compte modifié",
  user_approved: "Compte validé",
  user_deleted: "Compte supprimé",
  password_changed: "Mot de passe changé",
  password_reset: "Mot de passe réinitialisé",
  profile_updated: "Profil modifié",
};

// Mot de passe provisoire lisible (sans caractères ambigus).
function generatePassword() {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const rnd = (set) => set[crypto.getRandomValues(new Uint32Array(1))[0] % set.length];
  const chars = [rnd(letters), rnd(digits), ...Array.from({ length: 8 }, () => rnd(all))];
  return chars.sort(() => crypto.getRandomValues(new Uint8Array(1))[0] - 128).join("");
}

function Badge({ status }) {
  const m = STATUS_META[status] || STATUS_META.disabled;
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${m.cls}`}>{m.label}</span>;
}

// ---------------------------------------------------------------------------

function NewUserForm({ onCreated, onCancel }) {
  const { token } = useAuth();
  const [form, setForm] = useState({ fullName: "", username: "", email: "", role: "lecteur", password: generatePassword() });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: typeof e === "string" ? e : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const { user } = await createUser(token, form);
      onCreated(user, form.password);
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-navy/20 bg-paper p-5 shadow-sm">
      <h2 className="mb-3 text-base font-semibold text-ink">Nouveau compte</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nom complet">
          <input value={form.fullName} onChange={set("fullName")} className={inputClass} />
        </Field>
        <Field label="Identifiant">
          <input value={form.username} onChange={set("username")} required className={inputClass} />
        </Field>
        <Field label="Adresse e-mail (facultative)">
          <input type="email" value={form.email} onChange={set("email")} className={inputClass} />
        </Field>
        <Field label="Rôle">
          <select value={form.role} onChange={set("role")} className={inputClass}>
            {Object.entries(ROLE_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Mot de passe provisoire" hint={`${PASSWORD_HINT} L'utilisateur devra le changer à sa première connexion.`}>
          <div className="flex gap-2">
            <div className="flex-1">
              <PasswordInput value={form.password} onChange={set("password")} autoComplete="new-password" />
            </div>
            <button type="button" onClick={() => setForm((f) => ({ ...f, password: generatePassword() }))} className="mt-1 rounded-lg border border-line px-3 text-xs text-ink hover:bg-canvas">
              Générer
            </button>
          </div>
        </Field>
      </div>
      <div className="mt-3">
        <Message msg={msg} />
      </div>
      <div className="mt-4 flex gap-2">
        <button disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-50">
          <UserPlus size={16} /> {busy ? "Création…" : "Créer le compte"}
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:bg-canvas">
          Annuler
        </button>
      </div>
    </form>
  );
}

function ResetPasswordDialog({ user, onClose, onDone }) {
  const { token } = useAuth();
  const [password, setPassword] = useState(generatePassword);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await resetUserPassword(token, user.id, password);
      onDone(`Mot de passe de « ${user.username} » réinitialisé. Mot de passe provisoire à lui transmettre : ${password}`);
    } catch (err) {
      setMsg({ type: "error", text: err.message });
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy/40 px-4" role="dialog" aria-modal="true" aria-label="Réinitialiser le mot de passe">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-paper p-6 shadow-xl">
        <h2 className="text-base font-semibold text-ink">Réinitialiser le mot de passe</h2>
        <p className="mb-3 mt-1 text-sm text-inkmuted">
          Compte <strong>{user.username}</strong>. Ses sessions ouvertes seront fermées et il devra choisir un nouveau mot de passe à la prochaine connexion.
        </p>
        <Field label="Mot de passe provisoire" hint={PASSWORD_HINT}>
          <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
        </Field>
        <div className="mt-3">
          <Message msg={msg} />
        </div>
        <div className="mt-4 flex gap-2">
          <button disabled={busy} className="rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-50">
            {busy ? "…" : "Réinitialiser"}
          </button>
          <button type="button" onClick={onClose} className="rounded-lg border border-line px-4 py-2 text-sm text-ink hover:bg-canvas">
            Annuler
          </button>
        </div>
      </form>
    </div>
  );
}

function UserRow({ u, me, onChanged, onError, onReset }) {
  const { token } = useAuth();
  const self = u.id === me.id;
  const act = async (fn, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    try {
      await fn();
      await onChanged();
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <tr className="border-t border-line align-top">
      <td className="px-3 py-3">
        <p className="font-medium text-ink">
          {u.fullName || u.username} {self && <span className="text-xs text-inkmuted">(vous)</span>}
        </p>
        <p className="text-xs text-inkmuted">
          {u.username}
          {u.email && <> · {u.email}</>}
        </p>
      </td>
      <td className="px-3 py-3">
        <select
          value={u.role}
          disabled={self}
          onChange={(e) => act(() => updateUser(token, u.id, { role: e.target.value }))}
          className="rounded-lg border border-line px-2 py-1 text-sm disabled:bg-canvas"
          aria-label={`Rôle de ${u.username}`}
        >
          {Object.entries(ROLE_LABELS).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1">
          <Badge status={u.status} />
          {u.locked && <span className="rounded-full bg-previsions/10 px-2 py-0.5 text-[11px] font-medium text-previsions">Verrouillé</span>}
          {u.mustChangePassword && u.status === "active" && <span className="rounded-full bg-canvas px-2 py-0.5 text-[11px] text-inkmuted">Mot de passe provisoire</span>}
        </div>
      </td>
      <td className="px-3 py-3 text-xs text-inkmuted">{u.lastLoginAt ? fmtDateTimeLong(u.lastLoginAt) : "Jamais"}</td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap justify-end gap-1.5">
          {u.status === "pending" && (
            <>
              <button onClick={() => act(() => updateUser(token, u.id, { status: "active" }))} className="inline-flex items-center gap-1 rounded-lg bg-pluies px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90">
                <Check size={13} /> Valider
              </button>
              <button
                onClick={() => act(() => deleteUser(token, u.id), `Refuser et supprimer la demande de « ${u.username} » ?`)}
                className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-canvas"
              >
                <X size={13} /> Refuser
              </button>
            </>
          )}
          {u.locked && (
            <button onClick={() => act(() => updateUser(token, u.id, { unlock: true }))} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-canvas">
              <Unlock size={13} /> Déverrouiller
            </button>
          )}
          {!self && u.status === "active" && (
            <button
              onClick={() => act(() => updateUser(token, u.id, { status: "disabled" }), `Désactiver le compte « ${u.username} » ? Il sera déconnecté immédiatement.`)}
              className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-canvas"
            >
              Désactiver
            </button>
          )}
          {u.status === "disabled" && (
            <button onClick={() => act(() => updateUser(token, u.id, { status: "active" }))} className="rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-canvas">
              Réactiver
            </button>
          )}
          {u.status !== "pending" && (
            <button onClick={() => onReset(u)} className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs text-ink hover:bg-canvas" title="Réinitialiser le mot de passe">
              <KeyRound size={13} />
            </button>
          )}
          {!self && u.status !== "pending" && (
            <button
              onClick={() => act(() => deleteUser(token, u.id), `Supprimer définitivement le compte « ${u.username} » ? Cette action est irréversible.`)}
              className="inline-flex items-center gap-1 rounded-lg border border-previsions/30 px-2.5 py-1.5 text-xs text-previsions hover:bg-previsions/10"
              title="Supprimer le compte"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
}

function AuditLog() {
  const { token } = useAuth();
  const [entries, setEntries] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getAudit(token, 100)
      .then((d) => setEntries(d.entries))
      .catch((e) => setError(e.message));
  }, [token]);

  if (error) return <p className="text-sm text-previsions">{error}</p>;
  if (!entries) return <p className="text-sm text-inkmuted">Chargement…</p>;
  if (!entries.length) return <p className="text-sm text-inkmuted">Aucune entrée pour l'instant.</p>;

  return (
    <div className="max-h-96 overflow-y-auto rounded-xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-canvas text-xs uppercase tracking-wide text-inkmuted">
          <tr>
            <th className="px-3 py-2">Date</th>
            <th className="px-3 py-2">Action</th>
            <th className="px-3 py-2">Par</th>
            <th className="px-3 py-2">Compte concerné</th>
            <th className="px-3 py-2">Détails</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className="border-t border-line">
              <td className="whitespace-nowrap px-3 py-2 text-xs text-inkmuted">{fmtDateTimeLong(e.time)}</td>
              <td className={`px-3 py-2 ${e.action === "login_failed" ? "text-previsions" : "text-ink"}`}>{ACTION_LABELS[e.action] || e.action}</td>
              <td className="px-3 py-2 text-ink">{e.actor || "—"}</td>
              <td className="px-3 py-2 text-ink">{e.target || "—"}</td>
              <td className="px-3 py-2 text-xs text-inkmuted">
                {e.details || ""}
                {e.ip && <span className="ml-1 opacity-70">({e.ip})</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UsersContent() {
  const { token, user: me } = useAuth();
  const [users, setUsers] = useState(null);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [resetting, setResetting] = useState(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [tab, setTab] = useState("users");

  const load = useCallback(async () => {
    try {
      setUsers((await listUsers(token)).users);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const pending = users?.filter((u) => u.status === "pending").length || 0;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users || [])
      .filter((u) => filter === "all" || u.status === filter || u.role === filter)
      .filter((u) => !q || `${u.username} ${u.fullName} ${u.email}`.toLowerCase().includes(q));
  }, [users, query, filter]);

  const tabClass = (t) => `inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm ${tab === t ? "bg-navy text-white" : "text-inkmuted hover:text-ink"}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-ink">Utilisateurs</h1>
          <p className="text-sm text-inkmuted">Comptes, rôles et accès au portail. Les changements de rôle ou de statut prennent effet immédiatement.</p>
        </div>
        <button onClick={() => setShowForm(true)} className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy2">
          <UserPlus size={16} /> Nouveau compte
        </button>
      </div>

      <div className="flex gap-1">
        <button className={tabClass("users")} onClick={() => setTab("users")}>
          <Users size={15} /> Comptes {pending > 0 && <span className="rounded-full bg-houles px-1.5 text-[11px] text-white">{pending}</span>}
        </button>
        <button className={tabClass("audit")} onClick={() => setTab("audit")}>
          <History size={15} /> Journal d'activité
        </button>
      </div>

      {error && <Message msg={{ type: "error", text: error }} />}
      {notice && (
        <div className="flex items-start justify-between gap-3 rounded-lg bg-pluies/10 px-4 py-3 text-sm text-pluies" role="status">
          <span className="break-all">{notice}</span>
          <button onClick={() => setNotice(null)} aria-label="Fermer">
            <X size={15} />
          </button>
        </div>
      )}

      {tab === "audit" ? (
        <AuditLog />
      ) : (
        <>
          {showForm && (
            <NewUserForm
              onCancel={() => setShowForm(false)}
              onCreated={async (u, password) => {
                setShowForm(false);
                setNotice(`Compte « ${u.username} » créé. Mot de passe provisoire à lui transmettre : ${password}`);
                await load();
              }}
            />
          )}

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-inkmuted" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher…" className="rounded-lg border border-line py-1.5 pl-8 pr-3 text-sm" aria-label="Rechercher un compte" />
            </div>
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-line px-2 py-1.5 text-sm" aria-label="Filtrer">
              <option value="all">Tous les comptes</option>
              <option value="pending">En attente de validation</option>
              <option value="active">Actifs</option>
              <option value="disabled">Désactivés</option>
              {Object.entries(ROLE_LABELS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}s
                </option>
              ))}
            </select>
          </div>

          {!users ? (
            <p className="text-sm text-inkmuted">Chargement…</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-line bg-paper shadow-sm">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-canvas text-xs uppercase tracking-wide text-inkmuted">
                  <tr>
                    <th className="px-3 py-2">Utilisateur</th>
                    <th className="px-3 py-2">Rôle</th>
                    <th className="px-3 py-2">Statut</th>
                    <th className="px-3 py-2">Dernière connexion</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((u) => (
                    <UserRow key={u.id} u={u} me={me} onChanged={load} onError={setError} onReset={setResetting} />
                  ))}
                  {!shown.length && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-sm text-inkmuted">
                        Aucun compte ne correspond.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="rounded-xl bg-canvas px-4 py-3 text-xs text-inkmuted">
            <strong className="text-ink">Rôles :</strong> <em>Administrateur</em> — tout, y compris Paramètres, Scripts &amp; Tâches et Utilisateurs ·{" "}
            <em>Prévisionniste</em> — consultation et bouton « Actualiser » · <em>Lecteur</em> — consultation seule.
          </div>
        </>
      )}

      {resetting && (
        <ResetPasswordDialog
          user={resetting}
          onClose={() => setResetting(null)}
          onDone={async (text) => {
            setResetting(null);
            setNotice(text);
            await load();
          }}
        />
      )}
    </div>
  );
}

export default function UsersPage() {
  return (
    <RequireAdmin title="Utilisateurs">
      <UsersContent />
    </RequireAdmin>
  );
}
