import FullscreenAction from '../FullscreenAction'
import { portalSearchKey } from "../portal-search";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-500.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import css from "./kit.css?inline";
import menuCss from "../dropdown-motion.css?inline";
import MenuBurger from "../MenuBurger";
import "./integration.css";
import Background from "./Background";
import { useWebFactoryTheme } from "../theme";
import Glass from "./Glass";
import Panel from "./Panel";
import Avatar from "./Avatar";
import Icon from "./Icon";
import { IconButton, Pill } from "./Button";
import { ProgressBar } from "./Progress";
import { MonthGrid } from "./MonthGrid";
import { usePortalProfile } from "../glassy-dashboard/ProfileContext";
import { useDashboardAppearance } from "../glassy-dashboard/Appearance";
import {
  DASHBOARD_WALLPAPERS,
  DEFAULT_APPEARANCE,
} from "../../shared/dashboard-appearance.mjs";

import { Activity, ArrowDownAZ, CalendarCheck, Grid2X2 } from "lucide-react";
import { portalIcons } from "../glassy-dashboard/portal-icons";
import { byRelevance } from "../../shared/portal-today.mjs";

const colors = [
  ["#ffbf47", "#ffc23d"],
  ["#5ea2ff", "#4f9bff"],
  ["#ff6f6f", "#ff6b6b"],
];
function fit() {
  if (window.innerWidth < 900 || window.matchMedia("(pointer: coarse) and (orientation: portrait)").matches) return 1;
  return (
    Math.round(
      Math.max(0.7, Math.min(innerHeight / 1100, innerWidth / 1720, 1)) * 100,
    ) / 100
  );
}
function dateKey(date, timeZone) {
  return new Intl.DateTimeFormat("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).format(date);
}

export default function Workspace(p) {
  const { theme } = useWebFactoryTheme();
  const host = useRef(null),
    dialog = useRef(null);
  const [root, setRoot] = useState(null),
    [scale, setScale] = useState(fit),
    [query, setQuery] = useState(""),
    [details, setDetails] = useState(false);
  const [sort, setSort] = useState(false),
    [selected, setSelected] = useState(null);
  const { prefs, hasCustom, asset } = useDashboardAppearance(),
    profile = usePortalProfile();
  const es = p.lang === "es",
    locale = es ? "es-PR" : "en-US",
    tr = (en, sp) => (es ? sp : en);
  const today = dateKey(new Date(), p.overview.timezone);
  const [month, setMonth] = useState(() => new Date(today + "T12:00:00"));
  const moveMonth = (delta) => {
    setMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
    setSelected(null);
  };
  const name = profile?.data?.profile?.name || profile?.fallback || p.name;
  const photo = profile?.data?.hasPhoto ? profile.asset : undefined;
  const wallpaper =
    prefs.background === "custom" && hasCustom
      ? asset
      : (
          DASHBOARD_WALLPAPERS.find((w) => w.id === prefs.background) ||
          DASHBOARD_WALLPAPERS[0]
        ).src;
  const term = portalSearchKey(query);
  const visibleGroups = term ? p.groups.map(group => ({
    ...group,
    items: portalSearchKey(group.title).includes(term)
      ? group.items
      : group.items.filter(item => portalSearchKey(item.label).includes(term)),
  })).filter(group => group.items.length) : p.groups;
  useEffect(() => {
    if (term) p.onMenuSearch?.({ term, found: visibleGroups.flatMap((g) => g.items.map((i) => i.id)) });
  }, [term]);
  const all = p.groups.flatMap((g) => g.items);
  const module = (id) => all.find((m) => m.id === id);
  const destinations = (ids) =>
    Array.from(new Set(ids)).map(module).filter(Boolean);
  // Redesign is a subview, not a separate permission or navigation target.
  const redesign = p.activeItem === "redesign";
  const currentModule = redesign ? "website" : p.activeItem;
  const primary = destinations(p.primaryItemIds).slice(0, 4);
  const dock = destinations([
    "overview",
    "messages",
    "bookings",
    "resources",
    "orders",
    "clients",
    "moderation",
    "revenue",
    "locations",
    "team",
    "operations",
    "website",
    "profile",
    "appearance",
  ]).slice(0, 7);
  const tiles = p.overview.tiles.filter((t) => module(t.id));
  const records = p.overview.activity
    .filter((r) => module(r.module) && Number.isFinite(Date.parse(r.date)))
    .slice()
    .sort(byRelevance());
  const list = selected
    ? records.filter(
        (r) => dateKey(new Date(r.date), p.overview.timezone) === selected,
      )
    : records;
  const seenKey = "wf-seen-activity:" + p.noticeScope;
  const activityKey = row => JSON.stringify([row.module, row.id, row.noticeDate ?? row.date]);
  const readSeen = () => {
    try { return new Set(JSON.parse(localStorage.getItem(seenKey) || "[]")); }
    catch { return new Set(); }
  };
  const [seen, setSeen] = useState(readSeen);
  useEffect(() => {
    const sync = event => { if (event.key === seenKey || event.key === null) setSeen(readSeen()); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [seenKey]);
  const persistent = (p.persistentNotices || []).filter(row => module(row.module));
  const unseen = persistent.length + new Set(records.filter(row => row.actionable !== false).map(activityKey).filter(key => !seen.has(key))).size;
  const badge = count => count > 99 ? "99+" : count || undefined;
  const notificationDialog = useRef(null);
  const notificationRequest = useRef(null);
  const [notices, setNotices] = useState(null);
  const [noticeError, setNoticeError] = useState(false);
  const [destination, setDestination] = useState(null);
  useEffect(() => () => notificationRequest.current?.abort(), []);
  const openNotifications = async () => {
    notificationRequest.current?.abort();
    const request = new AbortController();
    notificationRequest.current = request;
    setNotices(null);
    setNoticeError(false);
    if (!notificationDialog.current.open) notificationDialog.current.showModal();
    try {
      const rows = await p.loadNotifications(request.signal);
      if (request.signal.aborted) return;
      const visible = rows.filter(row => module(row.module) && Number.isFinite(Date.parse(row.date)))
        .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
      setNotices(visible);
      const keys = visible.map(activityKey);
      setSeen(new Set(keys));
      try { localStorage.setItem(seenKey, JSON.stringify(keys)); } catch {}
    } catch {
      if (!request.signal.aborted) setNoticeError(true);
    }
  };
  useLayoutEffect(() => {
    if (!destination || destination.module !== p.activeItem || details) return;
    const target = host.current.querySelector('[data-notice-id="' + CSS.escape(destination.id) + '"]');
    if (target) {
      target.focus({preventScroll:true});
      target.scrollIntoView({block:"center"});
      setDestination(null);
    }
  }, [destination, p.activeItem, details, p.children]);
  const home = p.activeItem === "overview" && !details;
  const go = (id) => {
    if (id === "detail") {
      setDetails(true);
      p.onExpandedChange(false);
      return;
    }
    if (!module(id)) return;
    setDetails(false);
    p.onNavigate(id);
    p.onExpandedChange(false);
  };
  // An indicator opens its section on the rows it counts.
  const openTile = (tile) => {
    if (p.onNavigate(tile.id, undefined, tile.view) === false) return;
    setDetails(false);
    p.onExpandedChange(false);
    if (tile.target) setDestination({module: tile.id, id: tile.target});
  };
  const openMenu = () => {
    setQuery("");
    p.onExpandedChange(true);
  };
  useLayoutEffect(() => {
    setRoot(
      host.current.shadowRoot || host.current.attachShadow({ mode: "open" }),
    );
  }, []);
  useLayoutEffect(() => {
    if (!root || !redesign) return;
    // The launch button sits below the fold on phones. Reset both scroll
    // containers once on entry, before the new section is painted.
    window.scrollTo({ top: 0, behavior: "instant" });
    host.current.querySelector(".gd-client-work")?.scrollTo({ top: 0, behavior: "instant" });
  }, [root, redesign]);
  useEffect(() => {
    const resize = () => setScale(fit());
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (p.isExpanded && !d.open) { d.showModal(); d.scrollTop = 0; }
    if (!p.isExpanded && d.open) d.close();
  }, [p.isExpanded, root]);
  useEffect(() => {
    setDetails(false);
  }, [p.activeItem]);
  const action = (id, size = "lg") =>
    module(id) && (
      <IconButton
        key={id}
        variant="outline"
        size={size}
        icon={portalIcons[id] || Grid2X2}
        label={module(id).label}
        tip={module(id).label}
        onClick={() => go(id)}
      />
    );
  const monthLabel = month.toLocaleDateString(locale, {
    month: "long",
    year: "numeric",
  });
  const [choosingMonth, setChoosingMonth] = useState(false);
  const monthDialog = useRef(null);
  useEffect(() => {
    const d = monthDialog.current;
    if (!d) return;
    if (choosingMonth && !d.open) d.showModal();
    if (!choosingMonth && d.open) d.close();
  }, [choosingMonth]);
  const monthButton = (variant) => (
    <Pill
      variant={variant}
      size="lg"
      className="g-month-pill"
      onClick={() => setChoosingMonth(true)}
    >
      {variant === "outline" ? monthLabel : month.toLocaleDateString(locale, { month: "short", year: "numeric" })}
    </Pill>
  );
  const selectDay = (d) => {
    const key = dateKey(
      new Date(Date.UTC(month.getFullYear(), month.getMonth(), d, 12)),
      "UTC",
    );
    setSelected(key === selected ? null : key);
  };
  const tones = {};
  for (const r of records) {
    const key = dateKey(new Date(r.date), p.overview.timezone);
    if (
      +key.slice(0, 4) === month.getFullYear() &&
      +key.slice(5, 7) === month.getMonth() + 1
    )
      tones[+key.slice(8)] = "blue";
  }
  const title = tr("My Profile", "Mi perfil"),
    role = p.overview.role;
  const activityTime = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium", timeStyle: "short", timeZone: p.overview.timezone,
  });
  const selectedLabel = selected && new Date(selected + "T12:00:00").toLocaleDateString(
    locale, { month: "long", day: "numeric", year: "numeric" },
  );
  const detailsRows = [
    [tr("Full name", "Nombre completo"), name === p.email ? tr("Not provided", "Sin especificar") : name, "profile", "user"],
    ["Email", p.email, "profile", "mail"],
    [tr("Workspace", "Portal"), p.name, "detail", "briefcase"],
    [tr("Role", "Rol"), role, "profile", "info"],
    [tr("Time zone", "Zona horaria"), p.overview.timezone, "detail", "globe"],
  ];
  const skin = {
    "--ui-scale": scale,
    "--vh": 100 / scale + "dvh",
    "--motion": prefs.motion,
    "--accent": prefs.accent,
    "--glass-blur": prefs.blur + "px",
    "--glass-alpha":
      prefs.alpha === DEFAULT_APPEARANCE.alpha ? 0.36 : prefs.alpha,
    "--bg-dim": prefs.backgroundNatural
      ? 0
      : prefs.dim === DEFAULT_APPEARANCE.dim
        ? 0.26
        : prefs.dim,
  };
  return (
    <div ref={host} className="wf-original-workspace" data-theme={theme}>
      <div slot="settings" className="gd-top-controls" style={{zoom:1/scale}}>
        {p.controls}
        <FullscreenAction lang={p.lang} onActivated={()=>p.onExpandedChange(false)}/>
      </div>
      {p.priorityContent && <div slot="priority" className="wf-workspace-priority">{p.priorityContent}</div>}
      {home && p.audienceSummary && <div slot="audience">{p.audienceSummary}</div>}
      {p.children}
      {root &&
        createPortal(
          <>
            <style>{css}</style>
            <style>{menuCss}</style>
            <div className="g-app" data-motion={prefs.motion > 0 ? undefined : "none"} style={{ ...skin, zoom: scale }}>
              <Background src={wallpaper} />
              <header className="g-topbar">
                <div className="g-topbar__side">
                  <IconButton
                    variant="ghost"
                    size="lg"
                    className={"gd-menu-toggle wf-menu-trigger " + p.mobileToggleClass}
                    aria-expanded={p.isExpanded}
                    aria-controls={p.navigationId}
                    data-wf-menu-motion={prefs.motion>0?undefined:"off"}
                    label={tr("All modules", "Todos los módulos")}
                    onClick={openMenu}
                  ><MenuBurger /></IconButton>
                  <IconButton
                    variant="glass"
                    size="lg"
                    icon="calendar"
                    label={tr("Calendar", "Calendario")}
                    onClick={() => {
                      go("overview");
                      requestAnimationFrame(() =>
                        root
                          .querySelector(".cc")
                          ?.scrollIntoView({ block: "center" }),
                      );
                    }}
                  />
                </div>
                <nav className="g-nav" aria-label={tr("Primary", "Principal")}>
                  {primary.map((i) => (
                    <Pill
                      key={i.id}
                      variant="glass"
                      size="lg"
                      icon={portalIcons[i.id] || Grid2X2}
                      active={i.id === currentModule}
                      aria-label={i.label}
                      className="g-nav__item g-chrome"
                      onClick={() => go(i.id)}
                    >
                      <span className="g-nav__label">{i.label}</span>
                    </Pill>
                  ))}
                </nav>
                <div className="g-topbar__side is-end">
                  <IconButton
                    variant="glass"
                    size="lg"
                    icon={module("messages") ? portalIcons.messages : Activity}
                    badge={module("messages") && badge(p.messageUnread)}
                    label={
                      module("messages")?.label || tr("Activity", "Actividad")
                    }
                    onClick={() => {
                      if (module("messages")) go("messages");
                      else {
                        go("overview");
                        requestAnimationFrame(() =>
                          root
                            .querySelector(".ib")
                            ?.scrollIntoView({ block: "center" }),
                        );
                      }
                    }}
                  />
                  <IconButton
                    variant="glass"
                    size="lg"
                    icon="bell"
                    badge={badge(unseen)}
                    label={tr("Activity notifications", "Notificaciones de actividad") + (unseen ? " (" + unseen + ")" : "")}
                    aria-haspopup="dialog"
                    onClick={openNotifications}
                  />
                  <IconButton
                    variant="glass"
                    size="lg"
                    icon="search"
                    className="g-topbar__search"
                    label={tr("Search modules", "Buscar módulos")}
                    onClick={() => { openMenu(); requestAnimationFrame(() => dialog.current?.querySelector("input[type=search]")?.focus()); }}
                  />
                </div>
              </header>
              <div className="g-dock-wrap">
                <Glass
                  as="nav"
                  from="left"
                  i={0}
                  tone="ink"
                  radius={999}
                  className="g-dock"
                  aria-label={tr("Quick navigation", "Accesos rápidos")}
                >
                  <ul>
                    {dock.map((i, j) => (
                      <li key={i.id} className="g-item" style={{ "--j": j }}>
                        <button
                          type="button"
                          className={
                            "g-dock__item" +
                            (currentModule === i.id ? " is-active" : "")
                          }
                          data-tip={i.label}
                          data-tip-side="right"
                          aria-label={i.label}
                          onClick={() => go(i.id)}
                        >
                          <Icon name={portalIcons[i.id] || Grid2X2} size={20} />
                          {i.id === "messages" && p.messageUnread > 0 && <span className="g-ibtn__badge" aria-hidden="true">{badge(p.messageUnread)}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </Glass>
              </div>
              <div className="g-main">
                <slot name="priority" />
                <div className="g-stage" key={p.activeItem + details}>
                  {home ? (
                    <>
                      <div className="g-pagehead">
                        <div className="g-pagehead__title">
                          <IconButton
                            variant="glass"
                            size="lg"
                            icon={Grid2X2}
                            label={tr("All modules", "Todos los módulos")}
                            onClick={openMenu}
                          />
                          <h1>{title}</h1>
                        </div>
                        <div className="g-pagehead__actions">
                          <Pill
                            variant="glass"
                            size="lg"
                            onClick={() => go("detail")}
                          >
                            {module("overview")?.label}
                          </Pill>
                          {monthButton("glass")}
                        </div>
                      </div>
                      {p.error && <p role="alert">{p.error}</p>}
                      {p.notice && <p role="status">{p.notice}</p>}
                      <div className="pv-grid">
                        {/* Work first: phones follow this order; wider grids place each area. */}
                        <Panel
                          i={1}
                          from="right"
                          className="pb"
                          title={
                            <Pill
                              variant="ink"
                              size="lg"
                              iconRight="chevronDown"
                              className="pb__group-pill"
                              aria-haspopup="dialog"
                              onClick={openMenu}
                            >
                              {tr("Operations", "Operaciones")}
                            </Pill>
                          }
                          actions={
                            <>
                              <IconButton
                                icon={ArrowDownAZ}
                                aria-pressed={sort}
                                variant="outline"
                                size="lg"
                                active={sort}
                                label={tr("Sort by name", "Ordenar por nombre")}
                                onClick={() => setSort(!sort)}
                              />
                              <IconButton
                                icon="info"
                                variant="outline"
                                size="lg"
                                label={tr("Details", "Detalles")}
                                onClick={() => go("detail")}
                              />
                            </>
                          }
                        >
                          <div className="pb__cards">
                            {(sort
                              ? [...tiles].sort((a, b) =>
                                  module(a.id).label.localeCompare(
                                    module(b.id).label,
                                    locale,
                                  ),
                                )
                              : tiles
                            ).map((tile, j) => {
                              const [tint, bar] = colors[j % colors.length],
                                label = module(tile.id).label,
                                percent = tile.total
                                  ? Math.round((tile.amount * 100) / tile.total)
                                  : 0;
                              const count = tile.note || (tile.total
                                ? tr(`${tile.amount} of ${tile.total}`, `${tile.amount} de ${tile.total}`)
                                : tr("No records", "Sin registros"));
                              return (
                                <Glass
                                  as="button"
                                  type="button"
                                  key={tile.id + (tile.target || "")}
                                  flat
                                  tint={tint}
                                  radius={20}
                                  className="pcard g-item"
                                  style={{ "--j": j }}
                                  onClick={() => openTile(tile)}
                                >
                                  <span className="pcard__title">
                                    <span>{label}</span>
                                    <Icon name="arrowUpRight" size={18} />
                                  </span>
                                  <span className="pcard__stage">
                                    <span>{tile.caption}</span>
                                    {tile.value !== undefined
                                      ? <strong className="pcard__value">{tile.value}</strong>
                                      : tile.total > 0 && <strong>{percent}%</strong>}
                                  </span>
                                  <span aria-hidden="true">
                                    <ProgressBar value={percent} color={bar} height={5} />
                                  </span>
                                  <span className="pcard__count">{count}</span>
                                </Glass>
                              );
                            })}
                            {!tiles.length && (
                              <Pill variant="outline" onClick={openMenu}>
                                {tr("Open modules", "Abrir módulos")}
                              </Pill>
                            )}
                          </div>
                        </Panel>
                        <Panel
                          i={4}
                          from="right"
                          title={tr("Activity", "Actividad")}
                          className="ib"
                          titleAddon={
                            <IconButton
                              icon={selected ? Activity : "info"}
                              size="sm"
                              variant="outline"
                              label={selected ? tr("All activity", "Toda la actividad") : tr("Details", "Detalles")}
                              onClick={() => {
                                if (selected) setSelected(null);
                                else go("detail");
                              }}
                            />
                          }
                        >
                          {selected && <time className="ib__date" dateTime={selected}>{selectedLabel}</time>}
                          <ul className="ib__list">
                            {list.slice(0, 5).map((r) => (
                              <li
                                key={r.module + r.id}
                                className="ib__msg g-item"
                              >
                                <button
                                  className="ib__body"
                                  onClick={() => go(r.module)}
                                >
                                  <Avatar name={r.title} size={36} aria-hidden="true" />
                                  <span className="ib__text">
                                    <strong>{r.title}</strong>
                                    <span>{r.description}</span>
                                    <time dateTime={new Date(r.date).toISOString()}>
                                      {activityTime.format(new Date(r.date))}
                                    </time>
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                          {!list.length && (
                            <p>
                              {tr(
                                "No activity for this period.",
                                "Sin actividad en este periodo.",
                              )}
                            </p>
                          )}
                        </Panel>
                        <Panel
                          i={3}
                          from="bottom"
                          title={tr("Calendar", "Calendario")}
                          className="cc"
                          titleAddon={action(
                            module("bookings") ? "bookings" : "operations",
                            "sm",
                          )}
                          actions={
                            <IconButton
                              variant="outline"
                              icon={CalendarCheck}
                              label={tr("Today", "Hoy")}
                              onClick={() => {
                                setMonth(new Date(today + "T12:00:00"));
                                setSelected(today);
                              }}
                            />
                          }
                        >
                          <div className="cc__nav">
                            <IconButton
                              icon="arrowLeft"
                              variant="outline"
                              label={tr("Previous month", "Mes anterior")}
                              onClick={() => moveMonth(-1)}
                            />
                            <h3 className="cc__month" aria-live="polite">{monthLabel}</h3>
                            <IconButton
                              icon="arrowRight"
                              variant="outline"
                              label={tr("Next month", "Mes siguiente")}
                              onClick={() => moveMonth(1)}
                            />
                          </div>
                          <MonthGrid
                            key={month.getFullYear() + "-" + month.getMonth()}
                            label={monthLabel}
                            markedLabel={tr("Has activity", "Con actividad")}
                            locale={locale}
                            year={month.getFullYear()}
                            month={month.getMonth()}
                            tones={tones}
                            selected={selected ? +selected.slice(8) : undefined}
                            today={
                              +today.slice(0, 4) === month.getFullYear() &&
                              +today.slice(5, 7) === month.getMonth() + 1
                                ? +today.slice(8)
                                : undefined
                            }
                            onSelect={selectDay}
                          />
                          <div className="cc__selection" role="status">
                            {selected && <time dateTime={selected}>{selectedLabel}</time>}
                            {selected && (list.length
                              ? tr(`Activity: ${list.length}`, `Actividad: ${list.length}`)
                              : tr("No activity", "Sin actividad"))}
                          </div>
                        </Panel>
                        <Panel i={0} from="left" className="pc">
                          <div className="pc__top">
                            <Avatar
                              name={name}
                              src={photo}
                              size={112}
                              className="pc__avatar g-item"
                            />
                            <div className="pc__id g-item">
                              <h2>{name}</h2>
                              <p>{role}</p>
                            </div>
                            <IconButton
                              variant="outline"
                              icon={module("profile") ? portalIcons.profile : Grid2X2}
                              label={module("profile")?.label || tr("All modules", "Todos los módulos")}
                              onClick={() =>
                                module("profile") ? go("profile") : openMenu()
                              }
                            />
                          </div>
                          <div className="pc__contacts">
                            {destinations([
                              ...p.primaryItemIds.filter(
                                (id) => id !== "overview",
                              ),
                              "profile",
                            ])
                              .slice(0, 4)
                              .map((i) =>
                                action(i.id),
                              )}
                          </div>
                          <div className="pc__slots">
                            <div>
                              <span className="pc__label">
                                {tr("Activity", "Actividad")}
                              </span>
                              <div className="pc__slot-row">
                                {monthButton("outline")}
                                {action(
                                  module("bookings")
                                    ? "bookings"
                                    : "operations",
                                )}
                              </div>
                            </div>
                            <Pill
                              className="pc__meetings"
                              size="lg"
                              variant="outline"
                              onClick={() => go("detail")}
                            >
                              {tr("Details", "Detalles")}
                            </Pill>
                          </div>
                        </Panel>
                        <Panel
                          i={2}
                          from="left"
                          title={tr(
                            "Detailed Information",
                            "Información detallada",
                          )}
                          className="di"
                        >
                          <ul className="di__list">
                            {detailsRows.map(([label, value, id, icon], j) => (
                              <li
                                key={label}
                                className="di__row g-item"
                                style={{ "--j": j }}
                              >
                                <button
                                  type="button"
                                  className="di__main"
                                  onClick={() => id === "detail" || module(id) ? go(id) : openMenu()}
                                >
                                  <Icon name={icon} size={18} />
                                  <span className="di__text">
                                    <span>{label}</span>
                                    <strong>{value || tr("Not provided", "Sin especificar")}</strong>
                                  </span>
                                  <Icon name="chevronRight" size={16} />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </Panel>
                        {p.audienceSummary && <Panel i={5} from="bottom" title={tr("Marketplace audience","Audiencia del Marketplace")}>
                          <slot name="audience" />
                          <Pill variant="outline" onClick={()=>go("audience")}>{tr("View audience","Ver audiencia")}</Pill>
                        </Panel>}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="g-pagehead">
                        <div className="g-pagehead__title">
                          <IconButton
                            icon="arrowLeft"
                            variant="glass"
                            size="lg"
                            label={title}
                            onClick={() => go("overview")}
                          />
                          <h1>{redesign ? tr("Redesign website", "Rediseñar página") : module(p.activeItem)?.label || p.name}</h1>
                        </div>
                      </div>
                      <slot />
                    </>
                  )}
                </div>
              </div>
              <dialog ref={notificationDialog} className="g-notifications wf-dropdown-dialog"
                data-wf-menu-motion={prefs.motion>0?undefined:"off"}
                aria-label={tr("Activity notifications", "Notificaciones de actividad")}
                onClose={() => notificationRequest.current?.abort()}>
                <div className="g-pop-head">
                  <h2>{tr("Notifications", "Notificaciones")}</h2>
                  <IconButton icon="x" label={tr("Close", "Cerrar")} onClick={() => notificationDialog.current.close()} />
                </div>
                {noticeError ? <div role="alert">
                  <p>{tr("Notifications could not be loaded.", "No se pudieron cargar las notificaciones.")}</p>
                  <Pill onClick={openNotifications}>{tr("Retry", "Reintentar")}</Pill>
                </div> : notices === null ? <p role="status">{tr("Loading…", "Cargando…")}</p>
                  : !notices.length && !persistent.length ? <p role="status">{tr("No activity yet.", "Todavía no hay actividad.")}</p>
                  : <ul>{[...persistent,...notices].map(row => <li key={row.module + ":" + row.id}>
                    <button type="button" onClick={() => {
                      if (p.onNavigate(row.module, row.id) === false) return;
                      notificationDialog.current.close();
                      setDetails(false);
                      if(row.target)setDestination({module:row.module,id:row.target});
                      else if(!persistent.some(item=>item.id===row.id))setDestination(row);
                    }}>
                      <strong>{row.title}</strong><span>{row.description}</span>
                      {!persistent.some(item=>item.id===row.id)&&<time dateTime={row.date}>{new Date(row.date).toLocaleString(locale, {
                        timeZone:p.overview.timezone, dateStyle:"medium", timeStyle:"short"
                      })}</time>}
                    </button>
                  </li>)}</ul>}
              </dialog>
              <dialog
                ref={monthDialog}
                aria-label={tr("Select month", "Elegir mes")}
                onCancel={() => setChoosingMonth(false)}
                onClose={() => setChoosingMonth(false)}
              >
                <div className="g-pop-head">
                  <h2>{tr("Select month", "Elegir mes")}</h2>
                  <IconButton
                    icon="x"
                    label={tr("Close", "Cerrar")}
                    onClick={() => setChoosingMonth(false)}
                  />
                </div>
                <div className="g-mp__head">
                  <IconButton
                    icon="chevronLeft"
                    label={tr("Previous year", "Año anterior")}
                    onClick={() => moveMonth(-12)}
                  />
                  <strong>{month.getFullYear()}</strong>
                  <IconButton
                    icon="chevronRight"
                    label={tr("Next year", "Año siguiente")}
                    onClick={() => moveMonth(12)}
                  />
                </div>
                <div className="g-mp__grid">
                  {Array.from({ length: 12 }, (_, m) => (
                    <button
                      type="button"
                      key={m}
                      className={m === month.getMonth() ? "is-active" : ""}
                      onClick={() => {
                        moveMonth(m - month.getMonth());
                        setChoosingMonth(false);
                      }}
                    >
                      {new Date(2024, m, 1).toLocaleDateString(locale, {
                        month: "short",
                      })}
                    </button>
                  ))}
                </div>
              </dialog>
              <dialog
                ref={dialog}
                id={p.navigationId}
                className="gd-navigation wf-dropdown-dialog"
                data-wf-menu-motion={prefs.motion>0?undefined:"off"}
                aria-label={tr("All modules", "Todos los módulos")}
                onCancel={() => p.onExpandedChange(false)}
                onClose={(event) => {
                  // A queued close event can arrive after a rapid reopen.
                  if (!event.currentTarget.open) p.onExpandedChange(false);
                }}
              >
                <div className="gd-menu-header">
                  <div className="g-pop-head">
                    <h2>{p.name}</h2>
                    <IconButton
                      icon="x"
                      label={tr("Close", "Cerrar")}
                      onClick={() => p.onExpandedChange(false)}
                    />
                  </div>
                  <input
                    type="search"
                    placeholder={tr("Module or category", "Módulo o categoría")}
                    aria-label={tr("Search modules", "Buscar módulos")}
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); dialog.current.scrollTop = 0; }}
                  />
                </div>
                {visibleGroups.map((g) => (
                  <section key={g.title} aria-label={g.title}>
                    <h3>{g.title}</h3>
                    <div className="ov-row">
                      {g.items.map((i) => (
                        <Pill
                          key={i.id}
                          data-module={i.id}
                          icon={portalIcons[i.id] || Grid2X2}
                          aria-current={i.id === currentModule ? "page" : undefined}
                          onClick={() => go(i.id)}
                        >
                          {i.label}
                        </Pill>
                      ))}
                    </div>
                  </section>
                ))}
                {term && !visibleGroups.length && (
                    <p role="status">
                      {tr("No matching modules.", "Ningún módulo coincide.")}
                    </p>
                  )}
                <slot name="settings" />
                <div className="ov-row">
                  {p.links.map((i) => (
                    <Pill
                      key={i.id}
                      as="a"
                      href={i.href}
                      target={i.external ? "_blank" : undefined}
                      rel={i.external ? "noreferrer" : undefined}
                    >
                      {i.label}
                    </Pill>
                  ))}
                  <Pill onClick={p.onLogout}>{p.logoutLabel}</Pill>
                </div>
              </dialog>
            </div>
          </>,
          root,
        )}
    </div>
  );
}
