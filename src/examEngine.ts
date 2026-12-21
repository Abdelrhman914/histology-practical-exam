import {
  kindNames,
  normalizeAnswer,
  readLocal,
  writeLocal,
  type ExamItem,
  type ExamKind,
  type ResponseRecord,
  type Result,
} from './data'

export type Outcome = 'right' | 'wrong' | 'ungraded'
export type PaperMarks = Record<string, 'right' | 'wrong'>
export type Learning = Record<string, { seenAt: number; outcome?: Outcome; markedAt?: number }>
export interface Station {
  id: string
  items: ExamItem[]
}
export interface Mix {
  missed: number
  unseen: number
  refreshers: number
  seen: number
}
export interface ExamPlan {
  stations: Station[]
  count: number
  mix: Mix
}
export interface ExamSession {
  id: string
  signature: string
  phase: 'running' | 'marking' | 'complete'
  stations: string[][]
  cursor: number
  markingCursor: number
  remaining: number
  paused: boolean
  draft: string
  responses: Record<string, ResponseRecord>
  marks: PaperMarks
  startedAt: string
  endedAt?: string
  result?: Result
}

export const sessionKey = (kind: ExamKind) => `histolab.exam.v3.${kind}`
const learningKey = (kind: ExamKind) => `histolab.learning.v3.${kind}`

export function groupStations(items: ExamItem[], kind: ExamKind): Station[] {
  if (kind !== 'questions') return items.map((item) => ({ id: item.id, items: [item] }))
  const groups = new Map<string, Station>()
  for (const item of items) {
    const key =
      item.plateId ||
      `${item.imageDocumentId || item.documentId}:${item.imagePage || item.page}:${item.image || item.id}`
    if (!groups.has(key)) groups.set(key, { id: item.plateId || item.id, items: [] })
    groups.get(key)!.items.push(item)
  }
  return [...groups.values()].map((s) => ({
    ...s,
    items: s.items.sort((a, b) => (a.part || 0) - (b.part || 0)),
  }))
}

export function availableLengths(stations: Station[]) {
  return stations.map((_, index) => index + 1)
}

export function loadLearning(kind: ExamKind, items: ExamItem[], history: Result[]): Learning {
  const memory = readLocal<Learning>(learningKey(kind), {}) || {}
  const bank = new Map(items.map((item) => [item.id, item]))
  // Older completed sessions remain useful after upgrading from immediate-feedback practice.
  for (const result of history) {
    const date = Date.parse(result.date)
    if (!Number.isFinite(date)) continue
    for (const row of result.rows) {
      const it = bank.get(row.id)
      if (!it || (it.revised || 0) > date || (memory[row.id]?.markedAt || 0) >= date) continue
      memory[row.id] = {
        seenAt: Math.max(memory[row.id]?.seenAt || 0, date),
        markedAt: date,
        outcome: row.ungraded ? 'ungraded' : row.correct ? 'right' : 'wrong',
      }
    }
  }
  for (const item of items)
    if (memory[item.id] && (item.revised || 0) > memory[item.id].seenAt) delete memory[item.id]
  return memory
}

export function rememberShown(kind: ExamKind, rows: ExamItem[], memory: Learning) {
  const time = Date.now(),
    next = { ...memory }
  for (const row of rows) next[row.id] = { ...next[row.id], seenAt: time }
  writeLocal(learningKey(kind), next)
  return next
}

export function rememberResult(kind: ExamKind, result: Result, memory: Learning) {
  const time = Date.parse(result.date),
    next = { ...memory }
  for (const row of result.rows) {
    if ((next[row.id]?.markedAt || 0) > time) continue
    next[row.id] = {
      seenAt: Math.max(next[row.id]?.seenAt || 0, time),
      markedAt: time,
      outcome: row.ungraded ? 'ungraded' : row.correct ? 'right' : 'wrong',
    }
  }
  writeLocal(learningKey(kind), next)
  return next
}

export function updateResultCorrection(kind: ExamKind, result: Result) {
  const memory = readLocal<Learning>(learningKey(kind), {}) || {}
  const session = readLocal<ExamSession | null>(sessionKey(kind), null)
  if (session?.result?.id === result.id) writeLocal(sessionKey(kind), { ...session, result })
  return rememberResult(kind, result, memory)
}

function seededRandom(seed: number) {
  let n = seed >>> 0
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    return n / 4294967296
  }
}

const emptyMix = (): Mix => ({ missed: 0, unseen: 0, refreshers: 0, seen: 0 })
function mixFor(items: ExamItem[], memory: Learning) {
  const mix = emptyMix()
  for (const row of items) {
    const entry = memory[row.id]
    if (!entry) mix.unseen++
    else if (entry.outcome === 'wrong') mix.missed++
    else if (entry.outcome === 'right') mix.refreshers++
    else mix.seen++
  }
  return mix
}

interface Candidate {
  ids: number[]
  mix: Mix
  score: number
}

export function selectExam(
  stations: Station[],
  size: number,
  memory: Learning,
  seed: number,
): ExamPlan | null {
  // The exam length always counts stations: slides for cells, questions for oral,
  // and photos for the written practical. A station is never split across exams.
  if (!Number.isInteger(size) || size < 1 || size > stations.length) return null
  const random = seededRandom(seed)
  const reminderGoal = size >= 8 ? 2 : size >= 3 ? 1 : 0
  const table = Array.from({ length: size + 1 }, () => new Map<number, Candidate>())
  table[0].set(0, { ids: [], mix: emptyMix(), score: 0 })

  // Whole-plate subset selection: never split a photo's questions to satisfy a count.
  stations.forEach((station, index) => {
    const weight = 1
    const m = mixFor(station.items, memory)
    const oldest = Math.min(...station.items.map((q) => memory[q.id]?.seenAt || Date.now()))
    const priority =
      m.missed * 1000 +
      m.unseen * 100 +
      m.seen * 4 +
      Math.min(365, Math.max(0, (Date.now() - oldest) / 86400000)) * 0.002 +
      random() * 0.6
    for (let length = size - weight; length >= 0; length--) {
      for (const c of table[length].values()) {
        const mix = {
          missed: c.mix.missed + m.missed,
          unseen: c.mix.unseen + m.unseen,
          refreshers: c.mix.refreshers + m.refreshers,
          seen: c.mix.seen + m.seen,
        }
        const state =
          Math.min(reminderGoal, mix.refreshers) * 4 +
          Number(mix.unseen > 0) * 2 +
          Number(mix.missed > 0)
        const score = c.score + priority,
          prior = table[length + weight].get(state)
        if (!prior || score > prior.score)
          table[length + weight].set(state, { ids: [...c.ids, index], mix, score })
      }
    }
  })
  const utility = (c: Candidate) =>
    Number(c.mix.missed > 0) * 1e9 +
    Number(c.mix.unseen > 0) * 1e8 +
    Math.min(reminderGoal, c.mix.refreshers) * 1e6 +
    c.score
  const best = [...table[size].values()].sort((a, b) => utility(b) - utility(a))[0]
  if (!best) return null
  const selected = best.ids
    .map((i) => ({ station: stations[i], order: random() }))
    .sort((a, b) => a.order - b.order)
    .map((e) => e.station)
  return { stations: selected, count: selected.reduce((n, s) => n + s.items.length, 0), mix: best.mix }
}

export function stationSeconds(kind: ExamKind) {
  return kind === 'cells' || kind === 'questions' ? 60 : 0
}

export function gradeTyped(item: ExamItem, raw: string, timedOut = false): ResponseRecord {
  const given = raw.trim()
  return {
    given,
    correct:
      !item.ungraded &&
      !!given &&
      [item.answer, ...(item.acceptedAnswers || [])].some(
        (label) => normalizeAnswer(label) === normalizeAnswer(given),
      ),
    timedOut,
    ungraded: !!item.ungraded,
  }
}

export function restoreExam(kind: ExamKind, signature: string, items: ExamItem[]): ExamSession | null {
  const s = readLocal<(ExamSession & { timing?: string }) | null>(sessionKey(kind), null)
  if (
    !s ||
    s.signature !== signature ||
    !Array.isArray(s.stations) ||
    !s.stations.length ||
    !s.responses ||
    !s.marks ||
    !['running', 'marking', 'complete'].includes(s.phase)
  )
    return null
  const ids = new Set(items.map((q) => q.id)),
    selected = s.stations.flat()
  if (
    !s.stations.every((g) => Array.isArray(g) && g.length && g.every((id) => ids.has(id))) ||
    new Set(selected).size !== selected.length ||
    s.cursor < 0 ||
    s.cursor >= s.stations.length ||
    !Number.isInteger(s.cursor)
  )
    return null
  if (s.phase === 'complete' && !s.result) return null
  const { timing, ...saved } = s
  const duration = stationSeconds(kind)
  // Keep time already spent when resuming a slide saved under the old per-question rule.
  const oldExtra =
    kind === 'questions' && timing === 'per-question' ? (s.stations[s.cursor].length - 1) * duration : 0
  const remaining = Math.max(0, Math.min(duration, Math.ceil(s.remaining || 0) - oldExtra))
  return { ...saved, paused: s.phase === 'running', remaining }
}

export function makeResult(kind: ExamKind, s: ExamSession, byId: Map<string, ExamItem>): Result {
  const paper = kind === 'questions'
  return {
    id: s.id,
    date: s.endedAt || new Date().toISOString(),
    title: kindNames[kind],
    collection: 'Course PDFs',
    kind,
    method: paper ? 'paper' : 'onscreen',
    stationCount: s.stations.length,
    rows: s.stations.flatMap((ids, station) =>
      ids.map((id, part) => {
        const q = byId.get(id)!
        const recorded = s.responses[id]
        return {
          id,
          prompt: q.prompt,
          expected: q.answer,
          explanation: q.explanation,
          ungraded: !!q.ungraded,
          given: paper ? '' : recorded?.given || '',
          correct: !q.ungraded && (paper ? s.marks[id] === 'right' : !!recorded?.correct),
          timedOut: !!recorded?.timedOut,
          station: station + 1,
          part: part + 1,
          selfMarked: paper && !q.ungraded,
          image: q.thumbnail?.includes('/course/') ? q.thumbnail : undefined,
          source: q.keySource || q.source,
          page: q.keyPage || q.page,
        }
      }),
    ),
  }
}
