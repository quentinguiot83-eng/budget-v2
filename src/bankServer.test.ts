import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import handler, { readBankState, signBankState } from "./serverBankHandler.ts";

const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();

test("Connexion bancaire : le retour de la banque est lié à l'utilisateur, l'espace et une durée", () => {
  const now = Date.now();
  const state = signBankState({ u: "user-1", s: "household", b: "Boursorama Banque", exp: now + 60000 }, key);
  assert.deepEqual({ ...readBankState(state, key, now), n: undefined }, { u: "user-1", s: "household", b: "Boursorama Banque", exp: now + 60000, n: undefined });
  assert.equal(readBankState(state, key, now + 120000), null, "lien expiré");
  const [body, mac] = state.split(".");
  const forged = Buffer.from(JSON.stringify({ u: "autre", s: "household", b: "x", exp: now + 60000 })).toString("base64url");
  assert.equal(readBankState(forged + "." + mac, key, now), null, "contenu modifié");
  assert.equal(readBankState(body + "." + mac, generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString(), now), null);
});

test("Connexion bancaire : sans configuration serveur, la fonction reste invisible", async () => {
  let status = 0, body = "";
  const res = { statusCode: 0, setHeader() {}, end(v: string) { status = this.statusCode; body = v; } };
  await handler({ url: "/api/bank?action=status", method: "GET", headers: { authorization: "Bearer x" } } as never, res as never);
  assert.equal(status, 200);
  assert.deepEqual(JSON.parse(body), { enabled: false });
});
