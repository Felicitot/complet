import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { AppDataProvider } from "./context/AppDataContext.jsx";
import { AuthGate } from "./components/AuthScreens.jsx";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <AuthProvider>
      {/* Écran de connexion tant que l'utilisateur n'est pas authentifié. */}
      <AuthGate>
        <AppDataProvider>
          <App />
        </AppDataProvider>
      </AuthGate>
    </AuthProvider>
  </React.StrictMode>
);
