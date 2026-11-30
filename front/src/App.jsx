import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { api, post } from "./api";
import { initials } from "./shared";
import AuthScreen from "./AuthScreen";
import CreateLesson from "./CreateLesson";
import Dashboard from "./Dashboard";
import Room from "./Room";

const currentRoom = () => location.hash.match(/^#\/aula\/(\d+)$/)?.[1] || null;

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lessons, setLessons] = useState([]);
  const [health, setHealth] = useState(null);
  const [section, setSection] = useState("all");
  const [creating, setCreating] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuCollapsed, setMenuCollapsed] = useState(false);
  const [room, setRoom] = useState(currentRoom);
  const [connectionError, setConnectionError] = useState("");

  useEffect(() => {
    let active = true;
    api("/auth/me")
      .then((account) => {
        if (active) setUser(account);
      })
      .catch((error) => {
        if (active && error.status !== 401) setConnectionError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const handleHash = () => setRoom(currentRoom());
    window.addEventListener("hashchange", handleHash);
    return () => {
      active = false;
      window.removeEventListener("hashchange", handleHash);
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function load() {
      try {
        const [catalog, system] = await Promise.all([
          api("/lessons"),
          api("/health"),
        ]);
        if (!active) return;
        setLessons(catalog);
        setHealth(system);
        setConnectionError("");
      } catch (error) {
        if (!active) return;
        if (error.status === 401) setUser(null);
        else {
          setHealth(null);
          setConnectionError(
            "Conexão com o servidor interrompida. Tentando reconectar…",
          );
        }
      }
    }
    load();
    const timer = setInterval(load, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [user]);

  async function logout() {
    try {
      await post("/auth/logout");
      setMenuOpen(false);
      setMenuCollapsed(false);
      setUser(null);
      setLessons([]);
      setSection("all");
      location.hash = "";
    } catch (error) {
      toast.error(error.message);
    }
  }

  const open = (id) => {
    location.hash = "/aula/" + id;
  };
  const back = () => {
    location.hash = "";
  };
  const teacher = user?.role === "teacher";
  const role = teacher ? "Professor" : "Aluno";
  const navigation = [
    ["all", "dashboard", "Visão geral"],
    ...(teacher ? [["mine", "video_library", "Minhas aulas"]] : []),
    ["history", "history", "Histórico"],
  ];

  if (loading)
    return (
      <main className="mx-auto max-w-5xl space-y-6 p-8" aria-busy="true">
        <Skeleton className="h-10 w-44" />
        <Skeleton className="h-56" />
      </main>
    );

  function selectSection(key) {
    back();
    setSection(key);
    setMenuOpen(false);
  }

  const renderMenu = ({ desktop = false, collapsed = false } = {}) => (
    <>
      <div
        className={`flex items-center justify-between gap-2 ${collapsed ? "flex-col" : ""}`}
      >
        <Button
          variant="ghost"
          className={`w-fit gap-2 hover:bg-transparent ${collapsed ? "px-0" : "px-1"}`}
          title={collapsed ? "EduStream" : undefined}
          onClick={() => selectSection("all")}
        >
          <Badge className="size-8 rounded-lg p-0">
            <span className="material-icons-outlined" aria-hidden="true">
              sensors
            </span>
          </Badge>
          <span
            className={
              collapsed ? "sr-only" : "text-base font-extrabold tracking-tight"
            }
          >
            EduStream
          </span>
        </Button>
        {desktop && (
          <Button
            size="icon"
            variant="ghost"
            aria-label={
              collapsed ? "Expandir menu lateral" : "Minimizar menu lateral"
            }
            title={
              collapsed ? "Expandir menu lateral" : "Minimizar menu lateral"
            }
            aria-controls="desktop-navigation"
            aria-expanded={!collapsed}
            onClick={() => setMenuCollapsed((value) => !value)}
          >
            <span className="material-icons-outlined" aria-hidden="true">
              {collapsed ? "chevron_right" : "chevron_left"}
            </span>
          </Button>
        )}
      </div>
      <nav
        id={desktop ? "desktop-navigation" : undefined}
        aria-label="Menu principal"
        className="flex flex-col gap-1"
      >
        {navigation.map(([key, icon, label]) => (
          <Button
            key={key}
            variant={section === key && !room ? "secondary" : "ghost"}
            aria-current={section === key && !room ? "page" : undefined}
            title={collapsed ? label : undefined}
            className={`h-10 rounded-xl ${collapsed ? "px-0" : "justify-start gap-2.5 px-3"}`}
            onClick={() => selectSection(key)}
          >
            <span className="material-icons-outlined" aria-hidden="true">
              {icon}
            </span>
            <span className={collapsed ? "sr-only" : undefined}>{label}</span>
          </Button>
        ))}
      </nav>
      <div
        className={`mt-auto flex items-center gap-2.5 border-t pt-4 ${collapsed ? "flex-col" : ""}`}
      >
        <Avatar title={collapsed ? user.name : undefined}>
          <AvatarFallback className="bg-secondary font-bold text-primary">
            {initials(user.name)}
          </AvatarFallback>
        </Avatar>
        <div className={collapsed ? "sr-only" : "min-w-0 flex-1"}>
          <p className="truncate text-sm font-bold" title={user.name}>
            {user.name}
          </p>
          <p className="text-xs text-muted-foreground">{role}</p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Sair da conta"
          title="Sair da conta"
          onClick={logout}
        >
          <span className="material-icons-outlined" aria-hidden="true">
            logout
          </span>
        </Button>
      </div>
    </>
  );

  return (
    <>
      <Toaster richColors position="top-right" />
      {!user ? (
        <AuthScreen onAuth={setUser} connectionError={connectionError} />
      ) : (
        <div
          data-panel-role={user.role}
          className={`min-h-svh bg-background ${menuCollapsed ? "lg:pl-20" : "lg:pl-60"}`}
        >
          <aside
            className={`fixed inset-y-4 left-4 z-40 hidden lg:block ${menuCollapsed ? "w-14" : "w-56"}`}
          >
            <Card
              className={`h-full gap-5 overflow-y-auto rounded-2xl shadow-sm ${menuCollapsed ? "p-2" : "p-4"}`}
            >
              {renderMenu({ desktop: true, collapsed: menuCollapsed })}
            </Card>
          </aside>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Abrir menu"
                className="absolute top-5 left-5 z-30 size-10 rounded-xl border bg-card shadow-sm lg:hidden"
              >
                <span className="material-icons-outlined" aria-hidden="true">
                  menu
                </span>
              </Button>
            </SheetTrigger>
            <SheetContent
              side="left"
              data-panel-role={user.role}
              aria-describedby={undefined}
              className="inset-y-4 left-4 h-auto w-60 max-w-[calc(100%-2rem)] gap-5 overflow-y-auto rounded-2xl border bg-card p-4"
            >
              <SheetTitle className="sr-only">Menu principal</SheetTitle>
              {renderMenu()}
            </SheetContent>
          </Sheet>
          <main className="mx-auto max-w-7xl space-y-5 px-5 pt-20 pb-8 lg:px-8 lg:pt-8">
            {connectionError && (
              <Alert variant="destructive">
                <AlertDescription>{connectionError}</AlertDescription>
              </Alert>
            )}
            {teacher && health && !health.streaming.available && (
              <Alert>
                <AlertDescription>
                  O servidor está sem GStreamer. A criação de aulas continua
                  disponível.
                </AlertDescription>
              </Alert>
            )}
            {room ? (
              <Room key={room} id={room} user={user} onBack={back} />
            ) : (
              <Dashboard
                user={user}
                lessons={lessons}
                section={section}
                onOpen={open}
                onCreate={() => setCreating(true)}
              />
            )}
          </main>
          {creating && (
            <CreateLesson
              onClose={() => setCreating(false)}
              onCreated={(lesson) => {
                setCreating(false);
                setLessons((items) => [lesson, ...items]);
                open(lesson.id);
                toast.success("Sala de aula criada.");
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
