import { FiFolder } from 'react-icons/fi'
import { PAGE_ICONS } from '../lib/icons'

// a page's icon by name; unknown names (an icon removed from the list) fall back to a folder
export default function PageIcon({ name }: { name: string }) {
  const Icon = PAGE_ICONS[name] ?? FiFolder
  return <Icon aria-hidden />
}
