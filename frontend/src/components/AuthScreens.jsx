import { useState } from "react";
import { Sun, LogIn, UserPlus, KeyRound, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { register } from "../api/authApi.js";

// ---------------------------------------------------------------------------
// Petits éléments de formulaire réutilisés (connexion, Mon compte, Utilisateurs)

export const inputClass = "mt-1 w-full rounded-lg border border-line px-3 py-2 text-sm text-ink focus:border-navy focus:outline-none";

export function Field({ label, hint, children }) {
  return (
    <label className="block text-sm">
      <span className="text-inkmuted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-inkmuted/80">{hint}</span>}
    </label>
  );
}

export function PasswordInput({ value, onChange, autoComplete = "current-password", autoFocus, required = true }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        required={required}
        className={`${inputClass} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-2 top-1/2 mt-0.5 -translate-y-1/2 p-1 text-inkmuted hover:text-ink"
        aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export const PASSWORD_HINT = "8 caractères minimum, avec au moins une lettre et un chiffre.";

export function Message({ msg }) {
  if (!msg) return null;
  const ok = msg.type === "ok";
  return (
    <p role={ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${ok ? "bg-pluies/10 text-pluies" : "bg-previsions/10 text-previsions"}`}>
      {msg.text}
    </p>
  );
}

function AuthShell({ children, subtitle }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-center gap-3 text-navy">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-navy text-yellow-300">
            <Sun size={22} />
          </span>
          <div className="leading-tight">
            <p className="font-display text-xl font-semibold">Météo Madagascar</p>
            <p className="text-xs uppercase tracking-wide text-inkmuted">{subtitle}</p>
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-paper p-6 shadow-sm">{children}</div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Formulaire de connexion (identifiant + mot de passe)

export function LoginForm({ onDone }) {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await login(username, password);
      onDone?.();
    } catch (err) {
      setMsg({ type: "error", text: err.status === 429 ? `Trop de tentatives : réessayez dans ${err.retryAfter || 60} s.` : err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Identifiant">
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus required className={inputClass} />
      </Field>
      <Field label="Mot de passe">
        <PasswordInput value={password} onChange={setPassword} />
      </Field>
      <Message msg={msg} />
      <button disabled={busy || !username || !password} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-50">
        <LogIn size={16} /> {busy ? "Connexion…" : "Se connecter"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Demande de création de compte (validée ensuite par un administrateur)

function RegisterForm({ onDone }) {
  const [form, setForm] = useState({ fullName: "", username: "", email: "", password: "", confirm: "" });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: typeof v === "string" ? v : v.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) return setMsg({ type: "error", text: "Les deux mots de passe ne correspondent pas." });
    setBusy(true);
    setMsg(null);
    try {
      const res = await register({ fullName: form.fullName, username: form.username, email: form.email, password: form.password });
      onDone(res.message);
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Nom complet">
        <input value={form.fullName} onChange={set("fullName")} autoComplete="name" required className={inputClass} />
      </Field>
      <Field label="Identifiant" hint="3 à 32 caractères : lettres minuscules, chiffres, « . », « _ », « - ».">
        <input value={form.username} onChange={set("username")} autoComplete="username" required className={inputClass} />
      </Field>
      <Field label="Adresse e-mail (facultative)">
        <input type="email" value={form.email} onChange={set("email")} autoComplete="email" className={inputClass} />
      </Field>
      <Field label="Mot de passe" hint={PASSWORD_HINT}>
        <PasswordInput value={form.password} onChange={set("password")} autoComplete="new-password" />
      </Field>
      <Field label="Confirmer le mot de passe">
        <PasswordInput value={form.confirm} onChange={set("confirm")} autoComplete="new-password" />
      </Field>
      <Message msg={msg} />
      <button disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-navy px-4 py-2.5 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-50">
        <UserPlus size={16} /> {busy ? "Envoi…" : "Envoyer la demande"}
      </button>
    </form>
  );
}

export function LoginPage() {
  const { config } = useAuth();
  const [tab, setTab] = useState("login");
  const [notice, setNotice] = useState(null);
  const tabClass = (t) => `flex-1 rounded-lg px-3 py-2 text-sm font-medium ${tab === t ? "bg-navy text-white" : "text-inkmuted hover:text-ink"}`;

  return (
    <AuthShell subtitle="Portail des guidances de prévision">
      {config?.registrationOpen && (
        <div className="mb-5 flex gap-1 rounded-xl bg-canvas p-1" role="tablist">
          <button role="tab" aria-selected={tab === "login"} className={tabClass("login")} onClick={() => setTab("login")}>
            Connexion
          </button>
          <button role="tab" aria-selected={tab === "register"} className={tabClass("register")} onClick={() => setTab("register")}>
            Demander un compte
          </button>
        </div>
      )}
      {notice && <div className="mb-4"><Message msg={{ type: "ok", text: notice }} /></div>}
      {tab === "login" ? (
        <LoginForm />
      ) : (
        <RegisterForm
          onDone={(m) => {
            setNotice(m);
            setTab("login");
          }}
        />
      )}
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// Changement de mot de passe (obligatoire à la 1re connexion ou depuis Mon compte)

export function ChangePasswordForm({ onDone, submitLabel = "Changer le mot de passe" }) {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (next !== confirm) return setMsg({ type: "error", text: "Les deux nouveaux mots de passe ne correspondent pas." });
    setBusy(true);
    setMsg(null);
    try {
      await changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setMsg({ type: "ok", text: "Mot de passe modifié. Vos autres sessions ont été déconnectées." });
      onDone?.();
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Mot de passe actuel">
        <PasswordInput value={current} onChange={setCurrent} />
      </Field>
      <Field label="Nouveau mot de passe" hint={PASSWORD_HINT}>
        <PasswordInput value={next} onChange={setNext} autoComplete="new-password" />
      </Field>
      <Field label="Confirmer le nouveau mot de passe">
        <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" />
      </Field>
      <Message msg={msg} />
      <button disabled={busy || !current || !next} className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-50">
        <KeyRound size={16} /> {busy ? "Enregistrement…" : submitLabel}
      </button>
    </form>
  );
}

function ForcePasswordChange() {
  const { user, logout } = useAuth();
  return (
    <AuthShell subtitle="Sécurité du compte">
      <h1 className="text-lg font-semibold text-ink">Bonjour {user.fullName || user.username}</h1>
      <p className="mb-4 mt-1 text-sm text-inkmuted">Pour des raisons de sécurité, choisissez un nouveau mot de passe avant d'accéder au portail.</p>
      <ChangePasswordForm submitLabel="Valider et continuer" />
      <button onClick={logout} className="mt-4 text-sm text-inkmuted underline hover:text-ink">
        Se déconnecter
      </button>
    </AuthShell>
  );
}

// ---------------------------------------------------------------------------
// Point d'entrée : affiche le portail seulement si l'accès est autorisé.

export function AuthGate({ children }) {
  const { checking, config, configError, user } = useAuth();

  if (checking) return <div className="flex min-h-screen items-center justify-center text-sm text-inkmuted">Chargement…</div>;

  if (configError)
    return (
      <AuthShell subtitle="Portail des guidances de prévision">
        <p className="font-semibold text-previsions">Impossible de contacter le serveur.</p>
        <p className="mt-1 text-sm text-inkmuted">{configError} — vérifiez que le backend tourne bien et que VITE_API_URL pointe dessus.</p>
        <button onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-navy px-4 py-2 text-sm text-white">
          Réessayer
        </button>
      </AuthShell>
    );

  if (!config.configured && !config.publicAccess)
    return (
      <AuthShell subtitle="Configuration requise">
        <p className="text-sm text-ink">
          Aucun compte n'existe encore. Définissez <code className="rounded bg-canvas px-1">ADMIN_PASSWORD</code> dans le fichier <code className="rounded bg-canvas px-1">.env</code> du backend puis redémarrez-le : le compte administrateur initial sera créé automatiquement.
        </p>
      </AuthShell>
    );

  if (user?.mustChangePassword) return <ForcePasswordChange />;
  if (!user && !config.publicAccess) return <LoginPage />;
  return children;
}
