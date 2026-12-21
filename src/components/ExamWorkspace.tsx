import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  CornerDownLeft,
  FileText,
  Flag,
  Info,
  NotebookPen,
  Pause,
  Play,
  SkipForward,
  Timer,
  X,
} from 'lucide-react'
import { kindNames, twoDigits, writeLocal, type ExamItem, type ExamKind, type Result } from '../data'
import {
  gradeTyped,
  groupStations,
  loadLearning,
  makeResult,
  rememberResult,
  rememberShown,
  restoreExam,
  sessionKey,
  stationSeconds,
  type ExamPlan,
  type ExamSession,
} from '../examEngine'
import ExamSetup, { plural } from './ExamSetup'
import ExamPhoto from './ExamPhoto'
import PaperMarking from './PaperMarking'
import { ResultReview } from './Results'
import Modal from './Modal'

interface Props {
  kind: ExamKind
  items: ExamItem[]
  history: Result[]
  obscured: boolean
  onKindChange: (kind: 'judgement' | 'names') => void
  onMaterials: () => void
  onFinish: (r: Result) => void
  onResultChange: (r: Result) => void | Promise<void>
  notify: (s: string) => void
}

export default function ExamWorkspace({
  kind,
  items,
  history,
  obscured,
  onKindChange,
  onMaterials,
  onFinish,
  onResultChange,
  notify,
}: Props) {
  const paper = kind === 'questions',
    cells = kind === 'cells',
    oral = !paper && !cells
  const signature = items.map((i) => `${i.id}:${i.revised || ''}`).join('/')
  const bank = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const allStations = useMemo(() => groupStations(items, kind), [items, kind])
  const [session, setSession] = useState<ExamSession | null>(() => restoreExam(kind, signature, items))
  const sessionRef = useRef(session)
  const [memory, setMemory] = useState(() => loadLearning(kind, items, history))
  const memoryRef = useRef(memory)
  const [error, setError] = useState(''),
    [expanded, setExpanded] = useState(false),
    [ending, setEnding] = useState(false)
  const [readyImage, setReadyImage] = useState(''),
    [visible, setVisible] = useState(!document.hidden)
  const input = useRef<HTMLInputElement>(null),
    exposure = useRef('')
  const stations = useMemo(
    () => session?.stations.map((ids) => ids.map((id) => bank.get(id)!)) || [],
    [session?.stations, bank],
  )
  const position = session?.cursor || 0,
    group = stations[position] || [],
    first = group[0]
  const token = `${session?.id}:${position}`,
    ready = oral || readyImage === token
  const active =
    session?.phase === 'running' &&
    !session.paused &&
    !obscured &&
    !ending &&
    !expanded &&
    visible &&
    ready
  const total = stations.reduce((n, s) => n + s.length, 0)

  function persist(next: ExamSession | null) {
    sessionRef.current = next
    setSession(next)
    writeLocal(sessionKey(kind), next)
  }
  function changeMemory(next: typeof memory) {
    memoryRef.current = next
    setMemory(next)
  }
  useEffect(() => {
    const handle = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', handle)
    return () => document.removeEventListener('visibilitychange', handle)
  }, [])
  useEffect(() => {
    if (!active || exposure.current === token || !group.length) return
    exposure.current = token
    const next = rememberShown(kind, group, memoryRef.current)
    memoryRef.current = next
    setMemory(next)
  }, [active, token, kind, group])
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [session?.id, session?.phase, position, session?.markingCursor])

  function start(plan: ExamPlan) {
    if (!plan.stations.length) return
    const groups = plan.stations.map((s) => s.items.map((i) => i.id))
    setReadyImage('')
    setError('')
    setExpanded(false)
    setEnding(false)
    persist({
      id: crypto.randomUUID(),
      signature,
      phase: 'running',
      stations: groups,
      cursor: 0,
      markingCursor: 0,
      remaining: stationSeconds(kind),
      paused: false,
      draft: '',
      responses: {},
      marks: {},
      startedAt: new Date().toISOString(),
    })
  }
  function complete(s: ExamSession) {
    if (s.phase === 'complete') return
    if (paper && s.stations.flat().some((id) => !bank.get(id)?.ungraded && !s.marks[id])) return
    const result = makeResult(kind, s, bank)
    changeMemory(rememberResult(kind, result, memoryRef.current))
    persist({ ...s, phase: 'complete', paused: false, result })
    onFinish(result)
  }
  async function correctResult(result: Result) {
    const current = sessionRef.current
    if (current?.result?.id === result.id) persist({ ...current, result })
    await onResultChange(result)
    changeMemory(
      loadLearning(
        kind,
        items,
        [...history.filter((saved) => saved.id !== result.id), result],
      ),
    )
  }
  function advance({
    expired = false,
    skip = false,
    early = false,
  }: { expired?: boolean; skip?: boolean; early?: boolean } = {}) {
    const s = sessionRef.current
    if (!s || s.phase !== 'running' || (!early && s.paused)) return
    const ids = s.stations[s.cursor]
    if (!paper && !expired && !skip && !early && !s.draft.trim()) {
      setError(
        kind === 'judgement'
          ? 'Choose Right or Wrong, or leave this question blank.'
          : 'Enter an answer, or choose Leave blank.',
      )
      input.current?.focus()
      return
    }
    const responses = { ...s.responses }
    for (const id of ids)
      responses[id] = paper
        ? { given: '', correct: false, timedOut: expired, ungraded: !!bank.get(id)!.ungraded }
        : gradeTyped(bank.get(id)!, skip ? '' : s.draft, expired)
    setError('')
    setEnding(false)
    setExpanded(false)
    if (early || s.cursor === s.stations.length - 1) {
      // An early finish does not score unseen stations or remove them from the fresh pool.
      const ended = {
        ...s,
        stations: s.stations.slice(0, s.cursor + 1),
        responses,
        remaining: 0,
        paused: false,
        endedAt: new Date().toISOString(),
      }
      if (paper) persist({ ...ended, phase: 'marking', markingCursor: 0 })
      else complete(ended)
    } else {
      const cursor = s.cursor + 1
      persist({
        ...s,
        cursor,
        responses,
        draft: '',
        paused: false,
        remaining: stationSeconds(kind),
      })
    }
    if (expired)
      notify(
        paper
          ? 'Photo time ended. Your written answers will be marked after the exam.'
          : 'Time ended. Your current answer has been saved.',
      )
  }
  const expire = useRef(advance)
  expire.current = advance
  useEffect(() => {
    if (!active || oral) return
    const s = sessionRef.current!
    const deadline = Date.now() + s.remaining * 1000
    const interval = window.setInterval(() => {
      const current = sessionRef.current
      if (!current || `${current.id}:${current.cursor}` !== token || current.phase !== 'running') return
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      if (!left) {
        window.clearInterval(interval)
        expire.current({ expired: true })
        return
      }
      if (left !== current.remaining) persist({ ...current, remaining: left })
    }, 150)
    return () => window.clearInterval(interval)
  }, [active, oral, token])

  function draft(value: string) {
    const s = sessionRef.current
    if (s && s.phase === 'running' && !s.paused) {
      setError('')
      persist({ ...s, draft: value })
    }
  }
  function pause() {
    const s = sessionRef.current
    if (s && s.phase === 'running') persist({ ...s, paused: !s.paused })
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (ready) advance()
  }
  const stage = session?.phase || 'setup'
  const heading =
    stage === 'marking'
      ? 'Mark your paper'
      : stage === 'complete'
        ? 'Exam results'
        : oral
          ? 'Oral sheet'
          : kindNames[kind]
  const desc =
    stage === 'marking'
      ? 'Use the printed answer key to check the work on your separate sheet.'
      : stage === 'complete'
        ? `Your ${kindNames[kind].toLowerCase()} exam, reviewed question by question.`
        : stage === 'setup'
          ? cells
            ? 'Practice cell identification with the original micrographs from your course.'
            : paper
              ? 'Study a photo, read every associated question, and write your answers on paper.'
              : 'Test your knowledge with right-or-wrong statements and scientific names.'
          : paper
            ? 'Write your answers on your sheet. Use the photo number and question numbers shown.'
            : cells
              ? 'Identify the specimen and type its exact course label.'
              : 'Answer each question. Your score and corrections appear at the end.'
  const unit = paper ? 'Photo' : cells ? 'Slide' : 'Question'
  const last = !!session && position === stations.length - 1
  const timer =
    session && !oral ? (
      <div className={`timer-strip ${session.remaining <= 10 ? 'time-short' : ''}`}>
        <span className="timer-icon">
          <Timer size={22} />
        </span>
        <div className="timer-copy">
          <span className="tiny-label">{paper ? 'PHOTO TIMER' : 'SLIDE TIMER'}</span>
          <span className="time-value" role="timer" aria-live="off">
            {twoDigits(Math.floor(session.remaining / 60))}:{twoDigits(session.remaining % 60)}
          </span>
        </div>
        <button
          className="pause-button"
          aria-label={session.paused ? 'Resume timer' : 'Pause timer'}
          onClick={pause}
        >
          {session.paused ? (
            <Play size={13} fill="currentColor" />
          ) : (
            <Pause size={13} fill="currentColor" />
          )}
        </button>
        <div
          className="timer-progress"
          style={{
            width: `${(session.remaining / stationSeconds(kind)) * 100}%`,
          }}
        />
      </div>
    ) : null

  return (
    <div className="page-enter">
      <div className="page-heading exam-heading">
        <div className="heading-main">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            {stage === 'complete'
              ? 'SESSION REVIEW'
              : stage === 'marking'
                ? 'PAPER ANSWER REVIEW'
                : oral
                  ? 'ORAL EXAMINATION'
                  : 'PRACTICAL EXAMINATION'}
          </div>
          <h1>{heading}</h1>
          <p>{desc}</p>
        </div>
        {stage === 'running' && (
          <button className="btn btn-outline end-exam" onClick={() => setEnding(true)}>
            <Flag size={14} />
            End exam
          </button>
        )}
      </div>
      {oral && stage === 'setup' && (
        <div className="mode-tabs" role="group" aria-label="Oral question type">
          <button
            className={kind === 'judgement' ? 'selected' : ''}
            aria-pressed={kind === 'judgement'}
            onClick={() => onKindChange('judgement')}
          >
            <CheckCheck size={16} />
            Right or wrong
          </button>
          <button
            className={kind === 'names' ? 'selected' : ''}
            aria-pressed={kind === 'names'}
            onClick={() => onKindChange('names')}
          >
            <BookOpen size={16} />
            Scientific names
          </button>
        </div>
      )}
      {!items.length ? (
        <div className="empty-state">
          <FileText size={28} />
          <h2>No course questions yet.</h2>
          <p>Add a PDF-backed item to this section before starting an exam.</p>
          <button className="btn btn-primary" onClick={onMaterials}>
            Course materials
            <ArrowRight size={15} />
          </button>
        </div>
      ) : !session ? (
        <ExamSetup
          kind={kind}
          stations={allStations}
          memory={memory}
          onStart={start}
          onMaterials={onMaterials}
        />
      ) : session.phase === 'complete' && session.result ? (
        <ResultReview
          result={session.result}
          onCorrectChange={correctResult}
          onAgain={() => {
            persist(null)
            setError('')
          }}
        />
      ) : session.phase === 'marking' ? (
        <PaperMarking
          stations={stations}
          cursor={session.markingCursor}
          marks={session.marks}
          onMark={(id, outcome) => {
            const s = sessionRef.current!
            if (!bank.get(id)?.ungraded) persist({ ...s, marks: { ...s.marks, [id]: outcome } })
          }}
          onPage={(markingCursor) => {
            if (markingCursor >= 0 && markingCursor < stations.length)
              persist({ ...session, markingCursor })
          }}
          onFinish={() => complete(session)}
        />
      ) : (
        <>
          <div className="exam-run-header">
            <span>
              <i />
              {session.paused ? 'EXAM PAUSED' : 'EXAM IN PROGRESS'}
            </span>
            <span>
              {paper
                ? `${plural(stations.length, 'photo')} · ${plural(total, 'question')}`
                : `${kindNames[kind]} · ${plural(total, 'question')}`}
            </span>
          </div>
          {session.paused ? (
            <section className="paused-exam">
              <div className="paused-symbol">
                <Pause size={26} />
              </div>
              <div className="eyebrow">
                {unit.toUpperCase()} {twoDigits(position + 1)} OF {twoDigits(stations.length)}
              </div>
              <h2>Your exam is paused.</h2>
              <p>Your answers and remaining time are saved on this device.</p>
              <button className="btn btn-primary" onClick={pause}>
                <Play size={14} fill="currentColor" />
                Resume exam
              </button>
            </section>
          ) : (
            <div className={`exam-grid ${paper ? 'paper-exam-grid' : ''} ${oral ? 'oral-grid' : ''}`}>
              {oral ? (
                <section className="oral-paper">
                  <div className="viewer-heading">
                    <span>
                      <BookOpen size={17} />
                      Question sheet
                    </span>
                    <span className="viewer-index">
                      {twoDigits(position + 1)} / {twoDigits(stations.length)}
                    </span>
                  </div>
                  <div className="paper-content" key={first.id}>
                    <div className="paper-mark">Q.</div>
                    <div className="eyebrow">
                      {kind === 'judgement' ? 'CONSIDER THE STATEMENT' : 'SCIENTIFIC TERMINOLOGY'}
                    </div>
                    <h2>{first.prompt}</h2>
                    <div className="paper-source">
                      <span />
                      {first.source}
                    </div>
                  </div>
                </section>
              ) : (
                <ExamPhoto
                  key={token}
                  item={first}
                  number={position + 1}
                  expanded={expanded}
                  onExpand={setExpanded}
                  onReady={() => setReadyImage(token)}
                />
              )}
              <section
                className={`answer-panel ${paper ? 'paper-question-panel' : ''}`}
                aria-label={paper ? 'Questions for this photo' : 'Answer workspace'}
              >
                {timer || (
                  <div className="oral-pace">
                    <BookOpen size={18} />
                    <span>Self-paced examination</span>
                  </div>
                )}
                {paper ? (
                  <div className="paper-questions">
                    <div className="question-kicker">
                      <span className="small-square" />
                      PHOTO {twoDigits(position + 1)} OF {twoDigits(stations.length)}
                    </div>
                    <h2>Questions for this photo</h2>
                    <ol className="grouped-questions">
                      {group.map((q, i) => (
                        <li key={q.id} data-question-id={q.id}>
                          <span>{twoDigits(i + 1)}</span>
                          <p>{q.prompt}</p>
                        </li>
                      ))}
                    </ol>
                    <div className="paper-exam-controls">
                      <div className="paper-method">
                        <NotebookPen size={14} />
                        Answer on your separate sheet
                      </div>
                      <button
                        className="btn btn-primary check-button"
                        disabled={!ready}
                        onClick={() => advance()}
                      >
                        {last ? 'Finish exam' : 'Next photo'}
                        <ArrowRight size={16} />
                      </button>
                    </div>
                  </div>
                ) : (
                  <form className="answer-form" onSubmit={submit}>
                    <div className="question-kicker">
                      <span className="small-square" />
                      {unit.toUpperCase()} {twoDigits(position + 1)} OF {twoDigits(stations.length)}
                    </div>
                    <h2>
                      {cells
                        ? 'Identify this slide.'
                        : kind === 'judgement'
                          ? 'Right or wrong?'
                          : 'Name the term.'}
                    </h2>
                    <p className="question-prompt">
                      {cells
                        ? first.prompt
                        : kind === 'judgement'
                          ? 'Decide whether the statement is right or wrong.'
                          : 'Type the scientific name from your course sheet.'}
                    </p>
                    <div className="response-field">
                      <label htmlFor="exam-answer">Your answer</label>
                      {kind === 'judgement' ? (
                        <div
                          className="judgement-choices"
                          role="group"
                          aria-label="Choose right or wrong"
                        >
                          {['Right', 'Wrong'].map((value) => (
                            <button
                              key={value}
                              type="button"
                              className={session.draft === value ? 'selected' : ''}
                              aria-pressed={session.draft === value}
                              onClick={() => draft(value)}
                            >
                              {value === 'Right' ? <Check size={16} /> : <X size={16} />} {value}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className={`answer-input-wrap ${error ? 'input-error' : ''}`}>
                          <input
                            id="exam-answer"
                            ref={input}
                            value={session.draft}
                            spellCheck={false}
                            autoComplete="off"
                            autoCapitalize="off"
                            placeholder={
                              cells ? 'Enter the printed label...' : 'Enter the scientific term...'
                            }
                            aria-invalid={!!error}
                            aria-describedby={error ? 'answer-error' : undefined}
                            onChange={(e) => draft(e.target.value)}
                            maxLength={600}
                          />
                          <CornerDownLeft size={14} />
                        </div>
                      )}
                      {error && (
                        <p className="field-error" id="answer-error" role="alert">
                          {error}
                        </p>
                      )}
                    </div>
                    <button className="btn btn-primary check-button" type="submit" disabled={!ready}>
                      {last ? 'Finish exam' : 'Save and continue'}
                      <ArrowRight size={16} />
                    </button>
                    <button
                      className="skip-question"
                      type="button"
                      disabled={!ready}
                      onClick={() => advance({ skip: true })}
                    >
                      <SkipForward size={13} />
                      Leave blank
                    </button>
                  </form>
                )}
              </section>
            </div>
          )}
          <div className="exam-sequence">
            <div className="sequence-heading">
              <h2>Exam progress</h2>
              <span>
                {unit} {position + 1} of {stations.length}
              </span>
            </div>
            <div
              className="sequence-track"
              role="progressbar"
              aria-label="Completed exam stations"
              aria-valuemin={0}
              aria-valuemax={stations.length}
              aria-valuenow={position}
            >
              {stations.map((_, i) => (
                <i key={i} className={i < position ? 'done' : i === position ? 'here' : ''} />
              ))}
            </div>
            <p>
              <Info size={14} />
              {paper
                ? 'All questions on this slide share one 60-second timer.'
                : cells
                  ? 'The next slide opens automatically when the minute is up.'
                  : 'Your responses are saved as you move through the exam.'}
            </p>
          </div>
        </>
      )}
      {ending && session && (
        <Modal title="Finish this exam now?" eyebrow="END EXAM" onClose={() => setEnding(false)}>
          <p className="modal-copy">
            {paper
              ? 'You will mark your paper for the photos shown so far.'
              : 'Your current answer will be saved and your results will be shown.'}{' '}
            Unvisited questions are not scored and stay available as unseen material.
          </p>
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={() => setEnding(false)}>
              Keep working
            </button>
            <button className="btn btn-primary" onClick={() => advance({ early: true })}>
              <Flag size={14} />
              Finish now
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
