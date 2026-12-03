"use client"

import { AlertCircle, Check, Copy, Download, FileUp, Sparkles, Upload, X } from "lucide-react"
import { useMemo, useRef, useState } from "react"

import { formatShortDate } from "@/lib/dates"
import { aiPromptText, downloadText, exportFileName, parseSessionsText, sessionsToFileText } from "@/lib/session-file"
import type { Session } from "@/lib/types"

type Tab = "import" | "export"

type ImportExportDialogProps = {
  sessions: Session[]
  /** Data usada quando o treino importado não traz uma data válida. */
  defaultDate: string
  today: string
  initialTab?: Tab
  onImport: (sessions: Session[]) => void
  onClose: () => void
}

export function ImportExportDialog({ sessions, defaultDate, today, initialTab = "import", onImport, onClose }: ImportExportDialogProps) {
  const [tab, setTab] = useState<Tab>(initialTab)
  const [text, setText] = useState("")
  const [fileName, setFileName] = useState<string | null>(null)
  const [copied, setCopied] = useState<"prompt" | "export" | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const parsed = useMemo(() => (text.trim() ? parseSessionsText(text, defaultDate) : null), [text, defaultDate])
  const sortedSessions = useMemo(() => [...sessions].sort((a, b) => b.date.localeCompare(a.date)), [sessions])

  async function copy(value: string, which: "prompt" | "export") {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(which)
      setTimeout(() => setCopied(null), 2200)
    } catch {
      setCopied(null)
    }
  }

  function readFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    setFileName(file.name)
    void file.text().then(setText)
  }

  function confirmImport() {
    if (!parsed || parsed.error || parsed.sessions.length === 0) return
    onImport(parsed.sessions)
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal create-modal io-modal" role="dialog" aria-modal="true" aria-labelledby="io-title">
        <div className="modal-head">
          <div>
            <div className="section-kicker">ARQUIVO DE TREINOS · .JSON / .TXT</div>
            <h2 id="io-title">Importar e exportar treinos</h2>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="filter-group io-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "import"} className={tab === "import" ? "chosen" : ""} onClick={() => setTab("import")}>
            <Upload size={13} /> Importar
          </button>
          <button type="button" role="tab" aria-selected={tab === "export"} className={tab === "export" ? "chosen" : ""} onClick={() => setTab("export")}>
            <Download size={13} /> Exportar
          </button>
        </div>

        {tab === "import" ? (
          <div className="io-body">
            <div className="io-card io-ai">
              <div>
                <b>
                  <Sparkles size={14} /> Gerar com uma IA (ChatGPT, Claude, Gemini…)
                </b>
                <span>
                  Copie o prompt, cole na IA e escreva o treino que você quer no final. Depois cole a resposta aqui embaixo.
                </span>
              </div>
              <button type="button" className="cancel-btn" onClick={() => void copy(aiPromptText(today), "prompt")}>
                {copied === "prompt" ? <Check size={14} /> : <Copy size={14} />} {copied === "prompt" ? "Copiado" : "Copiar prompt"}
              </button>
            </div>

            <div className="io-paste-head">
              <span>COLE O JSON OU ABRA UM ARQUIVO</span>
              <input ref={fileInputRef} type="file" accept=".json,.txt,application/json,text/plain" hidden onChange={readFile} />
              <button type="button" className="cancel-btn" onClick={() => fileInputRef.current?.click()}>
                <FileUp size={14} /> {fileName ? "Trocar arquivo" : "Abrir .json / .txt"}
              </button>
            </div>
            <textarea
              className="io-textarea"
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                setFileName(null)
              }}
              placeholder={'{ "sessions": [ { "title": "...", "exercises": [ ... ] } ] }'}
              rows={8}
              spellCheck={false}
              aria-label="Conteúdo do arquivo de treinos"
            />
            {fileName && <small className="io-file">Arquivo: {fileName}</small>}

            {parsed?.error && (
              <p className="io-message error">
                <AlertCircle size={14} /> {parsed.error}
              </p>
            )}
            {parsed && !parsed.error && (
              <div className="io-preview">
                <div className="io-preview-title">
                  {parsed.sessions.length} {parsed.sessions.length === 1 ? "TREINO ENCONTRADO" : "TREINOS ENCONTRADOS"} · ENTRAM COMO PLANEJADOS
                </div>
                {parsed.sessions.map((session) => (
                  <div key={session.id} className="io-preview-row">
                    <b>{session.title}</b>
                    <span>
                      {session.kind} · {formatShortDate(session.date)} · {session.exercises.length}{" "}
                      {session.exercises.length === 1 ? "exercício" : "exercícios"}
                    </span>
                  </div>
                ))}
                {parsed.warnings.length > 0 && (
                  <ul className="io-warnings">
                    {parsed.warnings.slice(0, 6).map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                    {parsed.warnings.length > 6 && <li>…e mais {parsed.warnings.length - 6} aviso(s).</li>}
                  </ul>
                )}
              </div>
            )}

            <div className="modal-actions">
              <button className="cancel-btn" type="button" onClick={onClose}>
                Cancelar
              </button>
              <button className="top-create" type="button" disabled={!parsed || Boolean(parsed.error)} onClick={confirmImport}>
                <Upload size={15} />
                {parsed && !parsed.error ? `Importar ${parsed.sessions.length} ${parsed.sessions.length === 1 ? "treino" : "treinos"}` : "Importar"}
              </button>
            </div>
          </div>
        ) : (
          <div className="io-body">
            <p className="io-help">
              Exporta seus treinos num arquivo .json legível: dá para guardar, mandar para alguém, ou entregar para uma IA ajustar e
              importar de volta. Para exportar um treino só, use <b>Compartilhar</b> no próprio treino. Para backup completo (perfil e
              tipos de exercício), use <b>Backup &amp; Cache</b>.
            </p>
            {sortedSessions.length === 0 ? (
              <p className="io-message">Nenhum treino para exportar ainda.</p>
            ) : (
              <div className="io-card">
                <div>
                  <b>
                    <Download size={14} /> Todos os treinos
                  </b>
                  <span>
                    {sortedSessions.length} {sortedSessions.length === 1 ? "treino" : "treinos"}, de {formatShortDate(sortedSessions[sortedSessions.length - 1].date)} a{" "}
                    {formatShortDate(sortedSessions[0].date)}.
                  </span>
                </div>
                <div className="io-card-actions">
                  <button type="button" className="cancel-btn" onClick={() => void copy(sessionsToFileText(sortedSessions), "export")}>
                    {copied === "export" ? <Check size={14} /> : <Copy size={14} />} {copied === "export" ? "Copiado" : "Copiar"}
                  </button>
                  <button type="button" className="top-create" onClick={() => downloadText(sessionsToFileText(sortedSessions), exportFileName(sortedSessions))}>
                    <Download size={14} /> Baixar .json
                  </button>
                </div>
              </div>
            )}
            <div className="modal-actions">
              <button className="cancel-btn" type="button" onClick={onClose}>
                Fechar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
