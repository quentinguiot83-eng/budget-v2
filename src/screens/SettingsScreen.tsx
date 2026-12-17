import { rpc, api } from "../api";
import { applyAppearance } from "../appearance";
import { APP_VERSION_LABEL, APP_BUILD_ID, APP_BUILD_DATE_LABEL } from "../appVersion";
import { categoryUsage } from "../categoryDeletion";
import DataProtectionPanel from "../DataProtectionPanel";
import DataProtectionStyles from "../DataProtectionStyles";
import { month, monthLabel, emptyState, incomeSourceReceived, money, euro, DEFAULT_SAVINGS_CUSHION } from "../engine";
import PhoneNotifications from "../PhoneNotifications";
import BankConnections from "../BankConnections";
import { bankReturnPending, useBankStatus } from "../bankConnection";
import { bankTargets, wimmTargetBalance } from "../bankBalances";
import RecurringIncomeManager from "../RecurringIncomeManager";
import SettingsNavigation from "../SettingsNavigation";
import { BlockInfo, Row } from "../ui";
import VersionHistoryPanel from "../VersionHistoryPanel";
import { LogOut, Users, ArrowUpRight, Pencil } from "lucide-react";
import { toggle, demoEnabled, field } from "../app/shared";
import type { WimmView } from "../app/buildView";

export default function SettingsScreen({ view }: { view: WimmView }) {
  const {
    appearanceMode, change, commit, confirmAction, displayName, doc, invite, isOwner, load,
    navigate, openForm, personalDoc, proEnabled,
    removeArchivedCategory, s, salaryBudget, salaryDay, salaryReminder, session,
    setAppearanceMode, setDoc, setInvite, setNotice, setPreviewName, setProEnabled, setSession,
    setSettingsCategory, setSettingsDetail, replayTour, settingsCategory, settingsDetail, showError,
    allocations,
  } = view;
  const savingsShare = s.accounts.filter((a) => !a.archived && ["wealth", "travel"].includes(a.group))
    .reduce((n, a) => n + a.allocation, 0);
  const savingsShareFull = Math.abs(savingsShare - 100) < 0.0001;
  const hasIncomeSources = (s.incomeSources?.length ?? 0) > 0;
  const bank = useBankStatus();
  return (
    <div className="settings-v2">
      <SettingsNavigation
        category={settingsCategory}
        detail={settingsDetail}
        displayName={displayName}
        householdName={doc.household.name}
        membersCount={doc.members.length}
        bankEnabled={bank.enabled || bankReturnPending}
        onCategory={(id) => { setSettingsCategory(id); setSettingsDetail(null); window.scrollTo(0, 0); }}
        onDetail={(id) => { setSettingsDetail(id); window.scrollTo(0, 0); }}
        onBack={() => {
          if (settingsDetail) setSettingsDetail(null);
          else setSettingsCategory(null);
          window.scrollTo(0, 0);
        }}
      />
      {settingsDetail === "banque" && <BankConnections targets={bankTargets(s, view.ps)}
        wimmBalance={(target) => wimmTargetBalance(s, view.ps, view.personalOwnerId, target)} />}
      {settingsDetail === "notifications" && (
!demoEnabled ? (
  <div data-tour="phone-notifications"><PhoneNotifications state={s} /></div>
) : (
  <section className="card"><p className="muted">Les notifications sont disponibles après connexion à ton compte Wimm.</p></section>
)
)}
      {settingsDetail === "tutoriel" && (
<section className="card tutorial-settings-card tutorial-learning-hub" data-tour="tutorial-settings">
        <div className="ws-head"><h2 className="ws-card-title">Aide</h2></div>
        <p className="ws-muted">Le bouton i en haut de chaque écran l’explique en trois points. La visite de 5 étapes présente l’essentiel de Wimm.</p>
        <button type="button" className="secondary" onClick={() => void replayTour()}>Revoir la visite</button>
      </section>
)}
      {settingsDetail === "apparence" && (
<div className="two-col settings-appearance">
<section className="card">
          <div className="section-head"><div className="block-title"><h2>Apparence</h2><BlockInfo title="Apparence"><p>Automatique suit le mode clair ou sombre choisi dans les réglages de ton téléphone. Clair et Nuit gardent le même thème à tout moment.</p></BlockInfo></div></div>
          <div className="appearance-choices" role="group" aria-label="Apparence">
            {([["light", "Clair"], ["dark", "Nuit"], ["auto", "Automatique"]] as const).map(([mode, label]) => (
              <button type="button" key={mode} aria-pressed={appearanceMode === mode} onClick={() => {
                applyAppearance(mode);
                setAppearanceMode(mode);
              }}>{label}</button>
            ))}
          </div>
        </section>
</div>
)}
      {["profil", "connexion"].includes(settingsDetail || "") && (
        <section className="card">
  <h2>{settingsDetail === "connexion" ? "Connexion et accès" : "Ton compte"}</h2>
  {settingsDetail === "profil" && (<>
<p>{session?.user.email || "Aperçu de démonstration"}</p>
          <div className="profile-name-row"><span>Nom affiché : <strong>{displayName || "Non renseigné"}</strong></span>
            <button className="text" onClick={() => openForm("Ton nom affiché", [field("name", "Nom affiché", displayName)], async v => {
              const name = v.name.trim();
              if (!name) throw Error("Indique ton nom affiché.");
              if (demoEnabled) setPreviewName(name);
              else {
                const { data, error } = await api.auth.updateUser({ data: { display_name: name } });
                if (error) throw error;
                if (data.user) setSession(current => current ? { ...current, user: data.user } : current);
              }
            })}>Modifier</button>
          </div>
          
  </>)}
  {settingsDetail === "connexion" && (<>
<button
            className="secondary"
            onClick={() => {
              if (demoEnabled) {
                location.href = "/";
                return;
              }
              api.auth.signOut().catch(showError);
            }}
          >
            <LogOut size={17} />
            Se déconnecter
          </button>
          <p className="muted">
            Sur iPhone : Safari → Partager → Sur l’écran d’accueil. Une
            connexion Internet est nécessaire pour enregistrer.
          </p>
        
  </>)}
</section>
      )}
      {settingsDetail === "membres" && (
<section className="card">
        <div className="section-head">
          <h2>{doc.household.name}</h2>
          {isOwner && (
            <button
              className="text"
              onClick={() =>
                openForm(
                  "Renommer le foyer",
                  [field("name", "Nom du foyer", doc.household.name)],
                  async (v) => {
                    if (demoEnabled)
                      setDoc((d) =>
                        d
                          ? {
                              ...d,
                              household: {
                                ...d.household,
                                name: v.name,
                              },
                            }
                          : d,
                      );
                    else {
                      await rpc("budget_rename", { p_name: v.name });
                      await load();
                    }
                  },
                )
              }
            >
              Renommer
            </button>
          )}
        </div>
        {doc.members.map((m) => (
          <Row
            key={m.id}
            icon={<Users size={18} />}
            title={m.email}
            sub={m.owner ? "Propriétaire" : "Membre"}
            value={
              isOwner && !m.owner ? (
                <button
                  className="text danger-text"
                  onClick={() =>
                    confirmAction(
                      "Retirer ce membre ?",
                      "Cette personne n’aura plus accès au foyer. Son historique restera conservé.",
                      async () => {
                        await rpc("budget_remove_member", {
                          p_user: m.id,
                        });
                        await load();
                      },
                    )
                  }
                >
                  Retirer
                </button>
              ) : undefined
            }
          />
        ))}
        {isOwner && (
          <button
            className="secondary"
            onClick={async () => {
              try {
                if (demoEnabled) {
                  setNotice(
                    "Les invitations sont disponibles après connexion à ton vrai foyer.",
                  );
                  return;
                }
                setInvite(await rpc("budget_invite"));
              } catch (e) {
                showError(e);
              }
            }}
          >
            Générer un code d’invitation
          </button>
        )}
        {invite && (
          <div className="invite">
            <strong>Code ou lien à transmettre à ton partenaire</strong>
            <code>{invite}</code>
            <p>
              Valable 7 jours, une seule utilisation. Générer un nouveau
              code annule le précédent.
            </p>
            <button type="button" className="secondary" onClick={async()=>{
              const url = location.origin + location.pathname + "#join=" + encodeURIComponent(invite);
              try {
                if (navigator.share) await navigator.share({
                  title:"Rejoindre mon foyer Wimm",text:"Rejoins mon foyer Wimm avec ce lien sécurisé.",url
                });
                else { await navigator.clipboard.writeText(url);setNotice("Lien d’invitation copié"); }
              } catch(e) {if(!(e instanceof Error && e.name==="AbortError"))setNotice("Impossible de partager ce lien sur cet appareil.");}
            }}>
              <ArrowUpRight size={16}/> Partager un lien
            </button>
            <button
              className="secondary"
              onClick={() =>
                navigator.clipboard
                  .writeText(invite)
                  .then(() => setNotice("Code copié"))
                  .catch(() =>
                    setNotice(
                      "Sélectionne et copie le code affiché.",
                    ),
                  )
              }
            >
              Copier le code
            </button>
          </div>
        )}
      </section>
)}
      {settingsDetail === "salaire" && (
        <RecurringIncomeManager
          sources={s.incomeSources || []}
          legacyIncome={s.income}
          isReceived={item => incomeSourceReceived(s, item, month())}
          onSave={async items => {
            await change(d => {
              d.incomeSources = items;
              d.income = Math.round(items.reduce((total,item) =>
                total + item.amount / (item.frequency === "quarterly" ? 3 : item.frequency === "annual" ? 12 : 1), 0));
              const firstMonthly = items.find(item => item.frequency === "monthly");
              if (firstMonthly) d.salaryDay = firstMonthly.day;
              const currentMonth = month();
              d.salaryReceivedMonths ??= [];
              if (items.length > 0 && items.every(item=>item.receivedMonths.includes(currentMonth))) {
                if(!d.salaryReceivedMonths.includes(currentMonth)) d.salaryReceivedMonths.push(currentMonth);
              } else {
                d.salaryReceivedMonths = d.salaryReceivedMonths.filter(m=>m!==currentMonth);
              }
            }, "Sources de revenus habituels modifiées");
          }}
        />
      )}
      {settingsDetail === "salaire" && (
<section className="card settings-salary-card">
        <div className="section-head">
          <div>
            <h2>Salaire dans le budget</h2>
            <p className="muted">
              {hasIncomeSources
                ? "Le mois que ton salaire finance et le rappel le jour prévu."
                : "La date prévue, le mois que ton salaire finance et le rappel."}
            </p>
          </div>

          <button
            type="button"
            className="text settings-edit"
            onClick={() =>
              openForm(
                "Salaire dans le budget",
                [
                  ...(hasIncomeSources ? [] : [{
                    ...field(
                      "day",
                      "Jour prévu de réception",
                      salaryDay,
                      "number",
                      "Si le mois est plus court, Wimm prend le dernier jour du mois.",
                    ),
                    min: 1,
                    max: 31,
                    step: "1",
                  }]),
                  toggle(
                    "budget",
                    "Le salaire finance",
                    [
                      ["current", "Ce mois-ci"],
                      ["next", "Le mois suivant"],
                    ],
                    salaryBudget,
                  ),
                  toggle(
                    "reminder",
                    "Rappel le jour prévu",
                    [
                      ["yes", "Oui"],
                      ["no", "Non"],
                    ],
                    salaryReminder ? "yes" : "no",
                  ),
                ],
                async (v) => {
                  const day = hasIncomeSources ? salaryDay : Number(v.day);

                  if (!Number.isInteger(day) || day < 1 || day > 31) {
                    throw Error("Le jour doit être compris entre 1 et 31.");
                  }

                  await change((d) => {
                    d.salaryDay = day;
                    d.salaryBudget =
                      v.budget === "current" ? "current" : "next";
                    d.salaryReminder = v.reminder === "yes";
                  }, "Réglages du salaire modifiés");
                },
                "Enregistrer",
              )
            }
          >
            <Pencil size={16} /> Modifier
          </button>
        </div>

        {!hasIncomeSources && <Row
          title="Date prévue"
          value={`Le ${salaryDay} de chaque mois`}
        />}

        <Row
          title="Le salaire finance"
          value={
            salaryBudget === "next"
              ? "Le mois suivant"
              : "Ce mois-ci"
          }
        />

        <Row
          title="Rappel"
          value={salaryReminder ? "Oui" : "Non"}
        />
      </section>
)}
      {settingsDetail === "rubriques" && (
<section className="card">
        <h2>Rubriques affichées</h2>
        <p className="muted">
          Choisis les espaces utiles à ton quotidien. Masquer une
          rubrique ne supprime aucune donnée : tu pourras la réactiver
          à tout moment.
        </p>
        <div className="visibility-list">
          {[
            {
              id: "personal",
              label: "Compte perso",
              description:
                "Gère tes comptes et dépenses privés séparément du budget du foyer.",
            },
            {
              id: "trips",
              label: "Projets",
              description:
                "Prépare tes voyages, leurs budgets par catégorie et les dépenses associées.",
            },
            {
              id: "loans",
              label: "Crédits et prêts",
              description:
                "Suis tes crédits, prêts à un tiers, échéances et montants restant à rembourser.",
            },
          ].map(({ id, label, description }) => (
            <label className="visibility-item" key={id}>
              <span className="visibility-copy">
                <strong>{label}</strong>
                <span>{description}</span>
              </span>
              <input
                type="checkbox"
                checked={!s.hidden.includes(id)}
                onChange={() =>
                  change((d) => {
                    d.hidden = d.hidden.includes(id)
                      ? d.hidden.filter((x) => x !== id)
                      : [...d.hidden, id];
                  }, "Affichage des rubriques modifié").catch(showError)
                }
              />
            </label>
          ))}
          <label className="visibility-item">
            <span className="visibility-copy">
              <strong>Professionnel</strong>
              <span>
                Gère tes entreprises, clients, factures, encaissements,
                rendez-vous et trésorerie.
              </span>
            </span>
            <input
              type="checkbox"
              checked={proEnabled}
              disabled={demoEnabled}
              onChange={async (event) => {
                try {
                  const next = event.target.checked;
                  await rpc("budget_pro_toggle", { p_enabled: next });
                  setProEnabled(next);
                  setNotice(
                    next
                      ? "Rubrique Professionnel affichée."
                      : "Rubrique Professionnel masquée.",
                  );
                } catch (e) {
                  showError(e);
                }
              }}
            />
          </label>
        </div>
      </section>
)}
      {settingsDetail === "epargne" && (
<section className="card settings-savings-card">
        <div className="section-head"><div className="block-title"><h2>Épargne adaptée</h2>
          <BlockInfo title="Épargne adaptée"><p>Wimm part de ton épargne habituelle (revenus − charges − budgets) et regarde le point le plus bas prévu du compte courant entre deux salaires. S’il reste au-dessus du matelas, tout ce qui dépasse le matelas s’ajoute à l’épargne. S’il passerait sous 0 €, l’épargne est réduite juste assez pour l’éviter. Entre les deux, l’épargne habituelle ne change pas.</p></BlockInfo></div></div>
        <label className="visibility-item">
          <span className="visibility-copy">
            <strong>Adapter l’épargne au solde prévu</strong>
            <span>{s.savingsAdaptive ? "Activée : au-dessus de " + money(s.savingsCushion ?? DEFAULT_SAVINGS_CUSHION) + " au plus bas, le surplus s’ajoute à l’épargne ; jamais de découvert." : "Désactivée : épargne = revenus − charges − budgets."}</span>
          </span>
          <input type="checkbox" checked={!!s.savingsAdaptive} onChange={() => {
            if (!s.savingsAdaptive && !savingsShareFull) {
              showError(new Error("Ta répartition de l’épargne fait " + savingsShare + " %. Mets-la à 100 % avant d’activer l’épargne adaptée : ta marge de sécurité, c’est le matelas."));
              return;
            }
            change(d => { d.savingsAdaptive = !d.savingsAdaptive; }, s.savingsAdaptive ? "Épargne adaptée désactivée" : "Épargne adaptée activée").catch(showError);
          }}/>
        </label>
        {!savingsShareFull && (
          <p className="muted">
            {s.savingsAdaptive ? "⚠️ " : ""}Ta répartition de l’épargne fait {savingsShare} %. L’épargne adaptée demande 100 % : la marge de sécurité, c’est le matelas ci-dessous.
            {" "}<button type="button" className="text" onClick={allocations}>Répartir mon épargne</button>
          </p>
        )}
        <form className="settings-tracking-form" onSubmit={e => {
          e.preventDefault();
          let value = 0;
          try { value = euro(String(new FormData(e.currentTarget).get("cushion") || "0")); } catch (err) { showError(err); return; }
          if (value < 0) { showError(new Error("Indique un montant positif.")); return; }
          void change(d => { d.savingsCushion = value; }, "Matelas de sécurité : " + money(value));
        }}>
          <label>Matelas de sécurité (€)
            <input type="text" inputMode="decimal" name="cushion" key={s.savingsCushion ?? "default"}
              defaultValue={((s.savingsCushion ?? DEFAULT_SAVINGS_CUSHION) / 100).toString().replace(".", ",")} required />
          </label>
          <button type="submit" className="primary">Enregistrer</button>
        </form>
        <p className="muted">Solde à garder sur le compte courant au point le plus bas : au-delà, le surplus est épargné en plus.</p>
      </section>
)}
      {settingsDetail === "suivi" && (
<section className="card settings-tracking-card">
        <div className="section-head"><div className="block-title"><h2>Début du suivi</h2>
          <BlockInfo title="Début du suivi"><p>Les mois précédents restent enregistrés et comptent toujours dans le solde de tes comptes. Ils sont seulement ignorés par l’analyse, les bilans des mois passés, les comparaisons et les alertes de budget.</p></BlockInfo></div></div>
        <p className="muted">{s.trackingStart
          ? "Wimm suit ton foyer depuis " + monthLabel(s.trackingStart) + ". Les mois d’avant sont ignorés dans l’analyse et les bilans."
          : "Wimm prend en compte tous les mois depuis ta première opération."}</p>
        <form className="settings-tracking-form" onSubmit={e => {
          e.preventDefault();
          const value = String(new FormData(e.currentTarget).get("trackingStart") || "");
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value) || value > month()) { showError(new Error("Choisis un mois passé ou le mois en cours.")); return; }
          void change(d => { d.trackingStart = value; }, "Début du suivi : " + monthLabel(value));
        }}>
          <label>Suivi depuis
            <input type="month" name="trackingStart" max={month()} defaultValue={s.trackingStart || month()} key={s.trackingStart || "none"} required />
          </label>
          <button type="submit" className="primary">Enregistrer</button>
        </form>
        {s.trackingStart && <button type="button" className="text" onClick={() =>
          void change(d => { delete d.trackingStart; }, "Suivi depuis la première opération")}>Prendre en compte tous les mois</button>}
      </section>
)}
      {settingsDetail === "archives" && (
<section className="card archived-category-settings">
        <h2>Catégories archivées</h2>
        <p className="muted">Supprime une catégorie inutilisée ou transfère son historique vers une catégorie active.</p>
        {s.categories.filter(c => c.archived).map(c => {
          const usage = categoryUsage(s, c.id);
          return <div className="archived-category-row" key={c.id}><div><strong>{c.name}</strong><small className="muted">Archivée depuis {monthLabel(c.archived!)} · {usage.transactions} opération(s) · {usage.rules} échéance(s)</small></div><button type="button" className="text danger-text" onClick={() => removeArchivedCategory(c)}>Supprimer</button></div>;
        })}
        {!s.categories.some(c => c.archived) && <p className="muted">Aucune catégorie archivée.</p>}
      </section>
)}
      {(settingsDetail === "sauvegardes" || settingsDetail === "historique") && <DataProtectionStyles />}
      {settingsDetail === "sauvegardes" && (
<DataProtectionPanel
        household={{ id: doc.household.id, name: doc.household.name, revision: doc.revision, state: s }}
        personal={personalDoc}
        demo={demoEnabled}
        isOwner={isOwner}
        proEnabled={proEnabled}
        onRestored={load}
      />
)}
      {settingsDetail === "historique" && (
<VersionHistoryPanel
        householdRevision={doc.revision}
        personalRevision={personalDoc?.revision ?? null}
        isOwner={isOwner}
        demo={demoEnabled}
        onRestored={load}
      />
)}
      {settingsDetail === "confidentialite" && (
<section className="card wimm-settings-info">
        <h2>Confidentialité de tes finances</h2>
        <p>Tes comptes et opérations personnels sont séparés des données du foyer. Les autres membres du foyer ne peuvent pas consulter le détail de tes dépenses privées.</p>
        <p className="muted">Les virements entre le foyer et le compte personnel restent visibles dans l’historique commun lorsque cela concerne le budget du foyer.</p>
        <p>Les fichiers JSON et CSV téléchargés sont enregistrés sur ton appareil. Conserve ces exports dans un emplacement privé et protégé.</p>
        <p className="muted">La gestion des sessions actives et la suppression du compte ne sont pas encore disponibles depuis cet écran.</p>
      </section>
)}
      {settingsDetail === "reset" && (
<section className="card danger-zone">
        <h2>Réinitialisation</h2>
        <p>
          Archiver une catégorie conserve tout son historique.
        </p>
        {isOwner && (
          <button
            className="danger"
            onClick={() =>
              openForm(
                "Effacer toutes les données du foyer",
                [
                  field(
                    "confirmation",
                    "Saisis REINITIALISER",
                    "",
                    "text",
                    `${s.transactions.length} opérations, ${s.accounts.length} comptes, catégories, voyages, prêts et projets seront réinitialisés pour tous les membres. Les anciennes versions restent récupérables dans l’historique. Les comptes utilisateurs et le foyer restent.`,
                  ),
                ],
                async (v) => {
                  if (v.confirmation !== "REINITIALISER")
                    throw Error("Confirmation incorrecte.");
                  if (demoEnabled)
                    await commit(emptyState(), "Réinitialisation");
                  else
                    setDoc(
                      await rpc("budget_reset", {
                        p_confirmation: v.confirmation,
                        p_revision: doc.revision,
                      }),
                    );
                  navigate("home");
                },
                "Effacer les données",
              )
            }
          >
            Tout réinitialiser
          </button>
        )}
      </section>
)}
      {settingsDetail === "apropos" && (
<section className="card wimm-settings-info">
        <h2>Wimm</h2>
        <p>Where is my money?</p>
        <div className="wimm-release-card" aria-label="Version installée">
          <span className="wimm-release-label">Version de Wimm</span>
          <strong className="wimm-release-number">{APP_VERSION_LABEL}</strong>
          <span className="wimm-release-status">Version bêta</span>
          <span className="wimm-release-build">Compilation {APP_BUILD_ID}</span>
          <small className="muted">Construite le {APP_BUILD_DATE_LABEL}</small>
        </div>
        <p className="muted">Le numéro de version évolue à chaque nouvelle mise à jour publiée. La référence de compilation s’actualise automatiquement à chaque déploiement.</p>
        <p className="muted">Application de gestion du budget, du patrimoine, des voyages et des finances personnelles, installable sur l’écran d’accueil de ton iPhone.</p>
      </section>
)}
    </div>
  );
}
