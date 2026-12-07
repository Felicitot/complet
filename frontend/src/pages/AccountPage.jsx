import { useState } from "react";
import { Save, UserCircle } from "lucide-react";
import { useAuth, ROLE_LABELS } from "../context/AuthContext.jsx";
import { updateMe } from "../api/authApi.js";
import { Field, Message, ChangePasswordForm, inputClass, LoginForm } from "../components/AuthScreens.jsx";
import { fmtDateTimeLong } from "../lib/format.js";

function ProfileForm() {
  const { token, user, setUser } = useAuth();
  const [fullName, setFullName] = useState(user.fullName || "");
  const [email, setEmail] = useState(user.email || "");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const dirty = fullName !== (user.fullName || "") || email !== (user.email || "");

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await updateMe(token, { fullName, email });
      setUser(res.user);
      setMsg({ type: "ok", text: "Profil enregistré." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <Field label="Nom complet">
        <input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" className={inputClass} />
      </Field>
      <Field label="Adresse e-mail">
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className={inputClass} />
      </Field>
      <Message msg={msg} />
      <button disabled={busy || !dirty} className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-medium text-white hover:bg-navy2 disabled:opacity-40">
        <Save size={16} /> {busy ? "Enregistrement…" : "Enregistrer"}
      </button>
    </form>
  );
}

export default function AccountPage() {
  const { user } = useAuth();

  if (!user)
    return (
      <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-line bg-paper p-6 shadow-sm">
        <h1 className="mb-4 text-lg font-semibold text-navy">Connexion</h1>
        <LoginForm />
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <UserCircle size={40} className="text-navy" />
        <div>
          <h1 className="font-display text-2xl text-ink">Mon compte</h1>
          <p className="text-sm text-inkmuted">
            {user.username} · {ROLE_LABELS[user.role] || user.role}
            {user.lastLoginAt && <> · dernière connexion le {fmtDateTimeLong(user.lastLoginAt)}</>}
          </p>
        </div>
      </div>

      <section className="rounded-2xl border border-line bg-paper p-5 shadow-sm">
        <h2 className="mb-3 text-base font-semibold text-ink">Profil</h2>
        <ProfileForm />
      </section>

      <section className="rounded-2xl border border-line bg-paper p-5 shadow-sm">
        <h2 className="text-base font-semibold text-ink">Mot de passe</h2>
        <p className="mb-3 text-sm text-inkmuted">Après le changement, vos sessions ouvertes sur d'autres appareils sont déconnectées.</p>
        <ChangePasswordForm />
      </section>
    </div>
  );
}
