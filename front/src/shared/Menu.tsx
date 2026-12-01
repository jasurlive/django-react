import { useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import {
  FiCheckSquare,
  FiChevronLeft,
  FiChevronRight,
  FiEdit3,
  FiFileText,
  FiHome,
  FiImage,
  FiSettings,
  FiUsers,
} from "react-icons/fi";
import "../css/menu.css";
import { useTheme } from "../hooks/LOCAL/useTheme";
import { useShortcuts } from "../hooks/LOCAL/useShortcuts";
import { useFlipMenu } from "../hooks/LOCAL/useFlipMenu";
import { useLocale } from "../hooks/LOCAL/useLocale";
import type { MessageKey } from "../locales";

export type MenuItem = {
  label: MessageKey; // translated via locales/
  icon: ReactNode;
  href: string;
  mobile?: boolean; // shown in the phone bar
  flip?: boolean; // phones: flip items share one rotating slot (see useFlipMenu), keep them next to each other
  bottom?: boolean; // pinned to the bottom of the sidebar on desktop, keep these last
  shortcut?: string; // fixed key instead of the next number (Settings is always 0)
};

// desktop: keys 1..9 open the items in this order, Settings is always 0 (badge on the right of each)
const ITEMS: MenuItem[] = [
  { label: "menu.home", icon: <FiHome />, href: "/", mobile: true },
  { label: "menu.blog", icon: <FiEdit3 />, href: "/blog", mobile: true },
  { label: "menu.notes", icon: <FiCheckSquare />, href: "/notes", mobile: true },
  { label: "menu.users", icon: <FiUsers />, href: "/users", flip: true },
  { label: "menu.gallery", icon: <FiImage />, href: "/gallery", flip: true },
  { label: "menu.resume", icon: <FiFileText />, href: "/resume", flip: true },
  { label: "menu.settings", icon: <FiSettings />, href: "/settings", mobile: true, bottom: true, shortcut: "0" },
];

// item -> its key: a fixed `shortcut`, else 1..9 counting only items without one
const shortcutKeys = (items: MenuItem[]) => {
  let n = 0;
  return items.map((item) => item.shortcut ?? (++n <= 9 ? String(n) : null));
};

export default function Menu({ items = ITEMS }: { items?: MenuItem[] }) {
  const { toggleTheme } = useTheme();
  const { t } = useLocale();
  const navigate = useNavigate();
  const flip = useFlipMenu(items.filter((i) => i.flip).map((i) => i.href));
  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem("menu-collapsed") !== "false"
  );

  const toggleMenu = () => {
    setCollapsed((value) => {
      localStorage.setItem("menu-collapsed", String(!value));
      return !value;
    });
  };

  // global shortcuts, listed on the Settings page: keep both in sync
  const keys = shortcutKeys(items);
  const goTo = Object.fromEntries(
    items.flatMap((item, i) => (keys[i] ? [[keys[i], () => navigate(item.href)]] : [])),
  );
  useShortcuts({ "ctrl+j": toggleTheme, "`": toggleMenu, ...goTo });

  return (
    <nav className={`menu ${collapsed ? "menu-collapsed" : ""}`}>
      <button
        type="button"
        className="menu-toggle"
        onClick={toggleMenu}
        aria-label={t("menu.toggle")}
        title={t("menu.toggle")}
      >
        {collapsed ? <FiChevronRight /> : <FiChevronLeft />}
      </button>

      {items.map((item, index) => {
        const key = keys[index];
        const mobile = item.flip ? flip.isShowing(item.href) : item.mobile;
        const className = [
          "menu-item",
          mobile ? "menu-mobile-visible" : "menu-desktop-only",
          item.flip && flip.className,
          item.bottom && "menu-bottom",
        ]
          .filter(Boolean)
          .join(" ");

        return (
          // NavLink adds .active on the current page; `end` so "/" isn't active everywhere
          <NavLink
            key={item.href}
            to={item.href}
            end={item.href === "/"}
            className={className}
            title={key ? `${t(item.label)} (${key})` : t(item.label)}
            aria-keyshortcuts={key ?? undefined}
            {...(item.flip && flip.bind(item.href))}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="menu-label">{t(item.label)}</span>
            {key && <kbd className="menu-key" aria-hidden="true">{key}</kbd>}
          </NavLink>
        );
      })}
    </nav>
  );
}
