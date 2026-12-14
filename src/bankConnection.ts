import { useEffect, useState } from "react";
import { api } from "./api";
import type { BankBalanceCheck, BankSyncScope, SyncedBankRow } from "./bankSync";

/** Client de la connexion bancaire (lecture seule). Aucune donnée bancaire n'est
 * gardée dans le navigateur : les lignes reçues passent directement au rapprochement.
 */
export type BankConnectionInfo = {
  scope: BankSyncScope; aspsp: string; validUntil: string; expired: boolean;
  /** target : compte Wimm suivi (id d'un compte du foyer, ou "personal"). */
  accounts: { uid: string; name: string; target: string }[];
};
export type BankStatus = { enabled: boolean; connections: BankConnectionInfo[] };
export type BankSyncResult = { aspsp: string; from: string; accounts: { uid: string; name: string; rows: SyncedBankRow[] }[] };

export const BANK_RETURN_PATH = "/banque/retour";
export const bankReturnPending = typeof location !== "undefined" && location.pathname === BANK_RETURN_PATH;
const demoEnabled = typeof location !== "undefined" && new URLSearchParams(location.search).get("demo") === "1";
const AUTOSYNC_KEY = "wimm-bank-autosync";

export async function bankCall<T>(action: string, body?: object): Promise<T> {
  const { data } = await api.auth.getSession();
  if (!data.session) throw Error("Connexion requise.");
  const response = await fetch("/api/bank?action=" + action, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${data.session.access_token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(result.error || "Connexion bancaire indisponible.");
  return result as T;
}

let cached: Promise<BankStatus> | null = null;
const listeners = new Set<(s: BankStatus) => void>();
const disabled: BankStatus = { enabled: false, connections: [] };
export function refreshBankStatus() {
  cached = (demoEnabled ? Promise.resolve(disabled) : bankCall<BankStatus>("status").catch(() => disabled))
    .then(s => ({ enabled: !!s.enabled, connections: s.connections || [] }));
  cached.then(s => listeners.forEach(l => l(s)));
  return cached;
}
/** Statut partagé par l'accueil, les réglages et le rapprochement (une seule requête). */
export function useBankStatus(): BankStatus {
  const [status, setStatus] = useState<BankStatus>(disabled);
  useEffect(() => {
    let live = true;
    const listener = (s: BankStatus) => { if (live) setStatus(s); };
    listeners.add(listener);
    (cached || refreshBankStatus()).then(listener);
    return () => { live = false; listeners.delete(listener); };
  }, []);
  return status;
}

/** L'accueil demande une synchro ; le rapprochement la lance à l'ouverture. */
export function requestBankAutosync() {
  try { sessionStorage.setItem(AUTOSYNC_KEY, "1"); } catch { /* facultatif */ }
}
export function takeBankAutosync() {
  try {
    const asked = sessionStorage.getItem(AUTOSYNC_KEY) === "1";
    sessionStorage.removeItem(AUTOSYNC_KEY);
    return asked;
  } catch { return false; }
}

/** Retour de la banque : finalise une seule fois, puis nettoie l'adresse. */
let finishing: Promise<{ aspsp: string }> | null = null;
export function finishBankReturn() {
  if (finishing) return finishing;
  const query = new URLSearchParams(location.search);
  const code = query.get("code"), state = query.get("state"), error = query.get("error");
  history.replaceState(null, "", "/");
  finishing = (error || !code || !state)
    ? Promise.reject(Error(error === "access_denied" ? "Connexion annulée à la banque." : "La banque n’a pas autorisé l’accès."))
    : bankCall<{ aspsp: string }>("finish", { code, state });
  finishing.then(refreshBankStatus, () => undefined);
  return finishing;
}

/** Soldes bancaires des comptes associés. Une vérification au plus toutes les
 * 30 minutes (la banque limite le nombre de lectures), ou à la demande.
 */
export type BankBalances = { checkedAt: string; balances: BankBalanceCheck[] };
const BALANCES_KEY = "wimm-bank-balances";
let balancesCache: Promise<BankBalances | null> | null = null;
const balanceListeners = new Set<(b: BankBalances | null) => void>();
function storedBalances(): BankBalances | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(BALANCES_KEY) || "null") as BankBalances | null;
    return v && Date.now() - Date.parse(v.checkedAt) < 30 * 60000 ? v : null;
  } catch { return null; }
}
export function refreshBankBalances(force = false) {
  const stored = force ? null : storedBalances();
  balancesCache = stored ? Promise.resolve(stored) : bankCall<BankBalances>("balances").then(v => {
    try { sessionStorage.setItem(BALANCES_KEY, JSON.stringify(v)); } catch { /* facultatif */ }
    return v;
  }).catch(() => null);
  balancesCache.then(v => balanceListeners.forEach(l => l(v)));
  return balancesCache;
}
export function useBankBalances(active: boolean): BankBalances | null {
  const [value, setValue] = useState<BankBalances | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const listener = (v: BankBalances | null) => { if (live) setValue(v); };
    balanceListeners.add(listener);
    (balancesCache || refreshBankBalances()).then(listener);
    return () => { live = false; balanceListeners.delete(listener); };
  }, [active]);
  return active ? value : null;
}
