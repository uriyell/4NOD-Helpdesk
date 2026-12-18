import { createServer } from "node:http";
import { app } from "./app.js";
import { initSocket } from "./socket.js";
import { config } from "./config.js";

const httpServer = createServer(app);
initSocket(httpServer);

httpServer.listen(config.PORT, () =>
  console.log(`Serveur démarré : http://localhost:${config.PORT}`),
);
