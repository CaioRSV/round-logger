"use client"

import { Loader2, Sparkles, X } from "lucide-react"
import { useState } from "react"

import { parseSession } from "@/lib/sessions"
import type { Session } from "@/lib/types"

const ACCESS_CODE_KEY = "round-logger.ai-access-code.v1"

const examples = [
  "Muay Thai de 45 min para intermediário, foco em clinche e joelhadas",
  "Boxe para iniciante, 30 min, só sombra, saco e corda",
  "Treino forte de kickboxing de 1h com manoplas e sparring leve no final",
]

type AiSessionDialogProps = {
  date: string
  onClose: () => void
  onGenerated: (session: Session) => void
}

export function AiSessionDialog({ date, onClose, onGenerated }: AiSessionDialogProps) {
  const [prompt, setPrompt] = useState("")
  const [accessCode, setAccessCode] = useState(() => (typeof window === "undefined" ? "" : window.localStorage.getItem(ACCESS_CODE_KEY) ?? ""))
  const [needsCode, setNeedsCode] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  async function generate() {
    if (!prompt.trim() || loading) return
    setLoading(true)
    setError("")
    try {
      const response = await fetch("/api/generate-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, date, accessCode: accessCode || undefined }),
      })
      const data: unknown = await response.json().catch(() => null)
      const message = data && typeof data === "object" && "error" in data && typeof data.error === "string" ? data.error : ""
      if (response.status === 401) {
        setNeedsCode(true)
        setError(message || "Informe o código de acesso.")
        return
      }
      if (!response.ok) {
        setError(message || "Não foi possível gerar o treino.")
        return
      }
      const session = data && typeof data === "object" && "session" in data ? parseSession(data.session) : null
      if (!session) {
        setError("A resposta veio num formato inesperado. Tente de novo.")
        return
      }
      if (accessCode) window.localStorage.setItem(ACCESS_CODE_KEY, accessCode)
      onGenerated(session)
    } catch {
      setError("Sem conexão com o servidor. Tente de novo.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="modal-backdrop">
      <section className="modal create-modal" role="dialog" aria-modal="true" aria-labelledby="ai-title">
        <div className="modal-head">
          <div>
            <div className="section-kicker">GERAR COM IA</div>
            <h2 id="ai-title">Descreva o treino</h2>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="modal-fields">
          <label>
            O QUE VOCÊ QUER TREINAR?
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) generate()
              }}
              placeholder="Modalidade, tempo, nível, foco, equipamento disponível..."
              rows={4}
              maxLength={1000}
              autoFocus
              disabled={loading}
            />
          </label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", gridColumn: "1 / -1" }}>
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                className="cancel-btn"
                style={{ height: "auto", padding: "6px 10px", fontSize: "11px", textAlign: "left" }}
                onClick={() => setPrompt(example)}
                disabled={loading}
              >
                {example}
              </button>
            ))}
          </div>
          {needsCode && (
            <label>
              CÓDIGO DE ACESSO
              <input type="password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="Fornecido por quem hospeda o app" />
            </label>
          )}
        </div>
        <p className="confirm-copy" style={{ fontSize: "12px" }}>
          O treino gerado abre no editor para você revisar antes de salvar. Seu pedido é enviado ao serviço de IA (Anthropic).
        </p>
        {error && <p className="field-error">{error}</p>}
        <div className="modal-actions">
          <button className="cancel-btn" type="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="top-create" type="button" disabled={!prompt.trim() || loading} onClick={generate}>
            {loading ? <Loader2 size={15} className="ai-spin" /> : <Sparkles size={15} />} {loading ? "Gerando..." : "Gerar treino"}
          </button>
        </div>
      </section>
    </div>
  )
}
