import { Lock, ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { LoginForm } from "./AuthScreens.jsx";

// Protège une page réservée aux administrateurs.
// - administrateur connecté : affiche la page ;
// - autre rôle : message « accès réservé » ;
// - personne de connecté (mode PUBLIC_ACCESS) : formulaire de connexion.
export default function RequireAdmin({ title, children }) {
  const { user, isAdmin } = useAuth();
  if (isAdmin) return children;

  return (
    <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-line bg-paper p-6 shadow-sm">
      <div className="flex items-center gap-2 text-navy">
        {user ? <ShieldAlert size={18} /> : <Lock size={18} />}
        <h1 className="text-lg font-semibold">{title}</h1>
      </div>
      {user ? (
        <p className="mt-2 text-sm text-inkmuted">Cette page est réservée aux administrateurs. Demandez à un administrateur de modifier votre rôle si vous en avez besoin.</p>
      ) : (
        <>
          <p className="mb-4 mt-1 text-sm text-inkmuted">Cette page est réservée aux administrateurs.</p>
          <LoginForm />
        </>
      )}
    </div>
  );
}
