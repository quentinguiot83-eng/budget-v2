import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { AlertCircle, ArrowLeftRight, CheckCircle2, ChevronDown, FileSpreadsheet, RefreshCw, UploadCloud } from "lucide-react";
import { today, money, type State, type Tx } from "./engine";
import { convertBankRows, findBankDuplicateCandidates, guessBankMapping, ignoredBankKeys, parseBankCsv, reconcileBankRows,
  MAX_BANK_CSV_BYTES, BANK_INCOME_TYPES, type BankDuplicateCandidate, type CsvMapping, type CsvTable, type BankLink, type BankRow, type ReconciledRow } from "./bankImport";
import { isLikelyBankTransfer, suggestedBulkMatches, suggestStatementCategories } from "./bankReview";
import { BANK_SYNC_PERIODS, bankSyncPeriodStart, type BankSyncPeriod } from "./bankSync";
import { bankCall, refreshBankBalances, takeBankAutosync, useBankStatus, type BankSyncResult } from "./bankConnection";
import "./bankReconciliation.css";

export type BankDraft = Pick<Tx,"date"|"type"|"amount"|"description"|"account"|"category"|"incomeType"|"bankImportKey">;
type DuplicateDecision = { action: "skip"; transactionId: string } | { action: "import" };
type Props={state:State;onImport:(drafts:BankDraft[],rows:BankRow[],account:string,links?:BankLink[])=>Promise<void>;
  onIgnore?:(rows:ReconciledRow[],account:string)=>Promise<void>;onRestore?:(keys:string[])=>Promise<void>};
const mappingLabels:{key:keyof CsvMapping;label:string}[]=[
  {key:"date",label:"Date"},{key:"description",label:"Libellé"},{key:"amount",label:"Montant signé"},
  {key:"debit",label:"Débit"},{key:"credit",label:"Crédit"},
];
export default function BankReconciliation({state,onImport,onIgnore,onRestore}:Props){
  const accounts=state.accounts.filter(a=>a.group==="current"&&!a.archived);
  const categories=state.categories.filter(c=>!c.archived);
  const [account,setAccount]=useState(accounts[0]?.id||"");
  const [table,setTable]=useState<CsvTable|null>(null);
  const [map,setMap]=useState<CsvMapping>({date:-1,description:-1,amount:-1,debit:-1,credit:-1});
  const [fileName,setFileName]=useState("");
  const [rows,setRows]=useState<BankRow[]>([]);
  const [selected,setSelected]=useState<number[]>([]);
  const [categoriesByRow,setCategoriesByRow]=useState<Record<number,string>>({});
  const [incomeTypesByRow,setIncomeTypesByRow]=useState<Record<number,string>>({});
  const [duplicateChoices,setDuplicateChoices]=useState<Record<number,DuplicateDecision>>({});
  const [expandedCandidates,setExpandedCandidates]=useState<number[]>([]);
  const [confirm,setConfirm]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [visible,setVisible]=useState(100);
  const [reviewTab,setReviewTab]=useState<"todo"|"new"|"possible"|"matched"|"ignored"|"all">("todo");
  const [mappingOpen,setMappingOpen]=useState(false);
  const [batchCategory,setBatchCategory]=useState("");
  const bank=useBankStatus();
  const linked=bank.connections.find(c=>c.scope==="household");
  const [synced,setSynced]=useState<BankSyncResult|null>(null);
  const [syncAccount,setSyncAccount]=useState("");
  const [syncing,setSyncing]=useState(false);
  const [period,setPeriod]=useState<BankSyncPeriod>(()=>{
    try{ const v=localStorage.getItem("wimm-bank-period"); return v==="day"||v==="week"?v:"month"; }catch{ return "month"; }
  });
  function choosePeriod(next:BankSyncPeriod){
    setPeriod(next);
    try{ localStorage.setItem("wimm-bank-period",next); }catch{ /* préférence facultative */ }
  }
  const accountStart=accounts.find(a=>a.id===account)?.date||today();
  const ignoredList=(state.bankIgnored||[]).filter(i=>i.account===account);
  const ignoredKeys=useMemo(()=>ignoredBankKeys(state,account),[state,account]);
  const matched=useMemo(()=>reconcileBankRows(rows,state.transactions,account,ignoredKeys),[rows,state.transactions,account,ignoredKeys]);
  const countIgnored=matched.filter(r=>r.status==="ignored").length;
  const matchedCount=matched.filter(r=>r.status==="matched").length;
  const resolvedExisting=matched.filter(r=>r.status==="possible"&&duplicateChoices[r.index]?.action==="skip").length;
  const candidatesByRow=useMemo(()=>{
    const list=new Map<number,BankDuplicateCandidate[]>();
    for(const row of matched)if(row.status==="possible")
      list.set(row.index,findBankDuplicateCandidates(row,state.transactions,account));
    return list;
  },[matched,state.transactions,account]);
  const suggestions=useMemo(()=>suggestStatementCategories(
    matched,state.transactions,account,new Set(state.categories.filter(c=>!c.archived).map(c=>c.id))
  ),[matched,state.transactions,account,state.categories]);
  const selection=selected.map(i=>matched.find(row=>row.index===i)).filter((r):r is ReconciledRow=>!!r);
  const countNew=matched.filter(r=>r.status==="new" || (r.status==="possible"&&duplicateChoices[r.index]?.action==="import")).length;
  const countToReview=matched.filter(r=>r.status==="possible"&&!duplicateChoices[r.index]).length;
  const countMatched=matchedCount+resolvedExisting;
  const visibleRows=matched.filter(r=>{
    const resolvedAsExisting=r.status==="matched" || (r.status==="possible"&&duplicateChoices[r.index]?.action==="skip");
    const unresolved=r.status==="possible"&&!duplicateChoices[r.index];
    const newOperation=r.status==="new"||(r.status==="possible"&&duplicateChoices[r.index]?.action==="import");
    if(reviewTab==="ignored")return r.status==="ignored";
    if(reviewTab==="matched")return resolvedAsExisting;
    if(reviewTab==="new")return newOperation;
    if(reviewTab==="possible")return unresolved;
    if(reviewTab==="todo")return unresolved || newOperation;
    return true;
  }).sort((a,b)=>{
    const priority=(r:ReconciledRow)=>r.status==="possible"&&!duplicateChoices[r.index]?0:
      r.status==="new"||(r.status==="possible"&&duplicateChoices[r.index]?.action==="import")?1:2;
    return priority(a)-priority(b) || b.date.localeCompare(a.date) || a.index-b.index;
  });
  const newRowsForBatch=matched.filter(r=>r.status==="new" && r.date>=accountStart && r.date<=today() &&
    !isLikelyBankTransfer(r.description));
  const unmatchedExpenses=selection.filter(r=>r.type==="expense" && !(categoriesByRow[r.index]??suggestions[r.index])).length;
  const bestMatches=useMemo(()=>suggestedBulkMatches(
    matched,candidatesByRow,state.transactions.filter(t=>t.account===account),duplicateChoices
  ),[matched,candidatesByRow,state.transactions,account,duplicateChoices]);
  // Lignes reconnues comme déjà saisies dans Wimm : enregistrées avec l'import.
  const links:BankLink[]=matched.flatMap(r=>{
    const d=duplicateChoices[r.index];
    return r.status==="possible"&&d?.action==="skip"?[{transactionId:d.transactionId,key:r.key}]:[];
  });
  /** Ignorer une ligne (réversible) : elle n'est plus proposée aux synchros suivantes. */
  async function ignoreRow(row:ReconciledRow){
    if(!onIgnore||busy)return;
    setError("");setMessage("");setBusy(true);
    try{
      await onIgnore([row],account);
      setSelected(old=>old.filter(i=>i!==row.index));
      setDuplicateChoices(old=>{const next={...old};delete next[row.index];return next;});
      setConfirm(false);setMessage("Ligne ignorée. Tu peux la rétablir dans l’onglet « Ignorées ».");
    }catch(e){setError(e instanceof Error?e.message:"Impossible d’ignorer cette ligne.");}
    finally{setBusy(false);}
  }
  async function restore(keys:string[]){
    if(!onRestore||busy||!keys.length)return;
    setError("");setMessage("");setBusy(true);
    try{ await onRestore(keys); setMessage(keys.length+" ligne(s) rétablie(s) : elles sont de nouveau proposées."); }
    catch(e){setError(e instanceof Error?e.message:"Impossible de rétablir cette ligne.");}
    finally{setBusy(false);}
  }
  function effectiveCategory(row:ReconciledRow){return categoriesByRow[row.index]??suggestions[row.index]??"";}
  function resetPreview(){
    setRows([]);setSelected([]);setCategoriesByRow({});setIncomeTypesByRow({});
    setDuplicateChoices({});setExpandedCandidates([]);setConfirm(false);setVisible(100);
    setReviewTab("todo");setBatchCategory("");
  }
  /** Les lignes synchronisées suivent exactement le même contrôle qu'un relevé CSV. */
  function showSynced(result:BankSyncResult,uid:string){
    const source=result.accounts.find(a=>a.uid===uid)||result.accounts[0];
    setTable(null);resetPreview();setSyncAccount(source?.uid||"");
    setFileName(source?result.aspsp+" · "+source.name:"");
    setRows(source?.rows||[]);
    if(!source?.rows.length)setMessage("Aucune opération comptabilisée à afficher depuis le "+result.from.split("-").reverse().join("/")+".");
  }
  async function syncBank(chosen:BankSyncPeriod=period){
    if(syncing)return;
    setError("");setMessage("");setSyncing(true);
    try{
      const start=bankSyncPeriodStart(chosen,today());
      const result=await bankCall<BankSyncResult>("sync",{scope:"household",from:start>accountStart?start:accountStart});
      // Le compte bancaire associé au compte Wimm choisi s'affiche en premier.
      setSynced(result);showSynced(result,linked?.accounts.find(a=>a.target===account)?.uid||syncAccount);
      void refreshBankBalances();
    }catch(e){setError(e instanceof Error?e.message:"Synchronisation impossible.");}
    finally{setSyncing(false);}
  }
  const canSync=!!linked&&!linked.expired;
  useEffect(()=>{ if(canSync&&takeBankAutosync())void syncBank(); },[canSync]); // eslint-disable-line react-hooks/exhaustive-deps
  async function openFile(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.currentTarget.value="";
    if(!file)return;
    setError("");setMessage("");setTable(null);resetPreview();setFileName("");setSynced(null);
    try{
      if(file.size>MAX_BANK_CSV_BYTES)throw Error("Fichier CSV trop volumineux (4 Mo maximum).");
      const next=parseBankCsv(await file.text());
      const guessed=guessBankMapping(next.columns);
      setTable(next);setMap(guessed);setFileName(file.name);
      // Start comparison immediately when the bank's column names are recognized.
      // If an uncommon export needs correction, retain the mapping form.
      try {
        const converted=convertBankRows(next,guessed);
        if(converted.some(r=>r.date>today()))throw Error("Le relevé contient des opérations futures.");
        setRows(converted);setMappingOpen(false);
      }catch{
        setMappingOpen(true);
      }
    }catch(ex){setError(ex instanceof Error?ex.message:"Ce CSV ne peut pas être lu.");}
  }
  function analyse(){
    if(!table)return;
    setError("");setMessage("");resetPreview();
    try{
      const result=convertBankRows(table,map);
      if(result.some(r=>r.date>today()))throw Error("Le CSV contient des opérations futures. Vérifie le fichier et les dates.");
      setRows(result);setMappingOpen(false);
    }catch(e){setError(e instanceof Error?e.message:"Impossible d’analyser le fichier.");}
  }
  function toggle(index:number){
    setSelected(old=>old.includes(index)?old.filter(i=>i!==index):[...old,index]);setConfirm(false);
  }
  function markExisting(index:number,transactionId:string){
    if(Object.entries(duplicateChoices).some(([other,d])=>
      Number(other)!==index&&d.action==="skip"&&d.transactionId===transactionId)){
      setError("Cette opération Wimm est déjà rapprochée avec une autre ligne du relevé.");return;
    }
    setError("");
    setDuplicateChoices(old=>({...old,[index]:{action:"skip",transactionId}}));
    setSelected(old=>old.filter(i=>i!==index));setConfirm(false);
  }
  function markToImport(index:number){
    setError("");
    setDuplicateChoices(old=>({...old,[index]:{action:"import"}}));
    setSelected(old=>old.includes(index)?old:[...old,index]);setConfirm(false);
  }
  function acceptClearMatches(){
    if(!bestMatches.length)return;
    setDuplicateChoices(old=>{
      const next={...old};
      for(const match of bestMatches)next[match.rowIndex]={action:"skip",transactionId:match.transactionId};
      return next;
    });
    const confirmed=new Set(bestMatches.map(m=>m.rowIndex));
    setSelected(old=>old.filter(i=>!confirmed.has(i)));
    setConfirm(false);setMessage(bestMatches.length+" correspondance(s) confirmée(s) sans créer de nouvelle opération.");
  }
  function selectAllNew(){
    const ids=new Set(newRowsForBatch.map(r=>r.index));
    setSelected(old=>[...new Set([...old,...ids])]);
    setConfirm(false);
    setReviewTab("new");
  }
  function applyCategoryToSelection(){
    if(!batchCategory || !categories.some(c=>c.id===batchCategory))return;
    setCategoriesByRow(old=>{
      const next={...old};
      for(const row of selection)if(row.type==="expense")next[row.index]=batchCategory;
      return next;
    });
    setConfirm(false);
  }
  async function importRows(){
    if(busy||!confirm||(!selection.length&&!links.length))return;
    setError("");setMessage("");
    const prepared:BankDraft[]=[];
    for(const r of selection){
      if(r.status==="matched"||r.date<accountStart||r.date>today()){setError("Une ligne sélectionnée est déjà présente ou hors période autorisée.");return;}
      if(r.status==="possible"&&duplicateChoices[r.index]?.action!=="import"){
        setError("Choisis d’abord comment traiter chaque doublon possible.");return;
      }
      const category= r.type==="expense"?effectiveCategory(r):undefined;
      if(r.type==="expense"&&!category){setError("Choisis une catégorie pour toutes les dépenses sélectionnées.");return;}
      prepared.push({date:r.date,description:r.description,amount:r.amount,type:r.type,account,
        category,incomeType:r.type==="income"?incomeTypesByRow[r.index]||undefined:undefined,bankImportKey:r.key});
    }
    setBusy(true);
    try{
      await onImport(prepared,rows,account,links);
      setMessage([prepared.length?prepared.length+" opération(s) enregistrée(s)":"",
        links.length?links.length+" correspondance(s) mémorisée(s) : elles ne seront plus proposées":""].filter(Boolean).join(" · ")+".");
      setSelected([]);setConfirm(false);setDuplicateChoices({});
    }catch(e){setError(e instanceof Error?e.message:"Import impossible.");}
    finally{setBusy(false);}
  }
  if(!accounts.length)return <section className="card"><h2>Rapprochement bancaire</h2><p>Ajoute d’abord un compte courant.</p></section>;
  return <div className="wimm-bank-reconcile">
    <section className="card">
      <div className="section-head"><div className="block-title"><h2><ArrowLeftRight size={19}/> Rapprochement bancaire</h2></div></div>
      <p className="muted">1. Choisis ton compte et {linked?"synchronise ta banque ou choisis":"choisis"} un relevé CSV : Wimm identifie les opérations déjà enregistrées, puis te propose seulement celles qui manquent.</p>
      <div className="wimm-bank-toolbar">
        <label>Compte à rapprocher<select value={account} onChange={e=>{setAccount(e.target.value);setTable(null);setFileName("");resetPreview();setSynced(null);setMessage("");setError("");}}>
          {accounts.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}
        </select></label>
        {linked&&<label>Période<select value={period} disabled={syncing||busy} onChange={e=>choosePeriod(e.target.value as BankSyncPeriod)}>
          {BANK_SYNC_PERIODS.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select></label>}
        {linked&&<button type="button" className="primary" disabled={!canSync||syncing||busy} onClick={()=>void syncBank()}>
          <RefreshCw size={17}/> {syncing?"Synchronisation…":"Synchroniser "+linked.aspsp}</button>}
        <label className="wimm-bank-file"><UploadCloud size={18}/> Choisir un relevé CSV<input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={e=>void openFile(e)}/></label>
      </div>
      {linked?.expired&&<p className="muted">L’accès à {linked.aspsp} a expiré : reconnecte-la dans Réglages → Connexion bancaire.</p>}
      {synced&&<div className="wimm-bank-mapping">
        <div className="wimm-bank-file-summary">
          <h3><RefreshCw size={17}/> {fileName} · {rows.length} opération(s) depuis le {synced.from.split("-").reverse().join("/")}</h3>
          {rows.length>0 && <span className="wimm-bank-file-ready"><CheckCircle2 size={15}/> Analyse terminée</span>}
        </div>
        {synced.accounts.length>1&&<label>Compte bancaire<select value={syncAccount} onChange={e=>showSynced(synced,e.target.value)}>
          {synced.accounts.map(a=><option key={a.uid} value={a.uid}>{a.name}</option>)}
        </select></label>}
      </div>}
      {table&&<div className="wimm-bank-mapping">
        <div className="wimm-bank-file-summary">
          <h3><FileSpreadsheet size={17}/> {fileName} · {table.rows.length} lignes</h3>
          {rows.length>0 && <span className="wimm-bank-file-ready"><CheckCircle2 size={15}/> Analyse terminée</span>}
        </div>
        <button className="text wimm-bank-mapping-toggle" type="button" aria-expanded={mappingOpen}
          onClick={()=>setMappingOpen(open=>!open)}>
          <ChevronDown size={17} className={mappingOpen?"expanded":""}/>
          {rows.length>0?"Modifier les colonnes reconnues":"Vérifier les colonnes du relevé"}
        </button>
        {(mappingOpen||!rows.length)&&<>
          <p className="muted">Choisis Date, Libellé et « Montant signé » (négatif = dépense), ou les colonnes Débit et Crédit.</p>
          <div className="wimm-bank-mapping-grid">{mappingLabels.map(x=><label key={x.key}>{x.label}
            <select value={map[x.key]} onChange={e=>{setMap(old=>({...old,[x.key]:Number(e.target.value)}));resetPreview();}}>
              <option value={-1}>Non utilisé</option>
              {table.columns.map((name,i)=><option key={i} value={i}>{name||"Colonne "+(i+1)}</option>)}
            </select></label>)}</div>
          <button className="primary" type="button" onClick={analyse}>Analyser et comparer</button>
        </>}
      </div>}
      {ignoredList.length>0&&onRestore&&<details className="wimm-bank-mapping">
        <summary>{ignoredList.length} ligne(s) ignorée(s) pour ce compte</summary>
        <p className="muted">Elles ne sont plus proposées. Rétablis une ligne ignorée par erreur pour la retrouver à la prochaine comparaison.</p>
        <div className="wimm-bank-list">{[...ignoredList].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,200).map(i=>
          <div className="wimm-bank-row is-matched" key={i.key}>
            <div className="wimm-bank-row-main"><span><strong>{i.description}</strong><small>{i.date} · Ignorée</small></span>
              <strong className={i.type==="income"?"positive":"negative-money"}>{i.type==="expense"?"−":"+"}{money(i.amount)}</strong></div>
            <div className="wimm-bank-review-tools"><button type="button" className="text" disabled={busy} onClick={()=>void restore([i.key])}>Ne plus ignorer</button></div>
          </div>)}</div>
      </details>}
      {error&&<p role="alert" className="error">{error}</p>}
      {message&&<p role="status" className="wimm-bank-success"><CheckCircle2 size={17}/> {message}</p>}
    </section>
    {rows.length>0&&<section className="card">
      <div className="section-head"><div><h2>2. Vérifie les opérations</h2><p className="muted">Les opérations déjà présentes ne seront pas importées une deuxième fois.</p></div></div>
      <div className="wimm-bank-summary" aria-label="Résumé du relevé">
        <div><strong>{rows.length}</strong><span>Opérations analysées</span></div>
        <div><strong>{countMatched}</strong><span>Déjà présentes</span></div>
        <div><strong>{countToReview}</strong><span>À vérifier</span></div>
        <div><strong>{countNew}</strong><span>Nouvelles</span></div>
      </div>
      {bestMatches.length>0&&<div className="wimm-bank-fast-matches">
        <CheckCircle2 size={18}/>
        <div><strong>{bestMatches.length} correspondance(s) très probables</strong>
          <small>Même montant et libellé, date proche, sans conflit avec d’autres lignes.</small></div>
        <button type="button" className="secondary" disabled={busy} onClick={acceptClearMatches}>Confirmer ces correspondances</button>
      </div>}
      <div className="wimm-bank-review-tabs" role="tablist" aria-label="Filtrer les opérations du relevé">
        {([
          ["todo","À traiter",countNew+countToReview],
          ["new","Nouvelles",countNew],
          ["possible","À vérifier",countToReview],
          ["matched","Déjà présentes",countMatched],
          ...(countIgnored?[["ignored","Ignorées",countIgnored] as const]:[]),
          ["all","Toutes",rows.length],
        ] as const).map(([tab,label,count])=>(
          <button key={tab} type="button" role="tab" aria-selected={reviewTab===tab}
            className={reviewTab===tab?"selected":""}
            onClick={()=>{setReviewTab(tab);setVisible(100);}}>{label} <strong>{count}</strong></button>
        ))}
      </div>
      <div className="wimm-bank-review-tools">
        <button type="button" className="secondary" disabled={busy||!newRowsForBatch.length}
          onClick={selectAllNew}>Sélectionner les {newRowsForBatch.length} nouvelles opérations hors virements</button>
        <button type="button" className="text" disabled={busy||!selected.length} onClick={()=>{setSelected([]);setConfirm(false);}}>Tout désélectionner</button>
      </div>
      <p className="muted wimm-bank-visible-count">
        {visibleRows.length} opération(s) dans cette vue. Les transferts et les correspondances incertaines restent à vérifier manuellement.
      </p>
      <div className="wimm-bank-list">
        {!visibleRows.length && <div className="wimm-bank-empty">
          <CheckCircle2 size={24}/>
          <strong>{reviewTab==="ignored"?"Aucune ligne ignorée":reviewTab==="possible"?"Aucun doublon à vérifier":reviewTab==="todo"?"Aucune opération à traiter":"Aucune opération dans cette vue"}</strong>
          <p className="muted">Tu peux changer de filtre pour consulter le relevé complet.</p>
        </div>}
        {visibleRows.slice(0,visible).map(row=>{
          const decision=duplicateChoices[row.index];
          const candidates=candidatesByRow.get(row.index)||[];
          const allowed=row.status!=="matched"&&row.status!=="ignored"&&row.date>=accountStart&&row.date<=today()&&
            (row.status!=="possible"||decision?.action==="import");
          const checked=selected.includes(row.index);
          const duplicateSummary=row.status==="possible"
            ? !decision?"Correspondance à vérifier":decision.action==="skip"?"Déjà présente · confirmé":"Nouvelle · confirmé"
            :row.status==="matched"?"Déjà présente":row.status==="ignored"?"Ignorée":"Nouvelle";
          const needsTransferCheck=isLikelyBankTransfer(row.description)&&row.status!=="matched"&&row.status!=="ignored";
          const canIgnore=!!onIgnore&&(row.status==="new"||(row.status==="possible"&&decision?.action!=="skip"));
          return <div className={"wimm-bank-row "+(row.status==="matched"||row.status==="ignored"?"is-matched":"")} key={row.index}>
            <label className="wimm-bank-row-main"><input type="checkbox" disabled={!allowed||busy} checked={checked} onChange={()=>toggle(row.index)}/>
              <span><strong>{row.description}</strong>
                <small>{row.date} · {duplicateSummary}{row.date<accountStart?" · Avant solde initial":""}</small>
                {needsTransferCheck&&<small className="wimm-bank-transfer-warning">Virement possible : vérifie qu’il ne s’agit pas d’un transfert entre tes comptes.</small>}
              </span>
              <strong className={row.type==="income"?"positive":"negative-money"}>{row.type==="expense"?"−":"+"}{money(row.amount)}</strong></label>
            {(canIgnore||row.status==="ignored")&&<div className="wimm-bank-review-tools">
              {canIgnore&&<button type="button" className="text" disabled={busy} onClick={()=>void ignoreRow(row)}>Ignorer cette ligne</button>}
              {row.status==="ignored"&&onRestore&&<button type="button" className="text" disabled={busy} onClick={()=>void restore([row.key])}>Ne plus ignorer</button>}
            </div>}
            {row.status==="possible" && <div className="wimm-bank-duplicate-review">
              <div className="wimm-bank-duplicate-heading"><AlertCircle size={16}/>
                <span>{candidates.length===1?"Cette opération Wimm pourrait correspondre :":
                  candidates.length+" opérations Wimm pourraient correspondre :"}</span>
              </div>
              {(expandedCandidates.includes(row.index)?candidates:
                decision?.action==="skip"
                  ? candidates.filter(c=>c.transaction.id===decision.transactionId).slice(0,1)
                  : candidates.slice(0,1)).map(candidate=>{
                const tx=candidate.transaction;
                const categoryName=state.categories.find(c=>c.id===tx.category)?.name;
                const isChosen=decision?.action==="skip"&&decision.transactionId===tx.id;
                const usedElsewhere=Object.entries(duplicateChoices).some(([other,d])=>
                  Number(other)!==row.index&&d.action==="skip"&&d.transactionId===tx.id);
                return <div className={"wimm-bank-duplicate-candidate"+(isChosen?" selected":"")} key={tx.id}>
                  <div className="wimm-bank-duplicate-candidate-details">
                    <strong>{tx.description}</strong>
                    <span>{tx.date} · {tx.type==="expense"?"Dépense":"Revenu"} · {money(tx.amount)}</span>
                    <small>{categoryName || (tx.type==="income"?"Revenu sans catégorie":"Sans catégorie")}
                      {tx.fixed?" · Dépense fixe":""}
                      {candidate.daysApart===0?" · Même jour":candidate.daysApart===1?" · 1 jour d’écart":" · 2 jours d’écart"}
                      {candidate.sameLabel?" · Même libellé":""}</small>
                  </div>
                  <button type="button" className={"wimm-bank-duplicate-choice"+(isChosen?" selected":"")}
                    aria-pressed={isChosen} disabled={busy||usedElsewhere}
                    title={usedElsewhere?"Déjà rapprochée avec une autre ligne du relevé":undefined}
                    onClick={()=>markExisting(row.index,tx.id)}>
                    {isChosen?"✓ C’est cette opération":usedElsewhere?"Déjà rapprochée":"C’est cette opération"}
                  </button>
                </div>;
              })}
              {candidates.length>1 && <button type="button" className="wimm-bank-duplicate-expand" disabled={busy}
                onClick={()=>setExpandedCandidates(old=>old.includes(row.index)?old.filter(i=>i!==row.index):[...old,row.index])}>
                {expandedCandidates.includes(row.index)?"Masquer les autres":"Voir les "+(candidates.length-1)+" autre(s) correspondance(s)"}
              </button>}
              <button type="button" className={"wimm-bank-duplicate-none"+(decision?.action==="import"?" selected":"")}
                aria-pressed={decision?.action==="import"} disabled={busy||row.date<accountStart||row.date>today()}
                onClick={()=>markToImport(row.index)}>
                {decision?.action==="import"?"✓ Aucune ne correspond — à importer":"Aucune ne correspond → importer cette ligne"}
              </button>
              {decision?.action==="skip" && <small className="wimm-bank-duplicate-result">
                Ligne rapprochée : elle ne sera pas importée. L’opération Wimm reste inchangée.
              </small>}
            </div>}
            {checked&&row.type==="expense"&&<label className="wimm-bank-category">Catégorie
              <select value={effectiveCategory(row)} onChange={e=>{setCategoriesByRow(old=>({...old,[row.index]:e.target.value}));setConfirm(false);}}>
                <option value="">Choisir une catégorie…</option>
                {categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>}
            {checked&&row.type==="income"&&<label className="wimm-bank-category">Type de revenu
              <select value={incomeTypesByRow[row.index]||""} onChange={e=>{setIncomeTypesByRow(old=>({...old,[row.index]:e.target.value}));setConfirm(false);}}>
                <option value="">Automatique (Salaire si revenu attendu, sinon Autre)</option>
                {BANK_INCOME_TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}
              </select></label>}
          </div>;
        })}
      </div>
      {visible<visibleRows.length&&<button className="secondary" type="button" onClick={()=>setVisible(v=>v+100)}>Afficher 100 lignes supplémentaires</button>}
      <div className="wimm-bank-confirm">
        <h3>3. Ajouter les opérations manquantes</h3>
        {links.length>0 && <p className="muted">{links.length} correspondance(s) confirmée(s) seront mémorisées : ces lignes ne seront plus proposées aux prochaines synchronisations.</p>}
        <strong>{selected.length} sélectionnée(s) · {money(selection.filter(r=>r.type==="expense").reduce((n,r)=>n+r.amount,0))} de dépenses</strong>
        {selected.length>0 && <div className="wimm-bank-batch-category">
          <label>Appliquer une catégorie aux dépenses sélectionnées
            <select value={batchCategory} onChange={e=>setBatchCategory(e.target.value)}>
              <option value="">Choisir une catégorie…</option>
              {categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <button className="secondary" type="button" disabled={busy||!batchCategory||!selection.some(r=>r.type==="expense")}
            onClick={applyCategoryToSelection}>Appliquer</button>
        </div>}
        {unmatchedExpenses>0 && <p className="wimm-bank-category-alert" role="status">{unmatchedExpenses} dépense(s) sans catégorie. Utilise l’attribution groupée ou choisis la catégorie sur chaque ligne.</p>}
        <label><input type="checkbox" checked={confirm} disabled={(!selection.length&&!links.length)||busy||unmatchedExpenses>0} onChange={e=>setConfirm(e.target.checked)}/>
          J’ai vérifié les virements, les doublons et les catégories. Je confirme l’ajout des opérations sélectionnées.</label>
        <button className="primary" type="button" disabled={!confirm||(!selection.length&&!links.length)||busy||unmatchedExpenses>0} onClick={()=>void importRows()}>
          {busy?"Import en cours…":!selected.length&&links.length?"Mémoriser "+links.length+" correspondance(s)":"Importer "+selected.length+" opération(s)"+(links.length?" et mémoriser "+links.length+" correspondance(s)":"")}
        </button>
      </div>
    </section>}
  </div>;
}
