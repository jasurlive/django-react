# Frontend (React 19 + TypeScript + Vite)

No UI kit, no state library. Add only what the project needs.

```
src/
├── app/                entry: main.tsx, App.tsx (routes), env.d.ts
├── pages/              one file per route
├── components/         Layout, Header, ErrorBoundary
├── shared/             Menu (sidebar / mobile bar), States (loading/empty/error)
├── hooks/
│   ├── GET/            data fetching hooks (useGet + one hook per endpoint)
│   ├── POST/           data sending hooks
│   └── LOCAL/          browser-only hooks (theme, shortcuts)
├── lib/api.ts          fetch wrapper (base URL, JSON, errors)
├── lib/format.ts       amount/date display helpers
├── lib/trackVisit.ts   reports one visit per session to Django (Telegram alerts)
└── css/                reset, page, ui (tables, cards, lists), menu, home
```

## Example pages

Every page reads the Django API (`back/apps/*`). Each one shows a different case:

| Page | Case | Endpoint |
| --- | --- | --- |
| Home | stat boxes + simple user list | `/api/dashboard/`, `/api/users/` |
| Users | table | `/api/users/` |
| Reports | card grid + server pagination | `/api/reports/?page=&page_size=` |
| Analytics | stat tiles + bar chart | `/api/dashboard/`, `/api/feedback/stats/`, `/api/reports/` |
| Database | filter tabs (server side) + pagination + empty filter | `/api/posts/?status=` |
| Security | timeline feed, empty section, failing request with retry | `/api/posts/`, `/api/reports/`, `/api/sessions/` (not built yet, so it errors on purpose) |

Every page also shows a loading skeleton, an empty state and an error box (`shared/States.tsx`). A fresh database is mostly empty; fill it with demo data from `back/`:

```bash
python manage.py seed               # admin user
python manage.py loaddata blog_demo # posts and tags
```

Reports and feedback have no fixture, so add some in the Django admin (`/admin/`).

## Run

From the repo root, `./run-app.sh` starts the backend and this frontend together (and installs everything on first run). Frontend only:

```bash
npm install
cp .env.example .env
npm run dev          # http://localhost:1212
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
- Backend `.env` needs `CORS_ALLOWED_ORIGINS=http://localhost:1212`.
- Paths end with a slash: `api.get('/users/')`, not `'/users'`.
- Restart `npm run dev` after editing `.env`.

## Add a page

1. Create `src/pages/Posts.tsx`

```tsx
import { useGetPosts } from "../hooks/GET/useGetPosts";

export default function Posts() {
  const { data: posts, loading, error } = useGetPosts();

  if (loading) return <p className="page-text">Loading…</p>;
  if (error || !posts) return <p className="page-text">{error}</p>;

  return (
    <div className="page-container">
      <h1 className="page-title">Posts</h1>
      <ul>
        {posts.map((p) => (
          <li key={p.id}>{p.title}</li>
        ))}
      </ul>
    </div>
  );
}
```

2. Add the route in `src/app/App.tsx`

```tsx
import Posts from '../pages/Posts'
...
<Route path="posts" element={<Posts />} />
```

3. Add the menu item in `src/shared/Menu.tsx` (pick an icon from [react-icons/fi](https://react-icons.github.io/react-icons/icons/fi/))

```tsx
{ label: "Posts", icon: <FiFileText />, href: "/posts", mobile: true },
```

Item options: `mobile` shows it in the phone bar, `bottom` pins it to the bottom of the desktop sidebar, `flip` puts it in the phone bar's rotating slot. All `flip` items share that one slot: it rolls to the next one every 5s, holds while you're on one of them, and can be swiped up/down. The logic lives in `hooks/LOCAL/useFlipMenu.ts`, so adding a page to the slot is just `flip: true` (keep flip items next to each other in the list).

Pages `Users`, `Analytics`, `Reports`, `Database`, `Security` are the examples above, `Settings` has the theme picker and fullscreen toggle, `Info` lists shortcuts, usage tips and the footer links. Replace them the same way. Delete the ones you don't need (file, route, menu item).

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

In a page: `const { data: tags, loading, error, retry } = useGetTags()`. `data` is `null` until it loads. Paginated DRF endpoints return `Paginated<T>` (`{ count, next, previous, results }`), see `useGetReports.ts`.

## Send data (POST hook)

`src/hooks/POST/usePostPost.ts`

```ts
import { useState } from 'react'
import { api } from '../../lib/api'
import type { Post } from '../GET/useGetPosts'

export type PostBody = Pick<Post, 'title' | 'body'>

export function usePostPost() {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function createPost(body: PostBody) {
    setLoading(true)
    setError(null)

    try {
      return await api.post<Post>('/posts/', body)
    } catch (err) {
      setError((err as Error).message)
      return null
    } finally {
      setLoading(false)
    }
  }

  return { createPost, loading, error }
}
```

Use it in a page:

```tsx
const { createPost, loading, error } = usePostPost()

<button onClick={() => createPost({ title: "Hello", body: "" })} disabled={loading}>
  Add
</button>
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
- Shortcuts: `useShortcuts({ "ctrl+k": () => ... })` (`hooks/LOCAL/useShortcuts.ts`). Global ones live in `shared/Menu.tsx`; list new ones on the Info page
- Visit tracking: `lib/trackVisit.ts` runs once in `app/main.tsx`; the bot sends visits to Telegram. Remove that line to turn it off
- Error handling: `ErrorBoundary` wraps every page, so one broken page doesn't blank the app

## Reference links

- React: https://react.dev/learn
- React Router: https://reactrouter.com/start/declarative/routing
- Vite env variables: https://vite.dev/guide/env-and-mode
- Vite build: https://vite.dev/guide/build
- react-icons: https://react-icons.github.io/react-icons/
- Fetch API: https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API