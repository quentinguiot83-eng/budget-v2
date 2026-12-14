import { useEffect, useState } from "react";
import { CheckCircle2, Landmark } from "lucide-react";
import { BANK_SYNC_SCOPE_LABELS, BANK_SYNC_SCOPES, type BankSyncScope } from "./bankSync";
import { bankCall, bankReturnPending, finishBankReturn, refreshBankStatus, useBankStatus } from "./bankConnection";

/** Réglages → Connexion bancaire. Facultatif, lecture seule, réservé au propriétaire. */
const available: BankSyncScope[] = ["household"];
const dateFr = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default function BankConnections() {
  const status = useBankStatus();
  const [banks, setBanks] = useState<string[]>([]);
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!bankReturnPending) return;
    setBusy("finish");
    finishBankReturn()
      .then(r => setMessage(r.aspsp + " est connectée. Lance une synchronisation depuis l’accueil."))
      .catch(e => setError(e instanceof Error ? e.message : "Connexion impossible."))
      .finally(() => setBusy(""));
  }, []);
  useEffect(() => {
    if (!status.enabled || banks.length) return;
    bankCall<{ banks: string[] }>("banks").then(r => setBanks(r.banks)).catch(() => undefined);
  }, [status.enabled, banks.length]);

  async function connect(scope: BankSyncScope, bank: string) {
    if (!bank) { setError("Choisis ta banque."); return; }
    setError(""); setMessage(""); setBusy(scope);
    try {
      const { url } = await bankCall<{ url: string }>("start", { scope, bank });
      location.assign(url);
    } catch (e) { setError(e instanceof Error ? e.message : "Connexion impossible."); setBusy(""); }
  }
  async function disconnect(scope: BankSyncScope) {
    setError(""); setMessage(""); setBusy(scope);
    try {
      await bankCall("disconnect", { scope });
      await refreshBankStatus();
      setMessage("Banque déconnectée. Les opérations déjà importées restent dans Wimm.");
    } catch (e) { setError(e instanceof Error ? e.message : "Déconnexion impossible."); }
    finally { setBusy(""); }
  }

  if (!status.enabled && busy !== "finish") return null;
  return <section className="card">
    <div className="section-head"><div className="block-title"><h2><Landmark size={19}/> Connexion bancaire</h2></div></div>
    <p className="muted">Facultatif. Wimm lit tes opérations en lecture seule, sans jamais faire de virement. Chaque opération reste à valider avant d’entrer dans ton budget.</p>
    {BANK_SYNC_SCOPES.map(scope => {
      const c = status.connections.find(x => x.scope === scope);
      const open = available.includes(scope);
      return <div className="wimm-bank-mapping" key={scope}>
        <h3>{BANK_SYNC_SCOPE_LABELS[scope]}{c ? " · " + c.aspsp : ""}</h3>
        {!open && <p className="muted">Bientôt disponible.</p>}
        {open && c && <>
          <p className="muted">{c.accounts.map(a => a.name).join(", ") || "Aucun compte partagé"} · {c.expired ? "Accès expiré, reconnecte ta banque." : "Accès valable jusqu’au " + dateFr(c.validUntil)}</p>
          <div className="wimm-bank-toolbar">
            <button type="button" className="secondary" disabled={!!busy} onClick={() => void disconnect(scope)}>Déconnecter</button>
          </div>
        </>}
        {open && (!c || c.expired) && <div className="wimm-bank-toolbar">
          <label>Banque<select value={choice[scope] || (c?.aspsp ?? "")} onChange={e => setChoice(o => ({ ...o, [scope]: e.target.value }))}>
            <option value="">{banks.length ? "Choisir…" : "Chargement…"}</option>
            {banks.map(b => <option key={b} value={b}>{b}</option>)}
          </select></label>
          <button type="button" className="primary" disabled={!!busy || !(choice[scope] || c?.aspsp)}
            onClick={() => void connect(scope, choice[scope] || c?.aspsp || "")}>
            {busy === scope ? "Ouverture de la banque…" : c ? "Reconnecter" : "Connecter"}</button>
        </div>}
      </div>;
    })}
    {busy === "finish" && <p role="status" className="muted">Finalisation de la connexion…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {message && <p role="status" className="wimm-bank-success"><CheckCircle2 size={17}/> {message}</p>}
  </section>;
}
