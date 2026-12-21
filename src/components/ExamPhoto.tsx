import { useState } from 'react'
import { Expand, Focus, LoaderCircle, Maximize2, Microscope, Minus, Plus, RefreshCw } from 'lucide-react'
import { twoDigits, type ExamItem } from '../data'
import Modal from './Modal'

export function sourceName(name: string) {
  return name === 'practical photos of the cells .pdf'
    ? 'Practical cell photos'
    : name === 'practical cells exam questions .pdf'
      ? 'Practical questions'
      : name === 'PRACTICAL HISTO 1.pdf'
        ? 'Practical Histo 1'
        : name
}

export default function ExamPhoto({
  item,
  number,
  expanded,
  onExpand,
  onReady,
}: {
  item: ExamItem
  number: number
  expanded: boolean
  onExpand: (value: boolean) => void
  onReady: () => void
}) {
  const [zoom, setZoom] = useState(1),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0),
    [loaded, setLoaded] = useState(false)
  const source = sourceName(item.imageSource || item.source),
    page = item.imagePage || item.page
  const src =
    attempt && item.image?.includes('/course/') ? `${item.image}?retry=${attempt}` : item.image
  return (
    <section className="viewer-panel" aria-label="Specimen viewer">
      <div className="viewer-heading">
        <span>
          <Microscope size={18} />
          Specimen viewer
        </span>
        <button
          className="expand-button"
          disabled={!loaded}
          onClick={() => {
            setZoom(1)
            onExpand(true)
          }}
        >
          <Expand size={14} />
          Expand
        </button>
      </div>
      <div className="micrograph-stage">
        <img
          key={attempt}
          className="slide-image"
          src={src}
          alt={`Course specimen ${number}`}
          draggable={false}
          onLoad={() => {
            setLoaded(true)
            onReady()
          }}
          onError={() => setFailed(true)}
          onDoubleClick={() => onExpand(true)}
        />
        {!loaded && (
          <div className="source-loading">
            {failed ? (
              <>
                <span>The course photo could not be loaded.</span>
                <button
                  className="btn btn-outline"
                  onClick={() => {
                    setFailed(false)
                    setAttempt((n) => n + 1)
                  }}
                >
                  <RefreshCw size={14} />
                  Retry photo
                </button>
              </>
            ) : (
              <>
                <LoaderCircle size={20} className="spin" />
                Opening course photo...
              </>
            )}
          </div>
        )}
        <i className="view-corner corner-tl" />
        <i className="view-corner corner-tr" />
        <i className="view-corner corner-bl" />
        <i className="view-corner corner-br" />
      </div>
      <div className="viewer-caption">
        <div>
          <span className="figure-label">FIG. {twoDigits(number)}</span>
          <span className="caption-divider" />
          <span>
            {source} &middot; p. {page}
          </span>
        </div>
        <span className="magnification">
          <Focus size={13} />
          Course PDF
        </span>
      </div>
      {expanded && (
        <Modal
          wide
          title={`Specimen ${twoDigits(number)}`}
          eyebrow="MICROSCOPE VIEW"
          className="image-modal"
          onClose={() => onExpand(false)}
        >
          <div className="expanded-stage">
            <div style={{ width: `${zoom * 100}%` }}>
              <img className="slide-image" src={src} alt={`Enlarged course specimen ${number}`} />
            </div>
          </div>
          <div className="image-tools">
            <span>
              {source} &middot; p. {page}
            </span>
            <div>
              <button
                className="icon-button"
                aria-label="Zoom out"
                disabled={zoom <= 1}
                onClick={() => setZoom((z) => Math.max(1, z - 0.5))}
              >
                <Minus size={15} />
              </button>
              <span>{Math.round(zoom * 100)}%</span>
              <button
                className="icon-button"
                aria-label="Zoom in"
                disabled={zoom >= 3}
                onClick={() => setZoom((z) => Math.min(3, z + 0.5))}
              >
                <Plus size={15} />
              </button>
              <button className="icon-button" aria-label="Fit image" onClick={() => setZoom(1)}>
                <Maximize2 size={14} />
              </button>
            </div>
          </div>
          <p className="small-copy">The exam timer is paused while you inspect this photo.</p>
        </Modal>
      )}
    </section>
  )
}
