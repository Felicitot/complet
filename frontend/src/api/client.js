// Client HTTP générique : base d'URL, jeton administrateur, erreurs lisibles.
export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

export class ApiError extends Error {
  constructor(message, status, retryAfter, code) {
    super(message);
    this.status = status;
    this.code = code || null;
    this.retryAfter = retryAfter ? Number(retryAfter) : null;
  }
}

// Appelé quand le serveur répond 401 (session expirée ou révoquée) : le
// contexte d'authentification renvoie alors vers l'écran de connexion.
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

export async function request(path, { method = "GET", body, token } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      // Envoie le cookie de session HttpOnly (aussi utilisé par les <img>).
      credentials: "include",
      headers: {
        // En-tête anti-CSRF exigé par le serveur pour les écritures via cookie.
        "X-Requested-With": "rivotra",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Impossible de joindre le serveur.", 0);
  }
  if (res.status === 204) return null;
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* réponse sans JSON */
  }
  if (res.status === 401 && onUnauthorized && !path.startsWith("/auth/login") && !path.startsWith("/auth/me/password")) onUnauthorized();
  if (!res.ok) throw new ApiError(data?.message || `Erreur HTTP ${res.status}`, res.status, res.headers.get("Retry-After"), data?.code);
  return data;
}
