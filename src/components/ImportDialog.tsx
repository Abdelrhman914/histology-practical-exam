import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Crop,
  FileText,
  LoaderCircle,
  RotateCcw,
  ScanLine,
  X,
} from 'lucide-react'
import { kindNames, type ExamItem, type ExamKind } from '../data'
import { openSavedPdf, type SourceDoc } from '../courseFiles'
import Modal from './Modal'

type Box = { x: number; y: number; w: number; h: number }
type Point = { x: number; y: number }

async function cropImage(source: string, box: Box | null) {
  const image = new Image()
  image.src = source
  await image.decode()
  const { x, y, w, h } = box || { x: 0, y: 0, w: 1, h: 1 }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * image.naturalWidth))
  canvas.height = Math.max(1, Math.round(h * image.naturalHeight))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Image processing unavailable.')
  ctx.drawImage(
    image,
    x * image.naturalWidth,
    y * image.naturalHeight,
    w * image.naturalWidth,
    h * image.naturalHeight,
    0,
    0,
    canvas.width,
    canvas.height,
  )
  return canvas.toDataURL('image/jpeg', 0.95)
}

export default function ImportDialog({
  existing,
  documents,
  initialSource,
  onSave,
  onClose,
}: {
  existing?: ExamItem
  documents: SourceDoc[]
  initialSource?: SourceDoc
  onSave: (item: ExamItem) => Promise<void>
  onClose: () => void
}) {
  const first =
    initialSource ||
    documents.find((d) => d.id === (existing?.imageDocumentId || existing?.documentId)) ||
    documents[0]
  const [sourceId, setSourceId] = useState(first.id)
  const source = documents.find((d) => d.id === sourceId)!
  const [kind, setKind] = useState<ExamKind>(
    existing?.kind ||
      (first.role?.startsWith('oral')
        ? 'judgement'
        : /question/i.test(first.name)
          ? 'questions'
          : 'cells'),
  )
  const [prompt, setPrompt] = useState(existing?.prompt || '')
  const [answer, setAnswer] = useState(existing?.answer || '')
  const [explanation, setExplanation] = useState(existing?.explanation || '')
  const [role, setRole] = useState<'primary' | 'reference'>(
    existing?.sourceRole || (first.role === 'reference' ? 'reference' : 'primary'),
  )
  const [replace, setReplace] = useState(!existing?.image)
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)
  const [page, setPage] = useState(existing?.imagePage || existing?.page || 1)
  const [rotation, setRotation] = useState(
    first.role === 'photos' || first.role === 'questions' ? 270 : 0,
  )
  const [preview, setPreview] = useState(existing?.image || '')
  const [text, setText] = useState('')
  const [crop, setCrop] = useState<Box | null>(null)
  const [whole, setWhole] = useState(false)
  const [loading, setLoading] = useState(false)
  const [rendering, setRendering] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const start = useRef<Point | null>(null)
  const media = kind === 'cells' || kind === 'questions'
  const needsPage = replace || !media

  useEffect(() => {
    if (!needsPage) return
    let cancelled = false
    let opened: PDFDocumentProxy | undefined
    setLoading(true)
    setPreview('')
    setPdf(null)
    setError('')
    openSavedPdf(source)
      .then((doc) => {
        opened = doc
        if (cancelled) {
          void doc.destroy()
          return
        }
        setPage((p) => Math.min(doc.numPages, Math.max(1, p)))
        setPdf(doc)
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'The source PDF could not be opened.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      if (opened) void opened.destroy()
    }
  }, [source, needsPage])

  useEffect(() => {
    if (!pdf) return
    let cancelled = false
    let task: RenderTask | undefined
    async function render() {
      setRendering(true)
      setPreview('')
      setText('')
      setCrop(null)
      setWhole(false)
      setError('')
      try {
        const current = await pdf!.getPage(page)
        if (cancelled) return
        const angle = (current.rotate + rotation) % 360
        const base = current.getViewport({ scale: 1, rotation: angle })
        const viewport = current.getViewport({
          scale: Math.min(3, 2400 / Math.max(base.width, base.height)),
          rotation: angle,
        })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        task = current.render({ canvasContext: canvas.getContext('2d')!, viewport })
        await task.promise
        if (cancelled) return
        setPreview(canvas.toDataURL('image/jpeg', 0.96))
        const content = await current.getTextContent()
        if (!cancelled)
          setText(
            content.items
              .map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : ''))
              .join('')
              .trim(),
          )
      } catch {
        if (!cancelled)
          setError(
            'This page could not be read. Select another page or a matching page in your reference PDF.',
          )
      } finally {
        if (!cancelled) setRendering(false)
      }
    }
    void render()
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [pdf, page, rotation])

  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return {
      x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    if (needsPage && (!pdf || !preview)) {
      setError('Choose a readable page from your course PDFs.')
      return
    }
    if (media && needsPage && !crop && !whole) {
      setError('Crop the photo, or confirm that the full page contains no answer label.')
      return
    }
    if (kind !== 'cells' && !prompt.trim()) {
      setError('Copy the question or statement from your sheet.')
      return
    }
    if (!answer.trim() || (kind === 'judgement' && !['Right', 'Wrong'].includes(answer))) {
      setError('Enter the exact answer from your sheet.')
      return
    }
    setSaving(true)
    try {
      const image = media
        ? !needsPage && existing
          ? existing.image
          : await cropImage(preview, crop)
        : undefined
      const newImage = media && needsPage
      const keepKey = !!existing && existing.answer === answer.trim()
      await onSave({
        ...existing,
        id: existing?.id || crypto.randomUUID(),
        kind,
        prompt:
          kind === 'cells'
            ? existing?.kind === 'cells'
              ? existing.prompt
              : 'Enter the complete identification label as printed on your practical photo sheet.'
            : prompt.trim(),
        answer: answer.trim(),
        explanation: explanation.trim(),
        source: existing?.source || source.name,
        documentId: existing?.documentId || source.id,
        page: existing?.page || page,
        image,
        thumbnail: newImage ? undefined : existing?.thumbnail,
        imageSource: media ? (newImage ? source.name : existing?.imageSource) : undefined,
        imageDocumentId: media ? (newImage ? source.id : existing?.imageDocumentId) : undefined,
        imagePage: media ? (newImage ? page : existing?.imagePage) : undefined,
        keySource: keepKey ? existing.keySource : existing?.source || source.name,
        keyPage: keepKey ? existing.keyPage : existing?.page || page,
        acceptedAnswers: keepKey ? existing?.acceptedAnswers : undefined,
        ungraded: false,
        sourceRole: role,
        revised: Date.now(),
      })
      onClose()
    } catch {
      setError('This item could not be saved. Check the source page and available device storage.')
      setSaving(false)
    }
  }

  return (
    <Modal
      title={existing ? 'Edit course item' : 'Prepare a course item'}
      eyebrow="PDF SOURCE WORKSPACE"
      onClose={() => {
        if (!saving) onClose()
      }}
      wide
      className="import-modal"
    >
      <p className="import-intro">
        Use the photo and wording from your PDF. No outside images or suggested answers are added.
      </p>
      <form onSubmit={save}>
        <div className="import-grid">
          <div className="import-media">
            <label className="form-field">
              Source PDF
              <select
                aria-label="Source PDF"
                value={sourceId}
                disabled={saving}
                onChange={(e) => {
                  const chosen = documents.find((d) => d.id === e.target.value)
                  setRotation(chosen?.role === 'photos' || chosen?.role === 'questions' ? 270 : 0)
                  setSourceId(e.target.value)
                  setReplace(true)
                  setPage(1)
                  setPreview('')
                  setPdf(null)
                  setError('')
                }}
              >
                {documents.map((d) => (
                  <option value={d.id} key={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            {!needsPage && (
              <div className="field-label">
                <span>Current photo</span>
                <button type="button" className="text-action" onClick={() => setReplace(true)}>
                  <ScanLine size={13} />
                  Replace from PDF
                </button>
              </div>
            )}
            {pdf && (
              <div className="pdf-pager">
                <span>
                  <FileText size={14} />
                  PDF page
                </span>
                <div>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Previous PDF page"
                    disabled={page <= 1}
                    onClick={() => setPage((n) => n - 1)}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={pdf.numPages}
                    aria-label="PDF page number"
                    value={page}
                    onChange={(e) =>
                      setPage(
                        Math.min(pdf.numPages, Math.max(1, Math.trunc(Number(e.target.value)) || 1)),
                      )
                    }
                  />
                  <span>/ {pdf.numPages}</span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Next PDF page"
                    disabled={page >= pdf.numPages}
                    onClick={() => setPage((n) => n + 1)}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            )}
            {loading || rendering ? (
              <div className="preview-loading">
                <LoaderCircle className="spin" size={25} />
                Opening source page...
              </div>
            ) : (
              preview && (
                <div className="crop-frame">
                  <div
                    className="crop-surface"
                    onPointerDown={(e) => {
                      if (!media || !needsPage) return
                      e.preventDefault()
                      e.currentTarget.setPointerCapture(e.pointerId)
                      start.current = point(e)
                      setCrop(null)
                      setWhole(false)
                    }}
                    onPointerMove={(e) => {
                      if (!start.current) return
                      const end = point(e),
                        s = start.current
                      setCrop({
                        x: Math.min(s.x, end.x),
                        y: Math.min(s.y, end.y),
                        w: Math.abs(s.x - end.x),
                        h: Math.abs(s.y - end.y),
                      })
                    }}
                    onPointerUp={() => {
                      start.current = null
                      if (crop && (crop.w < 0.015 || crop.h < 0.015)) setCrop(null)
                    }}
                    onPointerCancel={() => {
                      start.current = null
                    }}
                  >
                    <img src={preview} alt="Source page preview for cropping" draggable={false} />
                    {crop && (
                      <span
                        className="crop-selection"
                        style={{
                          left: `${crop.x * 100}%`,
                          top: `${crop.y * 100}%`,
                          width: `${crop.w * 100}%`,
                          height: `${crop.h * 100}%`,
                        }}
                      />
                    )}
                  </div>
                </div>
              )
            )}
            {media && needsPage && pdf && (
              <>
                <p className="crop-hint">
                  <Crop size={14} />
                  Drag around the photograph, leaving its answer label outside.
                </p>
                <div className="crop-options">
                  <label>
                    <input
                      type="checkbox"
                      checked={whole}
                      onChange={(e) => {
                        setWhole(e.target.checked)
                        setCrop(null)
                      }}
                    />
                    Use the full page
                  </label>
                  {crop && (
                    <button type="button" className="text-action" onClick={() => setCrop(null)}>
                      <RotateCcw size={12} />
                      Reset crop
                    </button>
                  )}
                </div>
              </>
            )}
            {pdf && (
              <>
                <button
                  type="button"
                  className="text-action rotate-source"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                >
                  <RotateCcw size={12} />
                  Rotate page
                </button>
                <details className="page-text">
                  <summary>Text from this page</summary>
                  <p>{text || 'This is a scanned page. Copy the wording shown in the preview.'}</p>
                </details>
              </>
            )}
            <div className="source-tip">
              <FileText size={15} />
              <p>
                For a clearer version, select the matching page in Practical Histo 1. Replacing a photo
                keeps the original answer label.
              </p>
            </div>
          </div>
          <div className="import-fields">
            <label className="form-field">
              Exam section
              <select
                aria-label="Exam section"
                value={kind}
                disabled={!!existing}
                onChange={(e) => {
                  setKind(e.target.value as ExamKind)
                  setAnswer('')
                }}
              >
                {Object.entries(kindNames).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            {kind === 'questions' && (
              <label className="form-field">
                Question source
                <select
                  aria-label="Question source"
                  value={role}
                  onChange={(e) => setRole(e.target.value as typeof role)}
                >
                  <option value="primary">Practical cells exam questions</option>
                  <option value="reference">Practical Histo 1 (supplementary)</option>
                </select>
              </label>
            )}
            {kind !== 'cells' && (
              <label className="form-field">
                {kind === 'judgement' ? 'Statement' : 'Question'}
                <textarea
                  aria-label="Printed question"
                  rows={3}
                  maxLength={3000}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Copy the wording from your sheet..."
                />
              </label>
            )}
            <label className="form-field">
              {kind === 'judgement' ? 'Correct response' : 'Exact answer'}
              {kind === 'judgement' ? (
                <select
                  aria-label="Correct response"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                >
                  <option value="">Choose the printed response...</option>
                  <option>Right</option>
                  <option>Wrong</option>
                </select>
              ) : (
                <input
                  aria-label="Exact answer"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  maxLength={600}
                  placeholder="Answer as printed on your sheet"
                />
              )}
              <small>Use the original spelling and word order.</small>
            </label>
            <label className="form-field">
              Explanation <span className="optional">(optional)</span>
              <textarea
                rows={2}
                value={explanation}
                maxLength={2500}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="A correction from your answer sheet..."
              />
            </label>
            <div className="source-readout">
              <span className="tiny-label">ANSWER SOURCE</span>
              <p>
                {existing?.keySource || existing?.source || source.name}
                <br />
                Page {existing?.keyPage || existing?.page || page}
              </p>
            </div>
          </div>
        </div>
        {error && (
          <p className="import-error" role="alert">
            <X size={15} />
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={loading || rendering || saving || (needsPage && !pdf)}
            type="submit"
          >
            {saving ? <LoaderCircle size={14} className="spin" /> : <Check size={14} />}{' '}
            {existing ? 'Save changes' : 'Add to exam'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
