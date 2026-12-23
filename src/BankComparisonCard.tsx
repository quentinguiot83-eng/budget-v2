import { ArrowLeftRight, CheckCircle2 } from "lucide-react";
import { money } from "./engine";
import type { BankComparison } from "./bankComparison";

type Props = {
  comparison: BankComparison;
  from: string;
  /** Solde affiché par la banque à la dernière synchro, s'il est connu. */
  bankBalance?: number;
  wimmBalance?: number;
  label: (row: BankComparison["bankOnly"][number]) => string;
};

const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + money(Math.abs(n));
const frDate = (d: string) => d.split("-").reverse().join("/");

/** Opérations qui diffèrent entre la banque et Wimm, pour comprendre un écart de solde. */
export default function BankComparisonCard({ comparison: c, from, bankBalance, wimmBalance, label }: Props) {
  const gap = bankBalance !== undefined && wimmBalance !== undefined ? bankBalance - wimmBalance : undefined;
  // Rien à montrer quand les soldes concordent : la comparaison sert à expliquer un écart.
  if (gap === 0 || (!c.bankOnly.length && !c.wimmOnly.length && gap === undefined)) return null;
  const rest = gap === undefined ? undefined : gap - c.explained;
  return <section className="card wimm-bank-mapping" aria-label="Comparaison avec la banque">
    <div className="section-head"><div className="block-title"><h2><ArrowLeftRight size={19}/> Comparer avec la banque</h2></div></div>
    <p className="muted">Depuis le {frDate(from)} : {c.matched} opération(s) identique(s) des deux côtés.
      {gap !== undefined && <> Banque <strong>{money(bankBalance!)}</strong> · Wimm <strong>{money(wimmBalance!)}</strong> · écart <strong>{signed(gap)}</strong>.</>}</p>

    <details className="wimm-bank-mapping" open={c.bankOnly.length > 0}>
      <summary>À la banque, pas dans Wimm · {c.bankOnly.length} · {signed(c.bankOnlyTotal)}</summary>
      {c.bankOnly.length ? <div className="wimm-bank-list">{c.bankOnly.map(r =>
        <div className="wimm-bank-row" key={"b" + r.index}>
          <div className="wimm-bank-row-main"><span><strong title={r.description}>{label(r)}</strong><small>{r.date}</small></span>
            <strong className={r.signed > 0 ? "positive" : "negative-money"}>{signed(r.signed)}</strong></div>
        </div>)}</div>
        : <p className="muted">Aucune : toutes les opérations de la banque sont dans Wimm.</p>}
    </details>

    <details className="wimm-bank-mapping" open={c.wimmOnly.length > 0}>
      <summary>Dans Wimm, pas à la banque · {c.wimmOnly.length} · {signed(c.wimmOnlyTotal)}</summary>
      {c.wimmOnly.length ? <>
        <p className="muted">Souvent un paiement par carte encore en attente à la banque, une opération saisie deux fois, ou un montant ou une date à corriger.</p>
        <div className="wimm-bank-list">{c.wimmOnly.map(m =>
          <div className="wimm-bank-row" key={"w" + m.id}>
            <div className="wimm-bank-row-main"><span><strong>{m.description}</strong><small>{m.date}</small></span>
              <strong className={m.amount > 0 ? "positive" : "negative-money"}>{signed(m.amount)}</strong></div>
          </div>)}</div>
      </> : <p className="muted">Aucune : toutes les opérations de Wimm sont à la banque.</p>}
    </details>

    {rest === 0 && <p role="status" className="wimm-bank-success"><CheckCircle2 size={17}/> Ces différences expliquent tout l’écart de solde.</p>}
    {rest !== undefined && rest !== 0 && <p className="muted">Il reste {signed(rest)} d’écart qui ne vient pas de ces opérations : une différence plus ancienne que le {frDate(from)}, ou une opération encore en attente à la banque. Choisis une période plus longue, ou ajuste le solde du compte.</p>}
  </section>;
}
