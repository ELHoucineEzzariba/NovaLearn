import { readFileSync } from "node:fs";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { saetzeDerSeite, type Satz, type Stueck } from "./lesen";
import { suche, verzeichnis, type Verzeichnis } from "./suche";
import { aufgaben, bewerte } from "./ueben";

let saetze: Satz[] = [];
let v: Verzeichnis;

beforeAll(async () => {
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(readFileSync("public/beispielskript.pdf")), verbosity: 0 }).promise;
  for (let nr = 1; nr <= pdf.numPages; nr++) {
    const inhalt = await (await pdf.getPage(nr)).getTextContent();
    const stuecke = inhalt.items.flatMap((i): Stueck[] => "str" in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], breite: i.width, hoehe: Math.hypot(i.transform[2], i.transform[3]) }] : []);
    saetze.push(...saetzeDerSeite(stuecke, nr));
  }
  v = verzeichnis(saetze);
});

const zeile = (str: string, y: number, hoehe = 10): Stueck => ({ str, x: 0, y, breite: str.length * 5, hoehe });

describe("Lesen", () => {
  it("findet acht Seiten mit Überschriften", () => {
    expect(new Set(saetze.map((s) => s.seite)).size).toBe(8);
    expect(saetze.find((s) => s.seite === 7 && s.istTitel)?.text).toBe("Transaktionen");
  });

  it("setzt getrennte Wörter zusammen und lässt Abkürzungen ganz", () => {
    const s = saetzeDerSeite([zeile("Das ist z. B. ein Primär-", 50), zeile("schlüssel. Danach kommt mehr.", 38)], 3);
    expect(s.map((x) => x.text)).toEqual(["Das ist z. B. ein Primärschlüssel.", "Danach kommt mehr."]);
  });

  it("legt die Markierung nur auf den eigenen Satz", () => {
    const [, zweiter] = saetzeDerSeite([zeile("Eins ist da. Zwei auch.", 50)], 1);
    expect(zweiter!.flaechen).toHaveLength(1);
    expect(zweiter!.flaechen[0]).toMatchObject({ x: 13 * 5, breite: 10 * 5 });
  });
});

describe("Suche", () => {
  it.each([
    ["Was ist ein Primärschlüssel?", 3, /^Ein Primärschlüssel ist/],
    ["Was ist ein Fremdschlüssel?", 3, /^Ein Fremdschlüssel ist/],
    ["Wofür steht ACID?", 7, /^ACID steht/],
    ["Wie entsteht ein Deadlock?", 7, /Deadlock entsteht/],
    ["Was verlangt die dritte Normalform?", 5, /^Die dritte Normalform/],
    ["Warum macht ein Index das Schreiben langsamer?", 8, /Schreiben langsamer/],
    ["Wie löst man eine n:m-Beziehung auf?", 4, /^Eine n:m-Beziehung/],
    ["was macht ein join", 6, /^Ein JOIN/],
    ["Redundanz", 2, /^Redundanz bezeichnet/],
    ["Was sind Transaktionen?", 7, /^Eine Transaktion ist/],
  ])("%s", (frage, seite, text) => {
    const [bester] = suche(v, frage);
    expect(bester?.satz.text).toMatch(text);
    expect(bester?.satz.seite).toBe(seite);
  });

  it.each(["Wer war Napoleon?", "Wie wird das Wetter morgen?", "Was ist Photosynthese?", "???", "was ist das"])("antwortet nicht auf %s", (frage) => {
    expect(suche(v, frage)).toEqual([]);
  });
});

describe("Üben", () => {
  const finde = (frage: string) => aufgaben(saetze).find((a) => a.frage === frage)!;

  it("baut Fragen aus dem Skript", () => {
    const fragen = aufgaben(saetze).map((a) => a.frage);
    expect(fragen).toContain("Was ist ein Primärschlüssel?");
    expect(fragen).toContain("Was verlangt die dritte Normalform?");
    expect(fragen).toContain("Wann entsteht ein Deadlock?");
    expect(fragen.length).toBeGreaterThanOrEqual(12);
  });

  it("bewertet richtig, teilweise und falsch", () => {
    const a = finde("Was ist ein Primärschlüssel?");
    expect(bewerte(a, a.satz.text).note).toBe("richtig");
    expect(bewerte(a, "Eine Spalte, die jede Zeile der Tabelle eindeutig macht").note).toBe("richtig");
    expect(bewerte(a, "eine Spalte in der Tabelle").note).toBe("teilweise");
    expect(bewerte(a, "keine Ahnung").note).toBe("falsch");
    expect(bewerte(a, "").note).toBe("falsch");
  });

  it("lässt eine verdrehte Antwort nicht als richtig durchgehen", () => {
    const a = finde("Was ist ein Primärschlüssel?");
    expect(bewerte(a, "Eine Spalte, die eine Zeile der Tabelle nicht eindeutig bestimmt").note).toBe("teilweise");
  });
});
