import type { Satz } from "./lesen";
import { begriffe, stamm, woerter } from "./suche";

export type Aufgabe = { frage: string; satz: Satz; begriff: string };
export type Urteil = { note: "richtig" | "teilweise" | "falsch"; getroffen: string[]; fehlend: string[] };

const MUSTER: [RegExp, (b: string) => string][] = [
  [/^((?:Ein|Eine|Der|Die|Das)\s+(?:[\p{L}\d:-]+\s){0,2}?[\p{Lu}][\p{L}\d:-]+) (?:ist|sind) (?:eine?|der|die|das)\s/u, (b) => `Was ist ${klein(b)}?`],
  [/^([\p{Lu}][\p{L}\d:-]+) ist (?:eine?|der|die|das)\s/u, (b) => `Was ist ${b}?`],
  [/^([\p{Lu}][\p{L}\d:-]+) (?:bezeichnet|bedeutet)/u, (b) => `Was bedeutet ${b}?`],
  [/^([\p{Lu}][\p{L}\d:-]+) steht für/u, (b) => `Wofür steht ${b}?`],
  [/^((?:Der|Die|Das) [\p{L}\s\d-]{3,40}?) verlangt/u, (b) => `Was verlangt ${klein(b)}?`],
  [/^((?:Ein|Eine) [\p{Lu}][\p{L}-]+) entsteht/u, (b) => `Wann entsteht ${klein(b)}?`],
];
const klein = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Baut Fragen aus Sätzen, die etwas erklären. Klappt mit jedem Skript, das Begriffe definiert. */
export function aufgaben(saetze: Satz[]): Aufgabe[] {
  const gesehen = new Set<string>();
  return saetze.flatMap((satz) => {
    if (satz.istTitel || satz.text.length < 45 || satz.text.length > 320) return [];
    for (const [muster, bauen] of MUSTER) {
      const begriff = satz.text.match(muster)?.[1];
      if (!begriff || /^(Sie|Er|Es|Dies|Diese|Dieser|Dieses|Das|Hier|Dabei|Zusammenfassung)$/.test(begriff)) continue;
      const frage = bauen(begriff);
      if (gesehen.has(frage)) return [];
      gesehen.add(frage);
      return [{ frage, satz, begriff }];
    }
    return [];
  });
}

const VERNEINT = new Set(["nicht", "nie", "kein", "keine", "keinen", "niemals"]);

/** Vergleicht die Antwort mit den tragenden Wörtern des Satzes und nennt, was fehlt. */
export function bewerte(aufgabe: Aufgabe, antwort: string): Urteil {
  const imBegriff = new Set(begriffe(aufgabe.begriff));
  const wichtig = new Map<string, string>();
  for (const wort of aufgabe.satz.text.match(/[\p{L}\d:]+/gu) ?? []) {
    const b = begriffe(wort)[0];
    if (b && b.length > 3 && !imBegriff.has(b) && !wichtig.has(b)) wichtig.set(b, wort);
  }
  const gegeben = woerter(antwort).map(stamm);
  const trifft = (b: string) => gegeben.some((g) => g === b || (g.length >= 5 && (b.includes(g) || g.includes(b))) || (b.length >= 6 && g.slice(0, 5) === b.slice(0, 5)));
  const getroffen = [...wichtig].filter(([b]) => trifft(b)).map(([, w]) => w);
  const fehlend = [...wichtig].filter(([b]) => !trifft(b)).map(([, w]) => w);
  const anteil = getroffen.length / (wichtig.size || 1);
  const dreht = woerter(antwort).some((w) => VERNEINT.has(w)) !== woerter(aufgabe.satz.text).some((w) => VERNEINT.has(w));
  const note = anteil >= 0.55 ? (dreht ? "teilweise" : "richtig") : anteil >= 0.22 ? "teilweise" : "falsch";
  return { note, getroffen, fehlend };
}
