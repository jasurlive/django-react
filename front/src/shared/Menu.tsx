import { useState, type CSSProperties, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { FiChevronDown, FiChevronLeft, FiChevronRight, FiHome, FiPlus, FiSettings, FiUsers } from "react-icons/fi";
import "../css/menu.css";
import { useTheme } from "../hooks/LOCAL/useTheme";
import { useShortcuts } from "../hooks/LOCAL/useShortcuts";
import { useFlipMenu } from "../hooks/LOCAL/useFlipMenu";
import { useLocale } from "../hooks/LOCAL/useLocale";
import { usePages } from "../hooks/GET/usePages";
import PageIcon from "../shared/PageIcon";
import type { PageNode } from "../lib/types";
import Modal from "./Modal";
import PageForm from "../pages/page/PageForm";

type Item = { href: string; label: string; icon: ReactNode };

// which tree branches are open in the sidebar, kept per browser
const loadOpen = () => {
  try {
    return new Set<string>(JSON.parse(localStorage.getItem("menu-open") ?? "[]"));
  } catch {
    return new Set<string>();
  }
};

// sidebar: Home, the page tree (any depth, branches open and close), Users, Settings.
// phones: Home + Settings, and one rotating slot (useFlipMenu) with the top-level pages and Users.
// desktop keys: 1 = Home, then the top-level pages, then Users; 0 = Settings
export default function Menu() {
  const { toggleTheme } = useTheme();
  const { t } = useLocale();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { data: pages } = usePages();
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(loadOpen);
  // branches closed by hand while on this path; they win over the auto-open of the current page's branch
  // and are forgotten on navigation so a newly opened page is never hidden
  const [closedHere, setClosedHere] = useState({ path: pathname, slugs: new Set<string>() });
  const closed = closedHere.path === pathname ? closedHere.slugs : new Set<string>();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("menu-collapsed") !== "false");

  const home: Item = { href: "/", label: t("menu.home"), icon: <FiHome /> };
  const users: Item = { href: "/users", label: t("menu.users"), icon: <FiUsers /> };
  const settings: Item = { href: "/settings", label: t("menu.settings"), icon: <FiSettings /> };
  const roots: Item[] = (pages ?? [])
    .filter((p) => p.depth === 0)
    .map((p) => ({ href: `/p/${p.slug}`, label: p.title, icon: <PageIcon name={p.icon} /> }));
  const flipItems = [...roots, users];
  const flip = useFlipMenu(flipItems.map((i) => i.href));

  const keyed = [home, ...roots, users];
  const keyOf = new Map(keyed.slice(0, 9).map((item, i) => [item.href, String(i + 1)]));
  keyOf.set(settings.href, "0");

  const toggleMenu = () => {
    setCollapsed((value) => {
      localStorage.setItem("menu-collapsed", String(!value));
      return !value;
    });
  };

  const toggleBranch = (slug: string, isOpen: boolean) => {
    setOpen((current) => {
      const next = new Set(current);
      if (isOpen) next.delete(slug);
      else next.add(slug);
      try {
        localStorage.setItem("menu-open", JSON.stringify([...next]));
      } catch {
        /* storage blocked: keep it for this session only */
      }
      return next;
    });
    const slugs = new Set(closed);
    if (isOpen) slugs.add(slug);
    else slugs.delete(slug);
    setClosedHere({ path: pathname, slugs });
  };

  // global shortcuts, listed on the Settings page: keep both in sync
  const goTo = Object.fromEntries([...keyOf].map(([href, key]) => [key, () => navigate(href)]));
  useShortcuts({ "ctrl+j": toggleTheme, "`": toggleMenu, ...goTo });

  const visible = visibleNodes(pages ?? [], open, closed, pathname);

  const link = (item: Item, className: string, extra?: object) => {
    const key = keyOf.get(item.href);
    return (
      <NavLink
        key={`${className}${item.href}`}
        to={item.href}
        end={item.href === "/"}
        className={`menu-item ${className}`}
        title={key ? `${item.label} (${key})` : item.label}
        aria-keyshortcuts={key}
        {...extra}
      >
        <span className="menu-icon">{item.icon}</span>
        <span className="menu-label">{item.label}</span>
        {key && <kbd className="menu-key" aria-hidden="true">{key}</kbd>}
      </NavLink>
    );
  };

  return (
    <nav className={`menu ${collapsed ? "menu-collapsed" : ""}`}>
      <button type="button" className="menu-toggle" onClick={toggleMenu} aria-label={t("menu.toggle")} title={t("menu.toggle")}>
        {collapsed ? <FiChevronRight /> : <FiChevronLeft />}
      </button>

      {link(home, "menu-mobile-visible")}

      {/* desktop: the whole tree */}
      <div className="menu-tree menu-desktop-only">
        {visible.map(({ page, isOpen }) => (
          <div key={page.slug} className={`menu-node ${page.depth > 0 ? "menu-sub" : ""}`} style={{ "--depth": page.depth } as CSSProperties}>
            {link({ href: `/p/${page.slug}`, label: page.title, icon: <PageIcon name={page.icon} /> }, "")}
            {page.children_count > 0 && (
              <button
                type="button"
                className="menu-caret"
                aria-label={t("menu.expand")}
                aria-expanded={isOpen}
                onClick={() => toggleBranch(page.slug, isOpen)}
              >
                {isOpen ? <FiChevronDown /> : <FiChevronRight />}
              </button>
            )}
          </div>
        ))}
        <button type="button" className="menu-item menu-new" onClick={() => setCreating(true)} title={t("menu.newPage")}>
          <span className="menu-icon"><FiPlus /></span>
          <span className="menu-label">{t("menu.newPage")}</span>
        </button>
      </div>

      {/* phones: one rotating slot with the top-level pages and Users */}
      {roots.filter((item) => flip.isShowing(item.href)).map((item) => link(item, `menu-mobile-only ${flip.className}`, flip.bind(item.href)))}
      {link(users, flip.isShowing(users.href) ? `menu-mobile-visible ${flip.className}` : "menu-desktop-only", flip.bind(users.href))}

      {link(settings, "menu-mobile-visible menu-bottom")}

      <Modal open={creating} onClose={() => setCreating(false)} title={t("page.new")}>
        <PageForm
          onCancel={() => setCreating(false)}
          onSaved={(slug) => {
            setCreating(false);
            navigate(`/p/${slug}`);
          }}
        />
      </Modal>
    </nav>
  );
}

// the flat menu-order list minus everything under a closed branch. The current page and the branches
// above it open on their own, unless closed by hand on this path (the caret always toggles).
function visibleNodes(pages: PageNode[], open: Set<string>, closed: Set<string>, pathname: string) {
  const parentOf = new Map(pages.map((p) => [p.slug, p.parent]));
  const current = pathname.startsWith("/p/") ? decodeURIComponent(pathname.split("/")[2] ?? "") : null;
  const forced = new Set<string>();
  for (let slug: string | null | undefined = current; slug; slug = parentOf.get(slug)) forced.add(slug);

  const out: { page: PageNode; isOpen: boolean }[] = [];
  let hideBelow: number | null = null;
  for (const page of pages) {
    if (hideBelow !== null && page.depth > hideBelow) continue;
    hideBelow = null;
    const isOpen = !closed.has(page.slug) && (open.has(page.slug) || forced.has(page.slug));
    out.push({ page, isOpen });
    if (page.children_count > 0 && !isOpen) hideBelow = page.depth;
  }
  return out;
}
