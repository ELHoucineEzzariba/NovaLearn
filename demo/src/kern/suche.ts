import type { Satz } from "./lesen";

/** BM25 über Sätze. Ohne Sprachmodell, dafür nachvollziehbar und in Millisekunden. */
const FUELL = new Set(
  ("der die das den dem des ein eine einer eines einem einen und oder aber ist sind war wird werden wurde hat haben kann man " +
    "was wer wie wo wann warum wieso weshalb welche welcher welches wozu wofuer womit bei im in an am auf aus zu zum zur von vom fuer mit nach ueber " +
    "nicht nur auch es er sie sich dass wenn dann als um so da mir mich dir ich du wir ihr bitte erklaer erklaere erklaeren bedeutet bedeuten heisst " +
    "beim gibt es dies diese dieser dieses noch sehr mehr macht machen funktioniert unterschied zwischen the of is are what how why does and to a").split(" "),
);

export const falte = (s: string) =>
  s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/\p{M}/gu, "");

/** Kürzt deutsche Endungen, damit „Indizes“ und „Index“ oder „Schlüsseln“ und „Schlüssel“ zusammenfinden. */
export function stamm(wort: string) {
  const w = wort.replace(/iz(es|en)$/, "ex");
  if (w.length <= 4 || /\d/.test(w)) return w;
  if (/ion(en)?$/.test(w)) return w.replace(/en$/, "");
  return w.replace(/(ungen|ern|em|er|en|es|e|n|s)$/, (endung) => (endung === "ungen" ? "ung" : ""));
}

export const woerter = (text: string) => falte(text).match(/[a-z0-9]+(?::[a-z0-9]+)?/g) ?? [];
export const begriffe = (text: string) => woerter(text).filter((w) => !FUELL.has(w) && (w.length > 1 || /\d/.test(w))).map(stamm);

export type Treffer = { satz: Satz; folge?: Satz; punkte: number };
type Eintrag = { satz: Satz; begriffe: string[]; titel: string[] };
export type Verzeichnis = { eintraege: Eintrag[]; haeufig: Map<string, number>; laenge: number };

export function verzeichnis(saetze: Satz[]): Verzeichnis {
  const eintraege = saetze.filter((s) => !s.istTitel).map((satz) => ({ satz, begriffe: begriffe(satz.text), titel: begriffe(satz.titel) }));
  const haeufig = new Map<string, number>();
  for (const e of eintraege) for (const b of new Set([...e.begriffe, ...e.titel])) haeufig.set(b, (haeufig.get(b) ?? 0) + 1);
  return { eintraege, haeufig, laenge: eintraege.reduce((n, e) => n + e.begriffe.length, 0) / (eintraege.length || 1) };
}

/** 1 für denselben Begriff, weniger für Teile zusammengesetzter Wörter wie Schlüssel in Primärschlüssel. */
function passt(frage: string, wort: string) {
  if (frage === wort) return 1;
  if (frage.length >= 5 && wort.includes(frage)) return 0.55;
  if (wort.length >= 6 && frage.includes(wort)) return 0.45;
  return 0;
}

const DEFINITION = /\b(ist|sind|bezeichnet|beschreibt|bedeutet|steht für|heißt|besteht aus|verlangt|versteht man)\b/;

export function suche(v: Verzeichnis, frage: string, anzahl = 3): Treffer[] {
  const gesucht = [...new Set(begriffe(frage))];
  if (gesucht.length === 0) return [];
  const N = v.eintraege.length;
  const gewicht = new Map(gesucht.map((g) => {
    let n = 0;
    for (const [wort, zahl] of v.haeufig) if (passt(g, wort)) n += zahl;
    return [g, Math.log(1 + (N - Math.min(n, N) + 0.5) / (n + 0.5))];
  }));
  // Fragt jemand nur nach Dingen, die nirgends vorkommen, gibt es bewusst keine Antwort
  const bekannt = gesucht.filter((g) => [...v.haeufig.keys()].some((w) => passt(g, w)));
  if (bekannt.length < Math.max(1, gesucht.length / 2)) return [];
  const fragtNachBegriff = /^\s*(was|wofür|wozu|erkl|defin)/i.test(frage) || gesucht.length === 1;

  return v.eintraege
    .map((e, i): Treffer => {
      let punkte = 0;
      let gefunden = 0;
      for (const g of bekannt) {
        const tf = e.begriffe.reduce((n, w) => n + passt(g, w), 0);
        const imTitel = Math.max(0, ...e.titel.map((w) => passt(g, w)));
        if (tf) gefunden++;
        punkte += gewicht.get(g)! * ((tf * 2.2) / (tf + 1.2 * (0.4 + (0.6 * e.begriffe.length) / v.laenge)) + imTitel * 0.35);
      }
      if (gefunden === 0) return { satz: e.satz, punkte: 0 };
      punkte *= 0.5 + (0.5 * gefunden) / bekannt.length;
      const kopf = e.satz.text.split(DEFINITION)[0]!;
      if (fragtNachBegriff && kopf.length < e.satz.text.length && begriffe(kopf).some((w) => bekannt.some((g) => passt(g, w) === 1))) punkte *= 1.7;
      const nach = v.eintraege[i + 1]?.satz;
      return { satz: e.satz, folge: nach && nach.seite === e.satz.seite && nach.titel === e.satz.titel ? nach : undefined, punkte };
    })
    .filter((t) => t.punkte > 0)
    .sort((a, b) => b.punkte - a.punkte)
    .slice(0, anzahl);
}
