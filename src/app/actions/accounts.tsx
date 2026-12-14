// Comptes du foyer : création, modification, archivage, virements, intérêts et répartition de l'épargne.
// Extrait de useWimmApp.tsx : fonctions recréées à chaque rendu, comme avant.
import { validateAccountName } from "../../accountNames";
import { accountLinks, canDeleteAccount, removeAccountSafely, canArchiveAccount, accountRemovalBlockers } from "../../accountRemoval";
import { balance, euro, uid, today, month, type Account, money, estimatedAnnualInterest, type Category, personalBudgetEnvelope, personalEnvelope, monthLabel, type Trip, monthlyPlan, isSavingsTransfer, savingsBudgetMonth, type Tx, stats, deposits, type Project, savingsBasis } from "../../engine";
import { seedStarterCategories } from "../../starterCategories";
import { amountField, field, choice, toggle } from "../shared";
import type { WimmCore } from "../useWimmApp";
import type { BaseActions } from "./base";

export function createAccountActions(ctx: WimmCore & BaseActions) {
  const {
    accountOptions, change, confirmAction, current, explain, openForm, personalOwnerId, ps, s,
    savingsRemaining, selectedMonth, setNotice,
  } = ctx;

  function editSharedCash(){
    const cash=s.accounts.find(a=>a.isCash&&!a.archived);
    openForm("Espèces du foyer",[
      amountField("cash","Espèces disponibles (€)",cash?balance(s,cash.id):0),
    ],async v=>{
      const target=euro(v.cash);
      if(target<0)throw Error("Le solde des espèces ne peut pas être négatif.");
      await change(d=>{
        const wallet=d.accounts.find(a=>a.isCash&&!a.archived);
        if(!wallet){
          if(!target)return;
          d.accounts.push({id:uid(),name:"Espèces",group:"current",isCash:true,opening:target,
            date:today(),rate:0,cap:0,capType:"balance",contributed:0,relay:"",allocation:0});
        } else {
          const delta=target-balance(d,wallet.id);
          if(delta)d.transactions.push({id:uid(),type:"adjust",account:wallet.id,amount:delta,
            date:today(),description:"Ajustement des espèces"});
        }
      },"Espèces mises à jour");
    });
  }
  function initialCurrentAccount() {
    openForm(
      "Ton compte courant",
      [
        field("name", "Nom du compte", "Compte courant"),
        field(
          "opening",
          "Solde actuel (€)",
          0,
          "number",
          "Le solde affiché par ta banque aujourd’hui, même négatif.",
        ),
        field(
          "date",
          "Solde constaté au",
          today(),
          "date",
          "N’ajoute ensuite que les opérations qui ne sont pas déjà comprises dans ce solde.",
        ),
        toggle(
          "salaryReceived",
          "Ton salaire de ce mois est déjà sur le compte ?",
          [
            ["yes", "Oui"],
            ["no", "Pas encore"],
          ],
          "no",
          "Wimm évite ainsi de le compter deux fois.",
        ),
        toggle(
          "savingDone",
          "Ton épargne du mois est déjà versée ?",
          [
            ["yes", "Oui"],
            ["no", "Pas encore"],
          ],
          "no",
        ),
      ],
      async (v) => {
        await change((d) => {
          if (d.accounts.some((account) => account.group === "current" && !account.archived))
            throw Error("Un compte courant est déjà configuré.");
          if (v.date > today())
            throw Error("La date du solde doit être passée ou actuelle.");

          d.accounts.push({
            id: uid(),
            name: v.name || "Compte courant",
            group: "current",
            opening: euro(v.opening),
            date: v.date,
            rate: 0,
            taxMode: "none",
            taxRate: 0,
            cap: 0,
            capType: "balance",
            contributed: 0,
            relay: "",
            allocation: 0,
          });

          const currentMonth = month();
          seedStarterCategories(d, currentMonth);
          d.salaryReceivedMonths ??= [];
          d.savingDoneMonths ??= [];

          if (
            v.salaryReceived === "yes" &&
            !d.salaryReceivedMonths.includes(currentMonth)
          )
            d.salaryReceivedMonths.push(currentMonth);

          if (
            v.savingDone === "yes" &&
            !d.savingDoneMonths.includes(currentMonth)
          )
            d.savingDoneMonths.push(currentMonth);
        }, "Compte courant initialisé");
      },
      "Continuer",
    );
  }

  function deleteAccount(a: Account) {
    // All dependent records are stored by account ID: never orphan transactions,
    // fixed payments, loans or projects while deleting an account.
    const links = accountLinks(s, a.id);
    if (canDeleteAccount(links)) {
      confirmAction(
        "Supprimer définitivement « " + a.name + " » ?",
        "Ce compte ne possède aucune opération, aucun crédit et aucune donnée liée. Sa suppression est définitive. Le solde enregistré (" +
          money(links.balance) + ") ne figurera plus dans les totaux de Wimm.",
        async () => change(d => removeAccountSafely(d, a.id, "delete"), "Compte supprimé"),
      );
      return;
    }
    if (canArchiveAccount(links)) {
      confirmAction(
        "Archiver « " + a.name + " » ?",
        "Ce compte contient " + links.transactions + " opération(s) historiques. Elles seront conservées et le compte sera masqué des soldes actifs et des projections. " +
          "Son solde est de 0 €. Tu pourras le restaurer depuis la rubrique « Comptes archivés » de Patrimoine.",
        async () => change(d => removeAccountSafely(d, a.id, "archive"), "Compte archivé"),
      );
      return;
    }
    const blockers = accountRemovalBlockers(links);
    explain("Impossible de supprimer « " + a.name + " » pour le moment", <>
      <p>Ce compte est encore lié à des données financières. Le supprimer maintenant pourrait fausser tes comptes et effacer des références importantes.</p>
      {blockers.length > 0 && <ul>{blockers.map((item, index) => <li key={index}>{item}</li>)}</ul>}
      <p>Conserve l’historique : transfère le solde restant, puis détache les crédits, échéances, prêts ou projets liés. Une fois le compte à zéro et ses engagements retirés, tu pourras l’archiver depuis ici.</p>
      <p>Si le compte est nouveau et sans aucune donnée liée, le bouton « Supprimer » le retirera définitivement.</p>
    </>);
  }

  function restoreArchivedAccount(a: Account) {
    confirmAction(
      "Restaurer « " + a.name + " » ?",
      "Le compte réapparaîtra dans Patrimoine, dans l’accueil s’il s’agit d’un compte courant, et dans les listes d’opérations. Son historique sera conservé.",
      async () => change(d => removeAccountSafely(d, a.id, "restore"), "Compte restauré"),
    );
  }

  function editAccount(a?: Account) {
    openForm(
      a ? "Modifier le compte" : "Ajouter un compte",
      [
        field(
          "name",
          "Nom du compte",
          a?.name || (!current ? "Compte courant" : ""),
        ),
        toggle(
          "group",
          "Type de compte",
          [
            ["current", "Courant"],
            ["wealth", "Épargne"],
            ["travel", "Voyage"],
          ],
          a?.group || "current",
        ),
        ...(!a
          ? [
              field("opening", "Solde actuel (€)", 0, "number",
                "Le solde affiché par ta banque, même négatif pour un compte courant."),
              field(
                "date",
                "Solde constaté au",
                today(),
                "date",
                "N’ajoute ensuite que les opérations non incluses dans ce solde.",
              ),
            ]
          : []),
        ...(!a && !current
          ? [
              toggle(
                "salaryReceived",
                "Ton salaire de ce mois est déjà sur le compte ?",
                [
                  ["yes", "Oui"],
                  ["no", "Pas encore"],
                ],
                "no",
                "Wimm évite ainsi de le compter deux fois.",
              ),
              toggle(
                "savingDone",
                "Ton épargne du mois est déjà versée ?",
                [
                  ["yes", "Oui"],
                  ["no", "Pas encore"],
                ],
                "no",
              ),
            ]
          : []),
        {
          ...field(
            "rate",
            "Rendement annuel estimé (%)",
            a?.rate || 0,
            "number",
          ),
          showWhen: { field: "group", values: ["wealth", "travel"] },
        },

        {
          ...choice(
          "taxMode",
          "Fiscalité dans les projections",
          [
            [
              "none",
              "Exonéré / aucune fiscalité",
            ],
            [
              "yield",
              "Prélevée sur les intérêts",
            ],
            [
              "exit",
              "Prélevée à la sortie sur les gains",
            ],
          ],
          a?.taxMode ||
            "none",
          ),
          showWhen: { field: "group", values: ["wealth", "travel"] },
        },

        {
          ...field(
            "taxRate",
            "Taux de fiscalité sur les gains (%)",
            a?.taxRate ?? 0,
            "number",
            "Exemples : 18,6 % pour un PEA après 5 ans · 31,4 % pour Bourso+.",
          ),
          min: 0,
          max: 100,
          showWhen: {
            field: "taxMode",
            values: [
              "yield",
              "exit",
            ],
          },
        },

        {
          ...amountField("cap", "Plafond (€, facultatif)", a?.cap || 0, "Laisse vide s’il n’y a pas de plafond."),
          showWhen: { field: "group", values: ["wealth", "travel"] },
        },
        {
          ...choice(
            "capType",
            "Type de plafond",
            [
              [
                "balance",
                "Solde du compte",
              ],
              [
                "deposits",
                "Versements cumulés",
              ],
            ],
            a?.capType ||
              "balance",
          ),
          showWhen: {
            field: "cap",
            nonZero: true,
          },
        },

        {
          ...amountField(
            "contributed",
            "Versements cumulés avant le démarrage (€)",
            a?.contributed || 0,
            "Utile pour un plafond de versements ou pour calculer une plus-value imposable.",
          ),
          showWhen: {
            any: [
              {
                field: "cap",
                nonZero: true,
              },
              {
                field: "taxMode",
                values: ["exit"],
              },
            ],
          },
        },

        {
          ...choice(
            "relay",
            "À plafond atteint, verser vers",
            [
              [
                "current",
                "Laisser sur le compte courant",
              ],
              ...accountOptions().filter(
                ([id]) =>
                  id !== a?.id &&
                  s.accounts.find(
                    (x) => x.id === id,
                  )?.group !==
                    "current",
              ),
            ],
            a?.relay || "",
          ),
          showWhen: {
            field: "cap",
            nonZero: true,
          },
        },
      ],
      async (v) => {

        // Un compte courant n'a ni rendement, ni fiscalité, ni plafond.
        const isCurrent = v.group === "current";
        const taxMode =
          (isCurrent ? "none" : v.taxMode || "none") as
            | "none"
            | "yield"
            | "exit";

        const taxRate =
          taxMode === "none"
            ? 0
            : Number(
                String(
                  v.taxRate ?? "",
                ).replace(",", "."),
              );

        if (
          taxMode !== "none" &&
          (
            !Number.isFinite(taxRate) ||
            taxRate <= 0 ||
            taxRate > 100
          )
        ) {
          throw Error(
            "Indique un taux de fiscalité compris entre 0 et 100 %.",
          );
        }

        const cap =
          isCurrent ? 0 : euro(v.cap || "0");

        const hasCap =
          cap > 0;

        const capType =
          hasCap
            ? (
                v.capType ||
                a?.capType ||
                "balance"
              ) as Account["capType"]
            : "balance";

        /*
         * Les versements cumulés servent aussi de base
         * au calcul de la plus-value pour une fiscalité
         * à la sortie.
         */
        const contributed =
          hasCap ||
          taxMode === "exit"
            ? euro(
                v.contributed ??
                  String(
                    (a?.contributed ??
                      0) / 100,
                  ),
              )
            : a?.contributed ??
              0;

        const relay =
          hasCap
            ? v.relay ===
              "current"
              ? ""
              : v.relay || ""
            : "";

        await change((d) => {
          const entry = {
            ...a,
            id: a?.id || uid(),
            name: validateAccountName(v.name, d.accounts, a?.id),
            group: v.group as Account["group"],
            opening: a?.opening ?? euro(v.opening),
            date: a?.date ?? v.date,
            rate:
              isCurrent ? 0 : Number(v.rate || 0),

            taxMode,

            taxRate,

            cap,
            capType,
            contributed,
            relay,
            allocation: a?.allocation || 0,
          };
          if (entry.date > today())
            throw Error("La date du solde doit être passée ou actuelle.");
          if (!Number.isSafeInteger(entry.opening) ||
              (entry.group !== "current" && entry.opening < 0))
            throw Error("Le solde de départ est invalide. Seul un compte courant peut commencer à découvert.");
          if (
            a &&
            a.group !== entry.group &&
            d.transactions.some((t) => t.account === a.id || t.to === a.id)
          )
            throw Error(
              "Crée un autre compte pour changer de type en conservant cet historique.",
            );
          if (entry.group === "current") {
            entry.allocation = 0;
            entry.relay = "";
          }
          if (a)
            d.accounts = d.accounts.map((x) => (x.id === a.id ? entry : x));
          else d.accounts.push(entry);

          if (!a && !current) {
            const currentMonth = month();
            if (entry.group === "current") seedStarterCategories(d, currentMonth);

            d.salaryReceivedMonths ??= [];
            d.savingDoneMonths ??= [];

            if (
              v.salaryReceived === "yes" &&
              !d.salaryReceivedMonths.includes(currentMonth)
            ) {
              d.salaryReceivedMonths.push(currentMonth);
            }

            if (
              v.savingDone === "yes" &&
              !d.savingDoneMonths.includes(currentMonth)
            ) {
              d.savingDoneMonths.push(currentMonth);
            }
          }
        }, "Compte enregistré");
      },
    );
  }
  function reconcileHouseholdAccounts() {
    const accounts = s.accounts.filter(a=>!a.archived && a.group!=="personal");
    if(!accounts.length)return;
    openForm("Mettre à jour mes soldes",
      accounts.map((a,i)=>field("reconcile_"+a.id,a.name+" (€)",balance(s,a.id)/100,"number",
        i===0?"Le solde affiché par ta banque aujourd’hui. Wimm ajoute un ajustement pour la différence, sans toucher à tes opérations.":"")),
      async values=>{
        const deltas=accounts.map(a=>({
          account:a,
          actual:euro(values["reconcile_"+a.id]),
        }));
        if(deltas.some(x=>!Number.isSafeInteger(x.actual)||
          (x.account.group!=="current"&&x.actual<0)))
          throw Error("Un compte d’épargne ne peut pas être négatif.");
        await change(state=>{
          for(const item of deltas){
            const difference=item.actual-balance(state,item.account.id);
            if(!difference)continue;
            state.transactions.push({
              id:uid(),type:"adjust",account:item.account.id,
              date:today(),amount:difference,
              description:"Mise à jour du solde"
            });
          }
        },"Soldes mis à jour");
      }
    );
  }

  function allocations() {
    openForm(
      "Répartir mon épargne",
      [
        // Le revenu vient de Réglages → Revenus habituels : il n'est pas saisi ici.
        ...s.accounts
          .filter((a) => !["current", "personal"].includes(a.group) && !a.archived)
          .map((a, i) => ({
            ...field(a.id, a.name + " (%)", a.allocation, "number",
              i === 0 ? "En % de ton revenu de " + money(s.income) + " par mois, modifiable dans Réglages → Revenus." : ""),
            min: 0,
            max: 100,
          })),
      ],
      async (v) => {
        await change((d) => {
          for (const a of d.accounts)
            if (a.id in v) a.allocation = Number(v[a.id]);
        }, "Plan d’épargne modifié");
      },
    );
  }
  /** Paramètres d'un placement dans les Projections : part du revenu épargnée et rendement. */
  function projectionAccount(account: Account) {
    openForm("Projection · " + account.name, [
      { ...field("allocation", "Part de ton épargne mensuelle (%)", account.allocation, "number",
          "Sur les " + money(savingsBasis(s, month()).capacity) + " épargnés chaque mois."), min: 0, max: 100 },
      { ...field("rate", "Rendement annuel estimé (%)", account.rate || 0, "number",
          "Une hypothèse, pas une garantie."), step: "0.1", min: 0, max: 30 },
    ], async (v) => {
      const allocation = Number(v.allocation || 0), rate = Number(v.rate || 0);
      if (!Number.isFinite(allocation) || allocation < 0 || allocation > 100) throw Error("La part doit être entre 0 et 100 %.");
      if (!Number.isFinite(rate) || rate < 0 || rate > 30) throw Error("Le rendement doit être entre 0 et 30 %.");
      await change((d) => {
        const a = d.accounts.find((x) => x.id === account.id);
        if (!a) throw Error("Compte introuvable.");
        const others = d.accounts.filter((x) => x.id !== a.id && !["current", "personal"].includes(x.group) && !x.archived)
          .reduce((n, x) => n + (Number(x.allocation) || 0), 0);
        if (others + allocation > 100) throw Error("Les parts dépasseraient 100 % (déjà " + others + " % ailleurs).");
        a.allocation = allocation;
        a.rate = rate;
      }, "Projection de " + account.name + " modifiée");
    });
  }
  function reviewAccountInterest(account: Account, year: number) {
    const previous = account.interestReviews?.[String(year)];
    const expected = previous?.expected ?? estimatedAnnualInterest(s, account, year);
    openForm("Intérêts " + year + " · " + account.name, [
      toggle("received", "As-tu reçu des intérêts ?",
        [["yes", "Oui"], ["no", "Non"]],
        previous && previous.actual === 0 ? "no" : "yes",
        "Pour un placement sans versement annuel (PEA, ETF…), réponds Non."),
      { ...amountField("amount", "Montant reçu (€)", previous?.actual ?? expected,
          "Estimation Wimm : " + money(expected) + ". Indique le montant de ton relevé."),
        showWhen: { field: "received", values: ["yes"] } },
      { ...field("date", "Date de réception", today(), "date"),
        showWhen: { field: "received", values: ["yes"] } },
      { ...toggle("included", "Déjà compté dans ton solde Wimm ?",
          [["yes", "Oui"], ["no", "Non"]],
          previous && !previous.postedTransactionId ? "yes" : "no",
          "Si oui, Wimm ne l’ajoute pas une deuxième fois."),
        showWhen: { field: "received", values: ["yes"] } },
    ], async v => {
      const amount = v.received === "no" ? 0 : euro(v.amount);
      if (amount < 0) throw Error("Le montant ne peut pas être négatif.");
      if (amount > 0 && (v.date > today() || v.date < account.date))
        throw Error("La date doit être passée et postérieure à l’ouverture du compte.");
      await change(d => {
        const a = d.accounts.find(x => x.id === account.id);
        if (!a) throw Error("Compte introuvable.");
        const oldId = a.interestReviews?.[String(year)]?.postedTransactionId;
        if (oldId) d.transactions = d.transactions.filter(t => t.id !== oldId);
        let postedTransactionId: string | undefined;
        if (amount > 0 && v.included !== "yes") {
          postedTransactionId = uid();
          d.transactions.push({ id: postedTransactionId, type: "interest", account: a.id,
            date: v.date, amount, description: "Intérêts " + year + " · " + a.name });
        }
        a.interestReviews ??= {};
        a.interestReviews[String(year)] = { expected, actual: amount, confirmedAt: today(), postedTransactionId };
      }, "Intérêts " + year + " vérifiés");
    }, "Confirmer les intérêts");
  }
  function transferPersonal(category?: Category) {
    if (!current) {
      setNotice("Ajoute d’abord un compte courant commun.");
      return;
    }
    const target = category ?? s.categories.find(c => c.id === ps.account?.category);
    if (!target) {
      setNotice("Aucune catégorie personnelle sélectionnée.");
      return;
    }
    const legacy = s.accounts.find(a => !a.archived && a.group === "personal" &&
      a.personalCategory === target.id);
    const owner = target.personalOwner ||
      (ps.account?.category === target.id ? personalOwnerId : "");
    if (!owner && !legacy) {
      setNotice("Ce budget n’est relié à aucun compte personnel.");
      return;
    }
    const own = !!owner && owner === personalOwnerId &&
      ps.account?.category === target.id;
    const envelope = owner
      ? personalBudgetEnvelope(s, owner, target.id, selectedMonth,
          own ? month(ps.account!.date) : target.personalSince)
      : personalEnvelope(s, legacy!.id, selectedMonth);
    openForm(
      "Virement vers " + target.name,
      [
        amountField("amount", "Montant (€)", envelope.remaining,
          "Depuis " + current.name + " · Disponible sur ce budget : " +
          money(envelope.remaining) + ". Ce suivi ne déclenche pas de virement bancaire."),
        field("date", "Date du virement", today(), "date"),
        field("budgetMonth", "Mois du budget concerné", selectedMonth, "month",
          "La date bancaire reste réelle : un virement en octobre peut financer novembre."),
        toggle("overdraft", "Autoriser un découvert ?",
          [["no", "Non"], ["yes", "Oui"]], "no", "Sur " + current.name + ", si le virement le fait passer sous zéro."),
      ],
      async v => {
        const amount = euro(v.amount);
        if (amount <= 0) throw Error("Le montant doit être supérieur à zéro.");
        if (!/^\d{4}-\d{2}$/.test(v.budgetMonth)) throw Error("Choisis un mois valide.");
        const targetEnvelope = owner
          ? personalBudgetEnvelope(s, owner, target.id, v.budgetMonth,
              own ? month(ps.account!.date) : target.personalSince)
          : personalEnvelope(s, legacy!.id, v.budgetMonth);
        if (amount > targetEnvelope.remaining) {
          throw Error("Il reste " + money(targetEnvelope.remaining) + " à virer pour " + monthLabel(v.budgetMonth) + ".");
        }
        if (v.date > today()) throw Error("Enregistre le virement à sa date réelle.");
        const firstDate = own ? ps.account!.date : legacy?.date ||
          (target.personalSince ? target.personalSince + "-01" : "");
        if (firstDate && v.date < firstDate) {
          throw Error("Cette date précède l’ouverture du compte personnel.");
        }
        if (balance(s, current.id, v.date) < amount && v.overdraft !== "yes") {
          throw Error("Le compte serait à découvert. Réduis le montant ou autorise le découvert.");
        }
        await change(d => {
          if (owner) {
            d.transactions.push({
              id: uid(), type: "personal_transfer", account: current.id,
              amount, date: v.date, description: "Budget perso · " + target.name,
              category: target.id, personalOwner: owner, personalKind: "budget",
              personalMonths: 1, personalStartMonth: v.budgetMonth,
            });
          } else if (legacy) {
            d.transactions.push({
              id: uid(), type: "transfer", account: current.id, to: legacy.id,
              amount, date: v.date, description: "Budget perso · " + target.name,
            });
          }
        }, "Virement personnel enregistré");
      },
      "Enregistrer le virement",
    );
  }

  // project : versement « Verser » d'un projet, rattaché à sa part réservée.
  function transfer(to?: Account, travel?: Trip, from?: Account, project?: Project, suggested?: number) {
    if (s.accounts.length < 2) {
      setNotice("Ajoute au moins deux comptes pour effectuer un virement.");
      return;
    }
    const plan = monthlyPlan(s, selectedMonth);
    const paid = to
      ? s.transactions
          .filter((t) => isSavingsTransfer(s, t) && t.date <= today() && t.to === to.id && savingsBudgetMonth(t) === selectedMonth)
          .reduce((n, t) => n + t.amount, 0)
      : 0;
    const accountRemaining = to
      ? Math.max(0, (plan.amounts[to.id] || 0) - paid)
      : 0;
    const suggestedSaving = suggested ?? (to
      ? Math.min(accountRemaining, savingsRemaining)
      : 0);
    openForm(
      project ? "Verser en plus · " + project.name : to ? "Épargner sur " + to.name : "Faire un virement",
      [
        choice(
          "account",
          "Compte source",
          accountOptions(),
          from?.id || current?.id,
        ),
        choice(
          "to",
          "Compte destination",
          accountOptions(),
          to?.id || s.accounts.find(a => !a.archived && a.id !== (from?.id || current?.id))?.id || "",
        ),
        amountField(
          "amount",
          "Montant (€)",
          suggestedSaving,
        ),
        field("date", "Date du virement", today(), "date"),
        field(
          "description",
          "Description",
          project
            ? "Coup de pouce " + project.name
            : to
            ? "Épargne mensuelle"
            : travel
              ? "Financement " + travel.name
              : "Virement interne",
        ),
        toggle(
          "saving",
          "Compter dans l’épargne de " + monthLabel(selectedMonth).split(" ")[0] + " ?",
          [
            [selectedMonth, "Oui"],
            ["none", "Non"],
          ],
          to && !project ? selectedMonth : "none",
        ),
        ...(project ? [] : [choice(
          "trip",
          "Voyage concerné",
          [
            ["none", "Aucun"],
            ...s.trips.map((t) => [t.id, t.name] as [string, string]),
          ],
          travel?.id || "none",
        )]),
        toggle(
          "overdraft",
          "Autoriser un découvert ?",
          [
            ["no", "Non"],
            ["yes", "Oui"],
          ],
          "no",
          "Sur le compte source, si le virement le fait passer sous zéro.",
        ),
      ],
      async (v) => {
        const tx: Tx = {
          id: uid(),
          type: "transfer",
          account: v.account,
          to: v.to,
          amount: euro(v.amount),
          date: v.date,
          description: v.description,
          savingMonth: v.saving === "none" ? undefined : v.saving,
          trip: !v.trip || v.trip === "none" ? undefined : v.trip,
          project: project && v.to === project.account ? project.id : undefined,
        };
        if (
          tx.savingMonth &&
          s.accounts.find((a) => a.id === tx.to)?.group === "current"
        )
          throw Error(
            "Un retrait vers le compte courant ne constitue pas de l’épargne.",
          );
        if (tx.savingMonth) {
          const monthStats = stats(s, tx.savingMonth);
          const monthCapacity = savingsBasis(s, tx.savingMonth).capacity;
          const remainingCapacity = Math.max(
            0,
            monthCapacity - monthStats.saved,
          );
          if (tx.amount > remainingCapacity)
            throw Error(
              `Il ne reste que ${money(remainingCapacity)} à épargner pour ${monthLabel(tx.savingMonth)}.`,
            );
        }
        if(s.accounts.find(a=>a.id===tx.account)?.isCash && balance(s,tx.account,tx.date)<tx.amount)
          throw Error("Les espèces ne peuvent pas être à découvert.");
        if (
          balance(s, tx.account, tx.date) < tx.amount &&
          v.overdraft !== "yes"
        )
          throw Error(
            "Le compte serait à découvert. Réduis le montant ou autorise le découvert.",
          );
        const destination = s.accounts.find((a) => a.id === tx.to);
        if (
          destination &&
          destination.cap > 0 &&
          tx.amount >
            Math.max(
              0,
              destination.cap -
                (destination.capType === "balance"
                  ? balance(s, destination.id)
                  : deposits(s, destination.id)),
            )
        )
          throw Error(
            "Le plafond du compte serait dépassé. Verse le surplus sur son compte de relais.",
          );
        await change((d) => d.transactions.push(tx), "Virement enregistré");
      },
    );
  }

  return {
    editSharedCash, initialCurrentAccount, deleteAccount,
    restoreArchivedAccount, editAccount, reconcileHouseholdAccounts, allocations, projectionAccount,
    reviewAccountInterest, transferPersonal, transfer,
  };
}

export type AccountActions = ReturnType<typeof createAccountActions>;
