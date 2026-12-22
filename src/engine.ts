export type Account = {

  id: string;

  name: string;

  opening: number;

  date: string;

  group: "current" | "wealth" | "travel" | "personal";

  rate: number;

  cap: number;

  capType: "balance" | "deposits";

  contributed: number;

  relay: string;

  allocation: number;

  // Fiscalité estimée sur les gains.
  // Exemples :
  // 0 % = Livret A / LDDS / LEP
  // 18,6 % à la sortie = PEA > 5 ans
  // 31,4 % sur les intérêts = livret fiscalisé type Bourso+
  taxRate?: number;

  taxMode?: "none" | "yield" | "exit";
  /** Confirmations bancaires annuelles, indépendantes des projections. */
  interestReviews?: Record<string, { expected: number; actual: number; confirmedAt: string; postedTransactionId?: string }>;

  personalCategory?: string;
  /** An optional household cash wallet treated like a current account. */
  isCash?: boolean;

  archived?: boolean;

};

export type Category = {

  id: string;

  name: string;

  icon: string;

  budgets: Record<string, number>;

  archived?: string;

  personalOwner?: string;

  personalSince?: string;

  /** Budget perso traité comme une charge fixe : compté dans les charges
   * fixes et affiché dans Fixes, plus dans les budgets du quotidien. */
  personalFixed?: boolean;

  /** Jour du virement d'un budget perso en charge fixe (1 par défaut). */
  personalFixedDay?: number;

};

export type Rule = {

  id: string;

  name: string;

  category: string;

  account: string;

  amount: number;

  start: string;

  interval: number;

  count: number;

  end?: string;

  kind: "fixed" | "credit" | "repay";

  loanId?: string;

  // Échéance du mois d'ouverture datée avant l'ouverture mais pas encore
  // prélevée (banque en retard) : elle reste à valider.
  openingUnpaid?: boolean;

};

export type Tx = {

  id: string;

  type:
    | "expense"
    | "income"
    | "transfer"
    | "personal_transfer"
    | "interest"
    | "loan"
    | "repay"
    | "adjust";

  amount: number;

  date: string;

  description: string;

  account: string;

  to?: string;

  category?: string;

  trip?: string;

  /** Versement « Verser en plus » d'un projet : compte entièrement pour lui. */
  project?: string;

  tripCategory?: string;

  dueKey?: string;

  /** Stable bank CSV fingerprint; does not contain account credentials. */
  bankImportKey?: string;

  fixed?: boolean;

  incomeType?: string;

  /** Revenu habituel (incomeSources) que cette opération concrétise : il
   * compte comme reçu pour le mois de l'opération. */
  incomeSource?: string;

  loanId?: string;

  savingMonth?: string;

  budgetMonth?: string;

  personalOwner?: string;

  personalKind?: "budget" | "advance" | "extra";

  personalMonths?: number;

  personalStartMonth?: string;

};

export type Trip = {

  id: string;

  /** Chemin privé Supabase Storage, sans URL signée dans le budget. */
  coverPath?: string;

  /** Position verticale du visuel (0 à 100). */
  coverPosition?: number;

  name: string;

  start: string;

  end: string;

  budget: number;

  categories: {

    id: string;

    name: string;

    budget: number;

    archived?: boolean;

  }[];

  projectId?: string;

  closedAt?: string;

};

export type Project = {

  id: string;

  name: string;

  type: string;

  date: string;

  amount: number;

  account: string;

  active: boolean;

  settled: boolean;

  /** Part du solde du compte réservée au projet à la date reservedAt (centimes). */
  reserved?: number;

  /** Date à laquelle « reserved » a été saisi ; la croissance du compte après cette date est partagée. */
  reservedAt?: string;

  /** Part du versement mensuel prévu sur le compte attribuée au projet (centimes). */
  monthly?: number;

  /** Projet hypothétique, saisi dans les Projections (absent de l'onglet Projets). */
  plan?: boolean;

  /** Projet concret : projet hypothétique des Projections qu'il remplace dans la simulation. */
  linkedPlan?: string;

  /** Budget d'un achat immobilier ; l'apport devient l'objectif (amount). */
  realEstate?: RealEstatePlan;

};

export type RealEstatePlan = {
  price: number;
  newBuild: boolean;
  works: number;
  /** Taux annuel en pourcentage (3.4 pour 3,4 %). */
  rate: number;
  years: number;
};

export type Loan = {

  id: string;

  name: string;

  amount: number;

  date: string;

  account: string;

};

export type MonthlyForecast = {
  capturedAt: string;
  income: number;
  fixed: number;
  variable: number;
  savings: number;
  categories: { id: string; name: string; planned: number }[];
  fixedCategories?: { id: string; planned: number }[];
};

export type BankIgnoredRow = {
  key: string; account: string; date: string;
  type: "expense" | "income"; amount: number; description: string;
};

export type State = {

  schema: 1;

  /** Shared household shortcuts for recurring, manually entered operations. */
  quickFavorites?: {
    id: string; type: "expense" | "income"; description: string;
    account: string; category?: string; amount: number;
  }[];

  monthlyForecasts?: Record<string, MonthlyForecast>;
  /** Lignes de relevé bancaire volontairement ignorées (ex. virement entre ses comptes) :
   * elles ne sont plus proposées au rapprochement, et peuvent être rétablies. */
  bankIgnored?: BankIgnoredRow[];
  /** Réponses annuelles aux alertes de deux budgets dépassés. */
  budgetIncreaseDecisions?: Record<string, "accepted" | "declined">;

  accounts: Account[];

  categories: Category[];

  rules: Rule[];

  transactions: Tx[];

  trips: Trip[];

  projects: Project[];

  loans: Loan[];

  income: number;
  /** Prévisions récurrentes par source. La valeur income reste la moyenne
   * mensuelle compatible avec les calculs historiques. Aucune source ne
   * génère de transaction réelle sans confirmation. */
  incomeSources?: {
    id: string; name: string; amount: number; day: number;
    frequency: "monthly" | "quarterly" | "annual"; receivedMonths: string[];
  }[];

  salaryDay?: number;

  salaryBudget?: "current" | "next";

  /** Épargne adaptée au point bas prévu du compte (Réglages). */
  savingsAdaptive?: boolean;

  /** Matelas de sécurité (centimes) que l'épargne adaptée laisse au plus bas du compte. 200 € par défaut. */
  savingsCushion?: number;

  /** Premier mois suivi (AAAA-MM) : les mois précédents, saisis partiellement,
   * sont ignorés par l'analyse, les bilans et les alertes. Les soldes, eux,
   * gardent toutes les opérations. */
  trackingStart?: string;

  salaryReminder?: boolean;

  salaryReceivedMonths?: string[];

  savingDoneMonths?: string[];

  // Épargne versée ce mois-là avant le premier lancement, en attente d'un
  // compte d'épargne pour être enregistrée (premiers pas).
  onboardingSaved?: { month: string; amount: number };

  hidden: string[];

  cancelled: string[];

};

export const emptyState = (): State => ({

  schema: 1,

  accounts: [],

  categories: [],

  rules: [],

  transactions: [],

  trips: [],

  projects: [],

  loans: [],

  income: 0,

  salaryDay: 27,

  salaryBudget: "next",

  salaryReminder: true,

  salaryReceivedMonths: [],

  savingDoneMonths: [],

  hidden: [],

  cancelled: [],

});

export const uid = () => crypto.randomUUID();

export const today = () =>

  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(

    new Date(),

  );

export const month = (s = today()) => s.slice(0, 7);

export function shiftMonth(m: string, n: number) {

  const [y, k] = m.split("-").map(Number);

  const d = new Date(Date.UTC(y, k - 1 + n, 1));

  return d.toISOString().slice(0, 7);

}

// Revenu pris en compte pour l'épargne du mois. Un revenu sans type vient
// d'une ancienne version (tous les revenus actuels sont typés) : il reste
// compté comme salaire pour ne pas modifier l'épargne des mois existants.
export function isSalaryIncome(t: Tx) {
  return t.type === "income" && (!t.incomeType || t.incomeType === "Salaire");
}

/** Mois budgétaire mémorisé pour un nouveau salaire, selon le réglage du foyer :
 * « mois suivant » (par défaut) ou « mois de réception ». Même règle pour une
 * saisie manuelle et pour un salaire importé de la banque, même reçu en avance. */
export function salaryBudgetMonth(s: Pick<State, "salaryBudget">, date: string) {
  return (s.salaryBudget ?? "next") === "next" ? shiftMonth(month(date), 1) : month(date);
}

// Mois utilisé pour le budget d'un revenu.
// Un salaire reçu à partir du 27 finance le mois suivant.
// Les autres revenus restent rattachés à leur mois réel de réception.
export function incomeBudgetMonth(t: Tx) {

  const actualMonth = month(t.date);

  if (t.type !== "income" || t.incomeType !== "Salaire") {
    return actualMonth;
  }

  // Les nouveaux salaires mémorisent explicitement le mois budgétaire
  // afin qu'un changement futur de réglage ne modifie pas l'historique.
  if (t.budgetMonth) {
    return t.budgetMonth;
  }

  // Compatibilité avec les anciens salaires déjà enregistrés.
  if (Number(t.date.slice(8, 10)) >= 27) {
    return shiftMonth(actualMonth, 1);
  }

  return actualMonth;

}

/** Marque une source de revenu habituel comme reçue pour le mois `m` (celui
 * où elle tombe réellement), et garde le rappel global (salaryReceivedMonths,
 * utilisé par l'alerte d'accueil) synchronisé en conséquence — même règle que
 * la case à cocher dans Réglages → Revenus : tout confirmé pour `m` l'éteint. */
export function markIncomeSourceReceived(d: State, sourceId: string, m: string) {

  const sources = d.incomeSources ?? [];

  if (!sources.some((src) => src.id === sourceId)) return;

  d.incomeSources = sources.map((src) =>
    src.id === sourceId && !src.receivedMonths.includes(m)
      ? { ...src, receivedMonths: [...src.receivedMonths, m] }
      : src,
  );

  d.salaryReceivedMonths ??= [];

  if (d.incomeSources.length > 0 && d.incomeSources.every((src) => src.receivedMonths.includes(m))) {
    if (!d.salaryReceivedMonths.includes(m)) d.salaryReceivedMonths.push(m);
  } else {
    d.salaryReceivedMonths = d.salaryReceivedMonths.filter((x) => x !== m);
  }

}

export function dateAt(m: string, day: number) {

  const [y, k] = m.split("-").map(Number);

  const last = new Date(Date.UTC(y, k, 0)).getUTCDate();

  return `${m}-${String(Math.min(day, last)).padStart(2, "0")}`;

}

/** Montant à dépenser par jour pour tenir un reste de budget jusqu'à la fin
 * du mois `m`, aujourd'hui compris (centimes, arrondi vers le bas). Rien pour
 * un mois passé ou un reste nul ou négatif. */
export function dailyAllowance(remaining: number, m: string, on = today()): number | null {
  const current = month(on);
  if (m < current || remaining <= 0) return null;
  const last = Number(dateAt(m, 31).slice(8));
  const days = m === current ? last - Number(on.slice(8)) + 1 : last;
  return Math.floor(remaining / days);
}

export function addMonths(d: string, n: number) {

  return dateAt(shiftMonth(month(d), n), Number(d.slice(8)));

}

export function previousDate(d: string) {

  return new Date(Date.parse(d + "T12:00:00Z") - 86400000)

    .toISOString()

    .slice(0, 10);

}

export const money = (c: number) =>

  new Intl.NumberFormat("fr-FR", {

    style: "currency",

    currency: "EUR",

    maximumFractionDigits: 2,

  }).format(c / 100);

export const euro = (s: string) => {

  const n = Number(s.replace(/\s/g, "").replace(",", "."));

  if (!Number.isFinite(n) || Math.abs(n) > 1e10)

    throw Error("Montant invalide.");

  return Math.round(n * 100);

};

export const dateLabel = (d: string) =>

  new Intl.DateTimeFormat("fr-FR", {

    day: "numeric",

    month: "short",

    year: "numeric",

  }).format(new Date(d + "T12:00:00"));

export const monthLabel = (m: string) =>

  new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(

    new Date(m + "-15T12:00:00"),

  );

export function budget(c: Category, m: string) {

  if (c.archived && m >= c.archived) return 0;

  const keys = Object.keys(c.budgets)

    .filter((k) => k <= m)

    .sort();

  return c.budgets[keys.at(-1) || ""] || 0;

}


export function personalAccountForCategory(
  s: State,
  categoryId: string,
) {

  // Compatibilité temporaire avec la première V1.
  return s.accounts.find(
    (a) =>
      !a.archived &&
      a.group === "personal" &&
      a.personalCategory === categoryId,
  );

}

function monthDistance(from: string, to: string) {

  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);

  return (ty - fy) * 12 + tm - fm;

}

export function personalTransferBudgetAmount(
  t: Tx,
  m: string,
) {

  if (t.type !== "personal_transfer" || t.personalKind === "extra")
    return 0;

  const start = t.personalStartMonth || month(t.date);

  const count =
    t.personalKind === "advance"
      ? Math.max(1, t.personalMonths || 1)
      : 1;

  const index = monthDistance(start, m);

  if (index < 0 || index >= count)
    return 0;

  const regular = Math.floor(t.amount / count);

  // Le dernier mois absorbe les éventuels centimes restants.
  return index === count - 1
    ? t.amount - regular * (count - 1)
    : regular;

}

function personalCommittedForMonth(
  s: State,
  ownerId: string,
  categoryId: string,
  m: string,
  legacyAccountId?: string,
) {

  // Paiements / mensualités directement débités d'un compte partagé.
  const scheduled = dues(s, m)
    .filter(
      (d) =>
        !d.cancelled &&
        d.rule.kind !== "repay" &&
        d.rule.category === categoryId &&
        s.accounts.find((a) => a.id === d.rule.account)?.group !==
          "personal",
    )
    .reduce(
      (sum, d) =>
        sum + (d.paid?.amount ?? d.rule.amount),
      0,
    );

  // Dépense ponctuelle directement payée depuis le foyer et
  // imputée sur l'enveloppe personnelle.
  const directExpenses = s.transactions
    .filter(
      (t) =>
        t.type === "expense" &&
        !t.fixed &&
        !t.trip &&
        t.category === categoryId &&
        month(t.date) === m &&
        t.date <= today() &&
        s.accounts.find((a) => a.id === t.account)?.group !==
          "personal",
    )
    .reduce((sum, t) => sum + t.amount, 0);

  // Nouveau système :
  // - virement mensuel = 100 % sur un mois
  // - avance = montant réparti sur N mois
  const personalTransfers = s.transactions
    .filter(
      (t) =>
        t.type === "personal_transfer" &&
        t.personalOwner === ownerId &&
        t.category === categoryId,
    )
    .reduce(
      (sum, t) =>
        sum + personalTransferBudgetAmount(t, m),
      0,
    );

  // Compatibilité avec les anciens virements de la V1.
  const legacyTransfers = legacyAccountId
    ? s.transactions
        .filter(
          (t) =>
            t.type === "transfer" &&
            t.to === legacyAccountId &&
            month(t.date) === m &&
            t.date <= today(),
        )
        .reduce((sum, t) => sum + t.amount, 0)
    : 0;

  return (
    scheduled +
    directExpenses +
    personalTransfers +
    legacyTransfers
  );

}

type PersonalEnvelopeResult = {
  base: number;
  carryIn: number;
  available: number;
  committed: number;
  remaining: number;
  carryOut: number;
};

type PersonalEnvelopeCache =
  Map<string, PersonalEnvelopeResult>;

export function personalBudgetEnvelope(
  s: State,
  ownerId: string,
  categoryId: string,
  m: string,
  startOverride?: string,
  cache?: PersonalEnvelopeCache,
) {

  const category = s.categories.find(
    (c) => c.id === categoryId,
  );

  if (!category) {
    return {
      base: 0,
      carryIn: 0,
      available: 0,
      committed: 0,
      remaining: 0,
      carryOut: 0,
    };
  }

  const budgetKeys = Object.keys(category.budgets).sort();

  const start =
    startOverride ||
    category.personalSince ||
    budgetKeys[0] ||
    m;

  const cachePrefix =
    `personal:${ownerId}:${categoryId}:${start}`;

  const requestedKey =
    `${cachePrefix}:${m}`;

  const alreadyCalculated =
    cache?.get(requestedKey);

  if (alreadyCalculated)
    return alreadyCalculated;

  if (m < start) {
    const emptyResult = {
      base: 0,
      carryIn: 0,
      available: 0,
      committed: 0,
      remaining: 0,
      carryOut: 0,
    };

    cache?.set(
      requestedKey,
      emptyResult,
    );

    return emptyResult;
  }

  /*
   * En projection, les mois sont demandés dans l'ordre.
   * Si le mois précédent existe déjà dans le cache,
   * inutile de repartir du début du budget personnel.
   */
  const previousMonth =
    shiftMonth(m, -1);

  const previousResult =
    m > start
      ? cache?.get(
          `${cachePrefix}:${previousMonth}`,
        )
      : undefined;

  let currentMonth =
    previousResult ? m : start;

  let carry =
    previousResult
      ? previousResult.carryOut
      : 0;

  let guard = 0;

  while (currentMonth <= m && guard++ < 1200) {

    const base = budget(category, currentMonth);

    const available = Math.max(
      0,
      base - carry,
    );

    const committed = personalCommittedForMonth(
      s,
      ownerId,
      categoryId,
      currentMonth,
    );

    const remaining = Math.max(
      0,
      available - committed,
    );

    const carryOut = Math.max(
      0,
      committed - available,
    );

    const result = {
      base,
      carryIn: carry,
      available,
      committed,
      remaining,
      carryOut,
    };

    cache?.set(
      `${cachePrefix}:${currentMonth}`,
      result,
    );

    if (currentMonth === m) {
      return result;
    }

    carry = carryOut;

    currentMonth = shiftMonth(
      currentMonth,
      1,
    );

  }

  return {
    base: 0,
    carryIn: carry,
    available: 0,
    committed: 0,
    remaining: 0,
    carryOut: 0,
  };

}

// Compatibilité temporaire avec les comptes perso V1 encore
// présents dans le document partagé.
export function personalEnvelope(
  s: State,
  accountId: string,
  m: string,
) {

  const account = s.accounts.find(
    (a) =>
      a.id === accountId &&
      !a.archived &&
      a.group === "personal",
  );

  const category = account?.personalCategory
    ? s.categories.find(
        (c) => c.id === account.personalCategory,
      )
    : undefined;

  if (!account || !category) {
    return {
      base: 0,
      carryIn: 0,
      available: 0,
      committed: 0,
      remaining: 0,
      carryOut: 0,
    };
  }

  const owner =
    category.personalOwner ||
    account.id;

  const start =
    category.personalSince ||
    month(account.date);

  let currentMonth = start;
  let carry = 0;
  let guard = 0;

  while (currentMonth <= m && guard++ < 1200) {

    const base = budget(
      category,
      currentMonth,
    );

    const available = Math.max(
      0,
      base - carry,
    );

    const committed =
      personalCommittedForMonth(
        s,
        owner,
        category.id,
        currentMonth,
        account.id,
      );

    const remaining = Math.max(
      0,
      available - committed,
    );

    const carryOut = Math.max(
      0,
      committed - available,
    );

    if (currentMonth === m) {
      return {
        base,
        carryIn: carry,
        available,
        committed,
        remaining,
        carryOut,
      };
    }

    carry = carryOut;
    currentMonth = shiftMonth(
      currentMonth,
      1,
    );

  }

  return {
    base: 0,
    carryIn: carry,
    available: 0,
    committed: 0,
    remaining: 0,
    carryOut: 0,
  };

}

export function balance(s: State, id: string, until = today()) {

  const a = s.accounts.find((a) => a.id === id);

  if (!a) return 0;

  return (

    a.opening +

    s.transactions

      .filter((t) => t.date >= a.date && t.date <= until)

      .reduce(

        (n, t) =>

          n +

          (t.to === id ? t.amount : 0) +

          (t.account === id

            ? ["income", "repay", "adjust", "interest"].includes(t.type)

              ? t.amount

              : -t.amount

            : 0),

        0,

      )

  );

}

// Trésorerie réellement utilisable pour les dépenses variables du mois courant.
// Les réserves ne créent aucun mouvement bancaire.
/**
 * Balance prévisionnelle de fin de mois : solde réel (mois en cours) ou
 * balance prévue du mois précédent (mois suivant, où rien n'a encore eu
 * lieu), plus ce que le mois m doit encore recevoir et dépenser.
 */
// États figés créés en interne (courbe de base de l'épargne adaptée) : jamais
// modifiés, leurs calculs par mois peuvent être mémorisés.
const frozenMemo = new WeakMap<State, { available: Map<string, ReturnType<typeof monthEndAvailableRaw>>; curve: Map<string, DailyProjectionPoint[]> }>();

export function monthEndAvailable(s: State, m: string = month()) {
  const memo = frozenMemo.get(s);
  if (!memo) return monthEndAvailableRaw(s, m);
  let hit = memo.available.get(m);
  if (!hit) memo.available.set(m, hit = monthEndAvailableRaw(s, m));
  return hit;
}

function monthEndAvailableRaw(s: State, m: string): {
  cash: number;
  fixed: number;
  pending: Due[];
  committed: number;
  remainingIncome: number;
  futureIncome: number;
  savings: number;
  projects: { project: Project; amount: number }[];
  projectReserve: number;
  variableRemaining: number;
  personalFixed: number;
  available: number;
  end: string;
} {
  const isFuture = m > month();
  const end = dateAt(m, 31);
  // Pour un mois suivant, rien ne s'est encore passé : la coupure se place
  // juste avant son premier jour, et le solde part de la balance prévue du
  // mois précédent plutôt que du solde réel d'aujourd'hui.
  const asOf = isFuture ? previousDate(dateAt(m, 1)) : today();
  const accounts = s.accounts.filter(
    (a) => a.group === "current" && !a.archived && a.date <= asOf,
  );
  const ids = new Set(accounts.map((a) => a.id));
  const cash = isFuture
    ? monthEndAvailable(s, shiftMonth(m, -1)).available
    : accounts.reduce((sum, a) => sum + balance(s, a.id, asOf), 0);

  const pending: Due[] = [];
  // Pour un mois suivant, les échéances en retard des mois précédents sont déjà
  // reprises dans le solde de départ (`cash`, chaîné depuis leur disponible) :
  // ne pas les recompter ici, sous peine de les déduire deux fois.
  let cursor = isFuture ? m : s.rules.map((r) => month(r.start)).sort()[0] || m;
  while (cursor <= m) {
    pending.push(...dues(s, cursor).filter(
      (d) => ids.has(d.rule.account) && d.rule.kind !== "repay" &&
        !d.cancelled && (!d.paid || d.paid.date > end) && !dueBeforeOpening(s, d),
    ));
    cursor = shiftMonth(cursor, 1);
  }
  const fixed = pending.reduce((sum, d) => sum + d.rule.amount, 0);

  // Un paiement enregistré avec une date future n'est pas encore dans le solde.
  // Réserver sa sortie nette ; un virement entre comptes courants est neutre.
  const future = s.transactions.filter((t) => t.date > asOf && t.date <= end);
  const committed = future.reduce((sum, t) => {
    if (!ids.has(t.account) || ids.has(t.to || "")) return sum;
    if (t.type === "income" || t.type === "repay") return sum;
    return sum + (t.type === "adjust" ? Math.max(0, -t.amount) : t.amount);
  }, 0);

  // Un revenu déjà saisi avec une date future arrivera bien sur le compte
  // avant la fin du mois (salaire du mois suivant versé en avance, par
  // exemple) : son montant réel est ajouté, qu'il finance ce mois-ci ou non.
  const futureIncome = future.reduce((sum, t) => {
    if (!ids.has(t.account) || ids.has(t.to || "") || t.type !== "income") return sum;
    return sum + t.amount;
  }, 0);

  const monthly = stats(s, m);

  // Revenus déjà saisis pour ce mois, reçus ou simplement datés plus tard :
  // leur montant est connu, pas une estimation, donc ils réduisent d'autant
  // l'estimation habituelle (Réglages → Revenus) ou la prévision figée.
  const knownIncome = s.transactions.filter((t) =>
    t.type === "income" && t.date <= end && incomeBudgetMonth(t) === m && ids.has(t.account),
  ).reduce((sum, t) => sum + t.amount, 0);
  const remainingIncome = Math.max(0, monthly.plannedIncome - knownIncome);
  // Basé sur l'estimation dès le début du mois (comme monthlyPlan lui-même) :
  // la balance prévue ne doit pas attendre un salaire réel pour intégrer
  // l'épargne, sous peine de chuter d'un coup dès qu'il est saisi.
  // (Mois marqué « épargne faite » : pas d'objectif à calculer. L'épargne
  // adaptée s'appuie dessus pour tracer la courbe sans l'épargne du mois.)
  const savingDone = (s.savingDoneMonths ?? []).includes(m);
  const target = savingDone ? 0 : Object.values(monthlyPlan(s, m).amounts).reduce((sum, n) => sum + n, 0);
  const plannedSavings = future.filter((t) => t.type === "transfer" &&
    t.savingMonth === m && ids.has(t.account) && !ids.has(t.to || ""),
  ).reduce((sum, t) => sum + t.amount, 0);
  const savings = savingDone
    ? 0 : Math.max(0, target - monthly.saved - plannedSavings);

  const projects = s.projects.filter((p) => {
    const trip = s.trips.find((t) => t.projectId === p.id);
    // Une hypothèse des Projections ne réserve pas d'argent réel.
    return !p.plan && isSimulatedProject(s, p) && ids.has(p.account) && month(p.date) === m && !trip?.closedAt;
  }).map((p) => {
    const trip = s.trips.find((t) => t.projectId === p.id);
    const fundingAlreadyReserved = trip ? future.filter(
      (t) => t.type === "transfer" && t.trip === trip.id && ids.has(t.account),
    ).reduce((sum, t) => sum + t.amount, 0) : 0;
    return { project: p, amount: Math.max(0, projectRemaining(s, p) - fundingAlreadyReserved) };
  });
  const projectReserve = projects.reduce((sum, p) => sum + p.amount, 0);

  // Reste des budgets variables (courses, sorties…) : compté une seule fois
  // même pour une dépense déjà saisie à l'avance (prise en compte ici,
  // qu'elle soit passée ou future, plutôt que dans « committed »).
  // Les catégories liées à un compte personnel ont déjà leur propre réserve
  // (« reste à virer », visible dans Budget) : elles ne sont pas reprises ici.
  const variableRemaining = s.categories.reduce((sum, c) => {
    if (c.personalOwner || personalAccountForCategory(s, c.id)) return sum;
    // budget(c, m) est la part strictement variable : les échéances fixes
    // liées à la catégorie sont déjà réservées via « fixed » ci-dessus.
    const spent = s.transactions.filter((t) =>
      t.type === "expense" && t.category === c.id && !t.trip && !t.fixed &&
      month(t.date) === m && ids.has(t.account),
    ).reduce((n, t) => n + t.amount, 0);
    return sum + Math.max(0, budget(c, m) - spent);
  }, 0);

  // Budgets perso en charge fixe : leur reste à virer sort du compte commun.
  const personalFixed = s.categories.reduce((sum, c) => sum + personalFixedRemaining(s, c, m), 0);
  const available = cash + remainingIncome + futureIncome - fixed - committed - savings - projectReserve - variableRemaining - personalFixed;
  return { cash, fixed, pending, committed, remainingIncome, futureIncome, savings,
    projects, projectReserve, variableRemaining, personalFixed, available, end };
}

/**
 * Balance prévisionnelle du mois : revenus du mois − (dépenses du mois + épargne).
 * Revenus : l'estimation habituelle, ou ce qui est réellement reçu pour ce mois
 * si c'est plus. On retire les dépenses déjà faites, les dépenses à venir
 * (échéances non payées, dépenses datées plus tard dans le mois) et ce qui reste
 * dans les budgets du quotidien. L'épargne n'y est pas déduite.
 */
export function monthBudgetBalance(s: State, m: string = month()) {
  const monthly = stats(s, m);
  const household = (accountId: string) => s.accounts.find((a) => a.id === accountId)?.group !== "personal";
  const received = s.transactions.filter((t) =>
    t.type === "income" && incomeBudgetMonth(t) === m && household(t.account),
  ).reduce((sum, t) => sum + t.amount, 0);
  const income = Math.max(monthly.plannedIncome, received);
  // Dépenses déjà faites : celles affichées dans le bloc « Dépenses » de l'accueil.
  const spent = monthly.spending;
  // Dépenses à venir : échéances du mois pas encore payées et dépenses saisies
  // avec une date future dans le mois.
  const upcomingDues = monthly.scheduled.filter((d) => !d.paid)
    .reduce((sum, d) => sum + d.rule.amount, 0);
  const upcomingTx = s.transactions.filter((t) =>
    t.type === "expense" && !t.trip && month(t.date) === m && t.date > today() && household(t.account),
  ).reduce((sum, t) => sum + t.amount, 0);
  // Budgets perso passés en charge fixe : le reste à virer est une dépense à venir.
  const fixedPersonalIds = new Set(s.categories.filter((c) => c.personalFixed).map((c) => c.id));
  const personalTransfers = monthly.tx.filter(isPersonalBudgetExpense);
  const sentFixed = personalTransfers.filter((t) => fixedPersonalIds.has(t.category || "")).reduce((n, t) => n + t.amount, 0);
  const personalFixedPlanned = Math.max(0, monthly.fixed - monthly.scheduled.reduce((sum, d) => sum + d.rule.amount, 0));
  const upcoming = upcomingDues + upcomingTx + (fixedPersonalIds.size ? Math.max(0, personalFixedPlanned - sentFixed) : 0);
  // Budget restant : ce qui reste à dépenser dans chaque budget du quotidien
  // (un budget dépassé ne compte pas en négatif : le dépassement est déjà
  // dans les dépenses faites).
  let householdBudgets = 0;
  const householdRemaining = s.categories.reduce((sum, c) => {
    if (c.personalOwner || personalAccountForCategory(s, c.id)) return sum;
    const planned = budget(c, m);
    householdBudgets += planned;
    const used = s.transactions.filter((t) =>
      t.type === "expense" && t.category === c.id && !t.trip && !t.fixed && month(t.date) === m && household(t.account),
    ).reduce((n, t) => n + t.amount, 0);
    return sum + Math.max(0, planned - used);
  }, 0);
  // Enveloppes personnelles : restant = enveloppes du mois − virements déjà faits.
  const personalPlanned = Math.max(0, monthly.variable - householdBudgets);
  const personalSent = personalTransfers.filter((t) => !fixedPersonalIds.has(t.category || "")).reduce((n, t) => n + t.amount, 0);
  const budgetRemaining = householdRemaining + Math.max(0, personalPlanned - personalSent);
  return { income, spent, upcoming, budgetRemaining, balance: income - spent - upcoming - budgetRemaining };
}

// kind « budget » : part estimée d'un budget variable restant, répartie sur
// les jours restants (regroupée à l'affichage).
export type DailyProjectionItem = { title: string; sub?: string; amount: number; kind?: "budget" };
export type DailyProjectionPoint = { date: string; balance: number; real: boolean; items: DailyProjectionItem[] };

/**
 * Évolution jour par jour du solde des comptes courants sur le mois m :
 * réelle jusqu'à aujourd'hui, puis projetée (échéances à leur date, virements
 * déjà programmés, revenus habituels pas encore reçus à leur date, budgets
 * variables restants répartis à parts égales sur les jours restants). Suit le
 * solde bancaire réel, pas la balance prévisionnelle (budget disciplinée) de
 * `monthEndAvailable` : un revenu qui finance le mois suivant y apparaît quand
 * même dès qu'il arrive, donc le dernier jour peut différer de `.available`.
 */
/** Jour du salaire principal dans le mois m (dernier jour si le mois est plus court). */
export function salaryDayOf(s: State, m: string) {
  const lastDay = Number(dateAt(m, 31).slice(8, 10));
  const monthlySources = (s.incomeSources ?? []).filter((src) => src.frequency === "monthly" && src.amount > 0);
  const main = [...monthlySources].sort((a, b) => b.amount - a.amount)[0];
  return Math.min(lastDay, Math.max(1, main?.day ?? s.salaryDay ?? 27));
}

export const DEFAULT_SAVINGS_CUSHION = 20000;

const adaptiveCache = new WeakMap<Tx[], { key: string; state: State; byMonth: Map<string, Map<string, AdaptiveSavings>> }>();
export type AdaptiveSavings = {
  /** Solde le plus bas prévu sur la période, avec l'épargne habituelle versée. */
  lowest: number;
  lowestDate: string;
  cushion: number;
  /** Épargne habituelle du mois (revenus − charges − budgets). */
  habitual: number;
  /** Épargne du mois déjà versée ou programmée. */
  alreadySaved: number;
  /** Ajout (surplus au-dessus du matelas) ou retrait (éviter le découvert). */
  adjustment: number;
  /** Épargne conseillée : habituelle + ajustement, jamais sous ce qui est déjà versé. */
  capacity: number;
  /** Part réellement versable (répartition et plafonds des comptes). */
  placed: number;
  from: string;
  to: string;
};

/** Au-delà, la courbe est trop incertaine : calcul habituel. */
const ADAPTIVE_HORIZON_MONTHS = 24;

/**
 * Épargne adaptée au trajet du compte. La période financée par le mois m va
 * du salaire qui le finance jusqu'à la veille du suivant (du 27 au 26 avec
 * un salaire qui finance le mois suivant). On trace la courbe du compte
 * commun sans l'épargne, on repère son point le plus bas à partir
 * d'aujourd'hui, et on épargne ce qui dépasse le matelas de sécurité.
 * Les mois sont enchaînés : ce qu'on épargne une période fait baisser le
 * compte des périodes suivantes.
 */
export function adaptiveSavings(s: State, m: string): AdaptiveSavings | undefined {
  if (!s.savingsAdaptive) return undefined;
  const current = month();
  if (m < current || m > shiftMonth(current, ADAPTIVE_HORIZON_MONTHS)) return undefined;
  let sum = 0;
  for (const t of s.transactions) sum += t.amount;
  const key = [today(), s.transactions.length, sum, s.rules.length, s.accounts.length, s.categories.length,
    s.projects.length, (s.savingDoneMonths ?? []).join(","), s.savingsCushion ?? "", s.salaryBudget ?? ""].join("|");
  let entry = adaptiveCache.get(s.transactions);
  if (!entry || entry.key !== key || entry.state !== s) {
    entry = { key, state: s, byMonth: new Map() };
    adaptiveCache.set(s.transactions, entry);
  }
  // Une période ne dépend que des précédentes : une série calculée plus loin sert aussi.
  let series = [...entry.byMonth.entries()].find(([upto]) => upto >= m)?.[1];
  if (!series) {
    // Calculer d'un coup jusqu'à 12 mois évite de tout refaire en naviguant.
    const upto = [m, shiftMonth(current, 12)].sort()[1];
    series = adaptiveSeries(s, upto);
    entry.byMonth.set(upto, series);
  }
  return series.get(m);
}

function adaptiveSeries(s: State, upto: string) {
  const result = new Map<string, AdaptiveSavings>();
  const nextFunding = (s.salaryBudget ?? "next") === "next";
  const done = s.savingDoneMonths ?? [];
  const months: string[] = [];
  for (let k = month(); k <= upto; k = shiftMonth(k, 1)) months.push(k);
  // Courbe de base : aucune épargne sur ces mois (et sans épargne adaptée,
  // pour ne pas boucler) ; l'épargne choisie est ensuite retirée mois après mois.
  const base: State = { ...s, savingsAdaptive: false, savingDoneMonths: [...done, ...months] };
  frozenMemo.set(base, { available: new Map(), curve: new Map() });
  const curves = new Map<string, DailyProjectionPoint[]>();
  const curve = (k: string) => {
    let points = curves.get(k);
    if (!points) curves.set(k, points = dailyProjection(base, k));
    return points;
  };
  const cushion = Math.max(0, s.savingsCushion ?? DEFAULT_SAVINGS_CUSHION);
  const now = today();
  const currentIds = new Set(s.accounts.filter((a) => a.group === "current").map((a) => a.id));
  let savedAhead = 0;
  for (const k of months) {
    if (done.includes(k)) continue;
    const from0 = nextFunding ? dateAt(shiftMonth(k, -1), salaryDayOf(s, shiftMonth(k, -1))) : dateAt(k, 1);
    const to = nextFunding ? previousDate(dateAt(k, salaryDayOf(s, k))) : dateAt(k, 31);
    const from = from0 < now ? now : from0;
    if (from > to) continue;
    const window = (month(from) === month(to) ? [month(from)] : [month(from), month(to)])
      .flatMap((x) => curve(x)).filter((p) => p.date >= from && p.date <= to);
    if (!window.length) continue;
    // Un revenu déjà reçu qui finance un mois suivant (salaire versé en avance,
    // le 22 au lieu du 27) est sur le compte mais réservé à cette période-là :
    // il ne doit pas gonfler le point bas, ni l'épargne, de la période k.
    const early = s.transactions.filter((t) => t.type === "income" && currentIds.has(t.account) &&
      t.date <= to && incomeBudgetMonth(t) > k);
    const reserved = (date: string) => early.reduce((n, t) => (t.date <= date ? n + t.amount : n), 0);
    const low = window.map((p) => ({ ...p, balance: p.balance - reserved(p.date) }))
      .reduce((a, b) => (b.balance < a.balance ? b : a));
    // Déjà versée (ou programmée à une date future) : déjà sortie de la courbe.
    const alreadySaved = s.transactions.filter((t) => isSavingsTransfer(s, t) && savingsBudgetMonth(t) === k)
      .reduce((n, t) => n + t.amount, 0);
    const habitual = Math.max(0, habitualSavingsCapacity(s, k));
    // Ce qui part vraiment : la répartition et les plafonds peuvent en laisser
    // une partie sur le compte courant, qui doit alors rester dans la courbe.
    const placed = (capacity: number, surplus = 0) =>
      Object.values(planSavings(s, k, capacity, surplus).amounts).reduce((n, x) => n + x, 0);
    const habitualLeft = Math.max(0, placed(habitual) - alreadySaved);
    // Point bas si l'épargne habituelle est versée.
    const lowest = low.balance - savedAhead - habitualLeft;
    // Au-dessus du matelas : le surplus s'ajoute. Sous zéro : on épargne moins
    // pour ne pas être à découvert. Entre les deux : épargne habituelle.
    const adjustment = lowest > cushion ? lowest - cushion : lowest < 0 ? lowest : 0;
    let capacity = alreadySaved + Math.max(0, Math.max(0, habitual - alreadySaved) + adjustment);
    if (adjustment < 0) {
      // Réduire ce qui part vraiment (répartition, plafonds) du montant manquant :
      // plus grande épargne dont le versement laisse le compte à 0 € au plus bas.
      const allowed = Math.max(0, habitualLeft + adjustment);
      let lo = 0, hi = Math.max(0, habitual);
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (Math.max(0, placed(mid) - alreadySaved) <= allowed) lo = mid; else hi = mid - 1;
      }
      capacity = Math.max(alreadySaved, lo);
    }
    const placedTotal = Math.max(alreadySaved, placed(capacity, Math.max(0, adjustment)));
    savedAhead += placedTotal - alreadySaved;
    result.set(k, { lowest, lowestDate: low.date, cushion, habitual, alreadySaved, adjustment,
      capacity, placed: placedTotal, from, to });
  }
  return result;
}

export function dailyProjection(s: State, m: string): DailyProjectionPoint[] {
  const memo = frozenMemo.get(s);
  if (!memo) return dailyProjectionRaw(s, m);
  let hit = memo.curve.get(m);
  if (!hit) memo.curve.set(m, hit = dailyProjectionRaw(s, m));
  return hit;
}

function dailyProjectionRaw(s: State, m: string): DailyProjectionPoint[] {
  const totals = monthEndAvailable(s, m);
  const end = totals.end;
  const lastDay = Number(end.slice(8, 10));
  const isFuture = m > month();
  const isPast = m < month();
  const realCutoffDay = isPast ? lastDay : isFuture ? 0 : Number(today().slice(8, 10));
  const numProjectedDays = lastDay - realCutoffDay;
  const firstProjectedDate = dateAt(m, realCutoffDay + 1);
  const asOf = isFuture ? previousDate(dateAt(m, 1)) : today();

  const accounts = s.accounts.filter((a) => a.group === "current" && !a.archived && a.date <= asOf);
  const ids = new Set(accounts.map((a) => a.id));
  const real = (date: string) => accounts.reduce((sum, a) => sum + balance(s, a.id, date), 0);
  // Mouvements réels d'un jour donné : net sur les comptes courants, même
  // signe que `balance()` ; les virements internes entre comptes courants
  // sont neutres et exclus.
  const realItems = (date: string): DailyProjectionItem[] => s.transactions
    .filter((t) => t.date === date && (ids.has(t.account) || ids.has(t.to || "")))
    .map((t) => {
      let amount = 0;
      if (ids.has(t.to || "")) amount += t.amount;
      if (ids.has(t.account)) {
        amount += ["income", "repay", "adjust", "interest"].includes(t.type) ? t.amount : -t.amount;
      }
      return { title: t.description || "Opération", amount };
    })
    .filter((i) => i.amount !== 0);

  const variableCategories = s.categories
    .filter((c) => !c.personalOwner && !personalAccountForCategory(s, c.id))
    .map((c) => {
      const spent = s.transactions.filter((t) =>
        t.type === "expense" && t.category === c.id && !t.trip && !t.fixed &&
        month(t.date) === m && ids.has(t.account),
      ).reduce((n, t) => n + t.amount, 0);
      return { category: c, remaining: Math.max(0, budget(c, m) - spent) };
    })
    .filter((c) => c.remaining > 0);

  // Revenus habituels (Réglages → Revenus) pas encore confirmés ce mois-ci :
  // le compte reçoit ce montant réel à sa date prévue dès qu'il tombe, qu'il
  // finance le budget de ce mois-ci ou du suivant (ex. salaire versé le 27
  // qui finance le mois suivant) — contrairement à la balance prévisionnelle
  // (monthEndAvailable), qui elle reste disciplinée et exclut ce qui finance
  // le mois suivant pour ne pas inciter à le dépenser par avance.
  const monthly = stats(s, m);
  const pendingAnchors = (s.incomeSources ?? [])
    .filter((src) => src.frequency === "monthly" && src.amount > 0 && !incomeSourceReceived(s, src, m))
    .map((src) => {
      const date0 = dateAt(m, src.day);
      return { label: src.name || "Revenu attendu", amount: src.amount, date: date0 < firstProjectedDate ? firstProjectedDate : date0 };
    });
  if (!s.incomeSources?.length && !(s.salaryReceivedMonths ?? []).includes(m)) {
    const date0 = dateAt(m, Math.min(31, Math.max(1, s.salaryDay ?? 27)));
    pendingAnchors.push({
      label: "Revenu attendu", amount: monthly.plannedIncome,
      date: date0 < firstProjectedDate ? firstProjectedDate : date0,
    });
  }
  const incomeByDate = new Map<string, { label: string; amount: number }[]>();
  pendingAnchors.filter((a) => a.amount > 0).forEach((a) => {
    incomeByDate.set(a.date, [...(incomeByDate.get(a.date) ?? []), { label: a.label, amount: a.amount }]);
  });
  // Revenus habituels non mensuels (trimestriels, annuels) pas encore reçus :
  // pas de date précise dans le mois, reportés en bloc en fin de mois.
  const remainingIncomeAtEnd = (s.incomeSources ?? [])
    .filter((src) => src.frequency !== "monthly" && src.amount > 0 && !incomeSourceReceived(s, src, m))
    .reduce((sum, src) => sum + src.amount, 0);

  // Un mois suivant repart du dernier point de la courbe du mois précédent
  // (solde réel projeté), pas de sa balance prévisionnelle : un salaire versé
  // fin de mois pour financer le mois suivant est déjà sur le compte.
  const previousPoints = isFuture ? dailyProjection(s, shiftMonth(m, -1)) : [];
  const startCash = previousPoints.length ? previousPoints[previousPoints.length - 1].balance : totals.cash;

  // L'épargne part le jour où tombe le salaire qui la finance. Avec un salaire
  // qui finance le mois suivant (versé le 27 pour le mois d'après), l'épargne de
  // m+1 est déduite ce jour-là ; celle de m, encore due, part dès aujourd'hui.
  // Pour un mois suivant, l'épargne de m a déjà été déduite dans la courbe de m-1.
  const nextFunding = (s.salaryBudget ?? "next") === "next";
  const salaryDay = salaryDayOf(s, m);
  const salaryDate = dateAt(m, salaryDay) < firstProjectedDate ? firstProjectedDate : dateAt(m, salaryDay);
  const savingsAtSalary = nextFunding ? monthEndAvailable(s, shiftMonth(m, 1)).savings : totals.savings;
  const savingsNow = nextFunding && !isFuture ? totals.savings : 0;
  // Budgets perso en charge fixe : virés à leur jour. Comme l'épargne, un
  // virement le jour du salaire (ou après) finance le mois suivant quand le
  // salaire finance le mois suivant ; le reste du mois en cours part dès aujourd'hui.
  const personalTransfers = s.categories.filter((c) => c.personalFixed && c.personalOwner).flatMap((c) => {
    const day = Math.min(lastDay, Math.max(1, c.personalFixedDay ?? 1));
    const at = dateAt(m, day) < firstProjectedDate ? firstProjectedDate : dateAt(m, day);
    const fundsNext = nextFunding && day >= salaryDay;
    if (!fundsNext) return [{ date: at, title: "Virement " + c.name, sub: undefined as string | undefined, amount: personalFixedRemaining(s, c, m) }];
    const next = shiftMonth(m, 1);
    return [
      { date: at, title: "Virement " + c.name, sub: "Budget de " + monthLabel(next), amount: personalFixedRemaining(s, c, next) },
      ...(!isFuture ? [{ date: firstProjectedDate, title: "Virement " + c.name, sub: "Reste à virer", amount: personalFixedRemaining(s, c, m) }] : []),
    ];
  }).filter((p) => p.amount > 0);
  const points: DailyProjectionPoint[] = [];
  let committedCum = 0;
  let duesCum = 0;
  let incomeCum = 0;
  let variableCumTotal = 0;
  const variableCumByCat = variableCategories.map(() => 0);

  for (let day = 1; day <= lastDay; day++) {
    const date = dateAt(m, day);
    if (day <= realCutoffDay) {
      points.push({ date, balance: real(date), real: true, items: realItems(date) });
      continue;
    }

    const items: DailyProjectionItem[] = [];
    const k = day - realCutoffDay;

    // Virements ou dépenses déjà saisis avec cette date future.
    s.transactions.filter((t) => t.date === date).forEach((t) => {
      if (!ids.has(t.account) || ids.has(t.to || "")) return;
      // Un revenu déjà saisi est réel à sa date, même s'il finance le mois
      // suivant (ex. salaire versé en avance) : il n'attend pas la fin du mois.
      if (t.type === "income") {
        incomeCum += t.amount;
        items.push({ title: t.description || "Revenu", amount: t.amount });
        return;
      }
      if (t.type === "repay") return;
      const amount = t.type === "adjust" ? Math.max(0, -t.amount) : t.amount;
      if (amount <= 0) return;
      committedCum += amount;
      items.push({ title: t.description || "Opération programmée", amount: -amount });
    });

    // Échéances à leur date, ou dès le premier jour projeté si en retard.
    totals.pending.forEach((d) => {
      const effective = d.date < firstProjectedDate ? firstProjectedDate : d.date;
      if (effective !== date) return;
      duesCum += d.rule.amount;
      items.push({ title: d.rule.name, sub: d.date < today() ? "En retard" : undefined, amount: -d.rule.amount });
    });

    // Budgets variables restants, répartis à parts égales sur les jours restants.
    variableCategories.forEach((c, i) => {
      const cum = numProjectedDays > 0 ? Math.round(c.remaining * k / numProjectedDays) : c.remaining;
      const dayAmount = cum - variableCumByCat[i];
      variableCumByCat[i] = cum;
      variableCumTotal += dayAmount;
      if (dayAmount > 0) {
        items.push({ title: c.category.name, sub: "Par jour · " + money(c.remaining) + " restants", amount: -dayAmount, kind: "budget" });
      }
    });

    // Revenus récurrents pas encore confirmés, à leur date prévue : comme un
    // revenu déjà daté, ce montant reste acquis les jours suivants.
    (incomeByDate.get(date) ?? []).forEach((a) => {
      items.push({ title: a.label, sub: "Prévu, à confirmer", amount: a.amount });
      incomeCum += a.amount;
    });

    if (day === realCutoffDay + 1 && savingsNow > 0) {
      items.push({ title: "Épargne du mois à verser", amount: -savingsNow });
      committedCum += savingsNow;
    }
    if (date === salaryDate && savingsAtSalary > 0) {
      items.push({ title: nextFunding ? "Épargne de " + monthLabel(shiftMonth(m, 1)) : "Épargne du mois", sub: "Versée avec le salaire", amount: -savingsAtSalary });
      committedCum += savingsAtSalary;
    }
    personalTransfers.filter((p) => p.date === date).forEach((p) => {
      items.push({ title: p.title, sub: p.sub, amount: -p.amount });
      committedCum += p.amount;
    });
    // Revenus restants sans date précise et projets : reportés au dernier jour.
    let endAdjust = 0;
    if (day === lastDay) {
      if (remainingIncomeAtEnd > 0) {
        items.push({ title: "Revenus restants", amount: remainingIncomeAtEnd });
        endAdjust += remainingIncomeAtEnd;
      }
      totals.projects.filter((p) => p.amount > 0).forEach((p) => {
        items.push({ title: p.project.name, amount: -p.amount });
        endAdjust -= p.amount;
      });
    }

    const dayBalance = startCash - committedCum - duesCum - variableCumTotal + incomeCum + endAdjust;
    points.push({ date, balance: dayBalance, real: false, items });
  }

  return points;
}

export function deposits(s: State, id: string) {

  const a = s.accounts.find((a) => a.id === id)!;

  return (

    a.contributed +

    s.transactions

      .filter((t) => t.date >= a.date && t.date <= today() && t.to === id)

      .reduce((n, t) => n + t.amount, 0)

  );

}

export type Due = {

  key: string;

  rule: Rule;

  date: string;

  paid?: Tx;

  cancelled: boolean;

};

export function dues(s: State, m: string): Due[] {

  return s.rules.flatMap((rule) => {

    const start = month(rule.start);

    const [y, k] = m.split("-").map(Number);

    const [sy, sk] = start.split("-").map(Number);

    const diff = (y - sy) * 12 + k - sk;

    if (

      diff < 0 ||

      diff % rule.interval ||

      (rule.count && diff / rule.interval >= rule.count)

    )

      return [];

    const date = dateAt(m, Number(rule.start.slice(8)));

    if (rule.end && date > rule.end) return [];

    const key = rule.id + ":" + date;

    return [

      {

        key,

        rule,

        date,

        paid: s.transactions.find((t) => t.dueKey === key),

        cancelled: s.cancelled.includes(key),

      },

    ];

  });

}

type IncomeSource = NonNullable<State["incomeSources"]>[number];

/** Un revenu habituel est reçu pour le mois `m` dès qu'une opération lui est
 * rattachée ce mois-là. Les anciennes confirmations manuelles (receivedMonths)
 * restent valables. Supprimer l'opération le fait redevenir attendu. */
export function incomeSourceReceived(s: State, src: IncomeSource, m: string) {
  return src.receivedMonths.includes(m) || s.transactions.some((t) =>
    t.type === "income" && t.incomeSource === src.id && month(t.date) === m);
}

/** Rappel « Confirmer ton salaire » pour le mois `m` au jour `on`.
 * Avec des revenus habituels : le premier revenu mensuel dont la date est
 * passée et qui n'est rattaché à aucune opération (deux salaires = deux
 * rappels successifs). Sans revenus habituels : le jour de salaire réglé.
 * Une confirmation manuelle du mois, ou un salaire saisi sans rattachement
 * (ancienne façon de faire), éteint le rappel comme avant. */
export function salaryReminderFor(s: State, m: string, on: string) {
  const sources = s.incomeSources ?? [];
  const unlinkedSalary = s.transactions.some((t) =>
    t.type === "income" && t.incomeType === "Salaire" && month(t.date) === m && t.date <= on &&
    (!sources.length || !t.incomeSource));
  if ((s.salaryReceivedMonths ?? []).includes(m) || unlinkedSalary) return undefined;
  if (!sources.length) {
    const date = dateAt(m, Math.min(31, Math.max(1, s.salaryDay ?? 27)));
    return on >= date ? { date, source: undefined } : undefined;
  }
  const source = sources
    .filter((src) => src.frequency === "monthly" && src.amount > 0 && dateAt(m, src.day) <= on &&
      !incomeSourceReceived(s, src, m))
    .sort((a, b) => a.day - b.day)[0];
  return source ? { date: dateAt(m, source.day), source } : undefined;
}

// Tolérances de reconnaissance à la saisie : montant à ±10 % (au moins 1 €),
// date à 10 jours au plus de celle prévue.
// Import de relevé (« strict », sans confirmation ligne à ligne) : 5 jours,
// montant exact pour une échéance, à ±5 % pour un revenu.
const MATCH_DAYS = 10;
const STRICT_DAYS = 5;
const amountClose = (a: number, expected: number) =>
  Math.abs(a - expected) <= Math.max(100, Math.round(expected * 0.1));
type MatchOptions = { strict?: boolean };
const daysApart = (a: string, b: string) =>
  Math.abs(Date.parse(a + "T12:00:00Z") - Date.parse(b + "T12:00:00Z")) / 86400000;

/** Revenu habituel mensuel pas encore reçu qui ressemble à un revenu saisi
 * (montant et date proches) : proposé pour être rattaché. Le plus proche
 * en montant l'emporte. */
export function matchIncomeSource(s: State, amount: number, date: string, { strict }: MatchOptions = {}): IncomeSource | undefined {
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const m = month(date);
  const close = (expected: number) => strict
    ? Math.abs(amount - expected) <= Math.round(expected * 0.05)
    : amountClose(amount, expected);
  return (s.incomeSources ?? [])
    .filter((src) => src.frequency === "monthly" && src.amount > 0 && !incomeSourceReceived(s, src, m) &&
      close(src.amount) && daysApart(date, dateAt(m, src.day)) <= (strict ? STRICT_DAYS : MATCH_DAYS))
    .sort((a, b) => Math.abs(amount - a.amount) - Math.abs(amount - b.amount))[0];
}

/** Échéance non payée (dépense fixe ou crédit) qui ressemble à une dépense
 * saisie : même compte, montant et date proches (mois voisins compris). La plus
 * proche en montant puis en date l'emporte. */
export function matchDue(s: State, amount: number, date: string, account: string, { strict }: MatchOptions = {}): Due | undefined {
  if (!(amount > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const m = month(date);
  return [shiftMonth(m, -1), m, shiftMonth(m, 1)]
    .flatMap((x) => dues(s, x))
    .filter((d) => !d.paid && !d.cancelled && d.rule.kind !== "repay" && d.rule.account === account &&
      !dueBeforeOpening(s, d) && (strict ? amount === d.rule.amount : amountClose(amount, d.rule.amount)) &&
      daysApart(date, d.date) <= (strict ? STRICT_DAYS : MATCH_DAYS))
    .sort((a, b) => Math.abs(amount - a.rule.amount) - Math.abs(amount - b.rule.amount) ||
      daysApart(date, a.date) - daysApart(date, b.date))[0];
}

// Une échéance antérieure à l'ouverture du compte dans Wimm est déjà comprise
// dans le solde de départ : elle n'est ni à valider ni à retirer du disponible.
export function dueBeforeOpening(s: State, d: Due) {
  const a = s.accounts.find((a) => a.id === d.rule.account);
  if (!a || d.date >= a.date) return false;
  return !(d.rule.openingUnpaid && month(d.date) === month(a.date));
}

// Enregistre comme payées les échéances du mois d'ouverture déjà passées avant
// l'ouverture du compte (« déjà prélevé avant Wimm »). Datées avant l'ouverture,
// elles ne modifient pas le solde mais comptent dans les charges payées du mois.
// « paid » précise ce que dit l'utilisateur pour l'échéance du mois d'ouverture :
// true = déjà prélevée (même si sa date est après l'ouverture), false = pas
// encore prélevée (même si sa date est avant). Sans réponse, la date décide.
export function settleDuesBeforeOpening(s: State, ruleId?: string, paid?: boolean) {
  for (const rule of s.rules) {
    if (ruleId && rule.id !== ruleId) continue;
    if (rule.kind === "repay") continue;
    const a = s.accounts.find((a) => a.id === rule.account);
    if (!a) continue;
    if (paid === false) { rule.openingUnpaid = true; continue; }
    for (const d of dues(s, month(a.date))) {
      if (d.rule.id !== rule.id || d.paid || d.cancelled) continue;
      if (d.date >= a.date && !paid) continue;
      // Déjà prélevée avant l'ouverture : datée au plus tard la veille, elle
      // est comprise dans le solde de départ.
      const date = d.date < a.date ? d.date : previousDate(a.date);
      s.transactions.push({
        id: uid(), type: "expense", amount: rule.amount, date,
        description: rule.name, account: rule.account,
        category: rule.category || undefined, fixed: true, dueKey: d.key,
      });
    }
  }
}

export function overdue(s: State) {

  const starts = s.rules.map((r) => month(r.start)).sort();

  let m = starts[0] || month();

  const out: Due[] = [];

  let guard = 0;

  while (m <= month() && guard++ < 1200) {

    out.push(

      ...dues(s, m).filter((d) => d.date <= today() && !d.paid && !d.cancelled &&
        !dueBeforeOpening(s, d)),

    );

    m = shiftMonth(m, 1);

  }

  return out;

}

export function frozenForecast(s: State, m: string) {
  return m < month() ? s.monthlyForecasts?.[m] : undefined;
}

export function savingsBudgetMonth(t: Tx) {
  return t.savingMonth || month(t.date);
}

export function isSavingsTransfer(s: State, t: Tx) {
  return t.type === "transfer" &&
    s.accounts.find(a => a.id === t.account)?.group === "current" &&
    ["wealth", "travel"].includes(s.accounts.find(a => a.id === t.to)?.group || "");
}

export function monthlySavings(s: State, m: string) {
  return s.transactions.filter(t => isSavingsTransfer(s, t) &&
    savingsBudgetMonth(t) === m && t.date <= today())
    .reduce((sum, t) => sum + t.amount, 0);
}

/** Un virement personnel finance une enveloppe, sans être une consommation bancaire. */
export function isPersonalBudgetExpense(t: Tx) {
  return t.type === "personal_transfer" && (t.personalKind || "budget") === "budget";
}
/** Reste à virer d'un budget perso passé en charge fixe, pour le mois m. */
export function personalFixedRemaining(s: State, c: Category, m: string) {
  if (!c.personalFixed || !c.personalOwner || (c.archived && c.archived <= m)) return 0;
  return Math.max(0, personalBudgetEnvelope(s, c.personalOwner, c.id, m, c.personalSince).remaining);
}

/** Mois budgétaire d'une opération : celui qu'elle finance ou concerne. */
export function transactionBudgetMonth(t: Tx) {
  if (t.type === "income") return incomeBudgetMonth(t);
  if (t.type === "transfer" && t.savingMonth) return t.savingMonth;
  if (isPersonalBudgetExpense(t)) return t.personalStartMonth || month(t.date);
  return month(t.date);
}

/** Foyer vu à partir du premier mois suivi, pour l'analyse uniquement (jamais pour les soldes). */
export function withTrackingStart(s: State): State {
  const start = s.trackingStart;
  if (!start) return s;
  return { ...s, transactions: s.transactions.filter(t => transactionBudgetMonth(t) >= start) };
}

export function expenseBudgetMonth(t: Tx) {
  return isPersonalBudgetExpense(t) ? (t.personalStartMonth || month(t.date)) : month(t.date);
}

/** Estimation indicative au prorata des soldes quotidiens et de la fiscalité déclarée. */
export function estimatedAnnualInterest(s: State, a: Account, year: number) {
  if (a.group === "current" || a.group === "personal" || a.archived || a.rate <= 0 || a.date > `${year}-12-31`) return 0;
  const start = Date.UTC(year, 0, 1);
  const days = (Date.UTC(year + 1, 0, 1) - start) / 86400000;
  let accumulated = 0;
  for (let day = 0; day < days; day++) {
    const date = new Date(start + day * 86400000).toISOString().slice(0, 10);
    if (date >= a.date) accumulated += balance(s, a.id, date);
  }
  const gross = Math.round(accumulated * (a.rate / 100) / days);
  return a.taxMode === "yield"
    ? Math.round(gross * (1 - Math.max(0, Math.min(100, a.taxRate ?? 0)) / 100))
    : gross;
}

/** Ne propose une hausse qu'après deux mois entièrement clos et dépassés. */
export function consecutiveBudgetOverruns(s: State, currentMonth: string) {
  const previousMonth = shiftMonth(currentMonth, -1);
  // Un mois avant le début du suivi n'est pas comparable.
  if (s.trackingStart && shiftMonth(currentMonth, -2) < s.trackingStart) return [];
  const earlier = new Map(budgetOverruns(s, shiftMonth(currentMonth, -2))
    .filter(item => item.limit > 0).map(item => [item.id, item]));
  return budgetOverruns(s, previousMonth)
    .filter(item => item.limit > 0 && earlier.has(item.id) &&
      !s.budgetIncreaseDecisions?.[`${currentMonth}:${item.id}`])
    .map(item => ({ ...item, previousSpent: earlier.get(item.id)!.spent,
      suggested: Math.ceil(Math.max(item.spent, earlier.get(item.id)!.spent, budget(s.categories.find(c => c.id === item.id)!, currentMonth)) / 100) * 100 }));
}

export function stats(
  s: State,
  m: string,
  personalCache?: PersonalEnvelopeCache,
) {

  // Les opérations du compte personnel restent dans son historique,
  // mais ne sont pas mélangées aux dépenses du foyer.
  const tx = s.transactions.filter(
    (t) =>
      (isPersonalBudgetExpense(t) ? expenseBudgetMonth(t) : month(t.date)) === m &&
      t.date <= today() &&
      s.accounts.find((a) => a.id === t.account)?.group !== "personal",
  );

  const scheduled = dues(s, m).filter(
    (d) =>
      !d.cancelled &&
      d.rule.kind !== "repay" &&
      s.accounts.find((a) => a.id === d.rule.account)?.group !== "personal",
  );

  const forecast = frozenForecast(s, m);
  const plannedIncome = forecast?.income ?? s.income;
  // Budgets perso passés en charge fixe : retirés des variables, ajoutés aux fixes.
  let personalFixedAmount = 0;

  // Pour une catégorie liée à un compte personnel :
  // budget perso total - mensualités déjà comptées en charges fixes.
  // Ainsi 150 € de budget avec une mensualité de 40 € donne bien
  // 40 € de fixe + 110 € d'enveloppe restante = 150 €.
  const variable = forecast?.variable ?? s.categories.reduce((n, c) => {

    const legacyPersonal =
      personalAccountForCategory(s, c.id);

    if (!c.personalOwner && !legacyPersonal)
      return n + budget(c, m);

    const envelope = c.personalOwner
      ? personalBudgetEnvelope(
          s,
          c.personalOwner,
          c.id,
          m,
          undefined,
          personalCache,
        )
      : personalEnvelope(
          s,
          legacyPersonal!.id,
          m,
        );

    const fixedInsideEnvelope = scheduled
      .filter((d) => d.rule.category === c.id)
      .reduce(
        (sum, d) => sum + d.rule.amount,
        0,
      );

    // Les avances ne s'ajoutent pas au budget :
    // elles consomment une partie de l'enveloppe existante.
    const personalAmount = Math.max(0, envelope.available - fixedInsideEnvelope);
    if (c.personalFixed) {
      personalFixedAmount += personalAmount;
      return n;
    }
    return n + personalAmount;

  }, 0);

  const fixed = forecast?.fixed ?? scheduled.reduce((n, d) => n + d.rule.amount, 0) + personalFixedAmount;

  const income = s.transactions
    .filter(
      (t) =>
        t.type === "income" &&
        t.date <= today() &&
        incomeBudgetMonth(t) === m &&
        s.accounts.find((a) => a.id === t.account)?.group !== "personal",
    )
    .reduce((n, t) => n + t.amount, 0);

  // Seuls les salaires financent l'épargne du mois : primes, remboursements,
  // ventes et autres revenus restent sur le compte sans gonfler l'objectif.
  const salaryIncome = s.transactions
    .filter(
      (t) =>
        t.type === "income" &&
        isSalaryIncome(t) &&
        t.date <= today() &&
        incomeBudgetMonth(t) === m &&
        s.accounts.find((a) => a.id === t.account)?.group !== "personal",
    )
    .reduce((n, t) => n + t.amount, 0);

  const personalFixedIds = new Set(s.categories.filter((c) => c.personalFixed).map((c) => c.id));
  const fixedPaid = tx
    .filter((t) => (t.type === "expense" && t.fixed && !t.trip) ||
      (isPersonalBudgetExpense(t) && personalFixedIds.has(t.category || "")))
    .reduce((n, t) => n + t.amount, 0);

  const spending = tx
    .filter((t) => (t.type === "expense" && !t.trip) || isPersonalBudgetExpense(t))
    .reduce((n, t) => n + t.amount, 0);

  const saved = monthlySavings(s, m);

  return {

    tx,

    scheduled,

    fixed,

    variable,

    income,

    salaryIncome,

    fixedPaid,

    spending,

    saved,
    plannedIncome,
    forecast,

    capacity: plannedIncome - fixed - variable,

    actualCapacity: salaryIncome - fixed - variable,

  };

}

export function budgetOverruns(s: State, m: string) {
  const monthly = stats(s, m);
  return s.categories.flatMap((c) => {
    if (c.archived && c.archived <= m) return [];
    const legacy = personalAccountForCategory(s, c.id);
    const envelope = c.personalOwner
      ? personalBudgetEnvelope(s, c.personalOwner, c.id, m, c.personalSince)
      : legacy ? personalEnvelope(s, legacy.id, m) : null;
    const limit = envelope ? envelope.available : budget(c, m);
    const spent = envelope ? envelope.committed : monthly.tx.filter(
      (t) => t.type === "expense" && t.category === c.id && !t.fixed && !t.trip,
    ).reduce((sum, t) => sum + t.amount, 0);
    return spent > limit ? [{ id: c.id, name: c.name, limit, spent, excess: spent - limit }] : [];
  });
}

export function monthlyReview(s: State, m: string) {
  const now = today();
  const currentMonth = month(now);
  const previousMonth = shiftMonth(m, -1);
  const inProgress = m === currentMonth;
  const cutoff = inProgress ? now : dateAt(m, 31);
  const previousCutoff = dateAt(previousMonth, inProgress ? Number(now.slice(8)) : 31);
  const household = (t: Tx) => s.accounts.find((a) => a.id === t.account)?.group !== "personal";
  const expenses = (period: string, until: string) => s.transactions.filter(
    (t) => t.type === "expense" && month(t.date) === period &&
      t.date <= until && t.date <= now && household(t),
  );
  const all = expenses(m, cutoff);
  const ordinary = all.filter((t) => !t.trip);
  const previous = expenses(previousMonth, previousCutoff).filter((t) => !t.trip);
  const spending = ordinary.reduce((sum, t) => sum + t.amount, 0);
  const previousSpending = previous.reduce((sum, t) => sum + t.amount, 0);
  const grouped = new Map<string, number>();
  for (const t of ordinary) {
    const id = t.category || "";
    grouped.set(id, (grouped.get(id) || 0) + t.amount);
  }
  const categories = Array.from(grouped, ([id, amount]) => ({
    id, name: s.categories.find((c) => c.id === id)?.name || "Sans catégorie", amount,
  })).sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  const savings = monthlySavings(s, m);
  return { spending, previousSpending, difference: spending - previousSpending,
    hasPreviousExpenses: previous.length > 0, categories, savings,
    travelSpending: all.filter((t) => t.trip).reduce((sum, t) => sum + t.amount, 0),
    previousMonth, previousCutoff, cutoff, inProgress };
}

export function loanRemaining(s: State, id: string) {

  const l = s.loans.find((l) => l.id === id);

  return l

    ? l.amount -

        s.transactions

          .filter((t) => t.loanId === id && t.type === "repay")

          .reduce((n, t) => n + t.amount, 0)

    : 0;

}

/**
 * Avancement d'un échéancier (crédit, charge fixe à versement unique…) :
 * échéances déjà réglées, restantes (ni payées ni annulées) et montant
 * correspondant encore dû.
 */
export function ruleProgress(s: State, r: Rule) {
  let paid = 0, remainingCount = 0, remaining = 0;
  for (let i = 0; i < (r.count || 0); i++) {
    const date = addMonths(r.start, i * r.interval);
    const key = r.id + ":" + date;
    if (s.transactions.some((t) => t.dueKey === key)) { paid++; continue; }
    if ((!r.end || date <= r.end) && !s.cancelled.includes(key)) {
      remaining += r.amount;
      remainingCount++;
    }
  }
  return { paid, remainingCount, remaining };
}

/**
 * Crédit terminé : toutes ses échéances sont payées ou annulées, ou il a été
 * arrêté avant aujourd'hui. Renvoie la date de la dernière échéance (pour le
 * classer par année dans les archives), sinon undefined (crédit en cours).
 */
export function creditFinishedOn(
  r: { id: string; start: string; interval: number; count: number; end?: string },
  isSettled: (key: string) => boolean,
  now = today(),
) {
  let last: string | undefined;
  let open = false;
  for (let i = 0; i < (r.count || 0); i++) {
    const date = addMonths(r.start, i * r.interval);
    if (r.end && date > r.end) break;
    last = date;
    if (!isSettled(r.id + ":" + date)) open = true;
  }
  if (r.end && r.end < now) return last ?? r.end;
  return last && !open ? last : undefined;
}

/** Échéancier d'un crédit : chaque échéance avec son état (payée, annulée, en retard, à venir). */
export function creditSchedule(
  r: { id: string; start: string; interval: number; count: number; amount: number; end?: string },
  paidTx: (key: string) => { date: string; amount: number } | undefined,
  isCancelled: (key: string) => boolean = () => false,
  now = today(),
) {
  const items: { key: string; date: string; amount: number;
    status: "paid" | "cancelled" | "late" | "upcoming"; paidOn?: string }[] = [];
  for (let i = 0; i < (r.count || 0); i++) {
    const date = addMonths(r.start, i * r.interval);
    if (r.end && date > r.end) break;
    const key = r.id + ":" + date;
    const tx = paidTx(key);
    if (tx) items.push({ key, date, amount: tx.amount, status: "paid", paidOn: tx.date });
    else if (isCancelled(key)) items.push({ key, date, amount: r.amount, status: "cancelled" });
    else items.push({ key, date, amount: r.amount, status: date < now ? "late" : "upcoming" });
  }
  return items;
}

export function allocation(

  s: State,

  capacity: number,

  bal: Record<string, number>,

  dep: Record<string, number>,

  /** Répartir tout le montant entre les comptes, au prorata de leur part. */
  normalized = false,

) {

  const amounts: Record<string, number> = {};

  let unused = Math.max(0, capacity);

  const total = s.accounts

    .filter((a) => !a.archived && ["wealth", "travel"].includes(a.group))

    .reduce((n, a) => n + a.allocation, 0);

  if (total > 100.0001) throw Error("La répartition dépasse 100 %.");

  function place(id: string, n: number, seen: string[] = []) {

    if (!n || seen.includes(id)) return;

    const a = s.accounts.find((a) => a.id === id && !a.archived);

    if (!a || !["wealth", "travel"].includes(a.group)) return;

    const space =

      a.cap > 0

        ? Math.max(

            0,

            a.cap -

              (a.capType === "balance" ? bal[id] : dep[id]) -

              (amounts[id] || 0),

          )

        : n;

    const put = Math.min(n, space);

    amounts[id] = (amounts[id] || 0) + put;

    unused -= put;

    if (n > put && a.relay) place(a.relay, n - put, [...seen, id]);

  }

  let roundingBudget = Math.max(0, capacity);

  for (const a of s.accounts.filter(

    (a) => ["wealth", "travel"].includes(a.group) && !a.archived,

  )) {

    const share = normalized ? (total > 0 ? (a.allocation * 100) / total : 0) : a.allocation;

    const target = Math.min(

      roundingBudget,

      Math.round((Math.max(0, capacity) * share) / 100),

    );

    roundingBudget -= target;

    place(a.id, target);

  }

  return { amounts, unused };

}

/** Estimation des revenus habituels mensuels pas encore arrivés pour le mois
 * budgétaire `m`, quand une partie des salaires de ce mois est déjà saisie.
 * Un salaire saisi sans rattachement à un revenu habituel ne dit pas lequel
 * est arrivé : on garde alors l'ancien calcul (salaires réels seulement). */
export function pendingSalaryEstimate(s: State, m: string) {
  const sources = (s.incomeSources ?? []).filter((src) => src.frequency === "monthly" && src.amount > 0);
  if (!sources.length) return 0;
  const salaries = s.transactions.filter((t) => isSalaryIncome(t) && t.date <= today() &&
    incomeBudgetMonth(t) === m && s.accounts.find((a) => a.id === t.account)?.group !== "personal");
  if (!salaries.length || salaries.some((t) => !sources.some((src) => src.id === t.incomeSource))) return 0;
  return sources
    .filter((src) => !salaries.some((t) => t.incomeSource === src.id))
    .reduce((sum, src) => sum + src.amount, 0);
}

/** Base de l'épargne du mois, partagée par l'objectif, son explication (i)
 * et le contrôle des virements. Aucun salaire arrivé (mois futur compris) :
 * revenus estimés. Sinon : salaires réels arrivés, plus l'estimation des
 * revenus habituels encore attendus. */
/** Épargne habituelle : revenus (salaires reçus + attendus, sinon prévus) − charges fixes − budgets. */
export function habitualSavingsCapacity(s: State, m: string) {
  const st = stats(s, m);
  if (st.salaryIncome <= 0) return st.capacity;
  return st.salaryIncome + pendingSalaryEstimate(s, m) - st.fixed - st.variable;
}

export function savingsBasis(s: State, m: string) {
  const st = stats(s, m);
  const charges = st.fixed + st.variable;
  // Épargne adaptée : l'épargne habituelle, ajustée selon le point bas prévu du compte.
  const adaptive = adaptiveSavings(s, m);
  if (st.salaryIncome <= 0)
    return { estimated: true, received: 0, pending: 0, income: st.plannedIncome, charges,
      classicCapacity: st.capacity, adaptive, capacity: adaptive?.capacity ?? st.capacity };
  const pending = pendingSalaryEstimate(s, m);
  const income = st.salaryIncome + pending;
  return { estimated: false, received: st.salaryIncome, pending, income, charges,
    classicCapacity: income - charges, adaptive, capacity: adaptive?.capacity ?? income - charges };
}

// Soldes et versements du jour de chaque compte : identiques pour tous les
// mois, mais monthlyPlan est appelé des centaines de fois par la courbe.
// Mis en cache tant que les opérations et comptes ne changent pas.
const planBaseCache = new WeakMap<Tx[], { key: string; accounts: Account[]; bs: Record<string, number>; ds: Record<string, number> }>();
function planBase(s: State) {
  let sum = 0;
  for (const t of s.transactions) sum += t.amount;
  const key = today() + "|" + s.transactions.length + "|" + sum + "|" + s.accounts.length + "|" +
    s.accounts.reduce((n, a) => n + a.opening + a.contributed, 0);
  const hit = planBaseCache.get(s.transactions);
  if (hit && hit.key === key && hit.accounts === s.accounts) return { bs: { ...hit.bs }, ds: { ...hit.ds } };
  const bs = Object.fromEntries(s.accounts.map((a) => [a.id, balance(s, a.id)]));
  const ds = Object.fromEntries(s.accounts.map((a) => [a.id, deposits(s, a.id)]));
  planBaseCache.set(s.transactions, { key, accounts: s.accounts, bs, ds });
  return { bs: { ...bs }, ds: { ...ds } };
}

export function monthlyPlan(s: State, m: string) {
  const basis = savingsBasis(s, m);
  return planSavings(s, m, basis.capacity, Math.max(0, basis.adaptive?.adjustment ?? 0));
}

/**
 * Répartit l'épargne du mois entre les comptes d'épargne. Le surplus de
 * l'épargne adaptée est réparti sur les comptes qui reçoivent déjà de
 * l'épargne, au prorata de leur part (même si la répartition ne fait pas
 * 100 %), dans la limite des plafonds.
 */
export function planSavings(s: State, m: string, capacity: number, surplus = 0) {
  const { bs, ds } = planBase(s);
  for (const t of s.transactions.filter((t) =>
    isSavingsTransfer(s, t) && savingsBudgetMonth(t) === m && t.date <= today())) {
    if (t.to) {
      bs[t.to] -= t.amount;
      ds[t.to] -= t.amount;
    }
  }
  const extra = Math.min(Math.max(0, capacity), Math.max(0, surplus));
  const first = allocation(s, capacity - extra, bs, ds);
  if (extra <= 0) return first;
  for (const [id, n] of Object.entries(first.amounts)) {
    bs[id] = (bs[id] ?? 0) + n;
    ds[id] = (ds[id] ?? 0) + n;
  }
  const second = allocation(s, extra, bs, ds, true);
  const amounts = { ...first.amounts };
  for (const [id, n] of Object.entries(second.amounts)) amounts[id] = (amounts[id] ?? 0) + n;
  return { amounts, unused: first.unused + second.unused };
}

/**
 * Projet compté dans la simulation : actif, pas encore financé, à venir, et
 * pas une hypothèse déjà remplacée par un projet concret rattaché.
 */
export function isSimulatedProject(s: State, p: Project, asOf = today()) {
  if (!p.active || p.settled || p.date < asOf) return false;
  return !(p.plan && s.projects.some((x) => !x.plan && x.linkedPlan === p.id));
}

export function projectRemaining(s: State, p: Project) {
  const trip = s.trips.find((t) => t.projectId === p.id);
  if (!trip) return p.amount;
  // Ce qui a déjà servi au voyage n'est plus à retirer au départ.
  // (Anciennes données : tout virement rattaché au voyage compte aussi comme déjà mis à part.)
  const transfers = s.transactions
    .filter((t) => t.type === "transfer" && t.trip === trip.id && t.date <= today())
    .reduce((n, t) => n + t.amount, 0);
  return Math.max(0, p.amount - Math.max(tripUsed(s, trip), transfers));
}

/** Dépenses du voyage déjà passées, quel que soit le compte. */
export function tripSpent(s: State, trip: Trip, asOf = today()) {
  return s.transactions
    .filter((t) => t.type === "expense" && t.trip === trip.id && t.date <= asOf)
    .reduce((n, t) => n + t.amount, 0);
}

/**
 * Argent déjà consacré au voyage : ses dépenses, ou ce qui est sorti de
 * l'épargne pour lui (virements « Financer » et dépenses payées depuis
 * l'épargne) si c'est plus. Un virement suivi de la dépense n'est compté qu'une fois.
 */
export function tripUsed(s: State, trip: Trip, asOf = today()) {
  const group = (id?: string) => s.accounts.find((a) => a.id === id)?.group;
  const saving = (id?: string) => group(id) === "wealth" || group(id) === "travel";
  const out = s.transactions
    .filter((t) => t.trip === trip.id && t.date <= asOf)
    .reduce((n, t) =>
      t.type === "transfer"
        ? n + (saving(t.account) && !saving(t.to) ? t.amount : !saving(t.account) && saving(t.to) ? -t.amount : 0)
        : t.type === "expense" && saving(t.account) ? n + t.amount : n, 0);
  return Math.max(tripSpent(s, trip, asOf), out);
}

/** Cause d'un manque de trésorerie dans les projections. */
export type DeficitCause = {
  kind: "expenses" | "project";
  /** « Dépenses du mois » ou nom du projet. */
  label: string;
  /** Compte qui n'a pas pu payer (identifiant ; vide si aucun compte courant). */
  account: string;
  amount: number;
  /** Premier mois concerné (AAAA-MM). */
  since: string;
};

export function project(s: State, years: number) {

  // Soldes de départ = situation réelle actuelle.

  const b: Record<string, number> = Object.fromEntries(

    s.accounts.map((a) => [a.id, balance(s, a.id)]),

  );

  // Versements cumulés utilisés notamment pour les plafonds

  // de type "deposits" (ex. PEA).

  const d: Record<string, number> = Object.fromEntries(

    s.accounts.map((a) => [a.id, deposits(s, a.id)]),

  );

  /*
   * Solde parallèle utilisé uniquement pour afficher
   * la valeur après fiscalité.
   *
   * Pour un livret fiscalisé, les intérêts sont capitalisés
   * après prélèvement.
   *
   * Pour un PEA, la fiscalité reste latente jusqu'à la sortie.
   */
  const netB: Record<string, number> =
    Object.fromEntries(
      s.accounts.map(
        (a) => [
          a.id,
          balance(s, a.id),
        ],
      ),
    );

  /*
   * Pour les comptes dont les intérêts sont fiscalisés au versement
   * (ex. livret fiscalisé type Bourso+), les intérêts ne sont pas
   * capitalisés chaque mois.
   *
   * On les accumule pendant l'année puis on les crédite en une fois.
   */
  const pendingGrossInterest: Record<string, number> =
    Object.fromEntries(
      s.accounts.map((a) => [a.id, 0]),
    );

  const pendingNetGrossInterest: Record<string, number> =
    Object.fromEntries(
      s.accounts.map((a) => [a.id, 0]),
    );

  /*
   * Rendement brut généré par année civile.
   *
   * Exemple :
   * janvier 2028 affichera les gains réellement
   * générés entre janvier et décembre 2027.
   */
  const interestByYear: Record<string, number> = {};

  const projectionStartYear =
    Number(month().slice(0, 4));

  let deficit = 0;

  let deficitSince = "";

  /** D'où vient le manque : une ligne par compte et par cause, avec son premier mois. */
  const deficitCauses: DeficitCause[] = [];

  const points: {

    date: string;

    wealth: number;

    travel: number;

    current: number;

    total: number;

    wealthNet: number;

    taxEstimate: number;

    interest: number;

    savedTotal: number;

    deficit: number;

    deficitSince?: string;

    deficitCauses?: DeficitCause[];

  }[] = [];

  const activeAccounts = () => s.accounts.filter((a) => !a.archived);

  const sumGroup = (group: Account["group"]) =>

    activeAccounts()

      .filter((a) => a.group === group)

      .reduce((n, a) => n + (b[a.id] || 0), 0);

  const push = (date: string) => {

    const current = sumGroup("current");

    /*
     * Une ligne de janvier affiche les gains
     * de l'année civile précédente.
     *
     * La première année éventuellement incomplète
     * depuis aujourd'hui n'est pas affichée.
     */
    const pointYear =
      Number(date.slice(0, 4));

    const pointMonth =
      date.slice(5, 7);

    const previousYear =
      pointYear - 1;

    const annualInterest =
      pointMonth === "01" &&
      previousYear > projectionStartYear
        ? interestByYear[
            String(previousYear)
          ] || 0
        : 0;

    const wealth = sumGroup("wealth");

    const travel = sumGroup("travel");

    const wealthNet =
      activeAccounts()
        .filter(
          (a) =>
            a.group === "wealth",
        )
        .reduce(
          (sum, a) => {

            const gross =
              Math.max(
                0,
                b[a.id] || 0,
              );

            const rate =
              Math.max(
                0,
                a.taxRate ?? 0,
              );

            if (
              !rate ||
              a.taxMode === "none" ||
              !a.taxMode
            )
              return sum + gross;

            /*
             * Livret fiscalisé :
             * netB a déjà capitalisé les intérêts
             * après fiscalité chaque mois.
             */
            if (
              a.taxMode === "yield"
            )
              return (
                sum +
                Math.max(
                  0,
                  netB[a.id] || 0,
                )
              );

            /*
             * PEA / fiscalité à la sortie :
             * la performance brute continue à capitaliser.
             * On estime seulement ici la taxation
             * de la plus-value.
             */
            const contributed =
              Math.max(
                0,
                d[a.id] || 0,
              );

            const gain =
              Math.max(
                0,
                gross - contributed,
              );

            return (
              sum +
              Math.max(
                0,
                gross -
                  Math.round(
                    gain *
                      rate /
                      100,
                  ),
              )
            );

          },
          0,
        );

    const taxEstimate =
      Math.max(
        0,
        wealth - wealthNet,
      );

    /*
     * Versements cumulés sur les comptes patrimoine.
     * Les intérêts ne sont pas inclus.
     * L'épargne voyage reste affichée séparément.
     */
    const savedTotal =
      activeAccounts()
        .filter(
          (a) =>
            a.group === "wealth",
        )
        .reduce(
          (sum, a) =>
            sum +
            Math.max(
              0,
              d[a.id] || 0,
            ),
          0,
        );

    points.push({

      date,

      current,

      wealth,

      wealthNet,

      taxEstimate,

      interest:
        annualInterest,

      savedTotal,

      travel,

      total:
        current +
        wealth +
        travel,

      deficit,

      deficitSince:
        deficitSince ||
        undefined,

      deficitCauses: deficitCauses.length ? deficitCauses.map((c) => ({ ...c })) : undefined,

    });

  };

  const addDeficit = (amount: number, date: string, cause?: Omit<DeficitCause, "amount" | "since">) => {

    if (amount <= 0) return;

    deficit += amount;

    if (!deficitSince) deficitSince = date;

    const c = cause ?? { kind: "expenses" as const, label: "Dépenses du mois", account: "" };
    const known = deficitCauses.find((x) => x.kind === c.kind && x.label === c.label && x.account === c.account);
    if (known) known.amount += amount;
    else deficitCauses.push({ ...c, amount, since: date });

  };

  // Situation réelle aujourd'hui.

  push(month());

  /*
   * Cache valable uniquement pendant cette simulation.
   * Il évite de recalculer l'historique du budget perso
   * depuis son origine pour chacun des 360 mois.
   */
  const projectionPersonalCache:
    PersonalEnvelopeCache =
      new Map();

  for (let i = 1; i <= years * 12; i++) {

    const m = shiftMonth(month(), i);

    /*

     * 1. Revenus estimés

     *

     * s.income est l'estimation mensuelle configurée par l'utilisateur.

     * Les revenus réellement saisis pendant le mois courant ne remplacent

     * donc pas cette valeur dans les projections.

     */

    const currentAccounts = activeAccounts().filter(

      (a) => a.group === "current",

    );

    const mainCurrent = currentAccounts[0];

    if (mainCurrent) {

      b[mainCurrent.id] = (b[mainCurrent.id] || 0) + s.income;

    } else if (s.income > 0) {

      addDeficit(s.income, m);

    }

    /*

     * 2. Dépenses prévues du mois

     *

     * Les dépenses fixes sont prises uniquement aux mois où elles sont dues.

     * Les budgets variables sont comptés chaque mois.

     */

    const monthStats =
      stats(
        s,
        m,
        projectionPersonalCache,
      );

    const fixed = monthStats.fixed;

    const variable = monthStats.variable;

    const expenses = fixed + variable;

    if (mainCurrent) {

      const available = Math.max(0, b[mainCurrent.id] || 0);

      const paid = Math.min(available, expenses);

      b[mainCurrent.id] = available - paid;

      if (expenses > paid) {

        addDeficit(expenses - paid, m, { kind: "expenses", label: "Dépenses du mois", account: mainCurrent.id });

      }

    } else if (expenses > 0) {

      addDeficit(expenses, m);

    }

    /*

     * 3. Capacité d'épargne prévue.

     *

     * Elle reste fondée sur :

     * revenus estimés - charges dues - budgets variables.

     */

    const cap = Math.max(0, monthStats.capacity);

    /*

     * 4. Répartition de l'épargne.

     *

     * allocation() respecte les pourcentages, plafonds et relais.

     */

    const plan = allocation(s, cap, b, d);

    let actuallySaved = 0;

    for (const id of Object.keys(plan.amounts)) {

      const amount = plan.amounts[id] || 0;

      if (amount <= 0) continue;

      b[id] =
        (b[id] || 0) + amount;

      netB[id] =
        (netB[id] || 0) +
        amount;

      d[id] =
        (d[id] || 0) + amount;

      actuallySaved += amount;

    }

    /*

     * Le placement est un virement :

     * ce qui entre dans les comptes d'épargne doit sortir du compte courant.

     *

     * Si la répartition ne peut pas placer toute la capacité (plafond,

     * pourcentage total < 100 %, etc.), le reliquat reste sur le compte courant.

     */

    if (mainCurrent && actuallySaved > 0) {

      const available = Math.max(0, b[mainCurrent.id] || 0);

      const transferred = Math.min(available, actuallySaved);

      b[mainCurrent.id] = available - transferred;

      if (actuallySaved > transferred) {

        /*

         * La projection ne crée jamais artificiellement de l'argent.

         * On retire des placements la partie impossible à financer.

         */

        let excess = actuallySaved - transferred;

        for (const id of Object.keys(plan.amounts).reverse()) {

          if (excess <= 0) break;

          const amount = Math.min(excess, plan.amounts[id] || 0);

          b[id] -= amount;

          netB[id] =
            Math.max(
              0,
              (netB[id] || 0) -
                amount,
            );

          d[id] -= amount;

          excess -= amount;

        }

      }

    }

    /*

     * 5. Projets.

     *

     * Ils sont débités du compte choisi à leur date.

     * Une insuffisance alimente le financement manquant.

     */

    for (const p of s.projects.filter(

      (p) => isSimulatedProject(s, p) && month(p.date) === m,

    )) {

      const amount = projectRemaining(s, p);

      const available = Math.max(0, b[p.account] || 0);

      const paid = Math.min(available, amount);

      b[p.account] =
        available - paid;

      netB[p.account] =
        Math.max(
          0,
          (netB[p.account] || 0) -
            paid,
        );

      addDeficit(Math.max(0, amount - paid), m, { kind: "project", label: p.name, account: p.account });

    }

    /*

     * 6. Rendements.

     *

     * Application du taux annuel sous forme d'un taux mensuel composé.

     * Le compte courant est volontairement exclu.

     */

    for (const a of activeAccounts().filter(

      (a) => a.group !== "current",

    )) {

      /*
       * Livret fiscalisé type Bourso+ :
       *
       * - le taux annuel est approximé mois par mois ;
       * - les intérêts restent en attente pendant l'année ;
       * - ils ne produisent donc pas eux-mêmes d'intérêts avant
       *   leur versement annuel ;
       * - la fiscalité est appliquée une seule fois sur le total
       *   annuel avant crédit.
       *
       * Le crédit en décembre représente ici le versement effectué
       * au passage à la nouvelle année.
       */
      if (a.taxMode === "yield") {

        const monthlySimpleRate =
          a.rate / 100 / 12;

        const grossInterest =
          Math.round(
            (b[a.id] || 0) *
              monthlySimpleRate,
          );

        pendingGrossInterest[a.id] =
          (pendingGrossInterest[a.id] || 0) +
          grossInterest;

        if (a.group === "wealth") {
          const interestYear =
            m.slice(0, 4);

          interestByYear[interestYear] =
            (interestByYear[interestYear] || 0) +
            grossInterest;
        }

        pendingNetGrossInterest[a.id] =
          (pendingNetGrossInterest[a.id] || 0) +
          Math.round(
            (netB[a.id] || 0) *
              monthlySimpleRate,
          );

        if (m.endsWith("-12")) {

          b[a.id] =
            (b[a.id] || 0) +
            pendingGrossInterest[a.id];

          const tax =
            Math.max(
              0,
              Math.min(
                100,
                a.taxRate ?? 0,
              ),
            );

          const annualNetInterest =
            Math.round(
              pendingNetGrossInterest[a.id] *
                (1 - tax / 100),
            );

          netB[a.id] =
            (netB[a.id] || 0) +
            annualNetInterest;

          pendingGrossInterest[a.id] = 0;
          pendingNetGrossInterest[a.id] = 0;

        }

        continue;

      }


      /*
       * Autres placements :
       * rendement annuel converti en rendement mensuel composé.
       *
       * - exit : aucune retenue pendant la capitalisation ;
       *   la fiscalité est seulement estimée dans push().
       *
       * - none : rendement brut.
       */
      const monthlyRate =
        Math.pow(
          1 + a.rate / 100,
          1 / 12,
        ) - 1;

      const interest =
        Math.round(
          (b[a.id] || 0) *
            monthlyRate,
        );

      if (a.group === "wealth") {
        const interestYear =
          m.slice(0, 4);

        interestByYear[interestYear] =
          (interestByYear[interestYear] || 0) +
          interest;
      }

      b[a.id] =
        (b[a.id] || 0) +
        interest;

      netB[a.id] =
        (netB[a.id] || 0) +
        Math.round(
          (netB[a.id] || 0) *
            monthlyRate,
        );

    }

    /*

     * Un point par année pour garder le graphique lisible.

     */

    /*
     * Points annuels au mois de janvier.
     *
     * On conserve également le dernier mois exact de l'horizon
     * pour que le graphique et le résumé "À X ans" restent exacts.
     */
    const januaryPoint =
      m.endsWith("-01");

    const finalPoint =
      i === years * 12;

    if (
      januaryPoint ||
      finalPoint
    ) {
      push(m);
    }

  }

  return points;

}

export function validate(s: State) {

  if (s.schema !== 1) throw Error("Version de données incompatible.");

  if(!Number.isSafeInteger(s.income)||s.income<0)throw Error('Revenus estimés invalides.');

  for(const c of s.categories)for(const v of Object.values(c.budgets))if(!Number.isSafeInteger(v)||v<0)throw Error('Budget invalide.');

  for(const r of s.rules)if(!Number.isSafeInteger(r.amount)||r.amount<=0||![1,3,12].includes(r.interval)||!Number.isInteger(r.count)||r.count<0||r.count>1200)throw Error('Échéancier invalide.');

  for(const a of s.accounts)if(!Number.isSafeInteger(a.opening)||!Number.isSafeInteger(a.cap)||!Number.isSafeInteger(a.contributed)||!Number.isFinite(a.allocation))throw Error('Montants du compte invalides.');

  const ids = s.accounts.map((a) => a.id);

  if (new Set(ids).size !== ids.length) throw Error("Compte en double.");

  if (new Set(s.transactions.map((t) => t.id)).size !== s.transactions.length)

    throw Error("Opération déjà enregistrée.");

  if(s.budgetIncreaseDecisions && Object.entries(s.budgetIncreaseDecisions).some(([key, choice]) =>
    !/^\d{4}-\d{2}:.+$/.test(key) || !["accepted", "declined"].includes(choice)))
    throw Error("Décisions budgétaires invalides.");
  if(s.quickFavorites!==undefined){
    if(!Array.isArray(s.quickFavorites)||s.quickFavorites.length>30)throw Error("Liste de favoris invalide.");
    if(new Set(s.quickFavorites.map(f=>f.id)).size!==s.quickFavorites.length)
      throw Error("Favori en double.");
    for(const f of s.quickFavorites)if(
      typeof f.id!=="string"||!f.id||!["expense","income"].includes(f.type)||
      typeof f.description!=="string"||!f.description.trim()||f.description.length>180||
      typeof f.account!=="string"||!Number.isSafeInteger(f.amount)||f.amount<=0
    )throw Error("Favori invalide.");
  }
  const bankKeys=s.transactions.map(t=>t.bankImportKey).filter((key):key is string=>!!key);
  if(bankKeys.some(key=>typeof key!=="string"||key.length>450)||new Set(bankKeys).size!==bankKeys.length)
    throw Error("Opération bancaire importée en double.");
  if(s.bankIgnored!==undefined){
    if(!Array.isArray(s.bankIgnored)||s.bankIgnored.length>3000)throw Error("Liste de lignes ignorées invalide.");
    if(new Set(s.bankIgnored.map(i=>i.key)).size!==s.bankIgnored.length)throw Error("Ligne bancaire ignorée en double.");
    for(const i of s.bankIgnored)if(
      typeof i.key!=="string"||!i.key||i.key.length>450||typeof i.account!=="string"||
      typeof i.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(i.date)||!["expense","income"].includes(i.type)||
      !Number.isSafeInteger(i.amount)||i.amount<=0||typeof i.description!=="string"||i.description.length>180
    )throw Error("Ligne bancaire ignorée invalide.");
  }

  const due = s.transactions.map((t) => t.dueKey).filter(Boolean);

  if (new Set(due).size !== due.length)

    throw Error("Cette échéance a déjà été payée.");

  for (const a of s.accounts) {

    for (const [year, review] of Object.entries(a.interestReviews || {})) {
      if (!/^\d{4}$/.test(year) || !Number.isSafeInteger(review.expected) || review.expected < 0 ||
          !Number.isSafeInteger(review.actual) || review.actual < 0 || !/^\d{4}-\d{2}-\d{2}$/.test(review.confirmedAt))
        throw Error("Confirmation d’intérêts invalide.");
    }
    if (

      a.rate <= -100 ||

      !Number.isFinite(a.rate) ||

      !Number.isFinite(
        a.taxRate ?? 0,
      ) ||

      (a.taxRate ?? 0) < 0 ||

      (a.taxRate ?? 0) > 100 ||

      (
        a.taxMode &&
        ![
          "none",
          "yield",
          "exit",
        ].includes(
          a.taxMode,
        )
      ) ||

      a.cap < 0 ||

      a.allocation < 0

    )

      throw Error("Paramètres du compte invalides.");

    let next = a.relay;

    const seen = [a.id];

    while (next) {

      if (seen.includes(next))

        throw Error("Les comptes de relais forment une boucle.");

      seen.push(next);

      const target = s.accounts.find((x) => x.id === next);

      if (!target || !["wealth", "travel"].includes(target.group))

        throw Error("Compte de relais invalide.");

      next = target.relay;

    }

  }

  if (

    s.accounts

      .filter((a) => !a.archived && ["wealth", "travel"].includes(a.group))

      .reduce((n, a) => n + a.allocation, 0) > 100.0001

  )

    throw Error("Les pourcentages dépassent 100 %.");

  for (const t of s.transactions) {

    if (

      !Number.isSafeInteger(t.amount) ||

      (t.type !== "adjust" && t.amount <= 0)

    )

      throw Error("Le montant doit être positif.");

    const a = s.accounts.find((a) => a.id === t.account);

    if (!a)

      throw Error("Compte inconnu.");

    // Une dépense ou un revenu antérieur au solde de départ peut être
    // conservé dans l'historique, mais balance() ne le comptabilise pas.
    if (
      t.date < a.date &&
      !["expense", "income"].includes(t.type)
    )

      throw Error("La date précède le solde de départ du compte.");

    if (t.type === "transfer") {

      const to = s.accounts.find((a) => a.id === t.to);

      if (!to || to.id === a.id || t.date < to.date)

        throw Error("Virement invalide.");

    }

    // Un revenu futur (ex. versement attendu) n'a pas d'échéance à créer :
    // il n'existe aucun échéancier de revenus, contrairement aux dépenses.
    if (t.date > today() && !t.dueKey && t.type !== "income")

  throw Error("Pour une opération future, crée une échéance.");

    if (t.category && !s.categories.some((c) => c.id === t.category))

      throw Error("Catégorie inconnue.");

    if (t.trip && !s.trips.some((v) => v.id === t.trip))

      throw Error("Voyage inconnu.");

  }

  // Guard every write path (including imports, edits and scheduled payments):
  // cash wallets must never become negative at any recorded transaction date.
  for(const wallet of s.accounts.filter(a=>a.isCash)){
    if(wallet.group!=="current"||wallet.opening<0)
      throw Error("Le portefeuille d’espèces est invalide.");
    let available=wallet.opening;
    const movements=s.transactions
      .filter(t=>t.date>=wallet.date&&(t.account===wallet.id||t.to===wallet.id))
      .sort((a,b)=>a.date.localeCompare(b.date));
    for(const t of movements){
      if(t.to===wallet.id)available+=t.amount;
      if(t.account===wallet.id)
        available+=["income","repay","adjust"].includes(t.type)?t.amount:-t.amount;
      if(available<0)throw Error("Espèces insuffisantes : le portefeuille ne peut pas être à découvert.");
    }
  }

  for (const l of s.loans)

    if (loanRemaining(s, l.id) < 0)

      throw Error("Le remboursement dépasse le montant restant.");

  return s;

}
