"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  FileJson,
  Dumbbell,
  Flame,
  FolderOpen,
  HardDrive,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Swords,
  Upload,
  X,
} from "lucide-react"

import { BackupModal } from "@/components/backup-modal"
import { ImportExportDialog } from "@/components/import-export-dialog"
import { ExerciseTypesView } from "@/components/exercise-types-view"
import { ProfileModal } from "@/components/profile-modal"
import { RankDebugSelect, previewWorkouts } from "@/components/rank-debug"
import { RankQuest } from "@/components/rank-quest"
import { SessionCard } from "@/components/session-card"
import { SessionEditor } from "@/components/session-editor"
import { TimerPlayer } from "@/components/timer-player"
import { ShareDialog } from "@/components/share-dialog"
import {
  dateKey,
  formatChipDate,
  formatMonth,
  formatMonthName,
  formatNextDate,
  formatSelectedLabel,
  formatWeekday,
  formatWelcomeDate,
  isSameMonth,
  monthGrid,
  parseDateKey,
} from "@/lib/dates"
import { defaultProfile, loadProfile, loadSessions, saveProfile, saveSessions } from "@/lib/storage"
import {
  activityOn,
  getStatus,
  nextPlannedSession,
  sessionsThisWeek,
  trainingDaysInMonth,
  trainingStreak,
} from "@/lib/sessions"
import { getRankProgress, type RankDefinition } from "@/lib/ranks"
import type { Exercise, Session, SessionStatus, UserProfile } from "@/lib/types"
import { hasCombinations, isTimedExercise } from "@/lib/types"

const navItems = [
  { label: "Visão geral", icon: Activity },
  { label: "Treinos", icon: FolderOpen },
] as const

type ViewMode = "Visão geral" | "Treinos" | "Exercícios"

const weekDays = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"]

const filters: { id: "all" | SessionStatus; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "complete", label: "Concluídos" },
  { id: "partial", label: "Parciais" },
  { id: "planned", label: "Planejados" },
]

type Dialog =
  | { type: "create"; date: string }
  | { type: "edit"; session: Session }
  | { type: "share"; session: Session }
  | { type: "delete"; session: Session }
  | { type: "backup" }
  | { type: "io"; tab: "import" | "export" }
  | { type: "profile" }
  | null

function matchesQuery(session: Session, query: string): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  const techLabels = session.exercises.flatMap((exercise) => {
    if (hasCombinations(exercise)) {
      return exercise.combinations.flatMap((c) => c.techniques.map((t) => t.label))
    }
    return []
  })
  const haystack = [
    session.title,
    session.kind,
    session.notes ?? "",
    ...session.exercises.flatMap((exercise) => [exercise.name, exercise.notes ?? ""]),
    ...techLabels,
  ]
    .join(" ")
    .toLowerCase()
  return haystack.includes(needle)
}

export function RoundLogger() {
  const today = useMemo(() => new Date(), [])
  const todayKey = dateKey(today)
  const [sessions, setSessions] = useState<Session[]>([])
  const [profile, setProfile] = useState<UserProfile>(defaultProfile)
  const [questCollapsed, setQuestCollapsed] = useState(false)
  const [debugRank, setDebugRank] = useState<RankDefinition | null>(null)
  const [playing, setPlaying] = useState<{ sessionId: string; exerciseId: string } | null>(null)
  const playingSession = playing ? sessions.find((session) => session.id === playing.sessionId) : undefined
  const playingExercise = playingSession?.exercises.find((exercise) => exercise.id === playing?.exerciseId)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [hydrated, setHydrated] = useState(false)
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1))
  const [selected, setSelected] = useState(todayKey)
  const [view, setView] = useState<ViewMode>("Visão geral")
  const [dialog, setDialog] = useState<Dialog>(null)
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<(typeof filters)[number]["id"]>("all")

  useEffect(() => {
    setSessions(loadSessions())
    setProfile(loadProfile())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (hydrated) saveSessions(sessions)
  }, [hydrated, sessions])

  useEffect(() => {
    if (!dialog) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDialog(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dialog])

  const days = useMemo(() => monthGrid(month), [month])
  const selectedSessions = sessions.filter((session) => session.date === selected)
  const visibleSessions = [...sessions]
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title))
    .filter((session) => (filter === "all" || getStatus(session) === filter) && matchesQuery(session, search))
  const completed = sessions.filter((session) => getStatus(session) !== "planned").length
  const rankProgress = debugRank ? getRankProgress(previewWorkouts(debugRank), debugRank) : getRankProgress(completed)
  const weekSessions = sessionsThisWeek(sessions, today)
  const streak = trainingStreak(sessions, today)
  const monthDays = trainingDaysInMonth(sessions, month)
  const upcoming = nextPlannedSession(sessions, todayKey)

  function selectDay(date: Date) {
    setSelected(dateKey(date))
    if (!isSameMonth(date, month)) setMonth(new Date(date.getFullYear(), date.getMonth(), 1))
  }

  function goToToday() {
    setSelected(todayKey)
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1))
  }

  function openCreate(date = selected) {
    setSelected(date)
    setDialog({ type: "create", date })
  }

  function saveSession(session: Session) {
    setSessions((current) => {
      const exists = current.some((item) => item.id === session.id)
      return exists ? current.map((item) => (item.id === session.id ? session : item)) : [session, ...current]
    })
    setSelected(session.date)
    const nextMonth = new Date(`${session.date}T12:00:00`)
    setMonth(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), 1))
    setView("Visão geral")
    setDialog(null)
  }

  function toggleExercise(sessionId: string, exerciseId: string) {
    setSessions((current) =>
      current.map((session) => {
        if (session.id !== sessionId) return session
        return {
          ...session,
          exercises: session.exercises.map((exercise) => (exercise.id === exerciseId ? { ...exercise, done: !exercise.done } : exercise)),
        }
      }),
    )
  }

  function patchExercise(sessionId: string, exerciseId: string, patch: Partial<Pick<Exercise, "done" | "restSeconds" | "repeat">>) {
    setSessions((current) =>
      current.map((session) =>
        session.id !== sessionId
          ? session
          : {
              ...session,
              exercises: session.exercises.map((exercise) => (exercise.id === exerciseId ? { ...exercise, ...patch } : exercise)),
            },
      ),
    )
  }

  function importSessions(imported: Session[]) {
    if (imported.length === 0) return
    setSessions((current) => [...imported, ...current])
    const first = [...imported].sort((a, b) => a.date.localeCompare(b.date))[0]
    setSelected(first.date)
    const d = parseDateKey(first.date)
    setMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    setView("Visão geral")
    setDialog(null)
  }

  function deleteSession(id: string) {
    setSessions((current) => current.filter((session) => session.id !== id))
    setDialog(null)
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Swords size={19} />
          </div>
          <span>
            round<span className="brand-light">logger</span>
          </span>
        </div>
        <div className="side-label">TREINO</div>
        <nav className="side-nav">
          {navItems.map((item) => (
            <button key={item.label} type="button" onClick={() => setView(item.label)} className={`nav-item ${view === item.label ? "active" : ""}`}>
              <item.icon size={17} />
              {item.label}
              {item.label === "Treinos" && <span className="nav-count">{sessions.length}</span>}
            </button>
          ))}
        </nav>
        <div className="side-label workspace-label">BIBLIOTECA</div>
        <button
          className={`nav-item ${view === "Exercícios" ? "active" : ""}`}
          type="button"
          onClick={() => setView("Exercícios")}
        >
          <Dumbbell size={17} />
          Exercícios
        </button>
        <div className="side-label workspace-label" style={{ marginTop: "18px" }}>DADOS</div>
        <button
          className="nav-item"
          type="button"
          onClick={() => setDialog({ type: "backup" })}
        >
          <HardDrive size={17} />
          Backup & Cache
        </button>
        <button className="nav-item" type="button" onClick={() => setDialog({ type: "io", tab: "import" })}>
          <FileJson size={17} />
          Importar / Exportar
        </button>
        <div className="sidebar-bottom">
          <div className="weekly-card">
            <div className="weekly-top">
              <span>ESTA SEMANA</span>
              <ArrowUpRight size={14} />
            </div>
            <div className="weekly-number">
              {weekSessions}
              <span> / 5 treinos</span>
            </div>
            <div className="week-bars">
              {weekDays.map((day, index) => (
                <i key={day} className={index < Math.min(weekSessions, 7) ? "filled" : ""} />
              ))}
            </div>
            <div className="week-days">
              {weekDays.map((day) => (
                <span key={day}>{day}</span>
              ))}
            </div>
          </div>
          <button
            className="profile"
            type="button"
            onClick={() => setDialog({ type: "profile" })}
            title="Personalizar Meu Espaço"
          >
            <div className="avatar" style={{ overflow: "hidden" }}>
              {profile.avatarUrl ? (
                <img src={profile.avatarUrl} alt={profile.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                profile.name.trim().charAt(0).toUpperCase() || "C"
              )}
            </div>
            <div>
              <b>{profile.name}</b>
              <small>{profile.subtitle || "Log pessoal"}</small>
            </div>
            <MoreHorizontal size={18} />
          </button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Round Logger</span>
            <ChevronRight size={14} />
            <b>{view}</b>
          </div>
          <div className="top-actions">
            <span className="today-chip" suppressHydrationWarning>
              <span className="live-dot" /> {formatChipDate(today)}
            </span>
            <button
              className="icon-btn"
              type="button"
              aria-label="Pesquisar"
              onClick={() => {
                setView("Treinos")
                setTimeout(() => {
                  searchInputRef.current?.focus()
                  searchInputRef.current?.select()
                }, 40)
              }}
            >
              <Search size={17} />
            </button>
            <button className="top-create" type="button" onClick={() => openCreate()}>
              <Plus size={16} /> Novo treino
            </button>
          </div>
        </header>
        {view === "Visão geral" ? (
          <section className="content">
            <div className="welcome-row">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow-line" /> SEU CAMINHO, SEU RITMO
                </div>
                <h1>Treine com intenção.</h1>
                <p className="welcome-sub">Consistência se constrói round a round.</p>
              </div>
              <button className="date-picker" type="button" onClick={goToToday} suppressHydrationWarning>
                <CalendarDays size={16} />
                {formatWelcomeDate(today)}
                <ChevronDown size={14} />
              </button>
            </div>
            <div className="stats-grid">
              <Stat icon={Swords} label="TREINOS REGISTRADOS" value={String(completed).padStart(2, "0")} foot="no seu histórico" />
              <Stat icon={Activity} label="ESTA SEMANA" value={String(weekSessions).padStart(2, "0")} foot="sessões concluídas" />
              <Stat icon={Flame} label="SEQUÊNCIA ATUAL" value={String(streak).padStart(2, "0")} foot="dias treinando" accent />
              <Stat icon={CalendarDays} label="DIAS DE TREINO" value={String(monthDays).padStart(2, "0")} foot={`em ${formatMonthName(month)}`} />
            </div>
            <div className="dashboard-grid">
              <section className="panel calendar-panel">
                <div className="panel-heading">
                  <div>
                    <div className="section-kicker">ATIVIDADE</div>
                    <h2>Seu calendário</h2>
                  </div>
                  <div className="calendar-nav">
                    <button type="button" aria-label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
                      <ChevronLeft size={16} />
                    </button>
                    <span>{formatMonth(month)}</span>
                    <button type="button" aria-label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
                <div className="calendar">
                  <div className="calendar-weekdays">
                    {weekDays.map((day) => (
                      <span key={day}>{day}</span>
                    ))}
                  </div>
                  <div className="calendar-days">
                    {days.map((day) => {
                      const key = dateKey(day)
                      const count = activityOn(sessions, key)
                      const hasPlanned = sessions.some((s) => s.date === key && getStatus(s) === "planned")
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-label={`${day.toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}${count ? `, ${count} treino(s) feito(s)` : hasPlanned ? ", treino planejado" : ", sem treino"}`}
                          aria-pressed={selected === key}
                          onClick={() => selectDay(day)}
                          className={`day-cell ${isSameMonth(day, month) ? "" : "outside"} ${selected === key ? "selected" : ""} ${key === todayKey ? "is-today" : ""}`}
                        >
                          <span>{day.getDate()}</span>
                          {count > 0 ? (
                            <i className={`activity-dot intensity-${Math.min(count, 3)}`} />
                          ) : hasPlanned ? (
                            <i className="activity-dot planned-dot" title="Treino planejado" />
                          ) : null}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <div className="calendar-legend">
                  <span>MENOS</span>
                  {[0, 1, 2, 3].map((level) => (
                    <i key={level} className={level ? `intensity-${level}` : "empty"} />
                  ))}
                  <span>MAIS</span>
                  <span className="legend-note">Só o que foi feito entra na marca</span>
                </div>
              </section>
              <section className="panel day-panel">
                <div className="day-heading">
                  <div>
                    <div className="section-kicker">DIA SELECIONADO</div>
                    <h2>{selected === todayKey ? "Hoje" : formatWeekday(selected)}</h2>
                    <p>{formatSelectedLabel(selected)}</p>
                  </div>
                  <button className="add-square" type="button" aria-label="Adicionar treino" onClick={() => openCreate(selected)}>
                    <Plus size={17} />
                  </button>
                </div>
                <div className="day-divider" />
                <div className="session-list">
                  {selectedSessions.length ? (
                    selectedSessions.map((session) => (
                      <SessionCard
                        key={session.id}
                        session={session}
                        onToggle={toggleExercise}
                        onShare={(item) => setDialog({ type: "share", session: item })}
                        onEdit={(item) => setDialog({ type: "edit", session: item })}
                        onDelete={(item) => setDialog({ type: "delete", session: item })}
                        onPlay={(item, exercise) => setPlaying({ sessionId: item.id, exerciseId: exercise.id })}
                      />
                    ))
                  ) : (
                    <div className="empty-day">
                      <div className="empty-icon">
                        <CalendarDays size={19} />
                      </div>
                      <b>{sessions.length === 0 ? "Nenhum treino no calendário" : "Nenhum treino neste dia"}</b>
                      <span>
                        {sessions.length === 0
                          ? "Inicie seu log pessoal registrando seu primeiro treino."
                          : "Um round de cada vez. Comece quando quiser."}
                      </span>
                      <button type="button" onClick={() => openCreate(selected)}>
                        <Plus size={15} /> Adicionar treino
                      </button>
                    </div>
                  )}
                </div>
                <div className="day-footer">
                  <span>
                    {selectedSessions.length} {selectedSessions.length === 1 ? "SESSÃO" : "SESSÕES"}
                  </span>
                  <button type="button" onClick={() => setView("Treinos")}>
                    Ver histórico <ArrowRight size={14} />
                  </button>
                </div>
              </section>
            </div>
            <div className="bottom-row">
              <div className="training-note">
                <div className="note-icon">
                  <Sparkles size={17} />
                </div>
                <div>
                  <b>O progresso mora na repetição.</b>
                  <span>Registre cada sessão. Seu futuro eu vai agradecer.</span>
                </div>
                <span className="note-tag">ROUND 01</span>
              </div>
              <button
                type="button"
                className="bottom-date clickable"
                onClick={() => {
                  if (upcoming) {
                    setSelected(upcoming.date)
                    const d = parseDateKey(upcoming.date)
                    setMonth(new Date(d.getFullYear(), d.getMonth(), 1))
                  } else {
                    openCreate(todayKey)
                  }
                }}
              >
                <Clock3 size={14} />
                <span>PRÓXIMO TREINO</span>
                <b>{upcoming ? formatNextDate(upcoming.date) : "Planeje seu próximo round"}</b>
                <ArrowRight size={15} />
              </button>
            </div>
            {/* Rank - at the end of the page and collapsible */}
            <RankQuest
              progress={rankProgress}
              collapsed={questCollapsed}
              onToggle={() => setQuestCollapsed((current) => !current)}
            />
            {/* DEBUG: comente a linha abaixo para esconder o seletor de rank */}
            {/* <RankDebugSelect value={debugRank} onChange={setDebugRank} /> */}
          </section>
        ) : view === "Treinos" ? (
          <section className="content sessions-content">
            <div className="welcome-row">
              <div>
                <div className="eyebrow">
                  <span className="eyebrow-line" /> SEU HISTÓRICO
                </div>
                <h1>Treinos</h1>
                <p className="welcome-sub">Cada sessão conta. Acompanhe sua jornada.</p>
              </div>
              <button className="top-create" type="button" onClick={() => openCreate()}>
                <Plus size={16} /> Novo treino
              </button>
            </div>
            <div className="list-toolbar">
              <div className="search-box">
                <Search size={16} />
                <input ref={searchInputRef} placeholder="Buscar sessões..." value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                <div className="filter-group">
                  {filters.map((item) => (
                    <button key={item.id} type="button" onClick={() => setFilter(item.id)} className={filter === item.id ? "chosen" : ""}>
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="cancel-btn"
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", height: "32px", padding: "0 10px", fontSize: "10px" }}
                  onClick={() => setDialog({ type: "backup" })}
                >
                  <HardDrive size={13} /> Backup
                </button>
                <button
                  type="button"
                  className="cancel-btn"
                  style={{ display: "inline-flex", alignItems: "center", gap: "6px", height: "32px", padding: "0 10px", fontSize: "10px" }}
                  onClick={() => setDialog({ type: "io", tab: "import" })}
                >
                  <FileJson size={13} /> Importar / Exportar
                </button>
              </div>
            </div>
            <div className="history-list">
              {visibleSessions.length ? (
                visibleSessions.map((session) => (
                  <SessionCard
                    key={session.id}
                    session={session}
                    onToggle={toggleExercise}
                    onShare={(item) => setDialog({ type: "share", session: item })}
                    onEdit={(item) => setDialog({ type: "edit", session: item })}
                    onDelete={(item) => setDialog({ type: "delete", session: item })}
                    onPlay={(item, exercise) => setPlaying({ sessionId: item.id, exerciseId: exercise.id })}
                  />
                ))
              ) : (
                <div className="empty-day history-empty">
                  <div className="empty-icon">
                    <FolderOpen size={19} />
                  </div>
                  <b>{sessions.length === 0 ? "Seu histórico está vazio" : "Nenhuma sessão encontrada"}</b>
                  <span>
                    {sessions.length === 0
                      ? "Os treinos ficam salvos no cache deste navegador (localStorage)."
                      : "Ajuste a busca ou registre um treino novo."}
                  </span>
                  {search || filter !== "all" ? (
                    <button type="button" onClick={() => { setSearch(""); setFilter("all"); }}>
                      Limpar busca e filtros
                    </button>
                  ) : sessions.length === 0 ? (
                    <div style={{ display: "flex", gap: "10px", marginTop: "12px", flexWrap: "wrap", justifyContent: "center" }}>
                      <button type="button" onClick={() => openCreate()}>
                        <Plus size={15} /> Adicionar treino
                      </button>
                      <button
                        type="button"
                        style={{ color: "#a5a99f" }}
                        onClick={() => setDialog({ type: "backup" })}
                      >
                        <Upload size={14} /> Importar backup
                      </button>
                      <button
                        type="button"
                        style={{ color: "#a5a99f" }}
                        onClick={() => setDialog({ type: "io", tab: "import" })}
                      >
                        <FileJson size={14} /> Importar treino (.json)
                      </button>
                    </div>
                  ) : (
                    <button type="button" onClick={() => openCreate()}>
                      <Plus size={15} /> Adicionar treino
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        ) : (
          <ExerciseTypesView />
        )}
      </main>
      {playingSession && playingExercise && isTimedExercise(playingExercise) && (
        <TimerPlayer
          key={playingExercise.id}
          exercise={playingExercise}
          sessionTitle={playingSession.title}
          onClose={() => setPlaying(null)}
          onUpdate={(patch) => patchExercise(playingSession.id, playingExercise.id, patch)}
          onMarkDone={() => patchExercise(playingSession.id, playingExercise.id, { done: true })}
        />
      )}
      {dialog?.type === "create" && <SessionEditor date={dialog.date} onClose={() => setDialog(null)} onSave={saveSession} />}
      {dialog?.type === "edit" && <SessionEditor key={dialog.session.id} session={dialog.session} date={dialog.session.date} onClose={() => setDialog(null)} onSave={saveSession} />}
      {dialog?.type === "share" && <ShareDialog session={dialog.session} onClose={() => setDialog(null)} />}
      {dialog?.type === "profile" && (
        <ProfileModal
          profile={profile}
          onClose={() => setDialog(null)}
          onSave={(updated) => {
            setProfile(updated)
            saveProfile(updated)
          }}
        />
      )}
      {dialog?.type === "io" && (
        <ImportExportDialog
          sessions={sessions}
          defaultDate={selected}
          today={todayKey}
          initialTab={dialog.tab}
          onImport={importSessions}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === "backup" && (
        <BackupModal
          sessionsCount={sessions.length}
          onClose={() => setDialog(null)}
          onImportSuccess={(updated, profileUpdated) => {
            setSessions(updated)
            if (profileUpdated) setProfile(loadProfile())
          }}
        />
      )}
      {dialog?.type === "delete" && (
        <div className="modal-backdrop">
          <section className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby="delete-title">
            <div className="modal-head">
              <div>
                <div className="section-kicker">EXCLUIR SESSÃO</div>
                <h2 id="delete-title">Apagar este treino?</h2>
              </div>
              <button className="icon-btn" type="button" onClick={() => setDialog(null)} aria-label="Fechar">
                <X size={18} />
              </button>
            </div>
            <p className="confirm-copy">
              <b>{dialog.session.title}</b> sai do calendário e do histórico neste navegador. Essa ação não pode ser desfeita.
            </p>
            <div className="modal-actions">
              <button className="cancel-btn" type="button" onClick={() => setDialog(null)}>
                Cancelar
              </button>
              <button className="top-create" type="button" onClick={() => deleteSession(dialog.session.id)}>
                Excluir treino
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  )
}

function Stat({
  icon: Icon,
  label,
  value,
  foot,
  accent = false,
}: {
  icon: typeof Swords
  label: string
  value: string
  foot: string
  accent?: boolean
}) {
  return (
    <div className="stat-card">
      <div className="stat-top">
        <span>{label}</span>
        <Icon size={16} className={accent ? "stat-accent" : ""} />
      </div>
      <div className={`stat-value ${accent ? "accent-value" : ""}`}>
        {value}
        <span className="stat-foot">{foot}</span>
      </div>
      <div className="stat-bottom">
        <span className={accent ? "stat-dot" : ""} />
        <span>{accent ? "Ritmo constante" : "Atualizado agora"}</span>
      </div>
    </div>
  )
}
