import type { IncomingMessage, ServerResponse } from "node:http";
import { createHash, createHmac, createSign, randomUUID, timingSafeEqual } from "node:crypto";
import { BANK_SYNC_SCOPES, bankSyncFrom, enableBankingRows, isBankCardAccount, pickBankBalance, type BankSyncScope, type EnableBankingBalance, type EnableBankingTransaction } from "./bankSync.ts";

/** Connexion bancaire en lecture seule via Enable Banking.
 * - Réservée aux comptes listés dans WIMM_BANK_OWNER_IDS (pas proposée aux autres foyers).
 * - La clé privée de l'application reste sur Vercel ; le navigateur ne reçoit jamais
 *   l'identifiant de session bancaire, seulement des lignes de relevé à valider.
 */
const API = "https://api.enablebanking.com";
/** target : compte Wimm associé (id du compte foyer, ou "personal") ; hash : identifiant stable entre deux autorisations. */
type Account = { uid: string; name: string; hash?: string; target?: string };
type Connection = { scope: BankSyncScope; aspsp: string; sessionId: string; validUntil: string; accounts: Account[] };

const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64url");
function equal(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
function privateKey() {
  return (process.env.WIMM_BANK_PRIVATE_KEY || "").replace(/\\n/g, "\n").trim();
}
function jwt(appId: string, key: string) {
  const iat = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ typ: "JWT", alg: "RS256", kid: appId }));
  const body = b64url(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat, exp: iat + 3600 }));
  const signature = createSign("RSA-SHA256").update(head + "." + body).sign(key);
  return head + "." + body + "." + b64url(signature);
}
/** L'état OAuth est signé : il lie le retour de la banque à l'utilisateur et à l'espace. */
function stateSecret(key: string) { return createHash("sha256").update("wimm-bank-state:" + key).digest(); }
export function signBankState(payload: { u: string; s: BankSyncScope; b: string; exp: number }, key: string) {
  const body = b64url(JSON.stringify({ ...payload, n: randomUUID() }));
  return body + "." + createHmac("sha256", stateSecret(key)).update(body).digest("base64url");
}
export function readBankState(state: string, key: string, now = Date.now()) {
  const [body, mac] = String(state || "").split(".");
  if (!body || !mac || !equal(mac, createHmac("sha256", stateSecret(key)).update(body).digest("base64url"))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { u: string; s: BankSyncScope; b: string; exp: number };
    return p.exp > now && BANK_SYNC_SCOPES.includes(p.s) && typeof p.u === "string" && typeof p.b === "string" ? p : null;
  } catch { return null; }
}
async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  let size = 0; const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 10000) throw Error("payload_too_large");
    chunks.push(chunk as Buffer);
  }
  if (!chunks.length) return {};
  const v = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function accountName(a: { details?: string; product?: string; name?: string; account_id?: { iban?: string } }) {
  const iban = a.account_id?.iban ? "•••• " + a.account_id.iban.slice(-4) : "";
  return [a.details || a.product || "Compte", iban].filter(Boolean).join(" ").slice(0, 80);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Type", "application/json");
  const respond = (status: number, data: object) => { res.statusCode = status; res.end(JSON.stringify(data)); };
  const action = new URL(req.url || "/", "https://wimm.invalid").searchParams.get("action") || "status";
  const appId = process.env.WIMM_BANK_APP_ID || "";
  const key = privateKey();
  const owners = (process.env.WIMM_BANK_OWNER_IDS || "").split(",").map(v => v.trim()).filter(Boolean);
  const url = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const redirectUrl = process.env.WIMM_BANK_REDIRECT_URL ||
    `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "wimm-budget.vercel.app"}/banque/retour`;
  const configured = !!(appId && key.includes("PRIVATE KEY") && owners.length && url && anonKey && serviceKey);
  if (!["status", "banks", "balances", "start", "finish", "sync", "map", "disconnect"].includes(action)) return respond(404, { error: "Action introuvable" });
  if (req.method !== (["status", "banks", "balances"].includes(action) ? "GET" : "POST")) return respond(405, { error: "Méthode non autorisée" });
  const authorization = req.headers.authorization || "";
  if (!configured || !authorization.startsWith("Bearer ")) return respond(200, { enabled: false });
  try {
    const auth = await fetch(url + "/auth/v1/user", { headers: { apikey: anonKey!, Authorization: authorization }, signal: AbortSignal.timeout(10000) });
    if (!auth.ok) return respond(401, { error: "Connexion requise" });
    const userId = String((await auth.json()).id || "");
    // Fonction non proposée aux autres utilisateurs : même réponse que si elle n'existait pas.
    if (!userId || !owners.includes(userId)) return respond(200, { enabled: false });

    const db = async (name: string, args: object) => {
      const r = await fetch(url + "/rest/v1/rpc/" + name, { method: "POST", headers: {
        apikey: serviceKey!, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json",
      }, body: JSON.stringify(args), signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw Error("bank_database_error");
      return r.json();
    };
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    // Les en-têtes PSU signalent à la banque que l'utilisateur est présent :
    // la synchro manuelle ne consomme pas le quota de 4 lectures quotidiennes en arrière-plan.
    const psu: Record<string, string> = {
      ...(forwarded ? { "Psu-Ip-Address": forwarded } : {}),
      ...(req.headers["user-agent"] ? { "Psu-User-Agent": String(req.headers["user-agent"]).slice(0, 300) } : {}),
    };
    const eb = async (path: string, init: { method?: string; body?: object; headers?: Record<string, string> } = {}) => {
      const r = await fetch(API + path, { method: init.method || "GET", headers: {
        Authorization: "Bearer " + jwt(appId, key), Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers || {}),
      }, body: init.body ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(20000) });
      const data = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, data };
    };
    // Les cartes déjà enregistrées par une ancienne connexion sont masquées elles aussi.
    const connections = async () => (await db("budget_bank_connections", { p_user: userId }) as Connection[])
      .map(c => ({ ...c, accounts: c.accounts.filter(a => !isBankCardAccount({ name: a.name })) }));
    const pub = (c: Connection) => ({ scope: c.scope, aspsp: c.aspsp, validUntil: c.validUntil,
      expired: Date.parse(c.validUntil) <= Date.now(), accounts: c.accounts.map(a => ({ uid: a.uid, name: a.name, target: a.target || "" })) });

    if (action === "status") return respond(200, { enabled: true, connections: (await connections()).map(pub) });

    if (action === "banks") {
      const r = await eb("/aspsps?country=FR&service=AIS");
      if (!r.ok) return respond(502, { error: "Liste des banques indisponible. Réessaie plus tard." });
      const banks = ((r.data as { aspsps?: { name: string }[] }).aspsps || []).map(a => a.name).filter(Boolean).sort((a, b) => a.localeCompare(b, "fr"));
      return respond(200, { banks });
    }

    if (action === "balances") {
      // Soldes réels des comptes associés à un compte Wimm, pour détecter les écarts.
      const balances: { scope: BankSyncScope; uid: string; name: string; target: string; amount: number; type: string; date: string }[] = [];
      for (const c of await connections()) {
        if (Date.parse(c.validUntil) <= Date.now()) continue;
        for (const a of c.accounts.filter(x => x.target)) {
          const r = await eb(`/accounts/${encodeURIComponent(a.uid)}/balances`, { headers: psu });
          if (r.status === 429) return respond(429, { error: "La banque limite le nombre de vérifications. Réessaie plus tard." });
          const picked = r.ok ? pickBankBalance(((r.data as { balances?: EnableBankingBalance[] }).balances) || []) : null;
          if (picked) balances.push({ scope: c.scope, uid: a.uid, name: a.name, target: a.target!, ...picked });
        }
      }
      return respond(200, { checkedAt: new Date().toISOString(), balances });
    }

    const body = await readJson(req);
    const scope = body.scope as BankSyncScope;

    if (action === "start") {
      const bank = String(body.bank || "").slice(0, 120);
      if (!BANK_SYNC_SCOPES.includes(scope) || !bank) return respond(400, { error: "Banque ou espace invalide." });
      const list = await eb("/aspsps?country=FR&service=AIS");
      const aspsp = ((list.data as { aspsps?: { name: string; maximum_consent_validity?: number }[] }).aspsps || []).find(a => a.name === bank);
      if (!aspsp) return respond(400, { error: "Banque introuvable." });
      const seconds = Math.min(aspsp.maximum_consent_validity || 7776000, 180 * 86400) - 3600;
      const r = await eb("/auth", { method: "POST", body: {
        access: { valid_until: new Date(Date.now() + seconds * 1000).toISOString() },
        aspsp: { name: bank, country: "FR" }, redirect_url: redirectUrl,
        psu_type: body.business === true ? "business" : "personal", language: "fr",
        state: signBankState({ u: userId, s: scope, b: bank, exp: Date.now() + 30 * 60000 }, key),
      } });
      const link = (r.data as { url?: string }).url;
      if (!r.ok || !link || !link.startsWith("https://")) return respond(502, { error: "La banque n’a pas pu être contactée. Réessaie plus tard." });
      return respond(200, { url: link });
    }

    if (action === "finish") {
      const state = readBankState(String(body.state || ""), key);
      if (!state || state.u !== userId) return respond(400, { error: "Lien de retour expiré. Recommence la connexion depuis Wimm." });
      const r = await eb("/sessions", { method: "POST", body: { code: String(body.code || "").slice(0, 500) } });
      const session = r.data as { session_id?: string; access?: { valid_until?: string }; accounts?: { uid?: string; identification_hash?: string; cash_account_type?: string; details?: string; product?: string; name?: string; account_id?: { iban?: string } }[] };
      if (!r.ok || !session.session_id) return respond(502, { error: "La banque n’a pas confirmé l’accès. Recommence la connexion." });
      // Une reconnexion garde l'association avec les comptes Wimm (même identifiant stable).
      const before = (await connections()).find(c => c.scope === state.s)?.accounts || [];
      const accounts: Account[] = (session.accounts || []).filter(a => a.uid && !isBankCardAccount(a)).slice(0, 20).map(a => {
        const hash = typeof a.identification_hash === "string" ? a.identification_hash.slice(0, 200) : undefined;
        const target = hash ? before.find(x => x.hash === hash)?.target : undefined;
        return { uid: a.uid!, name: accountName(a), ...(hash ? { hash } : {}), ...(target ? { target } : {}) };
      });
      const previous = await db("budget_bank_connection_save", { p_user: userId, p_scope: state.s, p_aspsp: state.b,
        p_session: session.session_id, p_valid_until: session.access?.valid_until || new Date(Date.now() + 90 * 86400000).toISOString(), p_accounts: accounts });
      if (typeof previous === "string" && previous) await eb("/sessions/" + encodeURIComponent(previous), { method: "DELETE", headers: psu });
      return respond(200, { scope: state.s, aspsp: state.b, accounts: accounts.length });
    }

    if (!BANK_SYNC_SCOPES.includes(scope)) return respond(400, { error: "Espace invalide." });
    const connection = (await connections()).find(c => c.scope === scope);

    if (action === "disconnect") {
      const removed = await db("budget_bank_connection_delete", { p_user: userId, p_scope: scope });
      if (typeof removed === "string" && removed) await eb("/sessions/" + encodeURIComponent(removed), { method: "DELETE", headers: psu });
      return respond(200, { ok: true });
    }

    if (action === "map") {
      if (!connection) return respond(404, { error: "Aucune banque connectée pour cet espace." });
      const uid = String(body.uid || ""), target = String(body.target || "").slice(0, 80);
      if (!connection.accounts.some(a => a.uid === uid)) return respond(400, { error: "Compte bancaire introuvable." });
      if (scope === "personal" && target && target !== "personal") return respond(400, { error: "Association invalide." });
      // Un compte Wimm ne peut suivre qu'un seul compte bancaire.
      const accounts = connection.accounts.map(a => a.uid === uid ? { ...a, target: target || undefined }
        : target && a.target === target ? { ...a, target: undefined } : a);
      await db("budget_bank_connection_save", { p_user: userId, p_scope: scope, p_aspsp: connection.aspsp,
        p_session: connection.sessionId, p_valid_until: connection.validUntil, p_accounts: accounts });
      return respond(200, { ok: true });
    }

    // action === "sync"
    if (!connection) return respond(404, { error: "Aucune banque connectée pour cet espace." });
    if (Date.parse(connection.validUntil) <= Date.now()) return respond(409, { error: "L’accès à ta banque a expiré. Reconnecte-la dans Réglages." , expired: true });
    const todayIso = new Date().toISOString().slice(0, 10);
    const from = bankSyncFrom(todayIso, typeof body.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.from) ? body.from : undefined);
    const result: { uid: string; name: string; rows: ReturnType<typeof enableBankingRows> }[] = [];
    for (const account of connection.accounts) {
      const all: EnableBankingTransaction[] = [];
      let continuation = "";
      for (let page = 0; page < 20; page++) {
        const q = new URLSearchParams({ date_from: from, ...(continuation ? { continuation_key: continuation } : {}) });
        const r = await eb(`/accounts/${encodeURIComponent(account.uid)}/transactions?` + q, { headers: psu });
        if (r.status === 401 || r.status === 403 || r.status === 404 || r.status === 422)
          return respond(409, { error: "La banque demande une nouvelle autorisation. Reconnecte-la dans Réglages.", expired: true });
        if (r.status === 429) return respond(429, { error: "La banque limite le nombre de synchronisations. Réessaie plus tard." });
        if (!r.ok) return respond(502, { error: "La banque ne répond pas. Réessaie dans quelques minutes." });
        const data = r.data as { transactions?: EnableBankingTransaction[]; continuation_key?: string | null };
        all.push(...(data.transactions || []));
        continuation = data.continuation_key || "";
        if (!continuation || all.length > 5000) break;
      }
      result.push({ uid: account.uid, name: account.name, rows: enableBankingRows(all, todayIso).filter(r => r.date >= from).slice(0, 2500) });
    }
    return respond(200, { aspsp: connection.aspsp, from, accounts: result });
  } catch {
    console.error("wimm_bank_failed", { action });
    return respond(503, { error: "Connexion bancaire momentanément indisponible. Réessaie plus tard." });
  }
}
