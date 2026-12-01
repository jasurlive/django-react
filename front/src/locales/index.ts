// locale registry. To add a language:
//   1. copy es.ts to xx.ts and translate it (TypeScript flags missing keys)
//   2. add a flag component in shared/Flags.tsx
//   3. add an entry below
import type { ComponentType } from 'react'
import en, { type Messages } from './en'
import es from './es'
import { FlagGB, FlagES } from '../shared/Flags'

export type { MessageKey, Messages } from './en'

type LocaleInfo = {
  name: string // shown in its own language
  flag: ComponentType
  messages: Messages
}

export const LOCALES = {
  en: { name: 'English', flag: FlagGB, messages: en },
  es: { name: 'Español', flag: FlagES, messages: es },
} satisfies Record<string, LocaleInfo>

export type Locale = keyof typeof LOCALES

export const LOCALE_CODES = Object.keys(LOCALES) as Locale[]
export const DEFAULT_LOCALE: Locale = 'en'

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && value in LOCALES
