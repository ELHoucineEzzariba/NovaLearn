import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Satz } from "./kern/lesen";
import type { Pdf } from "./kern/pdf";

type Masse = { breite: number; hoehe: number };

/** Zeichnet eine PDF-Seite und streicht den Satz an, auf dem die Antwort beruht. */
export function Seite({ pdf, nr, marke, name }: { pdf: Pdf; nr: number; marke: Satz | null; name: string }) {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const rahmen = useRef<HTMLDivElement>(null);
  const [masse, setMasse] = useState<Masse | null>(null);
  const [gezeichnet, setGezeichnet] = useState(0);
  const ruhig = useReducedMotion();

  useEffect(() => {
    let weg = false;
    let auftrag: { cancel(): void } | undefined;
    void (async () => {
      const seite = await pdf.getPage(nr);
      if (weg || !leinwand.current) return;
      const eins = seite.getViewport({ scale: 1 });
      // Scharf bis zur doppelten Größe, aber nie größer als ein Handy verkraftet
      const sicht = seite.getViewport({ scale: Math.min(3, 1800 / eins.width) });
      const neu = document.createElement("canvas");
      neu.width = sicht.width;
      neu.height = sicht.height;
      const zeichnen = seite.render({ canvas: neu, viewport: sicht });
      auftrag = zeichnen;
      try {
        await zeichnen.promise;
      } catch {
        return;
      }
      if (weg || !leinwand.current) return;
      leinwand.current.width = neu.width;
      leinwand.current.height = neu.height;
      leinwand.current.getContext("2d")!.drawImage(neu, 0, 0);
      setMasse({ breite: eins.width, hoehe: eins.height });
      setGezeichnet(nr);
    })();
    return () => { weg = true; auftrag?.cancel(); };
  }, [pdf, nr]);

  const sichtbar = marke && marke.seite === nr && gezeichnet === nr && masse ? marke : null;

  useEffect(() => {
    if (!sichtbar || !masse || !rahmen.current) return;
    const kasten = rahmen.current;
    const oben = Math.max(...sichtbar.flaechen.map((f) => f.y + f.hoehe));
    kasten.scrollTo({ top: (1 - oben / masse.hoehe) * kasten.scrollHeight - kasten.clientHeight / 3, behavior: ruhig ? "auto" : "smooth" });
  }, [sichtbar, masse, ruhig]);

  return (
    <div className="blatt" ref={rahmen} tabIndex={0} role="group" aria-label={`${name}, Seite ${nr}`}>
      <div className="papier" style={{ aspectRatio: masse ? `${masse.breite} / ${masse.hoehe}` : "16 / 9" }}>
        <canvas ref={leinwand} />
        {sichtbar && masse && sichtbar.flaechen.map((f, i) => (
          <motion.span
            key={`${sichtbar.text}-${i}`}
            className="strich"
            initial={{ clipPath: "inset(0 100% 0 0)" }}
            animate={{ clipPath: "inset(0 0% 0 0)" }}
            transition={{ duration: 0.38, delay: 0.12 + i * 0.16, ease: [0.3, 0, 0.2, 1] }}
            style={{
              left: `${((f.x - f.hoehe * 0.12) / masse.breite) * 100}%`,
              top: `${(1 - (f.y + f.hoehe * 0.95) / masse.hoehe) * 100}%`,
              width: `${((f.breite + f.hoehe * 0.24) / masse.breite) * 100}%`,
              height: `${((f.hoehe * 1.25) / masse.hoehe) * 100}%`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
