import { useState, type ReactNode } from "react";
import { NavLink } from "react-router";
import {
  FiChevronLeft,
  FiChevronRight,
  FiHome,
  FiUsers,
  FiSettings,
  FiBarChart2,
  FiFileText,
  FiDatabase,
  FiShield,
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
};

const ITEMS: MenuItem[] = [
  { label: "menu.home", icon: <FiHome />, href: "/", mobile: true },
  { label: "menu.users", icon: <FiUsers />, href: "/users", mobile: true },
  { label: "menu.analytics", icon: <FiBarChart2 />, href: "/analytics", mobile: false },
  { label: "menu.reports", icon: <FiFileText />, href: "/reports", mobile: true },
  { label: "menu.database", icon: <FiDatabase />, href: "/database", flip: true },
  { label: "menu.security", icon: <FiShield />, href: "/security", flip: true },
  { label: "menu.settings", icon: <FiSettings />, href: "/settings", mobile: true, bottom: true },
];

export default function Menu({ items = ITEMS }: { items?: MenuItem[] }) {
  const { toggleTheme } = useTheme();
  const { t } = useLocale();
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
  useShortcuts({ "ctrl+j": toggleTheme, "`": toggleMenu });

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

      {items.map((item) => {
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
            title={t(item.label)}
            {...(item.flip && flip.bind(item.href))}
          >
            <span className="menu-icon">{item.icon}</span>
            <span className="menu-label">{t(item.label)}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
