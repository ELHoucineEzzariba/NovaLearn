/**
 * Macht aus PDF-Text Sätze, die ihre Seite und ihre Fläche auf der Seite kennen.
 * Die Seitenzahl einer Antwort kommt deshalb immer aus dem Dokument selbst.
 */
export type Stueck = { str: string; x: number; y: number; breite: number; hoehe: number };
export type Flaeche = { x: number; y: number; breite: number; hoehe: number };
export type Satz = { text: string; seite: number; titel: string; istTitel: boolean; flaechen: Flaeche[] };

type Block = { stuecke: Stueck[]; hoehe: number };

const ABKUERZUNG = /(?:\b(?:z|d|u|s|o|i|v)|\b(?:B|h|a|bzw|ca|Nr|Abb|vgl|Bd|Kap|Tab|Dr|Prof|etc|usw|ggf|inkl|max|min|Mio|Mrd|Art|Abs))\.$/;

function bloecke(stuecke: Stueck[]): Block[] {
  const alle: Block[] = [];
  let letztes: Stueck | undefined;
  for (const s of stuecke) {
    if (!s.str.trim()) continue;
    const block = alle.at(-1);
    const abstand = letztes ? Math.abs(letztes.y - s.y) : 0;
    const gleicheGroesse = block && Math.abs(block.hoehe - s.hoehe) <= block.hoehe * 0.15;
    // Tabellenspalten stehen auf einer Höhe, aber mit großer Lücke
    const luecke = letztes && abstand < s.hoehe * 0.5 && s.x - (letztes.x + letztes.breite) > s.hoehe * 1.5;
    if (block && letztes && gleicheGroesse && !luecke && abstand <= s.hoehe * 1.75) block.stuecke.push(s);
    else alle.push({ stuecke: [s], hoehe: s.hoehe });
    letztes = s;
  }
  return alle;
}

function trenneSaetze(text: string): [number, number][] {
  const grenzen: [number, number][] = [];
  let start = 0;
  for (const treffer of text.matchAll(/[.!?](?=\s+[\p{Lu}\d„"(])/gu)) {
    const ende = treffer.index + 1;
    if (ABKUERZUNG.test(text.slice(start, ende)) || /\d\.$/.test(text.slice(start, ende))) continue;
    grenzen.push([start, ende]);
    start = ende;
  }
  grenzen.push([start, text.length]);
  return grenzen;
}

export function saetzeDerSeite(stuecke: Stueck[], seite: number): Satz[] {
  const liste = bloecke(stuecke);
  const laengen = new Map<number, number>();
  for (const b of liste) {
    const h = Math.round(b.hoehe);
    laengen.set(h, (laengen.get(h) ?? 0) + b.stuecke.reduce((n, s) => n + s.str.length, 0));
  }
  const fliesstext = [...laengen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;

  let titel = "";
  const saetze: Satz[] = [];
  for (const block of liste) {
    let text = "";
    const zeichen: { stueck: Stueck; index: number }[] = [];
    let vorher: Stueck | undefined;
    for (const stueck of block.stuecke) {
      const neueZeile = vorher && Math.abs(vorher.y - stueck.y) > stueck.hoehe * 0.5;
      if (neueZeile && /\p{Ll}-$/u.test(text) && /^\p{Ll}/u.test(stueck.str)) {
        text = text.slice(0, -1);
        zeichen.pop();
      } else if (vorher && !/\s$/.test(text) && !/^\s/.test(stueck.str)) {
        const luecke = stueck.x - (vorher.x + vorher.breite);
        if (neueZeile || luecke > stueck.hoehe * 0.12) {
          text += " ";
          zeichen.push({ stueck: vorher, index: vorher.str.length });
        }
      }
      for (let i = 0; i < stueck.str.length; i++) zeichen.push({ stueck, index: i });
      text += stueck.str;
      vorher = stueck;
    }

    const istTitel = block.hoehe > fliesstext * 1.2 && text.length < 140;
    if (istTitel) titel = text.trim();

    for (const [von, bis] of istTitel ? ([[0, text.length]] as [number, number][]) : trenneSaetze(text)) {
      const roh = text.slice(von, bis);
      const inhalt = roh.trim().replace(/\s+/g, " ");
      if (!inhalt) continue;
      const anfang = von + roh.search(/\S/);
      const bereiche = new Map<Stueck, [number, number]>();
      for (const z of zeichen.slice(anfang, bis)) {
        const b = bereiche.get(z.stueck);
        bereiche.set(z.stueck, b ? [b[0], z.index + 1] : [z.index, z.index + 1]);
      }
      const flaechen = [...bereiche].map(([s, [a, e]]) => ({
        x: s.x + (s.breite * a) / s.str.length,
        y: s.y,
        breite: (s.breite * (Math.min(e, s.str.length) - a)) / s.str.length,
        hoehe: s.hoehe,
      })).filter((f) => f.breite > 0);
      saetze.push({ text: inhalt, seite, titel, istTitel, flaechen });
    }
  }
  return saetze;
}
