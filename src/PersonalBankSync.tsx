import { useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { money, today, type State } from "./engine";
import type { PersonalState } from "./personal";
import type { BankRow, ReconciledRow } from "./bankImport";
import { findBankDuplicateCandidates } from "./bankImport";
import { bankLabelMemory, bankRowLabel } from "./bankLabels";
import { BANK_SYNC_PERIODS, bankSyncPeriodStart, type BankSyncPeriod } from "./bankSync";
import { bankCall, refreshBankBalances, useBankBalances, type BankConnectionInfo, type BankSyncResult } from "./bankConnection";
import { compareWithBank, signedMovements } from "./bankComparison";
import { wimmTargetBalance } from "./bankBalances";
import BankComparisonCard from "./BankComparisonCard";
import { PERSONAL_BANK_ACCOUNT, personalBankExisting, reconcilePersonalBankRows, type PersonalBankDraft, type PersonalBankLink } from "./personalBankSync";
import "./bankReconciliation.css";

type Props = {
  ps: PersonalState; s: State; ownerId: string; connection: BankConnectionInfo; autoStart?: boolean;
  onImport: (rows: BankRow[], drafts: PersonalBankDraft[], links: PersonalBankLink[]) => Promise<void>;
  onIgnore: (rows: ReconciledRow[]) => Promise<void>;
  onRestore: (keys: string[]) => Promise<void>;
};
type Choice = { action: "link"; transactionId: string } | { action: "import" };

/** Synchro du compte perso : même principe que le rapprochement du foyer, chaque ligne est validée. */
export default function PersonalBankSync({ ps, s, ownerId, connection, autoStart, onImport, onIgnore, onRestore }: Props) {
  const [period, setPeriod] = useState<BankSyncPeriod>(() => {
    try { const v = localStorage.getItem("wimm-bank-period"); return v === "day" || v === "week" ? v : "month"; } catch { return "month"; }
  });
  const [rows, setRows] = useState<BankRow[]>([]);
  const [synced, setSynced] = useState<BankSyncResult | null>(null);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [selected, setSelected] = useState<number[]>([]);
  const [budgets, setBudgets] = useState<Record<number, string>>({});
  const [tab, setTab] = useState<"todo" | "matched" | "ignored">("todo");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const start = ps.account?.date || today();
  const reviewed = useMemo(() => reconcilePersonalBankRows(rows, ps, s, ownerId), [rows, ps, s, ownerId]);
  const existing = useMemo(() => personalBankExisting(ps, s, ownerId), [ps, s, ownerId]);
  const labelMemory = useMemo(() => bankLabelMemory(existing), [existing]);
  const rowLabel = (r: Pick<BankRow, "description" | "type">) => bankRowLabel(r.description, r.type, labelMemory);
  const budgetList = ps.budgets ?? [];
  const uid = connection.accounts.find(a => a.target === "personal")?.uid;
  const bankBalances = useBankBalances(!!uid);
  const syncedBalance = bankBalances?.balances.find(b => b.uid === uid)?.amount;
  const comparison = useMemo(() => synced
    ? compareWithBank(rows, signedMovements(existing, synced.from, today()), PERSONAL_BANK_ACCOUNT) : null,
  [synced, rows, existing]);
  const ignoredList = (ps.bankIgnored ?? []).filter(i => i.account === PERSONAL_BANK_ACCOUNT);

  async function sync(chosen: BankSyncPeriod = period) {
    if (busy) return;
    setError(""); setMessage(""); setBusy(true);
    try {
      const from = bankSyncPeriodStart(chosen, today());
      const result = await bankCall<BankSyncResult>("sync", { scope: "personal", from: from > start ? from : start });
      const source = result.accounts.find(a => a.uid === uid) || result.accounts[0];
      setSynced(result); setRows(source?.rows || []);
      setChoices({}); setSelected([]); setBudgets({}); setConfirm(false); setTab("todo");
      if (!source?.rows.length) setMessage("Aucune opération comptabilisée sur cette période.");
      void refreshBankBalances();
    } catch (e) { setError(e instanceof Error ? e.message : "Synchronisation impossible."); }
    finally { setBusy(false); }
  }
  useEffect(() => { if (autoStart && !connection.expired) void sync(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function choosePeriod(next: BankSyncPeriod) {
    setPeriod(next);
    try { localStorage.setItem("wimm-bank-period", next); } catch { /* préférence facultative */ }
  }
  const toImport = (r: ReconciledRow) => r.status === "new" || (r.status === "possible" && choices[r.index]?.action === "import");
  const links: PersonalBankLink[] = reviewed.flatMap(r => {
    const c = choices[r.index];
    return r.status === "possible" && c?.action === "link" ? [{ key: r.key, transactionId: c.transactionId }] : [];
  });
  const selection = reviewed.filter(r => selected.includes(r.index) && toImport(r));
  const visible = reviewed.filter(r => tab === "ignored" ? r.status === "ignored"
    : tab === "matched" ? r.status === "matched" || choices[r.index]?.action === "link"
    : (r.status === "new" || r.status === "possible") && choices[r.index]?.action !== "link");
  const count = (t: typeof tab) => reviewed.filter(r => t === "ignored" ? r.status === "ignored"
    : t === "matched" ? r.status === "matched" || choices[r.index]?.action === "link"
    : (r.status === "new" || r.status === "possible") && choices[r.index]?.action !== "link").length;

  async function run(action: () => Promise<void>, done: string) {
    setError(""); setMessage(""); setBusy(true);
    try { await action(); setMessage(done); }
    catch (e) { setError(e instanceof Error ? e.message : "Action impossible."); }
    finally { setBusy(false); }
  }
  async function save() {
    if (!confirm || busy) return;
    const drafts = selection.map(r => ({ key: r.key, ...(r.type === "expense" && budgets[r.index] ? { budgetId: budgets[r.index] } : {}) }));
    await run(async () => {
      await onImport(rows, drafts, links);
      setSelected([]); setChoices({}); setConfirm(false);
    }, [drafts.length ? drafts.length + " opération(s) ajoutée(s)" : "", links.length ? links.length + " correspondance(s) mémorisée(s)" : ""].filter(Boolean).join(" · ") + ".");
  }

  return <section className="card wimm-bank-reconcile">
    <div className="section-head"><div className="block-title"><h2><RefreshCw size={19}/> Synchroniser {connection.aspsp}</h2></div></div>
    <p className="muted">Les opérations déjà présentes dans ton compte perso ne sont pas reproposées. Rien n’est ajouté sans ta validation.</p>
    {connection.expired && <p className="muted">L’accès à {connection.aspsp} a expiré : reconnecte-la dans Réglages → Connexion bancaire.</p>}
    <div className="wimm-bank-toolbar">
      <label>Période<select value={period} disabled={busy} onChange={e => choosePeriod(e.target.value as BankSyncPeriod)}>
        {BANK_SYNC_PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select></label>
      <button type="button" className="primary" disabled={busy || connection.expired} onClick={() => void sync()}>
        <RefreshCw size={17}/> {busy && !rows.length ? "Synchronisation…" : "Synchroniser"}</button>
    </div>
    {ignoredList.length > 0 && <details className="wimm-bank-mapping">
      <summary>{ignoredList.length} ligne(s) ignorée(s)</summary>
      <div className="wimm-bank-list">{[...ignoredList].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200).map(i =>
        <div className="wimm-bank-row is-matched" key={i.key}>
          <div className="wimm-bank-row-main"><span><strong title={i.description}>{rowLabel(i)}</strong><small>{i.date} · Ignorée</small></span>
            <strong className={i.type === "income" ? "positive" : "negative-money"}>{i.type === "expense" ? "−" : "+"}{money(i.amount)}</strong></div>
          <div className="wimm-bank-review-tools"><button type="button" className="text" disabled={busy}
            onClick={() => void run(() => onRestore([i.key]), "Ligne rétablie : elle est de nouveau proposée.")}>Ne plus ignorer</button></div>
        </div>)}</div>
    </details>}
    {comparison && synced && <BankComparisonCard comparison={comparison} from={synced.from} bankBalance={syncedBalance}
      wimmBalance={syncedBalance === undefined ? undefined : wimmTargetBalance(s, ps, ownerId, "personal")} label={rowLabel}/>}
    {synced && rows.length > 0 && <>
      <div className="wimm-bank-review-tabs" role="tablist" aria-label="Filtrer les opérations synchronisées">
        {([["todo", "À traiter"], ["matched", "Déjà présentes"], ["ignored", "Ignorées"]] as const).map(([t, label]) =>
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "selected" : ""}
            onClick={() => setTab(t)}>{label} <strong>{count(t)}</strong></button>)}
      </div>
      <div className="wimm-bank-list">
        {!visible.length && <div className="wimm-bank-empty"><CheckCircle2 size={24}/><strong>Aucune opération dans cette vue</strong></div>}
        {visible.map(row => {
          const c = choices[row.index];
          const candidates = row.status === "possible" ? findBankDuplicateCandidates(row, existing.filter(t => !t.bankImportKey), PERSONAL_BANK_ACCOUNT) : [];
          const linkedTo = c?.action === "link" ? existing.find(t => t.id === c.transactionId) : undefined;
          const allowed = toImport(row) && row.date >= start && row.date <= today();
          const label = row.status === "matched" ? "Déjà présente" : row.status === "ignored" ? "Ignorée"
            : linkedTo ? "Déjà présente · " + linkedTo.description : row.status === "possible" && !c ? "Correspondance à vérifier" : "Nouvelle";
          return <div className={"wimm-bank-row" + (row.status === "matched" || row.status === "ignored" || linkedTo ? " is-matched" : "")} key={row.index}>
            <label className="wimm-bank-row-main">
              <input type="checkbox" disabled={!allowed || busy} checked={selected.includes(row.index)}
                onChange={() => { setSelected(o => o.includes(row.index) ? o.filter(i => i !== row.index) : [...o, row.index]); setConfirm(false); }}/>
              <span><strong title={row.description}>{rowLabel(row)}</strong><small>{row.date} · {label}</small></span>
              <strong className={row.type === "income" ? "positive" : "negative-money"}>{row.type === "expense" ? "−" : "+"}{money(row.amount)}</strong>
            </label>
            {row.status === "possible" && !c && candidates.length > 0 && <div className="wimm-bank-duplicate-review">
              <div className="wimm-bank-duplicate-heading"><AlertCircle size={16}/><span>Déjà dans Wimm ?</span></div>
              {candidates.slice(0, 3).map(cand => <div className="wimm-bank-duplicate-candidate" key={cand.transaction.id}>
                <div className="wimm-bank-duplicate-candidate-details"><strong>{cand.transaction.description}</strong>
                  <span>{cand.transaction.date} · {money(cand.transaction.amount)}</span></div>
                <button type="button" className="wimm-bank-duplicate-choice" disabled={busy || links.some(l => l.transactionId === cand.transaction.id)}
                  onClick={() => { setChoices(o => ({ ...o, [row.index]: { action: "link", transactionId: cand.transaction.id } })); setConfirm(false); }}>C’est cette opération</button>
              </div>)}
              <button type="button" className="wimm-bank-duplicate-none" disabled={busy}
                onClick={() => { setChoices(o => ({ ...o, [row.index]: { action: "import" } })); setSelected(o => [...o, row.index]); setConfirm(false); }}>
                Aucune ne correspond → ajouter cette ligne</button>
            </div>}
            {selected.includes(row.index) && row.type === "expense" && budgetList.length > 0 && <label className="wimm-bank-category">Catégorie perso
              <select value={budgets[row.index] || ""} onChange={e => setBudgets(o => ({ ...o, [row.index]: e.target.value }))}>
                <option value="">Sans catégorie</option>
                {budgetList.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></label>}
            <div className="wimm-bank-review-tools">
              {(row.status === "new" || (row.status === "possible" && c?.action !== "link")) && <button type="button" className="text" disabled={busy}
                onClick={() => void run(async () => { await onIgnore([row]); setSelected(o => o.filter(i => i !== row.index)); },
                  "Ligne ignorée. Tu peux la rétablir dans l’onglet « Ignorées ».")}>Ignorer cette ligne</button>}
              {c && <button type="button" className="text" disabled={busy}
                onClick={() => { setChoices(o => { const n = { ...o }; delete n[row.index]; return n; }); setSelected(o => o.filter(i => i !== row.index)); setConfirm(false); }}>Annuler ce choix</button>}
              {row.status === "ignored" && <button type="button" className="text" disabled={busy}
                onClick={() => void run(() => onRestore([row.key]), "Ligne rétablie : elle est de nouveau proposée.")}>Ne plus ignorer</button>}
            </div>
          </div>;
        })}
      </div>
      <div className="wimm-bank-confirm">
        <strong>{selection.length} à ajouter · {links.length} correspondance(s)</strong>
        <label><input type="checkbox" checked={confirm} disabled={busy || (!selection.length && !links.length)} onChange={e => setConfirm(e.target.checked)}/>
          J’ai vérifié les doublons et les catégories.</label>
        <button className="primary" type="button" disabled={!confirm || busy || (!selection.length && !links.length)} onClick={() => void save()}>
          {busy ? "Enregistrement…" : "Valider"}</button>
      </div>
    </>}
    {error && <p role="alert" className="error">{error}</p>}
    {message && <p role="status" className="wimm-bank-success"><CheckCircle2 size={17}/> {message}</p>}
  </section>;
}
