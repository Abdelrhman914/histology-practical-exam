export type ExamKind = 'cells' | 'questions' | 'judgement' | 'names'
export type View = 'cells' | 'questions' | 'oral' | 'materials' | 'history'

export interface ExamItem {
  id: string
  kind: ExamKind
  prompt: string
  answer: string
  explanation: string
  source: string
  image?: string
  documentId: string
  imageDocumentId?: string
  thumbnail?: string
  keyPage?: number
  keySource?: string
  referencePage?: number
  plateId?: string
  part?: number
  partCount?: number
  ungraded?: boolean
  acceptedAnswers?: string[]
  magnification?: string
  stain?: string
  page?: number
  imageSource?: string
  imagePage?: number
  sourceRole?: 'primary' | 'reference'
  revised?: number
}

export interface ResponseRecord {
  given: string
  correct: boolean
  timedOut: boolean
  ungraded?: boolean
}

export interface ReviewRow extends ResponseRecord {
  id: string
  prompt: string
  expected: string
  explanation: string
  manualCorrection?: boolean
  station?: number
  part?: number
  selfMarked?: boolean
  image?: string
  source?: string
  page?: number
}

export interface Result {
  id: string
  date: string
  title: string
  collection: string
  rows: ReviewRow[]
  kind?: ExamKind
  method?: 'paper' | 'onscreen'
  stationCount?: number
}

export const viewNames: Record<View, string> = {
  cells: 'Practical cells',
  questions: 'Practical questions',
  oral: 'Oral sheet',
  materials: 'Course materials',
  history: 'Session history',
}

export const kindNames: Record<ExamKind, string> = {
  cells: 'Practical cells',
  questions: 'Practical questions',
  judgement: 'Right or wrong',
  names: 'Scientific names',
}

export const normalize = (value: string) =>
  value
    .trim()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase()
export const normalizeAnswer = (value: string) => normalize(value).replace(/\s/g, '')
export const twoDigits = (value: number) => String(value).padStart(2, '0')
export function getBank(items: ExamItem[], kind: ExamKind) {
  const filtered = items.filter((item) => item.kind === kind)
  if (kind !== 'questions') return filtered
  const seen = new Set<string>()
  return [...filtered]
    .sort((a, b) => Number(a.sourceRole === 'reference') - Number(b.sourceRole === 'reference'))
    .filter((item) => {
      const key = `${item.plateId || ''}|${normalize(item.prompt)}|${normalize(item.answer)}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export function readLocal<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key)
    return v ? (JSON.parse(v) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeLocal(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* Practice remains available if browser storage is full. */
  }
}
