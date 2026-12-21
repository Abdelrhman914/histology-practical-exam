import { useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Clock3,
  History,
  NotebookPen,
  RotateCcw,
  X,
} from 'lucide-react'
import { twoDigits, type Result } from '../data'

export function ResultReview({
  result,
  onAgain,
  onCorrectChange,
}: {
  result: Result
  onAgain?: () => void
  onCorrectChange: (result: Result) => void | Promise<void>
}) {
  const [filter, setFilter] = useState<'all' | 'right' | 'wrong' | 'ungraded'>('all'),
    [page, setPage] = useState(0)
  const right = result.rows.filter((r) => r.correct && !r.ungraded).length,
    ungraded = result.rows.filter((r) => r.ungraded).length
  const graded = result.rows.length - ungraded,
    wrong = graded - right
  const rows = result.rows
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        filter === 'all' ||
        (filter === 'ungraded'
          ? row.ungraded
          : !row.ungraded && (filter === 'right' ? row.correct : !row.correct)),
    )
  const pages = Math.max(1, Math.ceil(rows.length / 12)),
    cursor = Math.min(page, pages - 1)
  const tabs = [
    { key: 'all', label: 'All', count: result.rows.length },
    { key: 'wrong', label: 'Wrong', count: wrong },
    { key: 'right', label: 'Right', count: right },
    ...(ungraded ? [{ key: 'ungraded' as const, label: 'Ungraded', count: ungraded }] : []),
  ] as const
  async function markAnswer(id: string, correct: boolean) {
    const row = result.rows.find((entry) => entry.id === id)
    if (!row || row.ungraded || row.correct === correct) return
    await onCorrectChange({
      ...result,
      rows: result.rows.map((entry) =>
        entry.id === id ? { ...entry, correct, manualCorrection: true } : entry,
      ),
    })
    setFilter('all')
    setPage(0)
  }
  return (
    <div className="result-review page-enter">
      <div className="review-score">
        <div className="score-symbol">
          <CheckCheck size={29} />
        </div>
        <div>
          <div className="eyebrow">EXAM COMPLETE</div>
          <h3>
            {right} <span>/ {graded}</span>
          </h3>
        </div>
        <div className="score-info">
          <strong>
            {graded ? `${Math.round((right / graded) * 100)}% accuracy` : 'Ungraded review'}
          </strong>
          <span>{result.method === 'paper' ? 'Self-marked paper exam' : 'Course answer key'}</span>
        </div>
      </div>
      {onAgain && (
        <div className="result-next">
          <div>
            <RotateCcw size={17} />
            <p>
              {wrong
                ? `${wrong} missed ${wrong === 1 ? 'question is' : 'questions are'} prioritized for your next exam.`
                : 'Your next exam will prioritize unseen questions.'}
              <small>Previously correct answers return as occasional reminders.</small>
            </p>
          </div>
          <button className="btn btn-primary" onClick={onAgain}>
            Set up next exam
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      <div className="section-heading">
        <h3>Question review</h3>
        <span>
          {graded} graded{ungraded > 0 && <> &middot; {ungraded} ungraded</>}
        </span>
      </div>
      <div className="result-tabs" role="group" aria-label="Filter exam results">
        {tabs.map((t) => (
          <button
            key={t.key}
            className={filter === t.key ? 'selected' : ''}
            aria-pressed={filter === t.key}
            onClick={() => {
              setFilter(t.key)
              setPage(0)
            }}
          >
            {t.label} <span>{t.count}</span>
          </button>
        ))}
      </div>
      <div className="review-list">
        {rows.slice(cursor * 12, cursor * 12 + 12).map(({ row, index }) => (
          <article className="review-row" key={row.id} data-question-id={row.id}>
            {row.image ? (
              <img
                className="review-thumb"
                src={row.image}
                loading="lazy"
                alt={`Course photo for question ${index + 1}`}
              />
            ) : (
              <span
                className={`review-status ${row.ungraded ? 'neutral' : row.correct ? 'correct' : 'incorrect'}`}
              >
                {row.ungraded ? (
                  <Clock3 size={15} />
                ) : row.correct ? (
                  <Check size={15} />
                ) : (
                  <X size={15} />
                )}
              </span>
            )}
            <div className="review-content">
              <div className="review-row-head">
                <div className="tiny-label">
                  {result.method === 'paper'
                    ? `PHOTO ${twoDigits(row.station || 1)} / QUESTION ${twoDigits(row.part || 1)}`
                    : `QUESTION ${twoDigits(index + 1)}`}
                </div>
                <span
                  className={`result-outcome ${row.ungraded ? 'neutral' : row.correct ? 'correct' : 'incorrect'}`}
                >
                  {row.ungraded ? 'Ungraded' : row.correct ? 'Right' : 'Wrong'}
                </span>
              </div>
              <p>{row.prompt}</p>
              {row.selfMarked ? (
                <div className="self-mark-line">
                  <NotebookPen size={12} />
                  Marked from your paper
                </div>
              ) : (
                result.method !== 'paper' && (
                  <div className="answer-line">
                    <span>Your answer</span>
                    <strong>{row.given || 'No answer'}</strong>
                    {row.timedOut && (
                      <span className="time-note">
                        <Clock3 size={11} />
                        Time expired
                      </span>
                    )}
                  </div>
                )
              )}
              {!row.ungraded && (
                <div className="answer-line expected">
                  <span>Course key</span>
                  <strong>{row.expected}</strong>
                </div>
              )}
              {row.explanation && <div className="review-explanation">{row.explanation}</div>}
              {!row.ungraded && (
                <div
                  className="mark-choices result-mark-choices"
                  role="group"
                  aria-label={`Correctness for question ${index + 1}`}
                >
                  <span>Mark answer:</span>
                  <button
                    type="button"
                    className={row.correct ? 'picked-right' : ''}
                    aria-label={`Mark question ${index + 1} as correct`}
                    aria-pressed={row.correct}
                    onClick={() => void markAnswer(row.id, true)}
                  >
                    <Check size={13} />
                    Correct
                  </button>
                  <button
                    type="button"
                    className={!row.correct ? 'picked-wrong' : ''}
                    aria-label={`Mark question ${index + 1} as incorrect`}
                    aria-pressed={!row.correct}
                    onClick={() => void markAnswer(row.id, false)}
                  >
                    <X size={13} />
                    Incorrect
                  </button>
                  {row.manualCorrection && (
                    <span className="result-manual-note">Manually corrected</span>
                  )}
                </div>
              )}
              {row.source && (
                <div className="result-source">
                  {row.source}
                  {row.page ? `, p. ${row.page}` : ''}
                </div>
              )}
            </div>
          </article>
        ))}
        {!rows.length && (
          <p className="review-empty">
            {filter === 'wrong'
              ? 'No wrong answers in this exam.'
              : filter === 'right'
                ? 'No right answers in this exam yet.'
                : 'No questions in this group.'}
          </p>
        )}
      </div>
      {pages > 1 && (
        <div className="source-pagination">
          <span>
            {cursor * 12 + 1} to {Math.min(rows.length, (cursor + 1) * 12)} of {rows.length}
          </span>
          <div>
            <button
              className="icon-button"
              aria-label="Previous review page"
              disabled={!cursor}
              onClick={() => setPage((n) => n - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              {cursor + 1} / {pages}
            </span>
            <button
              className="icon-button"
              aria-label="Next review page"
              disabled={cursor === pages - 1}
              onClick={() => setPage((n) => n + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export function SessionHistory({
  results,
  onReview,
  onPractice,
}: {
  results: Result[]
  onReview: (result: Result) => void
  onPractice: () => void
}) {
  return (
    <div className="page-enter">
      <div className="page-heading">
        <div className="eyebrow">
          <span className="eyebrow-line" />
          PERSONAL WORKSPACE
        </div>
        <h1>Session history</h1>
        <p>A record of your completed sessions and the answers behind each score.</p>
      </div>
      {!results.length ? (
        <div className="empty-state">
          <div className="empty-icon">
            <History size={29} />
          </div>
          <h2>A fresh study record.</h2>
          <p>
            Complete an exam session to see your score, review corrections, and track your practice here.
          </p>
          <button className="btn btn-primary" onClick={onPractice}>
            Open practical cells
            <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="history-list">
          <div className="list-label">
            COMPLETED SESSIONS <span>{results.length}</span>
          </div>
          {results.map((result) => {
            const correct = result.rows.filter((r) => r.correct).length
            return (
              <button className="history-row" key={result.id} onClick={() => onReview(result)}>
                <div className="history-icon">
                  <CheckCheck size={21} />
                </div>
                <div>
                  <strong>{result.title}</strong>
                  <span>
                    {result.collection} &middot;{' '}
                    {new Date(result.date).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <span className="history-score">
                  {correct} / {result.rows.filter((row) => !row.ungraded).length}
                </span>
                <ChevronRight size={16} />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
