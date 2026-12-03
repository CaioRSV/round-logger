import { createId } from "@/lib/sessions"
import { clinchTechniqueGroups, presetIdForLabel, strikingTechniqueGroups } from "@/lib/techniques"
import type { Combination, Discipline, Exercise, ExerciseType, Session, SparringIntensity, Technique } from "@/lib/types"
import { disciplines, exerciseTypes, hasCombinations, sparringIntensities } from "@/lib/types"

/**
 * Formato de arquivo para importar/exportar treinos (.json, ou .txt com JSON dentro).
 * É mais enxuto que o backup: sem ids e sem marcação de feito, para ser fácil de escrever
 * à mão ou pedir para uma IA externa gerar.
 */
export const FILE_FORMAT = "round-logger/treinos"
export const FILE_VERSION = 1

export type FileExercise = {
  type: ExerciseType
  name: string
  notes?: string
  rounds?: number
  durationMinutes?: number
  restSeconds?: number
  repeat?: number
  sets?: number
  reps?: number
  intensity?: SparringIntensity
  combinations?: string[][]
}

export type FileSession = {
  title: string
  date: string
  kind: Discipline
  notes?: string
  exercises: FileExercise[]
}

export type SessionsFile = {
  format: typeof FILE_FORMAT
  version: typeof FILE_VERSION
  sessions: FileSession[]
}

// ---------- Exportar ----------

function toFileExercise(exercise: Exercise): FileExercise {
  const out: FileExercise = { type: exercise.type, name: exercise.name }
  if (exercise.notes) out.notes = exercise.notes
  if (exercise.type === "burpees") {
    out.sets = exercise.sets
    out.reps = exercise.reps
  } else {
    out.rounds = exercise.rounds
    out.durationMinutes = exercise.durationMinutes
    if (exercise.restSeconds !== undefined) out.restSeconds = exercise.restSeconds
    if (exercise.repeat !== undefined && exercise.repeat > 1) out.repeat = exercise.repeat
  }
  if (exercise.type === "sparring") out.intensity = exercise.intensity
  if (hasCombinations(exercise) && exercise.combinations.length > 0) {
    out.combinations = exercise.combinations.map((combination) => combination.techniques.map((technique) => technique.label))
  }
  return out
}

export function toFileSession(session: Session): FileSession {
  const out: FileSession = { title: session.title, date: session.date, kind: session.kind, exercises: session.exercises.map(toFileExercise) }
  if (session.notes) out.notes = session.notes
  return out
}

export function sessionsToFileText(sessions: Session[]): string {
  const file: SessionsFile = { format: FILE_FORMAT, version: FILE_VERSION, sessions: sessions.map(toFileSession) }
  return JSON.stringify(file, null, 2)
}

function slug(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "treino"
  )
}

export function exportFileName(sessions: Session[]): string {
  if (sessions.length === 1) return `treino-${sessions[0].date}-${slug(sessions[0].title)}.json`
  return `treinos-round-logger-${new Date().toISOString().slice(0, 10)}.json`
}

export function downloadText(text: string, fileName: string): void {
  const blob = new Blob([text], { type: "application/json" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

// ---------- Importar ----------

export type ParseResult = {
  sessions: Session[]
  warnings: string[]
  error?: string
}

/** Aceita JSON puro, JSON dentro de ```blocos``` ou com texto antes/depois (comum em respostas de IA). */
function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^﻿/, "")
  const candidates = [trimmed]
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced) candidates.push(fenced[1].trim())
  const firstBrace = trimmed.search(/[[{]/)
  if (firstBrace > 0) candidates.push(trimmed.slice(firstBrace))
  const lastClose = Math.max(trimmed.lastIndexOf("}"), trimmed.lastIndexOf("]"))
  if (firstBrace >= 0 && lastClose > firstBrace) candidates.push(trimmed.slice(firstBrace, lastClose + 1))
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate)
    } catch {
      // tenta o próximo formato
    }
  }
  throw new Error("invalid json")
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .trim()
}

const typeAliases: Record<string, ExerciseType> = {
  manoplas: "pad-work",
  manopla: "pad-work",
  pads: "pad-work",
  clinche: "clinch",
  "saco-pesado": "heavy-bag",
  saco: "heavy-bag",
  "heavy-bag": "heavy-bag",
  sombra: "shadowboxing",
  "shadow-boxing": "shadowboxing",
  shadow: "shadowboxing",
  corda: "jump-rope",
  "pular-corda": "jump-rope",
  funcional: "burpees",
}

function readType(value: unknown): ExerciseType | null {
  if (typeof value !== "string") return null
  const key = normalizeKey(value)
  if ((exerciseTypes as readonly string[]).includes(key)) return key as ExerciseType
  return typeAliases[key] ?? null
}

const intensityAliases: Record<string, SparringIntensity> = {
  ponto: "point",
  leve: "light",
  medio: "medium",
  moderado: "medium",
  forte: "hard",
  pesado: "hard",
}

function readIntensity(value: unknown): SparringIntensity {
  if (typeof value !== "string") return "light"
  const key = normalizeKey(value)
  if ((sparringIntensities as readonly string[]).includes(key)) return key as SparringIntensity
  return intensityAliases[key] ?? "light"
}

function readKind(value: unknown): Discipline {
  if (typeof value !== "string") return "TREINO"
  const key = normalizeKey(value).replace(/-/g, " ").toUpperCase()
  return disciplines.find((item) => item === key) ?? "TREINO"
}

function readNumber(value: unknown, min: number, max: number, fallback: number): number {
  const number = typeof value === "string" ? Number(value.replace(",", ".")) : value
  if (typeof number !== "number" || !Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}

function readText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

function readTechnique(value: unknown): Technique | null {
  const label = typeof value === "string" ? value.trim() : isRecord(value) && typeof value.label === "string" ? value.label.trim() : ""
  if (!label) return null
  return presetIdForLabel(label) ? { id: createId(), label } : { id: createId(), label, custom: true }
}

function readCombinations(value: unknown): Combination[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item) => {
      // ["Jab", "Direto"] | "Jab, Direto" | "Jab → Direto" | { techniques: [...] } (formato do backup)
      const raw = Array.isArray(item)
        ? item
        : typeof item === "string"
          ? item.split(/\s*(?:→|->|,|\+|\/)\s*/)
          : isRecord(item) && Array.isArray(item.techniques)
            ? item.techniques
            : []
      const techniques = raw.map(readTechnique).filter((technique): technique is Technique => technique !== null)
      return techniques.length ? { id: createId(), techniques } : null
    })
    .filter((combination): combination is Combination => combination !== null)
}

function readExercise(value: unknown, where: string, warnings: string[]): Exercise | null {
  if (!isRecord(value)) {
    warnings.push(`${where}: item ignorado (não é um exercício).`)
    return null
  }
  const type = readType(value.type)
  if (!type) {
    warnings.push(`${where}: tipo "${String(value.type)}" desconhecido, exercício ignorado.`)
    return null
  }
  const base = {
    id: createId(),
    name: readText(value.name) ?? type,
    notes: readText(value.notes),
    done: false,
  }
  if (type === "burpees") {
    return { ...base, type, sets: Math.round(readNumber(value.sets, 1, 50, 3)), reps: Math.round(readNumber(value.reps, 1, 500, 10)) }
  }
  const timed = {
    ...base,
    rounds: Math.round(readNumber(value.rounds, 1, 30, 3)),
    durationMinutes: readNumber(value.durationMinutes, 0.25, 120, 3),
    // Sem descanso informado, o app usa o padrão (60 s).
    ...(value.restSeconds !== undefined ? { restSeconds: Math.round(readNumber(value.restSeconds, 0, 600, 60)) } : {}),
    ...(value.repeat !== undefined ? { repeat: Math.round(readNumber(value.repeat, 1, 10, 1)) } : {}),
  }
  if (type === "sparring") return { ...timed, type, intensity: readIntensity(value.intensity) }
  if (type === "pad-work" || type === "clinch" || type === "heavy-bag") return { ...timed, type, combinations: readCombinations(value.combinations) }
  return { ...timed, type }
}

function readSession(value: unknown, index: number, fallbackDate: string, warnings: string[]): Session | null {
  const where = `Treino ${index + 1}`
  if (!isRecord(value)) {
    warnings.push(`${where}: ignorado (formato inválido).`)
    return null
  }
  const title = readText(value.title) ?? `Treino importado ${index + 1}`
  const rawDate = typeof value.date === "string" ? value.date.trim() : ""
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && !Number.isNaN(new Date(`${rawDate}T12:00:00`).getTime())
  if (rawDate && !validDate) warnings.push(`${where}: data "${rawDate}" inválida, usei ${fallbackDate}.`)
  const rawExercises = Array.isArray(value.exercises) ? value.exercises : []
  const exercises = rawExercises
    .map((item, exerciseIndex) => readExercise(item, `${where}, exercício ${exerciseIndex + 1}`, warnings))
    .filter((exercise): exercise is Exercise => exercise !== null)
  if (exercises.length === 0) warnings.push(`"${title}" não tem exercícios válidos.`)
  return {
    id: createId(),
    date: validDate ? rawDate : fallbackDate,
    title,
    kind: readKind(value.kind),
    notes: readText(value.notes),
    exercises,
  }
}

/**
 * Lê um arquivo de treinos. Aceita: { sessions: [...] } (este formato ou o backup completo),
 * uma lista de treinos, ou um treino só. Cada treino entra como novo e planejado (nada marcado).
 */
export function parseSessionsText(text: string, fallbackDate: string): ParseResult {
  if (!text.trim()) return { sessions: [], warnings: [], error: "Cole o conteúdo ou escolha um arquivo." }
  let data: unknown
  try {
    data = extractJson(text)
  } catch {
    return { sessions: [], warnings: [], error: "Não encontrei um JSON válido no texto. Confira se ele está completo." }
  }
  const list = Array.isArray(data) ? data : isRecord(data) && Array.isArray(data.sessions) ? data.sessions : isRecord(data) ? [data] : null
  if (!list) return { sessions: [], warnings: [], error: "O JSON não tem treinos." }
  const warnings: string[] = []
  const sessions = list
    .map((item, index) => readSession(item, index, fallbackDate, warnings))
    .filter((session): session is Session => session !== null)
  if (sessions.length === 0) return { sessions, warnings, error: "Nenhum treino válido encontrado." }
  return { sessions, warnings }
}

// ---------- Prompt para IA externa ----------

const strikingLabels = strikingTechniqueGroups.flatMap((group) => group.techniques.map((technique) => technique.label))
const clinchLabels = clinchTechniqueGroups.flatMap((group) => group.techniques.map((technique) => technique.label))

const example: SessionsFile = {
  format: FILE_FORMAT,
  version: FILE_VERSION,
  sessions: [
    {
      title: "Muay Thai · base e chutes",
      date: "2026-01-15",
      kind: "MUAY THAI",
      notes: "Guarda alta depois de cada chute.",
      exercises: [
        { type: "jump-rope", name: "Pular corda", rounds: 3, durationMinutes: 3, restSeconds: 30 },
        {
          type: "pad-work",
          name: "Manoplas",
          rounds: 5,
          durationMinutes: 3,
          restSeconds: 60,
          combinations: [
            ["Jab", "Direto", "Low kick posterior (coxa externa)"],
            ["Jab", "Cruzado frontal", "Middle kick posterior (corpo)"],
          ],
        },
        { type: "sparring", name: "Sparring técnico", rounds: 3, durationMinutes: 2, restSeconds: 60, intensity: "light" },
        { type: "burpees", name: "Burpees", sets: 3, reps: 12 },
      ],
    },
  ],
}

export function aiPromptText(today: string): string {
  return `Monte treino(s) de esportes de combate para eu importar no app Round Logger.
Responda APENAS com um JSON válido, sem texto antes ou depois, neste formato:

${JSON.stringify(example, null, 2)}

Regras do formato:
- "date": AAAA-MM-DD. Hoje é ${today}.
- "kind": um de ${disciplines.map((item) => `"${item}"`).join(", ")}.
- "type" de cada exercício:
  - "pad-work" (manoplas), "clinch" (clinche), "heavy-bag" (saco pesado): rounds, durationMinutes, restSeconds e combinations (opcional no saco).
  - "shadowboxing" (sombra), "cardio", "jump-rope" (pular corda): rounds, durationMinutes, restSeconds.
  - "sparring": rounds, durationMinutes, restSeconds e intensity ("point", "light", "medium" ou "hard").
  - "burpees" (ou outro exercício por séries): sets e reps.
- "notes" é opcional (no treino e em cada exercício): foco técnico curto.
- "combinations" é uma lista de combinações; cada combinação é uma lista de golpes em ordem.
  Prefira estes nomes exatos de golpes:
  Striking: ${strikingLabels.join("; ")}
  Clinche: ${clinchLabels.join("; ")}
- Para mais de um treino (ex.: uma semana), coloque vários itens em "sessions".

Meu pedido: `
}
