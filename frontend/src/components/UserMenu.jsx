import { useEffect, useRef, useState } from "react";
import { LogIn, LogOut, UserCircle, Users } from "lucide-react";
import { useAuth, ROLE_LABELS } from "../context/AuthContext.jsx";

const initials = (u) =>
  (u.fullName || u.username)
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

// Menu utilisateur dans l'en-tête : nom, rôle, Mon compte, déconnexion.
export default function UserMenu() {
  const { user, isAdmin, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // Mode consultation publique : simple lien de connexion.
  if (!user)
    return (
      <a href="#/compte" className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/20">
        <LogIn size={16} /> <span className="hidden sm:inline">Connexion</span>
      </a>
    );

  const item = "flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-ink hover:bg-canvas";

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-sm font-semibold hover:bg-white/25"
        title={`${user.fullName || user.username} — ${ROLE_LABELS[user.role] || user.role}`}
      >
        {initials(user)}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-xl border border-line bg-paper py-1 text-ink shadow-lg">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-sm font-semibold">{user.fullName || user.username}</p>
            <p className="truncate text-xs text-inkmuted">
              {user.username} · {ROLE_LABELS[user.role] || user.role}
            </p>
          </div>
          <a role="menuitem" href="#/compte" onClick={() => setOpen(false)} className={item}>
            <UserCircle size={16} /> Mon compte
          </a>
          {isAdmin && (
            <a role="menuitem" href="#/utilisateurs" onClick={() => setOpen(false)} className={item}>
              <Users size={16} /> Gérer les utilisateurs
            </a>
          )}
          <button role="menuitem" onClick={logout} className={`${item} border-t border-line text-previsions`}>
            <LogOut size={16} /> Se déconnecter
          </button>
        </div>
      )}
    </div>
  );
}
