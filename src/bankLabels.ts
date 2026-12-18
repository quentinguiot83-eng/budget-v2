import { normalizeBankLabel } from "./bankImport";

/** Libellés bancaires lisibles.
 * La connexion bancaire ne transmet que le libellé brut (« CARTE 16/12/26 PAIN PAN ST BARN2 CB*1045 »).
 * Wimm propose un libellé nettoyé, ou le nom déjà donné à ce commerçant lors d'une précédente
 * synchronisation. Le libellé brut reste la référence du rapprochement (clés, doublons, lignes
 * ignorées) : seul le texte proposé change.
 */

const DATE = String.raw`\d{2}\/\d{2}(?:\/\d{2,4})?`;

function titleWord(word: string): string {
  // Les mots en majuscules passent en casse normale ; « PayPal » ou « et » restent tels quels.
  if (word.length < 2 || !/\p{L}/u.test(word) || word !== word.toUpperCase()) return word;
  return word.toLowerCase().replace(/(^|-)(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase());
}

/** « CARTE 16/12/26 PAIN PAN ST BARN2 CB*1045 » → « Pain Pan St Barn ». */
export function cleanBankLabel(raw: string): string {
  const original = (typeof raw === "string" ? raw : "").replace(/\s+/g, " ").trim();
  let text = original.replace(/^\*+\s*/, "");
  let prefix = "";
  let m: RegExpExecArray | null;
  if ((m = /^CHQ\.?\s*(?:N[.°o]?\s*)?(\d+)$/i.exec(text))) return "Chèque n° " + m[1];
  if ((m = new RegExp(String.raw`^CARTE\s+${DATE}\s+`, "i").exec(text))) text = text.slice(m[0].length);
  else if ((m = new RegExp(String.raw`^RETRAIT\s+DAB\s+(?:${DATE}\s+)?`, "i").exec(text))) { prefix = "Retrait "; text = text.slice(m[0].length); }
  else if ((m = /^PRLV\s+(?:SEPA\s+)?/i.exec(text))) text = text.slice(m[0].length);
  else if ((m = /^VIR(?:EMENT)?\s+(?:SEPA\s+|INST\s+|INSTANTANE\s+)?/i.exec(text))) {
    text = text.slice(m[0].length);
    if (!/^vir/i.test(text)) prefix = "Virement ";
  }
  text = text
    .replace(/\s+CB\s*\*\s*\d+$/i, "")
    // Référence technique en fin de libellé (« Spotify P4A0536A4 »).
    .replace(/\s+(?=[A-Za-z0-9]*\d[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{6,}$/, "")
    // Numéro de terminal ou de magasin (« AUTOROUTES DU S 4 », « ST BARN2 »).
    .replace(/\s+\d{1,3}$/, "")
    .replace(/(\p{L}{3,})\d{1,2}$/u, "$1")
    .replace(/\s*\*\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const label = (prefix + text.split(" ").map(titleWord).join(" ")).trim();
  return (text ? label : original || "Opération bancaire").slice(0, 180);
}

/** Clé « commerçant » d'un libellé brut, stable d'une opération à l'autre (sans date ni carte). */
export function bankLabelKey(raw: string): string {
  return normalizeBankLabel(raw)
    .replace(/^carte \d{2} \d{2}(?: \d{2,4})? /, "")
    .replace(/^retrait dab(?: \d{2} \d{2}(?: \d{2,4})?)? /, "retrait ")
    .replace(/^prlv(?: sepa)? /, "")
    .replace(/^vir(?:ement)?(?: sepa| inst| instantane)? /, "")
    .replace(/ cb \d+$/, "")
    .replace(/ (?=[a-z0-9]*\d[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{6,}$/, "")
    .replace(/ \d{1,3}$/, "")
    .replace(/([a-z]{3,})\d{1,2}$/, "$1")
    .trim();
}

/** Libellé brut (normalisé) enregistré dans la clé d'une opération importée ou reliée. */
export function importKeyLabel(key: string | undefined): string {
  const parts = (key || "").split("|");
  return parts.length >= 4 ? parts.slice(3).join("|").replace(/:\d+$/, "") : "";
}

type Named = { date: string; type: string; description: string; bankImportKey?: string };

const memoryKey = (type: string, raw: string) => { const key = bankLabelKey(raw); return key ? type + ":" + key : ""; };

/** Noms déjà donnés aux commerçants : description d'une opération importée (ou reliée) que
 * l'utilisateur a choisie, la plus récente l'emportant. Une opération importée avec son libellé
 * brut inchangé n'apprend rien.
 */
export function bankLabelMemory(transactions: readonly Named[]): Map<string, string> {
  const memory = new Map<string, string>();
  const named = transactions.filter(t => t.bankImportKey && typeof t.description === "string" && t.description.trim())
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const t of named) {
    const raw = importKeyLabel(t.bankImportKey);
    if (!raw || normalizeBankLabel(t.description) === raw) continue;
    // Un remboursement et un prélèvement du même organisme gardent chacun leur nom.
    const key = memoryKey(t.type, raw);
    if (key) memory.set(key, t.description.trim().slice(0, 180));
  }
  return memory;
}

/** Description proposée pour une ligne du relevé : nom mémorisé, sinon libellé nettoyé. */
export function bankRowLabel(raw: string, type: string, memory?: ReadonlyMap<string, string>): string {
  return memory?.get(memoryKey(type, raw)) ?? cleanBankLabel(raw);
}
