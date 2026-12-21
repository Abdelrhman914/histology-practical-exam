import { get } from 'idb-keyval'
import { unzip, type Unzipped } from 'fflate'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { ExamItem } from './data'
import { courseSources, originalImageById } from './course'
import { publicAsset } from './utils/publicAsset'

export interface SourceDoc {
  id: string
  name: string
  size: number
  pages: number
  archive?: string
  path?: string
  href?: string
  role?: string
}
export interface ImportedDoc {
  source: SourceDoc
  file: File
}
const MB = 1024 * 1024
const maxPdf = 80 * MB
const maxArchive = 200 * MB
const maxExpanded = 320 * MB

export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const lib = await import('pdfjs-dist')
  lib.GlobalWorkerOptions.workerSrc = publicAsset('/pdf/pdf.worker.min.mjs')
  return lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    standardFontDataUrl: publicAsset('/pdf/fonts/'),
    cMapUrl: publicAsset('/pdf/cmaps/'),
    cMapPacked: true,
    isEvalSupported: false,
    useSystemFonts: true,
    enableXfa: false,
  }).promise
}

export async function openSavedPdf(source: SourceDoc) {
  const bundled = courseSources.find((doc) => doc.id === source.id)
  if (bundled?.href) {
    const lib = await import('pdfjs-dist')
    lib.GlobalWorkerOptions.workerSrc = publicAsset('/pdf/pdf.worker.min.mjs')
    return lib.getDocument({
      url: bundled.href,
      standardFontDataUrl: publicAsset('/pdf/fonts/'),
      cMapUrl: publicAsset('/pdf/cmaps/'),
      cMapPacked: true,
      isEvalSupported: false,
      enableXfa: false,
    }).promise
  }
  const file = await get<File>(`histolab.document.${source.id}`)
  if (!file)
    throw new Error('This PDF is no longer on this device. Import the original ZIP or PDF again.')
  return openPdf(file)
}

async function extractPdfs(zip: File): Promise<{ file: File; archive: string; path: string }[]> {
  if (zip.size > maxArchive) throw new Error('The ZIP exceeds 200 MB. Import its PDFs separately.')
  const data = new Uint8Array(await zip.arrayBuffer())
  let size = 0,
    files = 0,
    limitError = ''
  const entries = await new Promise<Unzipped>((resolve, reject) => {
    unzip(
      data,
      {
        filter: (entry) => {
          const name = entry.name.replace(/\\/g, '/')
          if (
            !/\.pdf$/i.test(name) ||
            name.split('/').some((part) => part.startsWith('.') || part === '__MACOSX')
          )
            return false
          size += entry.originalSize
          files++
          if (entry.originalSize > maxPdf || size > maxExpanded || files > 80) {
            limitError =
              'This pack is too large. Import up to 80 PDFs, each under 80 MB, in smaller packs.'
          }
          return !limitError
        },
      },
      (error, unpacked) => {
        if (limitError) reject(new Error(limitError))
        else if (error)
          reject(
            new Error(
              'The ZIP could not be opened. Use an ordinary, unencrypted ZIP, or select its PDFs directly.',
            ),
          )
        else resolve(unpacked)
      },
    )
  })
  const result = Object.entries(entries).map(([path, bytes]) => ({
    file: new File([new Uint8Array(bytes)], path.replace(/\\/g, '/').split('/').pop()!, {
      type: 'application/pdf',
    }),
    archive: zip.name,
    path,
  }))
  if (!result.length)
    throw new Error(
      `No PDFs were found in ${zip.name}. Standalone photos and other files are not imported.`,
    )
  return result
}

export async function readCoursePack(
  files: File[],
  progress: (message: string) => void,
): Promise<ImportedDoc[]> {
  const pdfs: { file: File; archive?: string; path?: string }[] = []
  for (const file of files) {
    if (/\.zip$/i.test(file.name)) {
      progress(`Opening ${file.name}...`)
      pdfs.push(...(await extractPdfs(file)))
    } else if (/\.pdf$/i.test(file.name)) pdfs.push({ file })
    else
      throw new Error(
        'Choose your course ZIP or PDF files. Separate photos and web links are not accepted.',
      )
    if (pdfs.length > 80 || pdfs.reduce((sum, pdf) => sum + pdf.file.size, 0) > maxExpanded) {
      throw new Error('Please import fewer PDFs at once (80 files, 320 MB total).')
    }
  }
  const imported: ImportedDoc[] = []
  const seen = new Set<string>()
  for (const [index, { file, archive, path }] of pdfs.entries()) {
    progress(`Reading PDF ${index + 1} of ${pdfs.length}: ${file.name}`)
    if (file.size > maxPdf)
      throw new Error(`${file.name} exceeds 80 MB. Export the relevant pages and try again.`)
    if (!(await file.slice(0, 1024).text()).includes('%PDF-'))
      throw new Error(`${file.name} is not a readable PDF.`)
    const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
    const id = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
    if (seen.has(id)) continue
    seen.add(id)
    let pdf: PDFDocumentProxy | undefined
    try {
      pdf = await openPdf(file)
      if (!pdf.numPages) throw new Error('Empty document')
      imported.push({
        source: { id, name: file.name, size: file.size, pages: pdf.numPages, archive, path },
        file,
      })
    } catch (e) {
      throw new Error(
        e instanceof Error && e.name === 'PasswordException'
          ? `${file.name} is password protected. Import an unlocked copy.`
          : `${file.name} could not be read. Please check the original PDF.`,
      )
    } finally {
      if (pdf) await pdf.destroy()
    }
  }
  if (!imported.length) throw new Error('Select at least one course PDF.')
  return imported
}

export function pdfBackedItems(items: ExamItem[], documents: SourceDoc[]): ExamItem[] {
  const registered = new Map(documents.map((doc) => [doc.id, doc]))
  return items.flatMap<ExamItem>((item) => {
    // Older imports have filenames and page numbers, but no document IDs.
    const source = registered.get(item.documentId) || documents.find((doc) => doc.name === item.source)
    if (!source || !item.page || item.page < 1 || (source.pages && item.page > source.pages)) return []
    if (item.kind === 'cells' || item.kind === 'questions') {
      const imageSource =
        registered.get(item.imageDocumentId || '') ||
        documents.find((doc) => doc.name === item.imageSource)
      if (
        !imageSource ||
        !item.imagePage ||
        item.imagePage < 1 ||
        (imageSource.pages && item.imagePage > imageSource.pages)
      )
        return []
      if (
        originalImageById.get(item.id) !== item.image &&
        !/^data:image\/(?:jpeg|png);base64,/.test(item.image || '')
      )
        return []
      if (!item.image) return []
      return [{ ...item, documentId: source.id, imageDocumentId: imageSource.id }]
    }
    if (item.kind !== 'judgement' && item.kind !== 'names') return []
    return [{ ...item, documentId: source.id, image: undefined }]
  })
}
