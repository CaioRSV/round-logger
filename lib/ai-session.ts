import { z } from "zod"

import { createId } from "@/lib/sessions"
import { clinchTechniqueGroups, presetIdForLabel, strikingTechniqueGroups } from "@/lib/techniques"
import type { Combination, Exercise, Session, Technique } from "@/lib/types"
import { disciplines, exerciseTypes, sparringIntensities } from "@/lib/types"

// Formato que o modelo devolve. Campos que não se aplicam a um tipo de exercício vêm como null;
// os limites numéricos são aplicados em `toSession`, não no schema.
export const generatedSessionSchema = z.object({
  title: z.string(),
  kind: z.enum(disciplines),
  notes: z.string().nullable(),
  exercises: z.array(
    z.object({
      type: z.enum(exerciseTypes),
      name: z.string(),
      notes: z.string().nullable(),
      rounds: z.number().int().nullable(),
      durationMinutes: z.number().nullable(),
      restSeconds: z.number().int().nullable(),
      sets: z.number().int().nullable(),
      reps: z.number().int().nullable(),
      intensity: z.enum(sparringIntensities).nullable(),
      combinations: z.array(z.array(z.string())).nullable(),
    }),
  ),
})

export type GeneratedSession = z.infer<typeof generatedSessionSchema>

const strikingLabels = strikingTechniqueGroups.flatMap((group) => group.techniques.map((t) => t.label))
const clinchLabels = clinchTechniqueGroups.flatMap((group) => group.techniques.map((t) => t.label))

export const SYSTEM_PROMPT = `Você é um treinador experiente de esportes de combate em pé (boxe, muay thai, kickboxing, MMA).
Você monta sessões de treino para o app Round Logger a partir do pedido do aluno.

Escreva tudo em português do Brasil.

Tipos de exercício disponíveis (campo "type"):
- "pad-work" (Manoplas): rounds, durationMinutes, restSeconds e combinations.
- "clinch" (Clinche): rounds, durationMinutes, restSeconds e combinations usando golpes de clinche.
- "heavy-bag" (Saco pesado): rounds, durationMinutes, restSeconds e, opcionalmente, combinations.
- "shadowboxing" (Sombra), "cardio" (Cardio), "jump-rope" (Pular corda): rounds, durationMinutes, restSeconds.
- "burpees" (Burpees ou outro exercício funcional por séries): sets e reps.
- "sparring" (Sparring): rounds, durationMinutes, restSeconds e intensity ("point", "light", "medium" ou "hard").
Use null em todo campo que não se aplica ao tipo.

Cada combinação é uma lista de golpes em ordem. Prefira estes rótulos exatos:
Golpes de striking: ${strikingLabels.join("; ")}
Golpes de clinche: ${clinchLabels.join("; ")}
Use um rótulo próprio e curto só quando nenhum da lista servir.

Regras:
- Respeite o tempo total, nível, modalidade e foco pedidos. Sem tempo informado, mire em 45 a 60 minutos.
- Comece com aquecimento (sombra, corda ou cardio) e termine com algo de condicionamento ou volta à calma quando fizer sentido.
- Rounds de 1 a 12, durationMinutes de 0.5 a 30, restSeconds de 0 a 300, sets de 1 a 20, reps de 1 a 200.
- Combinações: de 2 a 6 por exercício, de 2 a 6 golpes cada, progredindo em dificuldade.
- Use "notes" para dar foco técnico curto e útil (uma ou duas frases).
- O título deve ser curto, como "Muay Thai · clinche e joelhos".
- Escolha "kind" entre: ${disciplines.join(", ")}.`

function clamp(value: number | null, min: number, max: number, fallback: number): number {
  if (value === null || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

function toCombinations(raw: string[][] | null): Combination[] {
  return (raw ?? [])
    .map((labels) => labels.map((label) => label.trim()).filter(Boolean))
    .filter((labels) => labels.length > 0)
    .map((labels) => ({
      id: createId(),
      techniques: labels.map(
        (label): Technique => (presetIdForLabel(label) ? { id: createId(), label } : { id: createId(), label, custom: true }),
      ),
    }))
}

/** Converte a resposta do modelo em uma sessão válida do app (planejada, nada marcado como feito). */
export function toSession(generated: GeneratedSession, date: string): Session {
  const exercises: Exercise[] = generated.exercises.map((item) => {
    const base = {
      id: createId(),
      name: item.name.trim() || item.type,
      notes: item.notes?.trim() || undefined,
      done: false,
    }
    if (item.type === "burpees") {
      return { ...base, type: "burpees", sets: clamp(item.sets, 1, 20, 3), reps: clamp(item.reps, 1, 200, 10) }
    }
    const timed = {
      ...base,
      rounds: clamp(item.rounds, 1, 12, 3),
      durationMinutes: clamp(item.durationMinutes, 0.5, 30, 3),
      restSeconds: clamp(item.restSeconds, 0, 300, 60),
    }
    if (item.type === "sparring") {
      return { ...timed, type: "sparring", intensity: item.intensity ?? "light" }
    }
    if (item.type === "pad-work" || item.type === "clinch" || item.type === "heavy-bag") {
      return { ...timed, type: item.type, combinations: toCombinations(item.combinations) }
    }
    return { ...timed, type: item.type }
  })

  return {
    id: createId(),
    date,
    title: generated.title.trim() || "Treino gerado",
    kind: generated.kind,
    notes: generated.notes?.trim() || undefined,
    exercises,
  }
}
