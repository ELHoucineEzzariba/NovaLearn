import * as pdfjs from "pdfjs-dist";
import arbeiter from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { saetzeDerSeite, type Satz, type Stueck } from "./lesen";

pdfjs.GlobalWorkerOptions.workerSrc = arbeiter;

export type Pdf = pdfjs.PDFDocumentProxy;
export type Skript = { name: string; pdf: Pdf; saetze: Satz[]; seiten: number };

const HOECHSTENS = 400;

export async function leseSkript(daten: ArrayBuffer, name: string, fortschritt: (n: number, von: number) => void): Promise<Skript> {
  let pdf: Pdf;
  try {
    pdf = await pdfjs.getDocument({ data: new Uint8Array(daten), verbosity: 0 }).promise;
  } catch (fehler) {
    throw new Error(fehler instanceof Error && fehler.name === "PasswordException"
      ? "Dieses PDF ist mit einem Passwort geschützt. Speichere es ohne Passwort und versuch es noch einmal."
      : "Diese Datei lässt sich nicht als PDF öffnen.");
  }
  if (pdf.numPages > HOECHSTENS) {
    void pdf.loadingTask.destroy();
    throw new Error(`Das PDF hat ${pdf.numPages} Seiten. Hier gehen bis zu ${HOECHSTENS}.`);
  }
  const saetze: Satz[] = [];
  for (let nr = 1; nr <= pdf.numPages; nr++) {
    const inhalt = await (await pdf.getPage(nr)).getTextContent();
    const stuecke = inhalt.items.flatMap((i): Stueck[] => "str" in i && i.str
      ? [{ str: i.str, x: i.transform[4], y: i.transform[5], breite: i.width, hoehe: Math.hypot(i.transform[2], i.transform[3]) || i.height }]
      : []);
    saetze.push(...saetzeDerSeite(stuecke, nr));
    fortschritt(nr, pdf.numPages);
  }
  if (saetze.filter((s) => !s.istTitel).length < 3) {
    void pdf.loadingTask.destroy();
    throw new Error("In diesem PDF steckt kein lesbarer Text, wahrscheinlich ist es ein Scan. Ein PDF aus Word oder PowerPoint klappt.");
  }
  return { name, pdf, saetze, seiten: pdf.numPages };
}
