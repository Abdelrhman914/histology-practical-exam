import { useMemo, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  BookOpen,
  Check,
  Clock3,
  FileText,
  Layers2,
  Microscope,
  Minus,
  NotebookPen,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react'
import { readLocal, writeLocal, type ExamKind } from '../data'
import { availableLengths, selectExam, type ExamPlan, type Learning, type Station } from '../examEngine'
import { publicAsset } from '../utils/publicAsset'
import Modal from './Modal'

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function PaperPlate({ oral }: { oral: boolean }) {
  return (
    <svg className="notebook-plate" viewBox="0 0 330 260" fill="none" aria-hidden="true">
      <g transform="rotate(-8 164 135)">
        <path d="M66 31h190v212H66z" fill="#d9dfce" stroke="#9cae91" />
        <path d="M60 25h190v212H60z" fill="#f9f9ed" stroke="#8e9f80" />
        <path d="M77 26v209" stroke="#c7cbbb" />
        <path
          d="M87 79h146M87 100h146M87 121h146M87 142h146M87 163h146M87 184h146M87 205h146"
          stroke="#d3dac8"
        />
        <text x="92" y="54" fontFamily="Georgia,serif" fontSize="18" fill="#3b563e">
          {oral ? 'Oral examination' : 'Answer sheet'}
        </text>
        <text x="92" y="72" fontSize="5.9" letterSpacing="2" fill="#76866b">
          PRACTICAL HISTOLOGY
        </text>
        <g fill="#9aa88e" fontFamily="monospace" fontSize="9">
          <text x="88" y="97">
            01.
          </text>
          <text x="88" y="138">
            02.
          </text>
          <text x="88" y="180">
            03.
          </text>
        </g>
        <path d="m210 196 50-137 7 2-49 138-7 9z" fill="#8a9877" stroke="#586d51" />
        <path d="m211 196 7 3-7 9z" fill="#ded2b3" />
        <path d="m211 205 1.4-4 1.7.6z" fill="#324d37" />
        <path d="m258 65 7 2" stroke="#e8e7d4" strokeWidth="4" />
      </g>
    </svg>
  )
}

function AtlasPlate({
  cells,
  paper,
  count,
  onMaterials,
}: {
  cells: boolean
  paper: boolean
  count: number
  onMaterials: () => void
}) {
  return (
    <figure className={`setup-plate ${cells ? 'cell-plate' : 'sheet-plate'}`}>
      <div className="plate-header">
        <span>
          {cells ? <Microscope size={16} /> : <BookOpen size={16} />}COURSE{' '}
          {cells ? 'MICROSCOPY' : 'EXAMINATION'}
        </span>
        <span>PL. {cells ? '35' : paper ? '02' : '03'}</span>
      </div>
      <div className="plate-art" aria-hidden="true">
        {cells ? (
          <div className="scope-assembly">
            <svg className="scope-scale" viewBox="0 0 340 340" fill="none">
              <circle cx="170" cy="170" r="155" stroke="#a7b49a" strokeWidth=".7" />
              {Array.from({ length: 80 }, (_, i) => (
                <path
                  key={i}
                  d={`M170 9v${i % 10 === 0 ? 10 : i % 2 === 0 ? 5 : 2.8}`}
                  transform={`rotate(${i * 4.5} 170 170)`}
                  stroke="#85977a"
                  strokeWidth={i % 10 === 0 ? 1.2 : 0.7}
                />
              ))}
              <path d="M0 170h12M328 170h12M170 0v6M170 333v7" stroke="#8a9d7b" />
            </svg>
            <div className="scope-window">
              <img src={publicAsset('/course/images/identification-35.webp')} alt="" />
            </div>
          </div>
        ) : (
          <PaperPlate oral={!paper} />
        )}
      </div>
      <figcaption>
        <div>
          <span className="plate-tiny">{cells ? 'ATLAS PREVIEW' : 'EXAM FORMAT'}</span>
          <h2>{cells ? 'The specimen atlas' : paper ? 'The written practical' : 'The oral sheet'}</h2>
        </div>
        <button onClick={onMaterials} title="Open course materials" aria-label="Open course materials">
          <BookOpen size={17} />
        </button>
      </figcaption>
      <div className="plate-bottom">
        <span>
          {cells
            ? 'Practical cell photos, p. 35'
            : paper
              ? 'Photo stations with grouped questions'
              : 'Questions from your original oral sheet'}
        </span>
        <span>
          {count} {paper ? 'plates' : cells ? 'slides' : 'items'}
        </span>
      </div>
    </figure>
  )
}

export default function ExamSetup({
  kind,
  stations,
  memory,
  onStart,
  onMaterials,
}: {
  kind: ExamKind
  stations: Station[]
  memory: Learning
  onStart: (plan: ExamPlan) => void
  onMaterials: () => void
}) {
  const paper = kind === 'questions',
    cells = kind === 'cells'
  const prefKey = `histolab.exam-config.v4.${kind}`
  const [prefs] = useState(() => readLocal<{ size: number }>(prefKey, { size: 10 }))
  const lengths = useMemo(() => availableLengths(stations), [stations])
  const [size, setSize] = useState(() =>
    String(
      lengths.includes(prefs.size)
        ? prefs.size
        : lengths.find((n) => n >= Math.min(10, lengths[lengths.length - 1])) || lengths[0] || 1,
    ),
  )
  const [seed] = useState(() => crypto.getRandomValues(new Uint32Array(1))[0])
  const [warning, setWarning] = useState(false),
    [ready, setReady] = useState(false)
  const value = Number(size),
    max = lengths[lengths.length - 1] || 0
  const valid = lengths.includes(value) && size.trim() !== ''
  const plan = useMemo(
    () => (valid ? selectExam(stations, value, memory, seed) : null),
    [stations, value, memory, seed, valid],
  )
  const minutes = plan?.stations.length ?? 0
  const hasPractice = stations.some((s) => s.items.some((i) => !!memory[i.id]))
  const next = lengths.find((n) => n > value),
    prev = [...lengths].reverse().find((n) => n < value)
  const error = `Enter a whole number from ${lengths[0]} to ${max}.`
  function start() {
    if (!plan) return
    writeLocal(prefKey, { size: value })
    onStart(plan)
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!plan) return
    if (paper) {
      setReady(false)
      setWarning(true)
    } else start()
  }
  return (
    <div className="setup-enter">
      <div className="exam-preflight">
        <AtlasPlate cells={cells} paper={paper} count={stations.length} onMaterials={onMaterials} />
        <form className="setup-controls" onSubmit={submit} noValidate>
          <div className="eyebrow">
            <SlidersHorizontal size={13} />
            EXAM SETUP
          </div>
          <h2>Set up your exam.</h2>
          <p className="setup-description">
            {paper
              ? 'Choose how many photos to show. Each photo brings all of its own questions.'
              : cells
                ? 'Choose how many slides you want to see.'
                : 'Choose how many questions you want to practice.'}
          </p>
          <div className="length-label">
            <label htmlFor="exam-length">
              {paper ? 'Number of photos' : cells ? 'Number of slides' : 'Number of questions'}
            </label>
            <span>{max} available</span>
          </div>
          <div className={`exam-stepper ${!valid ? 'invalid' : ''}`}>
            <button
              type="button"
              aria-label="Decrease exam length"
              disabled={prev === undefined}
              onClick={() => prev !== undefined && setSize(String(prev))}
            >
              <Minus size={17} />
            </button>
            <input
              id="exam-length"
              type="number"
              inputMode="numeric"
              step="1"
              min={lengths[0]}
              max={max}
              value={size}
              onChange={(e) => setSize(e.target.value)}
              aria-invalid={!valid}
              aria-describedby={!valid ? 'length-error' : undefined}
            />
            <button
              type="button"
              aria-label="Increase exam length"
              disabled={next === undefined}
              onClick={() => next !== undefined && setSize(String(next))}
            >
              <Plus size={17} />
            </button>
          </div>
          {!valid && (
            <p id="length-error" className="field-error" role="alert">
              {error}
            </p>
          )}
          {paper && (
            <p className="count-explainer">
              Each photo stays on screen for one minute, with all of its questions.
            </p>
          )}
          <dl className="setup-details">
            <div>
              <dt>
                <Clock3 size={15} />
                {paper ? 'Time per photo' : cells ? 'Time per slide' : 'Pace'}
              </dt>
              <dd>{paper || cells ? '1 minute' : 'Self-paced'}</dd>
            </div>
            <div>
              <dt>{paper ? <NotebookPen size={15} /> : <FileText size={15} />}Answer method</dt>
              <dd>
                {paper ? 'Paper and pen' : kind === 'judgement' ? 'Right or wrong' : 'Type your answer'}
              </dd>
            </div>
            {paper && plan && (
              <div>
                <dt>
                  <Layers2 size={15} />
                  Your selection
                </dt>
                <dd>
                  {plural(plan.stations.length, 'photo')} &middot; {plural(plan.count, 'question')}
                </dd>
              </div>
            )}
          </dl>
          <button type="submit" className="btn btn-primary start-exam" disabled={!plan}>
            <Play size={14} fill="currentColor" />
            Start exam
            <ArrowRight size={16} />
          </button>
          <p className="start-caption">
            {cells || paper
              ? `Up to ${minutes} min. The timer starts when you begin.`
              : 'Your answers will be checked at the end.'}
          </p>
        </form>
      </div>
      {hasPractice && plan ? (
        <section className="next-mix">
          <div className="setup-section-title">
            <RotateCcw size={17} />
            <h2>Your next exam mix</h2>
            <span className="heading-rule" />
          </div>
          <div className="mix-breakdown" aria-label="Selected question mix">
            {[
              [plan.mix.missed, 'to retry', 'missed'],
              [plan.mix.unseen, 'unseen', 'fresh'],
              [plan.mix.refreshers, plan.mix.refreshers === 1 ? 'reminder' : 'reminders', 'recall'],
              [plan.mix.seen, 'previously seen', 'seen'],
            ]
              .filter((v) => Number(v[0]) > 0)
              .map(([n, label, key]) => (
                <span key={key} className={`mix-${key}`}>
                  <i />
                  {n} {label}
                </span>
              ))}
          </div>
          <p>
            Missed answers take priority, with new questions and one or two correct answers for recall
            when space allows.{paper ? ' All questions belonging to a photo stay together.' : ''}
          </p>
        </section>
      ) : (
        <section className="setup-instructions">
          <div className="setup-section-title">
            <BookOpen size={17} />
            <h2>How it works</h2>
            <span className="heading-rule" />
          </div>
          <ol>
            <li>
              <span>01</span>
              <div>
                <h3>{paper ? 'Read the plate' : cells ? 'Observe the slide' : 'Read the question'}</h3>
                <p>
                  {paper
                    ? 'Each photo appears with all of its questions.'
                    : cells
                      ? 'Examine one original course micrograph at a time.'
                      : 'Work through prompts from your course sheet.'}
                </p>
              </div>
            </li>
            <li>
              <span>02</span>
              <div>
                <h3>{paper ? 'Write on paper' : 'Give your answer'}</h3>
                <p>
                  {paper
                    ? 'Number your written answers by photo and question.'
                    : cells
                      ? 'Type the label exactly as it appears in your PDF.'
                      : kind === 'judgement'
                        ? 'Choose Right or Wrong for each statement.'
                        : 'Enter the scientific term from your course key.'}
                </p>
              </div>
            </li>
            <li>
              <span>03</span>
              <div>
                <h3>Review and repeat</h3>
                <p>
                  {paper
                    ? 'Self-mark against the PDF key, then revisit mistakes.'
                    : 'See your results. Missed items return in the next exam.'}
                </p>
              </div>
            </li>
          </ol>
        </section>
      )}
      {warning && plan && (
        <Modal
          title="Answer this exam on paper."
          eyebrow="BEFORE YOU START"
          onClose={() => setWarning(false)}
        >
          <div className="paper-warning">
            <TriangleAlert size={21} />
            <div>
              <strong>Have a separate sheet and a pen ready.</strong>
              <p>
                There are no answer boxes in this section. Write your answers on paper, numbered by photo
                and question.
              </p>
            </div>
          </div>
          <p className="warning-instruction">
            You will see{' '}
            <strong>
              {plural(plan.stations.length, 'photo')} with {plural(plan.count, 'question')}
            </strong>
            . You have 60 seconds per slide to answer all its questions on paper. When time is up, the
            exam advances automatically.
          </p>
          <p className="warning-instruction">
            At the end, compare your paper with the printed course key and mark each answer right or
            wrong. Your next exam uses those marks.
          </p>
          <label className="paper-ready">
            <input type="checkbox" checked={ready} onChange={(e) => setReady(e.target.checked)} />I have
            my paper and pen ready.
          </label>
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={() => setWarning(false)}>
              Back to setup
            </button>
            <button className="btn btn-primary" disabled={!ready} onClick={start}>
              <Check size={15} />
              Start paper exam
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
