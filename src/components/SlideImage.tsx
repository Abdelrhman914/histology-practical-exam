import type { ExamItem } from '../data'

export default function SlideImage({
  item,
  label = 'Micrograph from your course PDF',
}: {
  item: ExamItem
  label?: string
}) {
  return <img className="slide-image" src={item.image} alt={label} draggable={false} />
}
