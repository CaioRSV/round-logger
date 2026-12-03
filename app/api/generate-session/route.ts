import Anthropic from "@anthropic-ai/sdk"
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod"

import { generatedSessionSchema, SYSTEM_PROMPT, toSession } from "@/lib/ai-session"

// Roda como Vercel Function (Node). Gerar um treino leva alguns segundos; damos folga.
export const runtime = "nodejs"
export const maxDuration = 60

const MAX_PROMPT_CHARS = 1000

// Limite simples por IP. Em serverless cada instância tem a sua memória, então isto só
// segura abuso leve; para algo firme use uma regra de rate limit no Vercel Firewall.
const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = Number(process.env.AI_RATE_LIMIT_PER_HOUR ?? 20)
const hits = new Map<string, number[]>()

function rateLimited(ip: string): boolean {
  const now = Date.now()
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS)
  if (recent.length >= MAX_PER_WINDOW) {
    hits.set(ip, recent)
    return true
  }
  recent.push(now)
  hits.set(ip, recent)
  return false
}

function fail(status: number, error: string) {
  return Response.json({ error }, { status })
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return fail(503, "Geração por IA não está configurada neste servidor (falta ANTHROPIC_API_KEY).")
  }

  let body: { prompt?: unknown; date?: unknown; accessCode?: unknown }
  try {
    body = await request.json()
  } catch {
    return fail(400, "Pedido inválido.")
  }

  const requiredCode = process.env.AI_ACCESS_CODE
  if (requiredCode && body.accessCode !== requiredCode) {
    return fail(401, "Código de acesso inválido.")
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : ""
  if (!prompt) return fail(400, "Descreva o treino que você quer.")
  if (prompt.length > MAX_PROMPT_CHARS) return fail(400, `Use no máximo ${MAX_PROMPT_CHARS} caracteres.`)

  const date = typeof body.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : new Date().toISOString().slice(0, 10)

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown"
  if (rateLimited(ip)) return fail(429, "Muitos treinos gerados em pouco tempo. Tente de novo mais tarde.")

  const client = new Anthropic()

  try {
    const response = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      output_config: { effort: "medium", format: betaZodOutputFormat(generatedSessionSchema) },
      // Se o modelo recusar por política, o próprio servidor tenta de novo num modelo de reserva.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: prompt }],
    })

    if (response.stop_reason === "refusal") {
      return fail(422, "A IA não conseguiu montar esse treino. Tente reformular o pedido.")
    }
    if (response.stop_reason === "max_tokens" || !response.parsed_output) {
      return fail(502, "A resposta da IA veio incompleta. Tente de novo ou peça um treino mais curto.")
    }

    return Response.json({ session: toSession(response.parsed_output, date) })
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return fail(429, "O serviço de IA está ocupado. Tente de novo em instantes.")
    }
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("generate-session: chave da Anthropic inválida")
      return fail(503, "Geração por IA está mal configurada no servidor.")
    }
    if (error instanceof Anthropic.APIError) {
      console.error(`generate-session: erro da API ${error.status}`, error.message)
      return fail(502, "Falha ao falar com o serviço de IA. Tente de novo.")
    }
    console.error("generate-session: erro inesperado", error)
    return fail(500, "Erro inesperado ao gerar o treino.")
  }
}
