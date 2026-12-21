import {
  ArrowRight,
  BookOpen,
  CheckCheck,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import Modal from './Modal'

export default function WorkspaceGuide({
  onClose,
  onMaterials,
}: {
  onClose: () => void
  onMaterials: () => void
}) {
  return (
    <Modal title="Workspace guide" eyebrow="THE HISTOLAB MANUAL" onClose={onClose}>
      <p className="modal-copy">
        Choose an exam length, start when ready, and review your answers at the end.
      </p>
      <div className="guide-rows">
        <div>
          <Timer size={21} />
          <section>
            <h3>Practical cells: type the label</h3>
            <p>
              Choose your number of questions, then press Start exam. Each original course photo has a
              60-second timer and an answer box. At the deadline your draft is saved and the next photo
              opens.
            </p>
          </section>
        </div>
        <div>
          <NotebookPen size={21} />
          <section>
            <h3>Practical questions: write on paper</h3>
            <p>
              Have paper and a pen ready. Each photo appears with all its questions, without answer boxes
              or keys. The exam-length number counts photos: each photo brings all of its own questions.
              You have one minute for the entire photo, regardless of its question count. When the timer
              expires, the exam advances automatically.
            </p>
          </section>
        </div>
        <div>
          <BookOpen size={21} />
          <section>
            <h3>Oral sheet: questions only</h3>
            <p>
              Choose right-or-wrong statements or scientific names. The oral exam is self-paced and does
              not display micrographs.
            </p>
          </section>
        </div>
        <div>
          <CheckCheck size={21} />
          <section>
            <h3>Check your results</h3>
            <p>
              Typed answers are compared with the printed course key. Spelling and word order must match;
              case and extra spaces are ignored. For paper exams you compare your written answers with
              the key and mark each Right or Wrong. Questions without a printed key are not scored.
            </p>
          </section>
        </div>
        <div>
          <RotateCcw size={21} />
          <section>
            <h3>Your next exam adapts</h3>
            <p>
              Missed questions return first, together with unseen questions and one or two previously
              correct reminders when the length permits. If all questions have been seen, earlier
              material fills the remaining places. Finishing early leaves unvisited questions unseen.
            </p>
          </section>
        </div>
      </div>
      <div className="guide-foot">
        <ShieldCheck size={16} />
        Every exam image comes from the PDFs in practical data.zip. Your progress stays on this device.
      </div>
      <div className="modal-actions">
        <button className="btn btn-outline" onClick={onMaterials}>
          Course materials
        </button>
        <button className="btn btn-primary" onClick={onClose}>
          Back to workspace
          <ArrowRight size={14} />
        </button>
      </div>
    </Modal>
  )
}
