import type { IconType } from 'react-icons'
import {
  FiBook, FiBox, FiBriefcase, FiCalendar, FiCheckSquare, FiClipboard, FiDatabase, FiDollarSign, FiFile, FiFlag,
  FiFolder, FiGlobe, FiGrid, FiHeart, FiHome, FiImage, FiLayers, FiMail, FiMap, FiPackage, FiPhone, FiSettings,
  FiShoppingCart, FiStar, FiTag, FiTool, FiTruck, FiUser, FiUsers, FiZap,
} from 'react-icons/fi'

// page icons by the names the server allows (ICONS in back/apps/pages/models.py, served at /api/schema/)
export const PAGE_ICONS: Record<string, IconType> = {
  folder: FiFolder, file: FiFile, grid: FiGrid, box: FiBox, users: FiUsers, user: FiUser, cart: FiShoppingCart,
  truck: FiTruck, clipboard: FiClipboard, briefcase: FiBriefcase, dollar: FiDollarSign, calendar: FiCalendar,
  tool: FiTool, package: FiPackage, database: FiDatabase, layers: FiLayers, home: FiHome, flag: FiFlag, tag: FiTag,
  map: FiMap, phone: FiPhone, book: FiBook, star: FiStar, heart: FiHeart, check: FiCheckSquare, image: FiImage,
  mail: FiMail, globe: FiGlobe, settings: FiSettings, zap: FiZap,
}
