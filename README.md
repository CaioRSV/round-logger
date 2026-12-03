# Round Logger

Personal training log for striking sports. No account. Sessions, exercises, and pad-work combinations stay in this browser.

```bash
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

Share links carry a snapshot of the workout in the URL, so another person can open the plan without a server. Short links such as `/share/s1` only resolve in a browser that already has that session stored locally.

The original v0 layout lives in `estrutura-do-round-logger` and is the visual reference for this app.

## AI-generated sessions

"Gerar com IA" sends a short description (modality, time, level, focus) to `app/api/generate-session`, which asks Claude for a session and opens it in the editor for review before saving. It is the only part of the app that needs a server.

Set these environment variables (locally in `.env.local`, on Vercel under Project → Settings → Environment Variables):

- `ANTHROPIC_API_KEY` (required): a key from the Claude Console. Without it the button shows an error and nothing else changes.
- `AI_ACCESS_CODE` (optional): users must type this code before generating.
- `AI_RATE_LIMIT_PER_HOUR` (optional, default 20): a light per-IP limit. For a firm limit, add a rate-limit rule for `/api/generate-session` in the Vercel Firewall.
