import { useEffect, useRef, useState } from 'react'
import { get } from 'idb-keyval'
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FileUp,
  FolderArchive,
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { kindNames, normalize, type ExamItem, type ExamKind } from '../data'
import { readCoursePack, type SourceDoc, type ImportedDoc } from '../courseFiles'
import { courseSources } from '../course'
import Modal from './Modal'
import ImportDialog from './ImportDialog'

const titles: Record<string, string> = {
  photos: 'Practical cell photos',
  questions: 'Practical exam questions',
  reference: 'Practical Histo 1',
  'oral-key': 'Oral sheet: answer key',
  'oral-sheet': 'Oral sheet: questions',
}
function SourceLink({ doc }: { doc: SourceDoc }) {
  const [url, setUrl] = useState(courseSources.find((d) => d.id === doc.id)?.href || '')
  useEffect(() => {
    if (courseSources.some((d) => d.id === doc.id)) return
    let cancelled = false,
      objectUrl = ''
    void get<File>(`histolab.document.${doc.id}`)
      .then((file) => {
        if (file && !cancelled) {
          objectUrl = URL.createObjectURL(file)
          setUrl(objectUrl)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [doc.id])
  return url ? (
    <a
      className="source-open"
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open original ${doc.name}`}
    >
      <span>Open PDF</span>
      <ExternalLink size={13} />
    </a>
  ) : (
    <span className="small-copy">PDF unavailable</span>
  )
}

export default function CourseMaterials({
  items,
  documents,
  onDocuments,
  onChange,
  onPractice,
  notify,
}: {
  items: ExamItem[]
  documents: SourceDoc[]
  onDocuments: (docs: ImportedDoc[]) => Promise<void>
  onChange: (items: ExamItem[]) => Promise<void>
  onPractice: (kind: ExamKind) => void
  notify: (text: string) => void
}) {
  const [tab, setTab] = useState<'sources' | 'items'>('sources')
  const [importing, setImporting] = useState(false),
    [preparing, setPreparing] = useState(false)
  const [edit, setEdit] = useState<ExamItem>(),
    [source, setSource] = useState<SourceDoc>()
  const [deleting, setDeleting] = useState<ExamItem | null>(null)
  const [filter, setFilter] = useState('all'),
    [query, setQuery] = useState(''),
    [page, setPage] = useState(0)
  const [busy, setBusy] = useState(''),
    [error, setError] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const filtered = items.filter(
    (i) =>
      (filter === 'all' || i.kind === filter) &&
      normalize(`${i.prompt} ${i.answer} ${i.source}`).includes(normalize(query)),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const cursor = Math.min(page, pages - 1)
  function prepare(doc?: SourceDoc, item?: ExamItem) {
    setSource(doc)
    setEdit(item)
    setError('')
    setPreparing(true)
  }
  async function importFiles(files: File[]) {
    if (!files.length || busy) return
    setError('')
    setBusy('Checking your course files...')
    try {
      const imported = await readCoursePack(files, setBusy)
      await onDocuments(imported)
      setImporting(false)
      setTab('sources')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The course pack could not be imported.')
    } finally {
      setBusy('')
    }
  }
  async function save(item: ExamItem) {
    const duplicates = items.filter(
      (i) =>
        i.id !== item.id &&
        i.kind === 'questions' &&
        item.kind === 'questions' &&
        normalize(i.prompt) === normalize(item.prompt) &&
        normalize(i.answer) === normalize(item.answer) &&
        ((i.imageSource === item.imageSource && i.imagePage === item.imagePage) ||
          (i.referencePage === item.page && item.sourceRole === 'reference')),
    )
    if (duplicates.length && item.sourceRole === 'reference') {
      notify('This photo question already exists. No duplicate was added.')
      return
    }
    const next = items.filter((i) => !duplicates.some((d) => d.id === i.id))
    await onChange(
      next.some((i) => i.id === item.id)
        ? next.map((i) => (i.id === item.id ? item : i))
        : [...next, item],
    )
    notify(edit ? 'Course item updated.' : 'Your PDF-backed question has been added.')
    setTab('items')
  }
  return (
    <div className="page-enter">
      <div className="page-heading exam-heading">
        <div className="heading-main">
          <div className="eyebrow">
            <span className="eyebrow-line" />
            REFERENCE LIBRARY
          </div>
          <h1>Course materials</h1>
          <p>Your original PDFs, their photographs, and the answers printed on your sheets.</p>
        </div>
        <button
          className="btn btn-outline"
          onClick={() => {
            setImporting(true)
            setError('')
          }}
        >
          <Upload size={15} />
          Import files
        </button>
      </div>
      <div className="source-pack-title">
        <FolderArchive size={22} />
        <div>
          <strong>practical data.zip</strong>
          <p>Original course pack</p>
        </div>
        <span>
          <ShieldCheck size={14} />
          Course PDFs only
        </span>
      </div>
      <div className="mode-tabs library-tabs">
        <button className={tab === 'sources' ? 'selected' : ''} onClick={() => setTab('sources')}>
          <FileText size={15} />
          Source PDFs <span>{documents.length}</span>
        </button>
        <button className={tab === 'items' ? 'selected' : ''} onClick={() => setTab('items')}>
          <BookOpen size={15} />
          Exam items <span>{items.length}</span>
        </button>
      </div>
      {tab === 'sources' ? (
        <>
          <div className="source-list">
            {documents.map((doc) => (
              <div className="source-file" key={doc.id}>
                <span className="source-file-icon">
                  <FileText size={23} />
                </span>
                <div className="source-file-name">
                  <strong>{titles[doc.role || ''] || doc.name}</strong>
                  <small>
                    {doc.name} &middot;{' '}
                    {doc.pages ? `${doc.pages} pages` : `${(doc.size / 1048576).toFixed(1)} MB`}
                  </small>
                </div>
                <SourceLink doc={doc} />
                <button
                  className="icon-button"
                  title="Prepare a question from this PDF"
                  aria-label={`Prepare from ${doc.name}`}
                  onClick={() => prepare(doc)}
                >
                  <Plus size={18} />
                </button>
              </div>
            ))}
          </div>
          <div className="source-guide">
            <div className="eyebrow">HOW YOUR SHEETS ARE USED</div>
            <div className="source-guide-grid">
              <div>
                <span className="source-number">01</span>
                <h3>Original photo labels</h3>
                <p>
                  All 60 pages of the cell-photo sheet are included. The active and inactive nuclei on
                  page 1 are shown separately.
                </p>
              </div>
              <div>
                <span className="source-number">02</span>
                <h3>Matched question plates</h3>
                <p>
                  The 30 reference question plates also appear in the 37-plate exam sheet. Each is
                  included once, with its original pointers.
                </p>
              </div>
              <div>
                <span className="source-number">03</span>
                <h3>Printed answer keys</h3>
                <p>
                  Oral prompts are paired with the answered sheet. The two vessel plates without a
                  printed key are saved for ungraded review.
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="materials-toolbar item-toolbar">
            <div className="item-search">
              <Search size={15} />
              <input
                aria-label="Search exam items"
                placeholder="Find an exam item..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
              />
            </div>
            <select
              aria-label="Filter course items"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value)
                setPage(0)
              }}
            >
              <option value="all">All sections</option>
              {Object.entries(kindNames).map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
            <button className="btn btn-outline" onClick={() => prepare()}>
              <Plus size={14} />
              Add item
            </button>
          </div>
          <div className="material-list">
            {filtered.slice(cursor * 10, cursor * 10 + 10).map((item) => (
              <div key={item.id} className="material-row">
                {item.image ? (
                  <img
                    src={item.thumbnail || item.image}
                    alt="Photo from the source PDF"
                    loading="lazy"
                  />
                ) : (
                  <span className="material-doc">
                    <FileText size={19} />
                  </span>
                )}
                <div className="material-description">
                  <span className="tiny-label">{kindNames[item.kind]}</span>
                  <strong>{item.kind === 'cells' ? item.answer : item.prompt}</strong>
                  <small>
                    {item.source} &middot; p. {item.page}
                    {item.part ? ` / Part ${item.part}` : ''}
                    {item.ungraded ? ' / Review only' : ''}
                  </small>
                </div>
                <button
                  className="icon-button"
                  aria-label={`Edit ${item.id}`}
                  title="Edit course item"
                  onClick={() => prepare(undefined, item)}
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="icon-button delete-action"
                  aria-label={`Remove ${item.id}`}
                  onClick={() => {
                    setDeleting(item)
                    setError('')
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {!filtered.length && <p className="muted-copy">No course items match this search.</p>}
          </div>
          <div className="source-pagination">
            <span>{filtered.length} items</span>
            <div>
              <button
                className="icon-button"
                aria-label="Previous items"
                disabled={!cursor}
                onClick={() => setPage(cursor - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {cursor + 1} / {pages}
              </span>
              <button
                className="icon-button"
                aria-label="Next items"
                disabled={cursor + 1 >= pages}
                onClick={() => setPage(cursor + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          {filtered.length > 0 && (
            <button className="btn btn-primary" onClick={() => onPractice(filtered[0].kind)}>
              Practice this section
              <ArrowRight size={15} />
            </button>
          )}
        </>
      )}
      {importing && (
        <Modal
          title="Import course files"
          eyebrow="LOCAL PDF LIBRARY"
          onClose={() => {
            if (!busy) setImporting(false)
          }}
        >
          <p className="modal-copy">
            Add a ZIP containing your course PDFs, or choose PDFs individually. Only PDF pages can supply
            exam photos.
          </p>
          <input
            type="file"
            multiple
            accept=".zip,.pdf"
            ref={picker}
            className="visually-hidden"
            aria-label="Upload course ZIP or PDFs"
            onChange={(e) => {
              const files = Array.from(e.target.files || [])
              e.target.value = ''
              void importFiles(files)
            }}
          />
          <button
            className="upload-zone course-zip-zone"
            disabled={!!busy}
            onClick={() => picker.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              void importFiles(Array.from(e.dataTransfer.files))
            }}
          >
            {busy ? <LoaderCircle size={28} className="spin" /> : <FileUp size={30} />}
            <strong>{busy || 'Choose your ZIP or PDFs'}</strong>
            <span>{busy ? 'Processing on this device' : 'or drop your files here'}</span>
            <small>ZIP up to 200 MB &middot; PDF up to 80 MB</small>
          </button>
          {error && (
            <p role="alert" className="import-error">
              <X size={14} />
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="btn btn-outline" disabled={!!busy} onClick={() => setImporting(false)}>
              Close
            </button>
          </div>
        </Modal>
      )}
      {preparing && (
        <ImportDialog
          documents={documents}
          existing={edit}
          initialSource={source}
          onSave={save}
          onClose={() => setPreparing(false)}
        />
      )}
      {deleting && (
        <Modal
          title="Remove this exam item?"
          eyebrow="COURSE COLLECTION"
          onClose={() => setDeleting(null)}
        >
          <p className="modal-copy">
            This removes the item from your practice session. Your original PDF and previous results will
            be kept.
          </p>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="btn btn-outline" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button
              className="btn btn-danger"
              onClick={async () => {
                try {
                  await onChange(items.filter((i) => i.id !== deleting.id))
                  setDeleting(null)
                  notify('Exam item removed.')
                } catch {
                  setError('The change could not be saved.')
                }
              }}
            >
              Remove item
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
