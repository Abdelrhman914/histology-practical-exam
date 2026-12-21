import { test, expect, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'
import type { ExamItem, ExamKind, Result } from '../src/data'
import type { SourceDoc } from '../src/courseFiles'
import {
  availableLengths,
  gradeTyped,
  groupStations,
  makeResult,
  selectExam,
  type ExamSession,
  type Learning,
} from '../src/examEngine'
const bank = JSON.parse(readFileSync('src/course/bank.json', 'utf8')) as ExamItem[]
const sources = JSON.parse(readFileSync('src/course/sources.json', 'utf8')) as SourceDoc[]
const byId = new Map(bank.map((i) => [i.id, i]))
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:5173'
test.use({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' })
test('all practical question photos and thumbnails are present', () => {
  const questions = bank.filter((item) => item.kind === 'questions')
  expect(
    questions.every(
      (item) =>
        !!item.image &&
        !!item.thumbnail &&
        existsSync(join('public', item.image.replace(/^\/+/, ''))) &&
        existsSync(join('public', item.thumbnail.replace(/^\/+/, ''))),
    ),
  ).toBeTruthy()
})
test('typed answers ignore letter case and spaces but still require correct spelling', () => {
  const item = bank.find((question) => question.id === 'identification-02')!
  expect(gradeTyped(item, 'emofheterochromaticnucleus').correct).toBeTruthy()
  expect(gradeTyped(item, '  EM OF HETEROCHROMATIC   NUCLEUS  ').correct).toBeTruthy()
  expect(gradeTyped(item, 'EM of Heterochromatic nucelus').correct).toBeFalsy()
})
const nav = (p: Page, name: string) =>
  p.getByRole('navigation').getByRole('button', { name, exact: true }).click()
const state = (p: Page, kind: ExamKind) =>
  p.evaluate(
    (k) => JSON.parse(localStorage.getItem(`histolab.exam.v3.${k}`) || 'null') as ExamSession | null,
    kind,
  )
async function start(p: Page, n: number, paper = false) {
  await p.locator('#exam-length').fill(String(n))
  await p.getByRole('button', { name: 'Start exam', exact: true }).click()
  if (paper) {
    await p.getByLabel('I have my paper and pen ready.').check()
    await p.getByRole('button', { name: 'Start paper exam', exact: true }).click()
  }
  await expect(p.locator('.exam-run-header')).toBeVisible()
  await expect(p.locator('.source-loading')).toHaveCount(0)
}
async function answer(p: Page, kind: ExamKind, correct: boolean) {
  const s = (await state(p, kind))!
  const item = byId.get(s.stations[s.cursor][0])!
  if (kind === 'judgement')
    await p
      .getByRole('button', {
        name: correct ? item.answer : item.answer === 'Right' ? 'Wrong' : 'Right',
        exact: true,
      })
      .click()
  else
    await p
      .getByLabel('Your answer', { exact: true })
      .fill(correct ? `  ${item.answer.toUpperCase()}  ` : 'Not the course label')
  await p
    .getByRole('button', {
      name: s.cursor === s.stations.length - 1 ? 'Finish exam' : 'Save and continue',
      exact: true,
    })
    .click()
}

test('setup waits for Start, enforces the count, and reports typed right and wrong answers only at the end', async ({
  page,
}) => {
  const remote: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(base).origin)
      remote.push(r.url())
  })
  await page.clock.install()
  await page.goto(base)
  await expect(page.getByRole('button', { name: 'Start exam', exact: true })).toBeVisible()
  await page.clock.fastForward(180000)
  expect(await state(page, 'cells')).toBeNull()
  await expect(page.locator('.time-value')).toHaveCount(0)
  await expect(page.locator('.micrograph-stage')).toHaveCount(0)
  for (const n of ['0', '62', '1.5', '']) {
    await page.locator('#exam-length').fill(n)
    await expect(page.getByRole('button', { name: 'Start exam', exact: true })).toBeDisabled()
  }
  await start(page, 2)
  await expect(page.locator('.micrograph-stage img')).toBeVisible()
  await expect(page.locator('#exam-answer')).toBeVisible()
  await expect(page.locator('.grouped-questions')).toHaveCount(0)
  await page.getByRole('button', { name: 'Save and continue', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Enter an answer')
  await answer(page, 'cells', true)
  await expect(page.locator('.feedback-key,.review-score,.printed-key')).toHaveCount(0)
  await answer(page, 'cells', false)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Exam results')
  await expect(page.locator('.review-score h3')).toHaveText('1 / 2')
  await expect(page.locator('.review-row')).toHaveCount(2)
  await expect.poll(() =>
    page.locator('.review-thumb').first().evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBeGreaterThan(0)
  const completed = (await state(page, 'cells'))!
  const originallyRight = completed.stations[0][0]
  await page.getByRole('button', { name: 'Wrong 1', exact: true }).click()
  await expect(page.locator('.review-row')).toHaveCount(1)
  await expect(page.locator('.review-content .answer-line.expected')).toContainText('Course key')
  const originallyWrongRow = page.locator('.review-row').first()
  const originallyWrong = await originallyWrongRow.getAttribute('data-question-id')
  await originallyWrongRow
    .getByRole('button', { name: /Mark question \d+ as correct/ })
    .click()
  await expect(page.locator('.review-score h3')).toHaveText('2 / 2')
  await expect(page.locator('.result-manual-note')).toHaveText('Manually corrected')
  await expect(page.locator('.toast')).toContainText('Result updated')
  await page.getByRole('button', { name: 'Dismiss notification' }).click()
  let saved = (await state(page, 'cells'))!
  expect(saved.result?.rows.find((row) => row.id === originallyWrong)).toMatchObject({
    correct: true,
    manualCorrection: true,
  })
  let memory = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('histolab.learning.v3.cells')!),
  )
  expect(memory[originallyWrong!].outcome).toBe('right')
  expect(remote).toEqual([])
  await nav(page, 'Session history')
  await page.locator('.history-row').click()
  await expect(page.getByRole('dialog')).toContainText('100% accuracy')
  await page
    .locator(`.review-row[data-question-id="${originallyRight}"]`)
    .getByRole('button', { name: /Mark question \d+ as incorrect/ })
    .click()
  await expect(page.getByRole('dialog')).toContainText('50% accuracy')
  await expect(page.locator('.toast')).toContainText('Result updated')
  saved = (await state(page, 'cells'))!
  expect(saved.result?.rows.find((row) => row.id === originallyRight)).toMatchObject({
    correct: false,
    manualCorrection: true,
  })
  memory = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('histolab.learning.v3.cells')!),
  )
  expect(memory[originallyRight].outcome).toBe('wrong')
  await page.reload()
  await nav(page, 'Practical cells')
  await expect(page.locator('.review-score h3')).toHaveText('1 / 2')
  await nav(page, 'Session history')
  await page.locator('.history-row').click()
  await expect(page.getByRole('dialog')).toContainText('50% accuracy')
})

test('cell deadlines save drafts, paused exams restore safely, and untouched future questions remain unseen', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(base)
  await start(page, 4)
  let s = (await state(page, 'cells'))!
  const ids = s.stations.flat()
  await page.getByLabel('Your answer', { exact: true }).fill(byId.get(ids[0])!.answer)
  await page.clock.fastForward(22000)
  await page.getByRole('button', { name: 'Pause timer', exact: true }).click()
  s = (await state(page, 'cells'))!
  expect(s.remaining).toBeGreaterThan(0)
  expect(s.remaining).toBeLessThan(60)
  await page.clock.fastForward(120000)
  expect((await state(page, 'cells'))!.remaining).toBe(s.remaining)
  await page.reload()
  await expect(page.locator('.paused-exam')).toBeVisible()
  await page.getByRole('button', { name: 'Resume exam', exact: true }).click()
  await expect(page.locator('#exam-answer')).toHaveValue(byId.get(ids[0])!.answer)
  await expect(page.locator('.source-loading')).toHaveCount(0)
  await page.clock.fastForward(s.remaining * 1000 + 300)
  await expect(page.locator('.question-kicker')).toContainText('02')
  expect((await state(page, 'cells'))!.responses[ids[0]]).toMatchObject({
    correct: true,
    timedOut: true,
  })
  await page.getByRole('button', { name: 'Expand', exact: true }).click()
  const t = (await state(page, 'cells'))!.remaining
  await page.clock.fastForward(61000)
  expect((await state(page, 'cells'))!.remaining).toBe(t)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'End exam', exact: true }).click()
  await page.getByRole('button', { name: 'Finish now', exact: true }).click()
  await expect(page.locator('.review-score h3')).toHaveText('1 / 2')
  const memory = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('histolab.learning.v3.cells')!),
  )
  expect(memory[ids[1]].outcome).toBe('wrong')
  expect(memory[ids[2]]).toBeUndefined()
  expect(memory[ids[3]]).toBeUndefined()
})

test('the next exam includes missed items, unseen questions, and two correct reminders without duplicates', async ({
  page,
}) => {
  await page.goto(base)
  await start(page, 6)
  const first = (await state(page, 'cells'))!.stations.flat()
  for (let i = 0; i < 6; i++) await answer(page, 'cells', i >= 2)
  await expect(page.locator('.review-score h3')).toHaveText('4 / 6')
  await page.getByRole('button', { name: 'Set up next exam', exact: true }).click()
  await page.locator('#exam-length').fill('8')
  await expect(page.locator('.mix-breakdown')).toContainText('2 to retry')
  await expect(page.locator('.mix-breakdown')).toContainText('4 unseen')
  await expect(page.locator('.mix-breakdown')).toContainText('2 reminders')
  await page.getByRole('button', { name: 'Start exam', exact: true }).click()
  const next = (await state(page, 'cells'))!.stations.flat()
  expect(new Set(next).size).toBe(8)
  expect(next).toContain(first[0])
  expect(next).toContain(first[1])
  expect(next.filter((id) => first.slice(2).includes(id))).toHaveLength(2)
  expect(next.filter((id) => !first.includes(id))).toHaveLength(4)
})

test('practical questions count photos; each brings all its questions and is marked after a one-minute slide', async ({
  page,
}) => {
  test.setTimeout(120000)
  await page.clock.install()
  await page.goto(base + '/#/questions')
  await expect(page.locator('.micrograph-stage,.grouped-questions,.printed-key')).toHaveCount(0)
  await expect(page.getByLabel('Number of photos', { exact: true })).toHaveValue('10')
  await expect(page.getByRole('combobox', { name: 'Count exam length by' })).toHaveCount(0)
  await expect(page.locator('.count-explainer')).toContainText(
    'Each photo stays on screen for one minute',
  )
  for (const n of ['0', '38', '2.5', '']) {
    await page.locator('#exam-length').fill(n)
    await expect(page.getByRole('button', { name: 'Start exam', exact: true })).toBeDisabled()
  }
  await page.locator('#exam-length').fill('6')
  await expect(page.getByLabel('Number of photos', { exact: true })).toHaveValue('6')
  await page.getByRole('button', { name: 'Start exam', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('separate sheet')
  await expect(page.getByRole('dialog')).toContainText('6 photos')
  await expect(page.getByRole('dialog')).toContainText(
    '60 seconds per slide to answer all its questions',
  )
  await expect(page.getByRole('button', { name: 'Start paper exam', exact: true })).toBeDisabled()
  await page.clock.fastForward(120000)
  expect(await state(page, 'questions')).toBeNull()
  await page.getByLabel('I have my paper and pen ready.').check()
  await page.getByRole('button', { name: 'Start paper exam', exact: true }).click()
  const s = (await state(page, 'questions'))!
  expect(s.stations).toHaveLength(6)
  const examIds = s.stations.flat()
  expect(examIds.length).toBeGreaterThanOrEqual(12)
  await expect(page.locator('.exam-run-header')).toContainText('6 photos')
  await expect(page.locator('.exam-run-header')).toContainText(`${examIds.length} questions`)
  for (const [i, ids] of s.stations.entries()) {
    await expect(page.locator('.source-loading')).toHaveCount(0)
    await expect(page.locator('.grouped-questions li')).toHaveCount(ids.length)
    await expect(
      page.locator(
        '.answer-panel input,.answer-panel textarea,.mark-choices,.printed-key,.feedback-key',
      ),
    ).toHaveCount(0)
    const q = byId.get(ids[0])!
    expect(ids).toEqual(
      bank
        .filter((item) => item.kind === 'questions' && item.plateId === q.plateId)
        .map((item) => item.id),
    )
    await expect(page.locator('.grouped-questions li p')).toHaveText(
      ids.map((id) => byId.get(id)!.prompt),
    )
    await expect(page.locator('.time-value')).toHaveText('01:00')
    if (i === 0) {
      await page.clock.fastForward(59000)
      expect((await state(page, 'questions'))!.cursor).toBe(0)
      await expect(page.locator('.grouped-questions li')).toHaveCount(ids.length)
      await page.clock.fastForward(1300)
      await expect(page.locator('.question-kicker')).toContainText('PHOTO 02')
    } else
      await page
        .getByRole('button', {
          name: i === s.stations.length - 1 ? 'Finish exam' : 'Next photo',
          exact: true,
        })
        .click()
  }
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mark your paper')
  await expect(page.locator('.review-score')).toHaveCount(0)
  let right = 0,
    wrong = 0,
    ungraded = 0
  for (const [i, ids] of s.stations.entries()) {
    const next = page.getByRole('button', {
      name: i === s.stations.length - 1 ? 'Save marks and see results' : 'Next photo',
      exact: true,
    })
    if (ids.some((id) => !byId.get(id)!.ungraded)) await expect(next).toBeDisabled()
    for (const [j, id] of ids.entries()) {
      const row = page.locator(`.mark-row[data-question-id="${id}"]`)
      if (byId.get(id)!.ungraded) {
        ungraded++
        await expect(row).toContainText('not scored')
        await expect(row.getByRole('button')).toHaveCount(0)
        continue
      }
      const correct = (right + wrong) % 2 === 0
      await expect(row.locator('.printed-key strong')).toHaveText(byId.get(id)!.answer)
      await row
        .getByRole('button', { name: `Question ${j + 1}: ${correct ? 'right' : 'wrong'}`, exact: true })
        .click()
      if (correct) right++
      else wrong++
    }
    if (i === 0) {
      await page.reload()
      await expect(page.locator('.marking-sheet')).toBeVisible()
    }
    await next.click()
  }
  await expect(page.locator('.review-score h3')).toHaveText(`${right} / ${right + wrong}`)
  await expect(page.locator('.score-info')).toContainText('Self-marked paper exam')
  expect(right + wrong + ungraded).toBe(examIds.length)
  await page.getByRole('button', { name: `Wrong ${wrong}`, exact: true }).click()
  await expect(page.locator('.review-row')).toHaveCount(wrong)
  await expect(page.locator('.self-mark-line')).toHaveCount(wrong)
  await page
    .locator('.review-row')
    .first()
    .getByRole('button', { name: /Mark question \d+ as correct/ })
    .click()
  await expect(page.locator('.review-score h3')).toHaveText(`${right + 1} / ${right + wrong}`)
  await expect(page.locator('.result-manual-note')).toBeVisible()
})

test('paper photo count fixes the exam duration, even with a legacy timing preference', async ({
  page,
}) => {
  await page.clock.install()
  await page.addInitScript(() =>
    localStorage.setItem(
      'histolab.exam-config.v4.questions',
      JSON.stringify({ size: 2, unit: 'questions', timing: 'per-question' }),
    ),
  )
  await page.goto(base + '/#/questions')
  await expect(page.getByLabel('Number of photos', { exact: true })).toHaveValue('2')
  await expect(page.getByRole('combobox', { name: 'Count exam length by' })).toHaveCount(0)
  await expect(page.getByRole('combobox', { name: 'Photo timing' })).toHaveCount(0)
  await expect(page.locator('.start-caption')).toContainText('Up to 2 min.')
  await start(page, 2, true)
  const s = (await state(page, 'questions'))!
  expect(s.stations).toHaveLength(2)
  await expect(page.locator('.time-value')).toHaveText('01:00')
  await page.clock.fastForward(60200)
  await expect(page.locator('.question-kicker')).toContainText('02 OF 02')
  await expect(page.locator('.source-loading')).toHaveCount(0)
  await page.clock.fastForward(60200)
  await expect(page.locator('.marking-workspace')).toBeVisible()
})

test('a resumed legacy paper exam keeps elapsed time within the new one-minute slide limit', async ({
  page,
}) => {
  await page.clock.install()
  await page.goto(base + '/#/questions')
  await start(page, 2, true)
  const original = (await state(page, 'questions'))!
  await page.evaluate((s) => {
    localStorage.setItem(
      'histolab.exam.v3.questions',
      JSON.stringify({ ...s, timing: 'per-question', remaining: s.stations[0].length * 60 - 15 }),
    )
  }, original)
  await page.reload()
  await page.getByRole('button', { name: 'Resume exam', exact: true }).click()
  await expect(page.locator('.source-loading')).toHaveCount(0)
  await expect(page.locator('.time-value')).toHaveText('00:45')
  await page.clock.fastForward(45300)
  await expect(page.locator('.question-kicker')).toContainText('02 OF 02')
  await expect(page.locator('.time-value')).toHaveText('01:00')
  expect((await state(page, 'questions'))!.stations).toEqual(original.stations)
})

test('the oral exam remains text-only and checks scientific names and right-or-wrong statements', async ({
  page,
}) => {
  await page.goto(base + '/#/oral')
  await start(page, 2)
  await expect(page.locator('.micrograph-stage,.grouped-questions,.time-value')).toHaveCount(0)
  await answer(page, 'judgement', true)
  await answer(page, 'judgement', false)
  await expect(page.locator('.review-score h3')).toHaveText('1 / 2')
  await page.getByRole('button', { name: 'Set up next exam', exact: true }).click()
  await page.getByRole('button', { name: 'Scientific names', exact: true }).click()
  await start(page, 1)
  await expect(page.locator('#exam-answer')).toBeVisible()
  await expect(page.locator('.micrograph-stage')).toHaveCount(0)
  await answer(page, 'names', true)
  await expect(page.locator('.review-score h3')).toHaveText('1 / 1')
})

test('exam lengths count photo stations; every station brings its full PDF group', () => {
  const Q = bank.filter((i) => i.kind === 'questions'),
    stations = groupStations(Q, 'questions'),
    lengths = availableLengths(stations)
  expect(stations).toHaveLength(37)
  expect(lengths).toEqual(Array.from({ length: 37 }, (_, index) => index + 1))
  const memory: Learning = {}
  Q.forEach((i, n) => {
    if (n % 4 === 0) memory[i.id] = { seenAt: 1, outcome: 'wrong' }
    else if (n % 5 === 0) memory[i.id] = { seenAt: 1, outcome: 'right' }
  })
  for (const photos of lengths) {
    const p = selectExam(stations, photos, memory, 67)!
    expect(p.stations).toHaveLength(photos)
    const ids = p.stations.flatMap((s) => s.items.map((i) => i.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(p.count).toBe(ids.length)
    for (const station of p.stations) {
      const first = station.items[0]
      expect(station.items.map((item) => item.id)).toEqual(
        stations.find((group) => group.items[0].plateId === first.plateId)!.items.map((item) => item.id),
      )
    }
  }
  expect(selectExam(stations, 0, memory, 67)).toBeNull()
  expect(selectExam(stations, 38, memory, 67)).toBeNull()
  const threePhotos = selectExam(stations, 3, memory, 67)!
  expect(threePhotos.stations).toHaveLength(3)
  expect(threePhotos.count).toBeGreaterThanOrEqual(6)
  const onlyUnkeyed = stations.filter((s) => s.items.every((i) => i.ungraded))
  const s = {
    id: 'test',
    endedAt: new Date().toISOString(),
    marks: {},
    responses: {},
    stations: onlyUnkeyed.map((s) => s.items.map((i) => i.id)),
  } as ExamSession
  const result = makeResult('questions', s, byId)
  expect(result.rows).toHaveLength(4)
  expect(result.rows.every((r) => r.ungraded && !r.correct && !r.selfMarked)).toBeTruthy()
})

test('existing completed grades influence the first configured exam after upgrade', async ({ page }) => {
  await page.goto(base)
  const old = bank.filter((i) => i.kind === 'cells').slice(0, 2)
  const result: Result = {
    id: 'prior-session',
    date: new Date().toISOString(),
    title: 'Practical cells',
    collection: 'Course PDFs',
    rows: old.map((q, i) => ({
      id: q.id,
      prompt: q.prompt,
      expected: q.answer,
      explanation: '',
      given: '',
      correct: i === 1,
      timedOut: false,
    })),
  }
  await page.evaluate(async (record) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('keyval-store')
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('keyval', 'readwrite')
      tx.objectStore('keyval').put([record], 'histolab.pdf-history.v2')
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  }, result)
  await page.reload()
  await page.locator('#exam-length').fill('3')
  await expect(page.locator('.mix-breakdown')).toContainText('1 to retry')
  await expect(page.locator('.mix-breakdown')).toContainText('1 unseen')
  await expect(page.locator('.mix-breakdown')).toContainText('1 reminder')
  await start(page, 3)
  const ids = (await state(page, 'cells'))!.stations.flat()
  expect(ids).toContain(old[0].id)
  expect(ids).toContain(old[1].id)
})
test('local source library, ZIP filtering and identical-file deduplication', async ({ page }) => {
  await page.goto(base + '/#/materials')
  await expect(page.locator('.source-file')).toHaveCount(5)
  for (const doc of sources)
    await expect(
      page.getByRole('link', { name: `Open original ${doc.name}`, exact: true }),
    ).toHaveAttribute('href', doc.href)
  await page.getByRole('button', { name: 'Import files', exact: true }).click()
  await page.getByLabel('Upload course ZIP or PDFs').setInputFiles({
    name: 'no-pdfs.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'photos/photo.jpg': new Uint8Array([1, 2, 3]) })),
  })
  await expect(page.getByRole('alert')).toContainText('No PDFs were found')
  const original = readFileSync('public/course/pdfs/oral-sheet.pdf')
  await page.getByLabel('Upload course ZIP or PDFs').setInputFiles({
    name: 'course.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(
      zipSync({ 'course/oral.pdf': new Uint8Array(original), 'notes.txt': new Uint8Array([1, 2]) }),
    ),
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.source-file')).toHaveCount(5)
  await expect(page.getByRole('status')).toContainText('already in your course library')
  await page.getByRole('button', { name: 'Import files', exact: true }).click()
  const localCopy = Buffer.concat([original, Buffer.from('\n% Local copy for import verification\n')])
  await page.getByLabel('Upload course ZIP or PDFs').setInputFiles({
    name: 'additional-course.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'course/Another copy of oral sheet.pdf': new Uint8Array(localCopy) })),
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.source-file')).toHaveCount(6)
  await page.reload()
  await expect(page.locator('.source-file')).toHaveCount(6)
  await page
    .getByRole('button', { name: 'Prepare from Another copy of oral sheet.pdf', exact: true })
    .click()
  await expect(page.getByAltText('Source page preview for cropping')).toBeVisible()
  await page.locator('.page-text summary').click()
  await expect(page.locator('.page-text p')).toContainText('The structural and functional unit')
})

test('mobile setup and resume have no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(base)
  await expect(page.getByRole('button', { name: 'Start exam', exact: true })).toBeVisible()
  await start(page, 2)
  await page.getByLabel('Your answer', { exact: true }).fill('my draft')
  await page.reload()
  await page.getByRole('button', { name: 'Resume exam', exact: true }).click()
  await expect(page.getByLabel('Your answer', { exact: true })).toHaveValue('my draft')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  await page.getByRole('button', { name: 'Open navigation' }).click()
  await nav(page, 'Practical questions')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Practical questions')
  await page.getByRole('button', { name: 'Start exam', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Answer this exam on paper.')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})
