import { balance, type State } from "./engine";
import { personalBalance, personalCashBalance, type PersonalState } from "./personal";
import type { BankSyncScope } from "./bankSync";

/** Comptes Wimm qu'un compte bancaire peut suivre : comptes courants du foyer,
 * ou la partie bancaire du compte perso (les espèces n'existent pas à la banque).
 */
export function bankTargets(s: State, ps: PersonalState): Record<BankSyncScope, { id: string; name: string }[]> {
  return {
    // Les banques ne partagent pas les livrets par cette connexion : comptes courants seulement.
    household: s.accounts.filter(a => !a.archived && !a.isCash && a.group === "current")
      .map(a => ({ id: a.id, name: a.name })),
    personal: ps.account ? [{ id: "personal", name: ps.account.name || "Compte perso" }] : [],
    pro: [],
  };
}

/** Solde Wimm comparable au solde bancaire, ou undefined si le compte n'existe plus. */
export function wimmTargetBalance(s: State, ps: PersonalState, ownerId: string, target: string): number | undefined {
  if (target === "personal") return ps.account ? personalBalance(ps, s, ownerId) - personalCashBalance(ps) : undefined;
  const account = s.accounts.find(a => a.id === target && !a.archived && a.group === "current");
  return account ? balance(s, account.id) : undefined;
}
