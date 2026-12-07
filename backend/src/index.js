import "dotenv/config";
import { createApp } from "./app.js";
import { startScheduler } from "./services/tasks.js";
import { adminConfigured } from "./services/auth.js";
import { initUsers } from "./services/users.js";

const PORT = process.env.PORT || 4000;
const app = createApp();

app.listen(PORT, async () => {
  console.log(`Rivotra backend à l'écoute sur http://localhost:${PORT}`);
  await initUsers();
  if (!adminConfigured()) {
    console.warn("⚠  Aucun compte et ADMIN_PASSWORD non défini : définissez-le pour créer le premier administrateur.");
  } else if (process.env.ADMIN_PASSWORD === "change-me") {
    console.warn("⚠  ADMIN_PASSWORD vaut « change-me » : le mot de passe devra être changé à la première connexion.");
  }
  if (process.env.PUBLIC_ACCESS === "1") console.warn("ℹ  PUBLIC_ACCESS=1 : consultation des guidances sans connexion.");
  if (!process.env.TOKEN_SECRET) console.warn("ℹ  TOKEN_SECRET vide : les utilisateurs devront se reconnecter après chaque redémarrage.");
  if (await startScheduler()) console.log("Planificateur de tâches démarré.");
});
