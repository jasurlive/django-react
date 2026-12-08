# Frontend (React 19 + TypeScript + Vite)

No UI kit, no state library. Add only what the project needs.

```
src/
├── app/                entry: main.tsx, App.tsx (routes), env.d.ts
├── pages/              Home, Users, Settings, NotFound
│   └── page/           the user-built pages: PageView, RecordTable, RecordForm, FieldList, FieldEditor, FieldInput, PageForm
├── components/         Layout, ErrorBoundary
├── shared/             Menu (sidebar with the page tree / mobile bar), Modal, States, PageIcon
├── hooks/
│   ├── GET/            useGet + usePages (pages, page, records, schema, dashboard)
│   ├── POST/           useAction (busy + readable error around any write)
│   └── LOCAL/          browser-only hooks (theme, locale, shortcuts, flip menu)
├── lib/api.ts          fetch wrapper (base URL, JSON, errors)
├── lib/types.ts        shapes of the page builder API
├── lib/icons.ts        page icon names -> react-icons
├── lib/trackVisit.ts   reports one visit per session to Django (Telegram alerts)
├── locales/            en.ts, es.ts (same keys, TypeScript checks it)
└── css/                reset, theme, page, ui, forms, menu, home, pages, settings
```

## Pages are data

There is no file per business screen. People create pages in the browser and they live at `/p/<slug>`:

- **Sidebar**: the page tree at any depth; branches open and close, the current one stays open. `+ New page` adds a top-level page.
- **A page**: breadcrumbs, its sub-pages (branches) with `+ Sub-page`, then two tabs:
  - **Records**: search, sort by any column, pages of 25, CSV, a form generated from the fields.
  - **Fields**: add, edit, reorder, delete. The field editor is drawn from `/api/schema/`, so a type or validator added on the server shows up without frontend work.
- **Phones**: Home and Settings in the bar, plus one rotating slot with the top-level pages and Users.

The server validates, cleans, numbers, sorts and formats; React only draws its answers and shows its
per-field errors (`{"data": {"total": ["Must be at least 0."]}}`) under each input.

## Run

From the repo root, `./run-app.sh` starts the backend and this frontend together for local testing (create `back/.env` and `front/.env` first; it installs everything else on first run). Frontend only:

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:FRONTEND_PORT (from back/.env)
```

Needs Node 20.19+ or 22.12+.

| Command | Does |
| --- | --- |
| `npm run dev` | dev server |
| `npm run build` | typecheck + production build |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | oxlint |

## Connect to Django

The pages need the backend running. The API URL comes from:

`.env`

```
VITE_API_URL=http://localhost:8000/api
```

- Backend must be running (`./run-app.sh` from the repo root, or `python manage.py runserver`).
- Ports come from `back/.env` (`BACKEND_PORT`, `FRONTEND_PORT`); a localhost `VITE_API_URL` follows `BACKEND_PORT`.
- Paths end with a slash: `api.get('/users/')`, not `'/users'`.
- Restart `npm run dev` after editing `.env`.

## Add a fixed screen

Most screens should be pages built in the browser. For one that can't be (a custom tool, a report):

1. Create `src/pages/Report.tsx`
2. Add the route in `src/app/App.tsx`: `<Route path="report" element={<Report />} />`
3. Add a link in `src/shared/Menu.tsx`, next to `users`: `const report: Item = { href: "/report", label: t("menu.report"), icon: <FiFileText /> }`, then render it with `link(report, "")`. Add `menu.report` to both locales.

## Fetch data (GET hook)

`hooks/GET/useGet.ts` does the fetching (loading, error, retry, cancel on unmount). An endpoint hook just gives it a type and a path. Copy `hooks/GET/useGetUsers.ts`:

`src/hooks/GET/useGetTags.ts`

```ts
import { useGet } from './useGet'

export type Tag = { id: number; name: string }

export function useGetTags() {
  return useGet<Tag[]>('/tags/')
}
```

In a page: `const { data: tags, loading, error, retry } = useGetTags()`. `data` is `null` until it loads. Pass `null` as the path to wait (nothing is fetched until it is a string).

## Send data (POST hook)

`hooks/POST/useAction.ts` wraps any write with a busy flag and a readable error:

```tsx
const save = useAction()

async function submit() {
  const page = await save.run(() => api.post('/pages/', { title: 'Orders' }))  // undefined on error
  if (page) navigate(`/p/${page.slug}`)
}

{save.error && <p className="ui-form-error">{save.error}</p>}
<button onClick={submit} disabled={save.busy}>Save</button>
```

PUT, PATCH, DELETE: `api.put`, `api.patch`, `api.delete` work the same way (see `lib/api.ts`).

## Add an env variable

1. `.env` and `.env.example`: `VITE_MY_VAR=value` (must start with `VITE_`)
2. `src/app/env.d.ts`: add `readonly VITE_MY_VAR: string`
3. Use it: `import.meta.env.VITE_MY_VAR`

## Next steps

- **Login:** `lib/api.ts` already sends `Authorization: Bearer <token>` from `localStorage.getItem('token')`. The Django backend does not check tokens yet. Add auth there first (e.g. DRF token or JWT), then save the token after login.
- **Protected pages:** wrap routes in a component that redirects to `/login` when there is no token.
- **Forms:** plain `useState` is enough until forms get big.
- **Shared server state / caching:** add TanStack Query only when hooks start repeating loading and refetch logic.
- **Production:** `npm run build` outputs `dist/`. Set `VITE_API_URL` to the real API URL before building, and add the frontend origin to the backend `CORS_ALLOWED_ORIGINS`.

## Built-in helpers

- Theme: pick it in Settings, or `Ctrl+J` cycles themes (`hooks/LOCAL/useTheme.ts`)
- Sidebar: `` ` `` (backtick) collapses or expands it
- Fullscreen: toggle in Settings (`hooks/LOCAL/useFullscreen.ts`)
- Shortcuts: `useShortcuts({ "ctrl+k": () => ... })` (`hooks/LOCAL/useShortcuts.ts`). Global ones live in `shared/Menu.tsx`; list new ones on the Settings page
- Visit tracking: `lib/trackVisit.ts` runs once in `app/main.tsx`; the bot sends visits to Telegram. Remove that line to turn it off
- Error handling: `ErrorBoundary` wraps every page, so one broken page doesn't blank the app

## Reference links

- React: https://react.dev/learn
- React Router: https://reactrouter.com/start/declarative/routing
- Vite env variables: https://vite.dev/guide/env-and-mode
- Vite build: https://vite.dev/guide/build
- react-icons: https://react-icons.github.io/react-icons/
- Fetch API: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API