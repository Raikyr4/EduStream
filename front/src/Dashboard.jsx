import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { date, statusLabel, statusStyle } from "./shared";

const filters = [
  ["all", "Todas"],
  ["live", "Ao vivo"],
  ["ready", "Programadas"],
];

export default function Dashboard({
  user,
  lessons,
  section,
  onOpen,
  onCreate,
}) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const teacher = user.role === "teacher";
  const list = lessons.filter((lesson) => {
    if (section === "history" && lesson.status !== "ended") return false;
    if (section === "mine" && lesson.teacher_id !== user.id) return false;
    if (section === "all" && lesson.status === "ended") return false;
    if (section !== "history" && filter !== "all" && lesson.status !== filter)
      return false;
    return [lesson.title, lesson.subject, lesson.teacher_name].some((text) =>
      text
        ?.toLocaleLowerCase("pt-BR")
        .includes(query.trim().toLocaleLowerCase("pt-BR")),
    );
  });
  const title = {
    all: "Aulas disponíveis",
    mine: "Minhas aulas",
    history: "Histórico de aulas",
  }[section];

  return (
    <>
      {section === "all" && (
        <Card className="dashboard-banner player-grid overflow-hidden border-0 py-7 text-white sm:py-9">
          <CardHeader className="gap-3 px-6 sm:px-9">
            <CardDescription className="self-center font-bold text-inherit opacity-90">
              {teacher ? "Portal do professor" : "Portal do aluno"}
            </CardDescription>
            {teacher && (
              <CardAction className="row-span-1">
                <Button size="sm" onClick={onCreate}>
                  <span className="material-icons-outlined" aria-hidden="true">
                    add
                  </span>{" "}
                  Nova aula
                </Button>
              </CardAction>
            )}
            <CardTitle className="col-span-full">
              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                Olá, {user.name.split(" ")[0]}.
              </h1>
            </CardTitle>
            <CardDescription className="col-span-full max-w-lg text-base text-inherit opacity-90">
              {teacher
                ? "Crie uma aula e gerencie a transmissão na própria sala."
                : "Encontre sua próxima aula e participe ao vivo com a turma."}
            </CardDescription>
          </CardHeader>
        </Card>
      )}
      <section aria-labelledby="catalog-title" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2
            id="catalog-title"
            className="text-xl font-extrabold tracking-tight"
          >
            {title}
          </h2>
          {section === "mine" && (
            <Button onClick={onCreate}>
              <span className="material-icons-outlined" aria-hidden="true">
                add
              </span>{" "}
              Nova aula
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {section !== "history" && (
            <Tabs value={filter} onValueChange={setFilter}>
              <TabsList aria-label="Filtrar aulas">
                {filters.map(([key, label]) => (
                  <TabsTrigger key={key} value={key}>
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}
          <div className="relative w-full sm:max-w-xs">
            <span
              className="material-icons-outlined pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            >
              search
            </span>
            <Input
              className="bg-card pl-9"
              aria-label="Buscar aulas"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar aulas"
              type="search"
            />
          </div>
        </div>
        {list.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.map((lesson) => (
              <Card key={lesson.id} className="gap-4 shadow-sm">
                <CardHeader className="gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="secondary"
                      className="size-9 rounded-lg p-0 text-primary"
                    >
                      <span
                        className="material-icons-outlined"
                        aria-hidden="true"
                      >
                        video_library
                      </span>
                    </Badge>
                    <Badge className={statusStyle[lesson.status]}>
                      {statusLabel[lesson.status]}
                    </Badge>
                  </div>
                  <CardDescription>{lesson.subject}</CardDescription>
                  <CardTitle className="line-clamp-2 leading-snug">
                    {lesson.title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="min-h-12 text-sm text-muted-foreground">
                  <p>{lesson.teacher_name}</p>
                  {lesson.created_at && (
                    <p className="mt-1 text-xs">{date(lesson.created_at)}</p>
                  )}
                </CardContent>
                <CardFooter className="mt-auto">
                  <Button
                    variant="outline"
                    className="w-full justify-between"
                    onClick={() => onOpen(lesson.id)}
                  >
                    {lesson.status === "live" ? "Entrar na aula" : "Abrir sala"}
                    <span
                      className="material-icons-outlined"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        ) : (
          <Empty className="min-h-48 border border-dashed bg-card">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <span className="material-icons-outlined" aria-hidden="true">
                  video_library
                </span>
              </EmptyMedia>
              <EmptyTitle>Nenhuma aula encontrada</EmptyTitle>
              <EmptyDescription>
                {query
                  ? "Tente buscar por outro título ou disciplina."
                  : "As aulas desta categoria aparecerão aqui."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>
    </>
  );
}
