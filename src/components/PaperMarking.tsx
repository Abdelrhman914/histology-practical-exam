import { ArrowRight, Check, CheckCheck, ChevronLeft, NotebookPen, X } from 'lucide-react'
import { twoDigits, type ExamItem } from '../data'
import type { PaperMarks } from '../examEngine'
import { sourceName } from './ExamPhoto'

export default function PaperMarking({
  stations,
  cursor,
  marks,
  onMark,
  onPage,
  onFinish,
}: {
  stations: ExamItem[][]
  cursor: number
  marks: PaperMarks
  onMark: (id: string, value: 'right' | 'wrong') => void
  onPage: (n: number) => void
  onFinish: () => void
}) {
  const group = stations[cursor],
    first = group[0],
    keyed = stations.flat().filter((q) => !q.ungraded)
  const marked = keyed.filter((q) => !!marks[q.id]).length
  const complete = group.every((q) => q.ungraded || !!marks[q.id]),
    last = cursor === stations.length - 1
  return (
    <div className="marking-workspace page-enter">
      <div className="marking-instructions">
        <NotebookPen size={22} />
        <div>
          <strong>Mark your paper answers</strong>
          <p>
            Compare each written answer with the course key. Choose Right or Wrong yourself; a blank
            answer is Wrong.
          </p>
        </div>
      </div>
      <div className="marking-layout">
        <figure className="mark-photo">
          <img src={first.image} alt={`Photo ${cursor + 1} from this exam`} />
          <figcaption>
            <span className="figure-label">PHOTO {twoDigits(cursor + 1)}</span>
            {sourceName(first.imageSource || first.source)}, p. {first.imagePage || first.page}
          </figcaption>
        </figure>
        <div className="marking-sheet">
          <div className="marking-sheet-head">
            <span className="eyebrow">
              PHOTO {twoDigits(cursor + 1)} OF {twoDigits(stations.length)}
            </span>
            <span>
              {marked} / {keyed.length} marked
            </span>
          </div>
          <h2>Check your paper.</h2>
          <ol>
            {group.map((q, i) => (
              <li key={q.id} className="mark-row" data-question-id={q.id}>
                <span className="mark-q-index">{twoDigits(i + 1)}</span>
                <div>
                  <p className="mark-prompt">{q.prompt}</p>
                  {q.ungraded ? (
                    <p className="unkeyed-note">No printed answer key. This question is not scored.</p>
                  ) : (
                    <>
                      <p className="printed-key">
                        <span>Course key</span>
                        <strong>{q.answer}</strong>
                      </p>
                      <div className="mark-choices" role="group" aria-label={`Mark question ${i + 1}`}>
                        <button
                          className={marks[q.id] === 'right' ? 'picked-right' : ''}
                          aria-pressed={marks[q.id] === 'right'}
                          aria-label={`Question ${i + 1}: right`}
                          onClick={() => onMark(q.id, 'right')}
                        >
                          <Check size={14} />
                          Right
                        </button>
                        <button
                          className={marks[q.id] === 'wrong' ? 'picked-wrong' : ''}
                          aria-pressed={marks[q.id] === 'wrong'}
                          aria-label={`Question ${i + 1}: wrong`}
                          onClick={() => onMark(q.id, 'wrong')}
                        >
                          <X size={14} />
                          Wrong
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ol>
          <div className="marking-actions">
            <button className="btn btn-outline" disabled={!cursor} onClick={() => onPage(cursor - 1)}>
              <ChevronLeft size={15} />
              Previous
            </button>
            <button
              className="btn btn-primary"
              disabled={!complete || (last && marked !== keyed.length)}
              onClick={() => (last ? onFinish() : onPage(cursor + 1))}
            >
              {last ? <CheckCheck size={15} /> : null}
              {last ? 'Save marks and see results' : 'Next photo'}
              {!last && <ArrowRight size={15} />}
            </button>
          </div>
          {!complete && <p className="mark-help">Mark each keyed answer on this photo to continue.</p>}
        </div>
      </div>
    </div>
  )
}
