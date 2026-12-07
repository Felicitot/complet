import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getAuthConfig, getMe, login as apiLogin, logout as apiLogout, changeMyPassword } from "../api/authApi.js";
import { setUnauthorizedHandler } from "../api/client.js";

// Session de l'utilisateur connecté.
// Le serveur pose un cookie HttpOnly (utilisé aussi par les images) ; le jeton
// est en plus gardé dans sessionStorage pour l'en-tête Authorization.
const AuthContext = createContext(null);
const KEY = "rivotra.session";

export const ROLE_LABELS = { admin: "Administrateur", previsionniste: "Prévisionniste", lecteur: "Lecteur" };

function readToken() {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const { token, expiresAt } = JSON.parse(raw);
    return Date.parse(expiresAt) > Date.now() ? token : null;
  } catch {
    return null;
  }
}

function storeSession(s) {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify({ token: s.token, expiresAt: s.expiresAt }));
    else sessionStorage.removeItem(KEY);
  } catch {
    /* stockage indisponible : le cookie suffit */
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(readToken);
  const [user, setUser] = useState(null);
  const [config, setConfig] = useState(null);
  const [checking, setChecking] = useState(true);
  const [configError, setConfigError] = useState(null);

  const clear = useCallback(() => {
    storeSession(null);
    setToken(null);
    setUser(null);
  }, []);

  // Au chargement : configuration publique + session éventuelle (cookie ou jeton).
  useEffect(() => {
    (async () => {
      try {
        setConfig(await getAuthConfig());
        try {
          setUser((await getMe(readToken())).user);
        } catch {
          clear();
        }
      } catch (err) {
        setConfigError(err.message);
      } finally {
        setChecking(false);
      }
    })();
  }, [clear]);

  // Session expirée ou révoquée côté serveur : retour à l'écran de connexion.
  useEffect(() => {
    setUnauthorizedHandler(clear);
    return () => setUnauthorizedHandler(null);
  }, [clear]);

  const applySession = useCallback((s) => {
    storeSession(s);
    setToken(s.token);
    setUser(s.user);
  }, []);

  const login = useCallback(async (username, password) => applySession(await apiLogin(username, password)), [applySession]);

  const logout = useCallback(async () => {
    try {
      await apiLogout(token);
    } catch {
      /* déjà expirée */
    }
    clear();
  }, [token, clear]);

  const changePassword = useCallback(
    async (currentPassword, newPassword) => applySession(await changeMyPassword(token, currentPassword, newPassword)),
    [token, applySession]
  );

  const value = useMemo(
    () => ({
      token,
      user,
      config,
      checking,
      configError,
      role: user?.role || null,
      isAdmin: user?.role === "admin",
      canRefresh: user ? user.role !== "lecteur" : Boolean(config?.publicAccess),
      login,
      logout,
      changePassword,
      setUser,
    }),
    [token, user, config, checking, configError, login, logout, changePassword]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
