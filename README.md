# Round Logger

Personal training log for striking sports. No account. Sessions, exercises, and pad-work combinations stay in this browser.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Share links carry a snapshot of the workout in the URL, so another person can open the plan without a server. Short links such as `/share/s1` only resolve in a browser that already has that session stored locally.

The original v0 layout lives in `estrutura-do-round-logger` and is the visual reference for this app.

## Import and export sessions (.json)

"Importar / Exportar" (sidebar and the Treinos list) reads and writes a readable JSON file with no ids or completion marks:

```json
{
  "format": "round-logger/treinos",
  "version": 1,
  "sessions": [
    {
      "title": "Muay Thai · base",
      "date": "2026-01-15",
      "kind": "MUAY THAI",
      "exercises": [
        { "type": "pad-work", "name": "Manoplas", "rounds": 5, "durationMinutes": 3, "restSeconds": 60, "combinations": [["Jab", "Direto"]] },
        { "type": "burpees", "name": "Burpees", "sets": 3, "reps": 12 }
      ]
    }
  ]
}
```

- Import accepts a `.json` or `.txt` file, or pasted text. It also takes a single session, a plain list of sessions, the full backup file, and JSON wrapped in a chat reply or a code block. Imported sessions are added as new, planned sessions; unknown exercise types are skipped with a warning.
- "Copiar prompt" copies instructions with this format and the app's technique names, to paste into any external LLM (ChatGPT, Claude, Gemini…) followed by what you want to train. Paste its answer back to import it.
- A single session can be exported from its Compartilhar dialog ("Baixar .json" / "Copiar JSON"); all sessions from the Exportar tab.

The logic lives in `lib/session-file.ts`.
