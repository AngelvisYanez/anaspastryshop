"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  Menu, Bell, User, Settings, LogOut,
  ChevronDown, CheckCircle2, AlertTriangle, Info,
} from "lucide-react";

const NOTIFICATION_REFRESH_MS = 5 * 60_000;

const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Inicio",
  "/dashboard/insights": "Insights",
  "/dashboard/cursos": "Cursos & Workshops",
  "/dashboard/usuarios": "Usuarios",
  "/dashboard/pagos": "Pagos",
  "/dashboard/emails": "Emails",
  "/dashboard/logs": "Registro de Eventos",
  "/dashboard/settings": "Configuración",
  "/dashboard/metodos-pago": "Métodos de Pago",
  "/dashboard/modulos": "Módulos",
  "/dashboard/api-config": "Config. APIs",
  "/dashboard/mis-cursos": "Mis Cursos",
  "/dashboard/galeria": "Galería",
};

type Notification = {
  id: string;
  type: "success" | "warning" | "info";
  title: string;
  description: string;
  time: string;
  read: boolean;
  href: string;
};

function timeAgo(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Fecha no disponible";
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 0) return "hace un momento";
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)}h`;
  return `hace ${Math.floor(diff / 86400)}d`;
}

export default function DashboardHeader({
  user,
  onMenuClick,
}: {
  user: any;
  onMenuClick?: () => void;
}) {
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const getPageTitle = (path: string) => {
    if (PAGE_TITLES[path]) return PAGE_TITLES[path];
    for (const [key, value] of Object.entries(PAGE_TITLES)) {
      if (path.startsWith(key) && key !== "/dashboard") return value;
    }
    return "Panel de Control";
  };

  const roleLabel =
    user.role === "ADMIN" ? "Administrador" : "Alumno";

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    if (notifOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [notifOpen]);

  // react-doctor-disable-next-line react-doctor/no-fetch-in-effect -- the notification list only exists for the signed-in client, and is refetched when the panel opens; there is no server render to move this into
  useEffect(() => {
    if (!notifOpen) return;
    setLoading(true);
    fetch("/api/notifications")
      .then((r) => (r.ok ? r.json() : { notifications: [] }))
      .then((data) => {
        setNotifications(data.notifications ?? []);
        setUnreadCount(data.unreadCount ?? 0);
      })
      .catch(() => setNotifications([]))
      .finally(() => setLoading(false));
  }, [notifOpen]);

  // react-doctor-disable-next-line react-doctor/no-fetch-in-effect -- the unread badge is per-session client state that must stay fresh after mutations, so it is fetched on mount
  useEffect(() => {
    if (user.role !== "ADMIN" || notifOpen) return;

    let request: AbortController | undefined;

    function updateCount() {
      if (document.visibilityState !== "visible" || request) return;
      const controller = new AbortController();
      request = controller;
      fetch("/api/notifications/count", { signal: controller.signal })
        .then((r) => r.ok ? r.json() : null)
        .then((data) => { if (data && !controller.signal.aborted) setUnreadCount(data.count ?? 0); })
        .catch(() => {})
        .finally(() => { request = undefined; });
    }

    updateCount();
    const interval = window.setInterval(updateCount, NOTIFICATION_REFRESH_MS);
    window.addEventListener("focus", updateCount);
    document.addEventListener("visibilitychange", updateCount);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", updateCount);
      document.removeEventListener("visibilitychange", updateCount);
      request?.abort();
    };
  }, [user.role, notifOpen]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    if (profileOpen) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [profileOpen]);

  const markAllAsRead = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { method: "PATCH" });
      if (!res.ok) return;
      const updated = await fetch("/api/notifications");
      if (!updated.ok) return;
      const data = await updated.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Keep the current list available for retry.
    } finally {
      setLoading(false);
    }
  };

  const notifIcon = (type: Notification["type"]) => {
    if (type === "success") return <CheckCircle2 size={15} className="text-green-500 shrink-0 mt-0.5" />;
    if (type === "warning") return <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" />;
    return <Info size={15} className="text-blue-500 shrink-0 mt-0.5" />;
  };

  return (
    <header className="h-14 sm:h-16 bg-card/80 backdrop-blur-md border-b border-card-border px-3 sm:px-5 md:px-6 flex items-center justify-between sticky top-0 z-30 shrink-0">
      <div className="flex items-center gap-3">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="p-2 text-muted hover:text-foreground hover:bg-card-hover rounded-lg lg:hidden transition-colors"
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>
        )}
        <div>
          <h1 className="text-sm sm:text-base font-bold text-foreground leading-none">
            {getPageTitle(pathname)}
          </h1>
          <span className="text-[11px] text-muted font-medium hidden sm:block mt-0.5">
            Ana&apos;s Pastry Shop
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Notificaciones */}
        <div className="relative" ref={panelRef}>
          <button
            onClick={() => setNotifOpen((v) => !v)}
            className="relative p-2 text-muted hover:text-foreground hover:bg-card-hover rounded-lg transition-colors"
            aria-label="Notificaciones"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-accent rounded-full ring-2 ring-card animate-pulse" />
            )}
          </button>

          {notifOpen && (
            <div className="fixed top-14 left-3 right-3 w-auto sm:absolute sm:top-full sm:left-auto sm:right-0 sm:mt-2 sm:w-96 bg-card border border-card-border rounded-xl shadow-xl z-50 overflow-hidden text-left animate-in fade-in zoom-in-95 duration-100">
              <div className="p-4 border-b border-card-border flex items-center justify-between">
                <div>
                  <p className="font-bold text-sm text-foreground">Notificaciones</p>
                  <p className="text-[11px] text-muted font-medium">
                    {unreadCount > 0 ? `${unreadCount} sin leer` : "Todo al día"}
                  </p>
                </div>
                {notifications.some((n) => !n.read && n.id.startsWith("review-")) && (
                  <button
                    onClick={markAllAsRead}
                    className="text-[11px] font-bold text-accent hover:underline"
                  >
                    Marcar leídas
                  </button>
                )}
              </div>

              <div className="max-h-[min(70dvh,28rem)] overflow-y-auto divide-y divide-card-border">
                {loading ? (
                  <div className="p-8 text-center text-xs text-muted">Cargando...</div>
                ) : notifications.length === 0 ? (
                  <div className="p-8 text-center">
                    <Bell size={24} className="mx-auto text-muted/30 mb-2" />
                    <p className="text-xs font-medium text-muted">No tienes notificaciones</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <Link
                      key={n.id}
                      href={n.href}
                      onClick={() => setNotifOpen(false)}
                      className={`p-3.5 flex gap-3 hover:bg-card-hover transition-colors ${
                        !n.read ? "bg-accent/5" : ""
                      }`}
                    >
                      {notifIcon(n.type)}
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-foreground leading-snug">{n.title}</p>
                        <p className="text-[11px] text-muted leading-relaxed mt-0.5">{n.description}</p>
                        <p className="text-[11px] text-muted/50 mt-1">{timeAgo(n.time)}</p>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-5 w-px bg-card-border mx-1" />

        {/* Profile Dropdown */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-card-hover transition-colors"
            aria-label="Menú de usuario"
          >
            <div className="w-7 h-7 rounded-full bg-accent-solid text-white flex items-center justify-center text-xs font-black shadow-sm overflow-hidden shrink-0">
              {user.image ? (
                <img src={user.image} alt="" className="w-full h-full object-cover" />
              ) : (
                (user.name || user.email || "U").charAt(0).toUpperCase()
              )}
            </div>
            <span className="text-xs font-bold text-foreground hidden sm:block max-w-[120px] truncate">
              {user.name || "Mi Cuenta"}
            </span>
            <ChevronDown size={14} className="text-muted hidden sm:block" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-52 bg-card border border-card-border rounded-xl shadow-xl z-50 overflow-hidden text-left py-1 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-4 py-2.5 border-b border-card-border">
                <p className="text-xs font-bold text-foreground truncate">{user.name || "Usuario"}</p>
                <p className="text-[11px] text-muted truncate">{user.email}</p>
                <span className="inline-block mt-1 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider bg-accent-subtle text-accent rounded-full">
                  {roleLabel}
                </span>
              </div>

              <Link
                href="/dashboard/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
              >
                <User size={14} className="text-muted" />
                Mi Perfil
              </Link>
              <Link
                href="/dashboard/settings"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold text-foreground hover:bg-card-hover transition-colors"
              >
                <Settings size={14} className="text-muted" />
                Configuración
              </Link>

              <div className="h-px bg-card-border my-1" />

              <button
                onClick={() => signOut({ callbackUrl: "/" })}
                className="w-full flex items-center gap-2 px-4 py-2 text-xs font-semibold text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
              >
                <LogOut size={14} />
                Cerrar Sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
