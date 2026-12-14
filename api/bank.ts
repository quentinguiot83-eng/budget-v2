import type { IncomingMessage, ServerResponse } from "node:http";
import bankHandler from "../server-dist/serverBankHandler.js";

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    return await bankHandler(req, res);
  } catch (error) {
    console.error("wimm_bank_runtime_load_failed", error instanceof Error ? error.name : "UnknownError");
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("Content-Type", "application/json");
    }
    if (!res.writableEnded) res.end(JSON.stringify({ error: "La connexion bancaire n’a pas pu démarrer sur le serveur." }));
  }
}
