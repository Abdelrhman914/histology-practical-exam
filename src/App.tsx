import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { get, set, setMany } from 'idb-keyval'
import {
  BookOpen,
  Check,
  ChevronRight,
  CircleCheck,
  HardDrive,
  Menu,
  Microscope,
  PanelsTopLeft,
  X,
} from 'lucide-react'
import {
  getBank,
  readLocal,
  viewNames,
  writeLocal,
  type ExamItem,
  type ExamKind,
  type Result,
  type View,
} from './data'
import { updateResultCorrection } from './examEngine'
import Sidebar from './components/Sidebar'
import Modal from './components/Modal'
import ExamWorkspace from './components/ExamWorkspace'
import CourseMaterials from './components/CourseMaterials'
import { ResultReview, SessionHistory } from './components/Results'
import WorkspaceGuide from './components/WorkspaceGuide'
import { pdfBackedItems, type SourceDoc, type ImportedDoc } from './courseFiles'
import { courseBank, courseSources } from './course'

function route(): View {
  const value = window.location.hash.replace(/^#\/?/, '')
  return Object.prototype.hasOwnProperty.call(viewNames, value) ? (value as View) : 'cells'
}

export default function App() {
  const [view, setView] = useState<View>(route)
  const [navOpen, setNavOpen] = useState(false)
  const [dialog, setDialog] = useState<'guide' | 'profile' | null>(null)
  const [oralKind, setOralKind] = useState<'judgement' | 'names'>('judgement')
  const [courseItems, setCourseItems] = useState<ExamItem[]>(courseBank)
  const [documents, setDocuments] = useState<SourceDoc[]>(courseSources)
  const [results, setResults] = useState<Result[]>([])
  const [review, setReview] = useState<Result | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const [profile, setProfile] = useState<string>(() => readLocal('histolab.profile', 'Student'))
  const [name, setName] = useState(profile)
  const [toast, setToast] = useState('')
  const toastTimer = useRef<number | undefined>(undefined)
  const notify = useCallback((text: string) => {
    setToast(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(''), 5500)
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([
      get<ExamItem[]>('histolab.pdf-items.v2'),
      get<SourceDoc[]>('histolab.pdf-sources.v2'),
      get<Result[]>('histolab.pdf-history.v2'),
      get<ExamItem[]>('histolab.course.v1'),
      get<SourceDoc[]>('histolab.sources.v1'),
    ])
      .then(([items, sources, history, previousItems, previousSources]) => {
        if (!cancelled) {
          const allSources = [
            ...courseSources,
            ...(sources || previousSources || []).filter(
              (doc) => !courseSources.some((original) => original.id === doc.id),
            ),
          ]
          setCourseItems(pdfBackedItems(items || [...courseBank, ...(previousItems || [])], allSources))
          setDocuments(allSources)
          setResults(history || [])
        }
      })
      .catch(() => {
        if (!cancelled) setStorageError(true)
      })
      .finally(() => {
        if (!cancelled) setLoaded(true)
      })
    const syncRoute = () => {
      setView(route())
      setNavOpen(false)
      setDialog(null)
      setReview(null)
    }
    window.addEventListener('popstate', syncRoute)
    window.addEventListener('hashchange', syncRoute)
    return () => {
      cancelled = true
      window.removeEventListener('popstate', syncRoute)
      window.removeEventListener('hashchange', syncRoute)
      window.clearTimeout(toastTimer.current)
    }
  }, [])
  useEffect(() => {
    document.title = `${viewNames[view]} | HistoLab`
    window.scrollTo({ top: 0 })
  }, [view])

  function navigate(next: View) {
    setView(next)
    setNavOpen(false)
    setDialog(null)
    setReview(null)
    if (route() !== next) window.history.pushState(null, '', `#/${next}`)
  }
  function practice(kind: ExamKind) {
    if (kind === 'judgement' || kind === 'names') {
      setOralKind(kind)
      navigate('oral')
    } else navigate(kind)
  }
  async function saveMaterials(items: ExamItem[]) {
    const allowed = pdfBackedItems(items, documents)
    if (allowed.length !== items.length)
      throw new Error('Every item must refer to a page of an imported PDF.')
    await set('histolab.pdf-items.v2', allowed)
    setCourseItems(allowed)
  }
  async function addDocuments(imported: ImportedDoc[]) {
    const additions = imported.filter(({ source }) => !documents.some((doc) => doc.id === source.id))
    if (!additions.length) {
      notify('These PDFs are already in your course library.')
      return
    }
    const next = [...documents, ...additions.map((entry) => entry.source)]
    await setMany([
      ...additions.map(({ source, file }) => [`histolab.document.${source.id}`, file] as [string, File]),
      ['histolab.pdf-sources.v2', next],
    ])
    setDocuments(next)
    notify(
      `${additions.length} course PDF${additions.length === 1 ? '' : 's'} imported. Choose a source page to prepare an item.`,
    )
  }
  function saveResult(result: Result) {
    const next = [result, ...results.filter((r) => r.id !== result.id)].slice(0, 100)
    setResults(next)
    void set('histolab.pdf-history.v2', next).catch(() => {
      setStorageError(true)
      notify('Result available in this session, but device storage is unavailable.')
    })
  }
  async function changeResult(result: Result) {
    const next = results.map((saved) => (saved.id === result.id ? result : saved))
    setResults(next)
    if (review?.id === result.id) setReview(result)
    if (result.kind) updateResultCorrection(result.kind, result)
    try {
      await set('histolab.pdf-history.v2', next)
    } catch {
      setStorageError(true)
      notify('Correction is visible for this session, but device storage is unavailable.')
      return
    }
    notify('Result updated. Future exams will use your correction.')
  }
  const kind: ExamKind = view === 'oral' ? oralKind : view === 'questions' ? 'questions' : 'cells'
  const bank = useMemo(() => getBank(courseItems, kind), [courseItems, kind])
  const initial = profile.trim().slice(0, 1).toUpperCase() || 'S'

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main-content')?.focus()
        }}
      >
        Skip to exam workspace
      </a>
      <Sidebar
        view={view}
        onNavigate={navigate}
        open={navOpen}
        onClose={() => setNavOpen(false)}
        onGuide={() => {
          setNavOpen(false)
          setDialog('guide')
        }}
      />
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="mobile-menu icon-button"
              onClick={() => setNavOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span className="mobile-wordmark">HistoLab</span>
            <PanelsTopLeft size={16} className="breadcrumb-icon" />
            <span>Workspace</span>
            <ChevronRight size={12} />
            <strong>{viewNames[view]}</strong>
          </div>
          <div className="topbar-tools">
            <span className="practice-status">
              <i />
              Practice mode
            </span>
            <span className="topbar-divider" />
            <button
              className="profile-avatar"
              onClick={() => {
                setName(profile)
                setDialog('profile')
              }}
              aria-label="Open student profile"
              title="Student profile"
            >
              {initial}
            </button>
          </div>
        </header>
        <main id="main-content" className="workspace" tabIndex={-1}>
          {storageError && (
            <div className="storage-warning">
              Device storage is unavailable. You can practice, but changes may not be saved.
            </div>
          )}
          {view === 'materials' ? (
            <CourseMaterials
              items={courseItems}
              documents={documents}
              onDocuments={addDocuments}
              onChange={saveMaterials}
              onPractice={practice}
              notify={notify}
            />
          ) : view === 'history' ? (
            <SessionHistory
              results={results}
              onReview={setReview}
              onPractice={() => navigate('cells')}
            />
          ) : !loaded ? (
            <div className="loading-workspace">Opening your course collection...</div>
          ) : (
            <ExamWorkspace
              key={`course-pdf:${kind}:${bank.map((i) => `${i.id}-${i.revised || ''}`).join('.')}`}
              kind={kind}
              items={bank}
              history={results}
              obscured={!!dialog || navOpen || !!review}
              onKindChange={setOralKind}
              onMaterials={() => navigate('materials')}
              onFinish={saveResult}
              onResultChange={changeResult}
              notify={notify}
            />
          )}
        </main>
        <footer className="app-footer">
          <span>
            <Microscope size={13} />
            Histology study workspace
          </span>
          <span>
            <span className={`save-dot ${storageError ? 'unsaved' : ''}`} />
            {storageError ? 'Session only' : 'Saved on this device'}
          </span>
        </footer>
      </div>
      {dialog === 'guide' && (
        <WorkspaceGuide onClose={() => setDialog(null)} onMaterials={() => navigate('materials')} />
      )}
      {dialog === 'profile' && (
        <Modal title="Your study profile" eyebrow="LOCAL WORKSPACE" onClose={() => setDialog(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const value = name.trim() || 'Student'
              setProfile(value)
              writeLocal('histolab.profile', value)
              setDialog(null)
              notify('Study profile saved.')
            }}
          >
            <div className="profile-intro">
              <span className="avatar-large">{initial}</span>
              <div>
                <strong>{profile}</strong>
                <span>Personal study workspace</span>
              </div>
            </div>
            <label className="form-field">
              Display name
              <input maxLength={50} value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <div className="profile-detail">
              <BookOpen size={16} />
              <span>Active collection</span>
              <strong>Course PDFs only</strong>
            </div>
            <div className="profile-detail">
              <HardDrive size={16} />
              <span>Storage</span>
              <strong>This device only</strong>
            </div>
            <div className="modal-actions">
              <button className="btn btn-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" type="submit">
                <Check size={15} />
                Save profile
              </button>
            </div>
          </form>
        </Modal>
      )}
      {review && (
        <Modal title={review.title} eyebrow="SESSION REVIEW" wide onClose={() => setReview(null)}>
          <ResultReview result={review} onCorrectChange={changeResult} />
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <CircleCheck size={17} />
          <span>{toast}</span>
          <button aria-label="Dismiss notification" onClick={() => setToast('')}>
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
