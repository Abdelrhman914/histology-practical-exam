import bank from './course/bank.json'
import sources from './course/sources.json'
import type { ExamItem } from './data'
import type { SourceDoc } from './courseFiles'
import { publicAsset } from './utils/publicAsset'

export const courseBank = (bank as ExamItem[]).map((item) => ({
  ...item,
  image: item.image ? publicAsset(item.image) : undefined,
  thumbnail: item.thumbnail ? publicAsset(item.thumbnail) : undefined,
}))
export const courseSources = (sources as SourceDoc[]).map((source) => ({
  ...source,
  href: source.href ? publicAsset(source.href) : undefined,
}))
export const originalImageById = new Map(
  courseBank.filter((item) => item.image).map((item) => [item.id, item.image]),
)
