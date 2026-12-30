# NovaLearn

Beantwortet Fragen zum eigenen Vorlesungsskript und nennt die Seite, auf der die Antwort steht. Dazu gibt es Themen mit Übungsfragen und einen Überblick, was schon sitzt.

**Demo:** [novalearn-app.pages.dev](https://novalearn-app.pages.dev), ohne Konto und ohne Server

## Mein Teil

Allein umgesetzt, der Code entstand mit Claude. Der ausführliche Plan liegt in [novalearn-detailed-plan.md](novalearn-detailed-plan.md).

## Zwei Versionen

| | Demo in `demo/` | Volle Version in `src/` |
| --- | --- | --- |
| PDF lesen | im Browser | auf dem Server |
| Passende Stelle finden | Stichwortsuche (BM25) | Embeddings |
| Antwort | zeigt den gefundenen Satz | formuliert mit Gemini |
| Braucht | nichts | Firebase und einen Gemini-Schlüssel |

## Starten

```bash
# Demo
cd demo && npm install && npm run dev

# Volle Version, vorher .env.example nach .env.local kopieren und ausfüllen
npm install && npm run dev
```

## Aufbau

| Ort | Aufgabe |
| --- | --- |
| `src/lib/ingestion` | Zerlegt ein PDF in Abschnitte |
| `src/lib/rag` | Findet passende Abschnitte und baut die Quellenangaben |
| `src/lib/gemini` | Aufrufe an Gemini mit Warteschlange |
| `src/lib/practice` | Übungsfragen |
| `src/lib/topics` | Themen des Kurses |
| `demo/src/kern` | Suche der Demo |

## Entscheidungen

- **Die Seitenzahl kommt aus dem Code, nicht vom Sprachmodell.** Als Quelle erscheint nur, was wirklich verwendet wurde.
- **Zu viele Anfragen brechen nicht ab.** Die Warteschlange wiederholt sie nach einer Pause.

## Tests

```bash
npm test
```

Vitest prüft das Zerlegen, die Suche, die Quellenangaben und die Warteschlange. GitHub Actions führt die Tests bei jedem Push aus.
