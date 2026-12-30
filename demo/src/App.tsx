import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Satz } from "./kern/lesen";
import type { Skript } from "./kern/pdf";
import { suche, verzeichnis, type Treffer } from "./kern/suche";
import { aufgaben, bewerte, type Urteil } from "./kern/ueben";
import { Seite } from "./Seite";

type Antwort = { id: number; frage: string; treffer: Treffer[] };
const BEISPIELE = ["Was ist ein Fremdschlüssel?", "Wie entsteht ein Deadlock?", "Warum macht ein Index das Schreiben langsamer?"];
const NOTEN = { richtig: "Richtig", teilweise: "Zum Teil richtig", falsch: "Das fehlt noch" };

export function App() {
  const [skript, setSkript] = useState<Skript | null>(null);
  const [laedt, setLaedt] = useState("Beispielskript wird geöffnet");
  const [fehler, setFehler] = useState("");
  const [seite, setSeite] = useState(1);
  const [marke, setMarke] = useState<Satz | null>(null);
  const [bereich, setBereich] = useState<"fragen" | "ueben">("fragen");
  const [zieht, setZieht] = useState(false);
  const datei = useRef<HTMLInputElement>(null);
  const lauf = useRef(0);

  const oeffne = useCallback(async (lade: () => Promise<ArrayBuffer>, name: string) => {
    const nummer = ++lauf.current;
    setFehler("");
    setLaedt(`${name} wird gelesen`);
    try {
      const [daten, { leseSkript }] = await Promise.all([lade(), import("./kern/pdf")]);
      const neu = await leseSkript(daten, name, (n, von) => { if (nummer === lauf.current && von > 20) setLaedt(`Seite ${n} von ${von}`); });
      if (nummer !== lauf.current) return void neu.pdf.loadingTask.destroy();
      setSkript((alt) => { void alt?.pdf.loadingTask.destroy(); return neu; });
      setSeite(1);
      setMarke(null);
    } catch (e) {
      if (nummer === lauf.current) setFehler(e instanceof Error ? e.message : "Die Datei konnte nicht geöffnet werden.");
    } finally {
      if (nummer === lauf.current) setLaedt("");
    }
  }, []);

  const oeffneBeispiel = useCallback(() => oeffne(async () => {
    const antwort = await fetch("/beispielskript.pdf");
    if (!antwort.ok) throw new Error("Das Beispielskript konnte nicht geladen werden. Prüfe deine Verbindung.");
    return antwort.arrayBuffer();
  }, "Grundlagen der Datenbanken"), [oeffne]);

  useEffect(() => { void oeffneBeispiel(); }, [oeffneBeispiel]);

  const oeffneDatei = (d: File | undefined) => {
    if (!d) return;
    if (d.size > 60_000_000) return setFehler("Die Datei ist größer als 60 MB. Nimm bitte ein kleineres PDF.");
    void oeffne(() => d.arrayBuffer(), d.name.replace(/\.pdf$/i, ""));
  };

  const zeige = useCallback((satz: Satz) => { setSeite(satz.seite); setMarke(satz); }, []);

  return (
    <div
      className="app"
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setZieht(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setZieht(false); }}
      onDrop={(e) => { e.preventDefault(); setZieht(false); oeffneDatei(e.dataTransfer.files[0]); }}
    >
      <header>
        <strong>NovaLearn</strong>
        <div>
          {skript && skript.name !== "Grundlagen der Datenbanken" && <button type="button" className="knopf leise" onClick={() => void oeffneBeispiel()}>Beispiel</button>}
          <button type="button" className="knopf" onClick={() => datei.current?.click()}>Eigenes PDF öffnen</button>
          <input ref={datei} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { oeffneDatei(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      </header>

      <main>
        <section className="skript" aria-label="Skript">
          {skript ? (
            <>
              <Seite key={skript.pdf.fingerprints[0]} pdf={skript.pdf} nr={seite} marke={marke} name={skript.name} />
              <nav aria-label="Seiten">
                <button type="button" className="rund" aria-label="Vorherige Seite" disabled={seite <= 1} onClick={() => setSeite(seite - 1)}><Pfeil links /></button>
                <span aria-live="polite">Seite {seite} von {skript.seiten}</span>
                <button type="button" className="rund" aria-label="Nächste Seite" disabled={seite >= skript.seiten} onClick={() => setSeite(seite + 1)}><Pfeil /></button>
                <em title={skript.name}>{skript.name}</em>
              </nav>
            </>
          ) : <div className="blatt leer" />}
          {laedt && <p className="meldung" role="status">{laedt}</p>}
          {fehler && <p className="meldung fehler" role="alert">{fehler} <button type="button" onClick={() => setFehler("")}>Schließen</button></p>}
        </section>

        <section className="arbeit">
          <div className="wahl" role="group" aria-label="Bereich">
            <button type="button" aria-pressed={bereich === "fragen"} onClick={() => setBereich("fragen")}>Fragen</button>
            <button type="button" aria-pressed={bereich === "ueben"} onClick={() => setBereich("ueben")}>Üben</button>
          </div>
          {skript && (
            <>
              <div hidden={bereich !== "fragen"}><Fragen key={skript.pdf.fingerprints[0]} skript={skript} zeige={zeige} /></div>
              <div hidden={bereich !== "ueben"}><Ueben key={skript.pdf.fingerprints[0]} skript={skript} zeige={zeige} verdecke={() => setMarke(null)} /></div>
            </>
          )}
          <p className="hinweis">
            Diese Demo läuft ohne Sprachmodell: Sie sucht die passende Stelle und zeigt sie im Wortlaut. In der vollen Version formuliert Gemini daraus eine Antwort.
            Dein PDF bleibt im Browser.
            <span><a href="https://github.com/ELHoucineEzzariba/NovaLearn">Code</a><a href="https://ezzariba.com/impressum">Impressum</a><a href="https://ezzariba.com/datenschutz">Datenschutz</a></span>
          </p>
        </section>
      </main>
      {zieht && <div className="ablage">PDF hier loslassen</div>}
    </div>
  );
}

function Fragen({ skript, zeige }: { skript: Skript; zeige: (s: Satz) => void }) {
  const v = useMemo(() => verzeichnis(skript.saetze), [skript]);
  const [eingabe, setEingabe] = useState("");
  const [antworten, setAntworten] = useState<Antwort[]>([]);
  const vorschlaege = useMemo(
    () => (skript.name === "Grundlagen der Datenbanken" ? BEISPIELE : aufgaben(skript.saetze).slice(0, 3).map((a) => a.frage)),
    [skript],
  );

  const frage = (text: string) => {
    const sauber = text.trim();
    if (!sauber) return;
    const treffer = suche(v, sauber);
    setAntworten((alle) => [{ id: (alle[0]?.id ?? 0) + 1, frage: sauber, treffer }, ...alle].slice(0, 30));
    setEingabe("");
    if (treffer[0]) zeige(treffer[0].satz);
  };

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); frage(eingabe); }}>
        <label htmlFor="frage">Was willst du aus dem Skript wissen?</label>
        <div className="eingabe">
          <input id="frage" value={eingabe} maxLength={300} autoComplete="off" enterKeyHint="search" placeholder="Deine Frage" onChange={(e) => setEingabe(e.target.value)} />
          <button type="submit" className="rund" aria-label="Frage stellen"><Pfeil /></button>
        </div>
      </form>
      {antworten.length === 0 && vorschlaege.length > 0 && (
        <ul className="vorschlaege">
          {vorschlaege.map((f) => <li key={f}><button type="button" onClick={() => frage(f)}>{f}</button></li>)}
        </ul>
      )}
      <ol className="antworten" aria-live="polite">
        <AnimatePresence initial={false}>
          {antworten.map((a) => (
            <motion.li key={a.id} layout="position" initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.26, ease: [0.2, 0.7, 0.2, 1] }}>
              <h2>{a.frage}</h2>
              {a.treffer[0] ? (
                <>
                  <p>{a.treffer[0].satz.text}{a.treffer[0].folge && <span> {a.treffer[0].folge.text}</span>}</p>
                  <div className="stellen">
                    {a.treffer.filter((t, i) => i === 0 || t.punkte > a.treffer[0]!.punkte * 0.4).map((t, i) => (
                      <button key={i} type="button" title={t.satz.text} onClick={() => zeige(t.satz)}>{i === 0 ? `Seite ${t.satz.seite}` : t.satz.seite === a.treffer[0]!.satz.seite ? "Noch eine Stelle" : `Auch auf Seite ${t.satz.seite}`}</button>
                    ))}
                  </div>
                </>
              ) : <p>Dazu steht nichts im Skript.</p>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </>
  );
}

function Ueben({ skript, zeige, verdecke }: { skript: Skript; zeige: (s: Satz) => void; verdecke: () => void }) {
  const alle = useMemo(() => aufgaben(skript.saetze), [skript]);
  const [nr, setNr] = useState(0);
  const [antwort, setAntwort] = useState("");
  const [urteil, setUrteil] = useState<Urteil | null>(null);
  const [gekonnt, setGekonnt] = useState<Set<number>>(new Set());
  const feld = useRef<HTMLTextAreaElement>(null);
  const aufgabe = alle[nr];

  if (!aufgabe) return <p className="keine">In diesem Skript wird kein Begriff mit einem ganzen Satz erklärt. Deshalb gibt es hier keine Übungsfragen, Fragen stellen kannst du trotzdem.</p>;

  const pruefe = () => {
    const u = bewerte(aufgabe, antwort);
    setUrteil(u);
    if (u.note === "richtig") setGekonnt((g) => new Set(g).add(nr));
    zeige(aufgabe.satz);
  };
  const weiter = () => {
    setNr((nr + 1) % alle.length);
    setAntwort("");
    setUrteil(null);
    verdecke();
    feld.current?.focus({ preventScroll: true });
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (urteil) weiter(); else pruefe(); }}>
      <p className="stand">Frage {nr + 1} von {alle.length}, {gekonnt.size} gekonnt</p>
      <label htmlFor="antwort">{aufgabe.frage}</label>
      <textarea id="antwort" ref={feld} rows={4} maxLength={1000} value={antwort} readOnly={!!urteil} placeholder="Antworte in eigenen Worten" onChange={(e) => setAntwort(e.target.value)} />
      <div aria-live="polite">
        {urteil && (
          <motion.div className="urteil" data-note={urteil.note} initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24 }}>
            <h2>{NOTEN[urteil.note]}</h2>
            <p>{aufgabe.satz.text}</p>
            {urteil.note !== "richtig" && urteil.fehlend.length > 0 && <p>Nicht erwähnt: {urteil.fehlend.slice(0, 5).join(", ")}</p>}
          </motion.div>
        )}
      </div>
      <div className="knoepfe">
        <button type="submit" className="knopf" disabled={!urteil && !antwort.trim()}>{urteil ? "Nächste Frage" : "Antwort prüfen"}</button>
        {!urteil && <button type="button" className="knopf leise" onClick={weiter}>Überspringen</button>}
        {urteil && urteil.note !== "richtig" && <button type="button" className="knopf leise" onClick={() => { setUrteil(null); feld.current?.focus(); }}>Noch einmal</button>}
      </div>
    </form>
  );
}

function Pfeil({ links = false }: { links?: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true" style={links ? { transform: "scaleX(-1)" } : undefined}><path d="M4 12h15M13 5.5l6.5 6.5-6.5 6.5" /></svg>;
}
