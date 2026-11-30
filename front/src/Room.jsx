import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { api, post } from "./api";
import { date, initials, statusLabel, statusStyle } from "./shared";
import Studio from "./Studio";

const Player = lazy(() => import("./Player"));

export default function Room({ id, user, onBack }) {
  const [lesson, setLesson] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [room, history] = await Promise.all([
        api("/lessons/" + id),
        api(`/lessons/${id}/messages`),
      ]);
      setLesson(room);
      setMessages(history);
      setError("");
    } catch (failure) {
      setError(failure.message);
    }
  }, [id]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 2500);
    return () => clearInterval(timer);
  }, [load]);

  const ownsLesson = lesson?.teacher_id === user.id && user.role === "teacher";
  const live = lesson?.status === "live";
  useEffect(() => {
    if (!live || ownsLesson) return;
    const beat = () => post(`/lessons/${id}/heartbeat`).catch(() => {});
    beat();
    const timer = setInterval(beat, 15000);
    return () => clearInterval(timer);
  }, [id, live, ownsLesson]);

  async function send(event) {
    event.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await post(`/lessons/${id}/messages`, { body: text.trim() });
      setText("");
      await load();
    } catch (failure) {
      toast.error(failure.message);
    } finally {
      setSending(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(location.href);
      toast.success("Link da sala copiado.");
    } catch {
      toast.error("Copie o endereço da sala na barra do navegador.");
    }
  }

  return (
    <div className="space-y-5">
      <Button variant="ghost" className="-ml-2" onClick={onBack}>
        <span className="material-icons-outlined" aria-hidden="true">
          arrow_back
        </span>{" "}
        Voltar para as aulas
      </Button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {lesson ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge className={statusStyle[lesson.status]}>
                  {statusLabel[lesson.status]}
                </Badge>
                <span className="text-sm font-bold text-muted-foreground">
                  {lesson.subject}
                </span>
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {lesson.title}
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {lesson.teacher_name}
                {live && ` · ${lesson.viewers} assistindo`}
              </p>
            </div>
            <Button variant="outline" onClick={copyLink}>
              <span className="material-icons-outlined" aria-hidden="true">
                link
              </span>
              Copiar link
            </Button>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-5">
              {ownsLesson && lesson.status !== "ended" && (
                <Studio lesson={lesson} onRefresh={load} />
              )}
              <Suspense
                fallback={<Skeleton className="aspect-video rounded-xl" />}
              >
                <Player lesson={lesson} muted />
              </Suspense>
              {lesson.description && (
                <Card className="gap-3">
                  <CardHeader>
                    <CardTitle>Sobre a aula</CardTitle>
                  </CardHeader>
                  <CardContent className="whitespace-pre-wrap text-sm text-muted-foreground">
                    {lesson.description}
                  </CardContent>
                </Card>
              )}
            </div>
            <Card className="gap-0 pb-0">
              <CardHeader className="gap-2 border-b pb-4">
                <CardTitle className="flex items-center gap-2">
                  <span
                    className="material-icons-outlined text-primary"
                    aria-hidden="true"
                  >
                    chat
                  </span>{" "}
                  Chat da aula
                </CardTitle>
                <CardDescription>
                  {live
                    ? "Converse com a turma durante a transmissão."
                    : "Disponível durante a transmissão."}
                </CardDescription>
              </CardHeader>
              <CardContent className="p-0">
                <div
                  className="max-h-96 min-h-60 space-y-4 overflow-y-auto p-4"
                  role="log"
                  aria-label="Mensagens da aula"
                >
                  {messages.length ? (
                    messages.map((message) => (
                      <div
                        className="flex items-start gap-2.5"
                        key={message.id}
                      >
                        <Avatar className="size-8">
                          <AvatarFallback className="bg-secondary text-[11px] font-bold text-primary">
                            {initials(message.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-extrabold">
                              {message.name}
                            </p>
                            {message.role === "teacher" && (
                              <Badge variant="secondary">Professor</Badge>
                            )}
                          </div>
                          <p className="mt-1 text-sm break-words">
                            {message.body}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {date(message.created_at)}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <Empty className="min-h-48 p-4">
                      <EmptyHeader>
                        <EmptyMedia variant="icon">
                          <span
                            className="material-icons-outlined"
                            aria-hidden="true"
                          >
                            chat_bubble_outline
                          </span>
                        </EmptyMedia>
                        <EmptyTitle>Nenhuma mensagem</EmptyTitle>
                        <EmptyDescription>
                          {live
                            ? "Envie a primeira mensagem para a turma."
                            : "As mensagens aparecerão aqui."}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  )}
                </div>
                {live && (
                  <form className="flex gap-2 border-t p-4" onSubmit={send}>
                    <Input
                      aria-label="Sua mensagem"
                      placeholder="Escreva uma mensagem"
                      maxLength={1000}
                      value={text}
                      onChange={(event) => setText(event.target.value)}
                    />
                    <Button
                      type="submit"
                      size="icon"
                      aria-label="Enviar mensagem"
                      disabled={sending || !text.trim()}
                    >
                      <span
                        className="material-icons-outlined"
                        aria-hidden="true"
                      >
                        send
                      </span>
                    </Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : (
        !error && <Skeleton className="h-80 rounded-xl" aria-busy="true" />
      )}
    </div>
  );
}
