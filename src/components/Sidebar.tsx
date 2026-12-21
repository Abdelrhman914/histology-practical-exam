import { useEffect, useRef } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Files,
  History,
  Images,
  MessageSquareText,
  Microscope,
  ScanLine,
  X,
} from 'lucide-react'
import { viewNames, type View } from '../data'
import { publicAsset } from '../utils/publicAsset'

export function BrandMark() {
  return (
    <svg viewBox="0 0 44 44" fill="none" aria-hidden="true" className="brand-mark">
      <g stroke="currentColor" strokeWidth="1.65">
        <path d="M21.5 4.7c5.8-.4 7.9 3.7 10.1 8.8 2.1 4.9 9 8.5 7.2 15-1.5 5.5-7 8.7-13.5 7.3-5.4-1.1-9.5 4.5-15.2.8-5.5-3.4-7.2-8.8-4.5-15.2 2.4-5.8 1.9-12 8.4-15.1 2.2-1.1 4.7-1.6 7.5-1.6Z" />
        <path d="M19.8 9.2c3.7-1.3 6.5.6 7.3 4.7.9 4.3-2 8-6.3 8.1-3.4.1-6.8-2.3-6.6-5.8.1-3.1 2.5-5.9 5.6-7Z" />
        <ellipse cx="12.9" cy="27.9" rx="4.1" ry="5.3" transform="rotate(25 12.9 27.9)" />
        <path d="M26.3 22.1c3.2-2.4 7.1-.8 8.2 2.3 1.4 4-1.4 7.4-5 7.2-3.5-.1-6.8-6.5-3.2-9.5Z" />
      </g>
      <g fill="currentColor">
        <circle cx="21" cy="15.5" r="2.1" />
        <circle cx="12.5" cy="27.2" r="1.4" />
        <circle cx="29.5" cy="26.6" r="1.7" />
      </g>
    </svg>
  )
}

export default function Sidebar({
  view,
  onNavigate,
  open,
  onClose,
  onGuide,
}: {
  view: View
  onNavigate: (view: View) => void
  open: boolean
  onClose: () => void
  onGuide: () => void
}) {
  const panel = useRef<HTMLElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.current?.querySelector<HTMLButtonElement>('.mobile-close')?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab') return
      const buttons = panel.current?.querySelectorAll<HTMLButtonElement>('button')
      if (!buttons?.length) return
      if (e.shiftKey && document.activeElement === buttons[0]) {
        e.preventDefault()
        buttons[buttons.length - 1].focus()
      }
      if (!e.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
        e.preventDefault()
        buttons[0].focus()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', key)
      previous?.focus()
    }
  }, [open])
  const examLinks = [
    { id: 'oral', Icon: MessageSquareText },
    { id: 'cells', Icon: ScanLine },
    { id: 'questions', Icon: Images },
  ] as const
  const libraryLinks = [
    { id: 'materials', Icon: Files },
    { id: 'history', Icon: History },
  ] as const
  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside
        ref={panel}
        className={`sidebar ${open ? 'sidebar-open' : ''}`}
        aria-label="Workspace navigation"
      >
        <button
          className="brand"
          onClick={() => onNavigate('cells')}
          aria-label="HistoLab practical cells home"
        >
          <BrandMark />
          <span>
            HistoLab<span className="brand-sub">EXAM WORKSPACE</span>
          </span>
        </button>
        <button className="mobile-close icon-button" aria-label="Close navigation" onClick={onClose}>
          <X size={20} />
        </button>
        <nav aria-label="Main navigation">
          <div className="nav-label">EXAM SECTIONS</div>
          {examLinks.map(({ id, Icon }) => (
            <button
              key={id}
              aria-label={viewNames[id]}
              title={viewNames[id]}
              onClick={() => onNavigate(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`nav-item ${view === id ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{viewNames[id]}</span>
              {view === id && <ChevronRight size={14} className="nav-chevron" />}
            </button>
          ))}
          <div className="nav-divider" />
          <div className="nav-label">WORKSPACE</div>
          {libraryLinks.map(({ id, Icon }) => (
            <button
              key={id}
              aria-label={viewNames[id]}
              title={viewNames[id]}
              onClick={() => onNavigate(id)}
              aria-current={view === id ? 'page' : undefined}
              className={`nav-item ${view === id ? 'active' : ''}`}
            >
              <Icon size={18} />
              <span>{viewNames[id]}</span>
              {view === id && <ChevronRight size={14} className="nav-chevron" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-plate" aria-hidden="true">
          <div className="plate-overline">
            <span /> LABORATORY PLATE <span />
          </div>
          <img src={publicAsset('/art/microscope.svg')} alt="" />
          <div className="plate-caption">
            <span>Fig. 01</span> Compound microscope
          </div>
        </div>
        <div className="sidebar-foot">
          <button onClick={onGuide}>
            <CircleHelp size={17} />
            Workspace guide
            <ArrowUpRight size={14} />
          </button>
        </div>
      </aside>
    </>
  )
}

export function ModeIcon({ view, size = 16 }: { view: View; size?: number }) {
  const Icon =
    view === 'cells'
      ? Microscope
      : view === 'questions'
        ? Images
        : view === 'oral'
          ? BookOpen
          : view === 'materials'
            ? Files
            : History
  return <Icon size={size} />
}
