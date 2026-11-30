import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { post } from "./api";

export default function AuthScreen({ onAuth, connectionError }) {
  const [signup, setSignup] = useState(false);
  const [role, setRole] = useState("student");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    try {
      onAuth(
        await post(
          signup ? "/auth/register" : "/auth/login",
          signup ? { ...data, role } : data,
        ),
      );
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center p-5 sm:p-10">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border bg-card shadow-sm md:grid-cols-[1fr_1fr]">
        <section className="player-grid flex min-h-60 flex-col items-start justify-between gap-10 p-7 text-white md:min-h-144 md:p-12">
          <div className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <Badge className="size-10 rounded-xl bg-white/15 p-0 text-white">
              <span
                className="material-icons-outlined !text-2xl"
                aria-hidden="true"
              >
                sensors
              </span>
            </Badge>
            EduStream
          </div>
          <div>
            <h1 className="max-w-sm text-4xl leading-[1.08] font-extrabold tracking-tight sm:text-5xl">
              Sua sala de aula, ao vivo.
            </h1>
            <p className="mt-4 max-w-xs text-base leading-relaxed text-blue-100">
              Crie transmissões ou participe das aulas da sua turma em um só
              lugar.
            </p>
          </div>
          <div className="hidden items-center gap-2 text-sm text-blue-100 md:flex">
            <span className="material-icons-outlined" aria-hidden="true">
              video_chat
            </span>{" "}
            Aulas ao vivo e chat em tempo real
          </div>
        </section>
        <Card className="justify-center gap-5 rounded-none border-0 py-8 shadow-none sm:px-5 md:py-12">
          <CardHeader>
            <CardTitle className="text-2xl font-extrabold tracking-tight">
              {signup ? "Crie sua conta" : "Entre no EduStream"}
            </CardTitle>
            <CardDescription>
              {signup
                ? "Escolha como você vai usar o EduStream."
                : "Acesse suas aulas com o seu e-mail."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              {signup && (
                <>
                  <div
                    className="grid grid-cols-2 gap-2"
                    role="group"
                    aria-label="Perfil de acesso"
                  >
                    <Button
                      type="button"
                      variant={role === "student" ? "secondary" : "outline"}
                      aria-pressed={role === "student"}
                      onClick={() => setRole("student")}
                    >
                      Sou aluno
                    </Button>
                    <Button
                      type="button"
                      variant={role === "teacher" ? "secondary" : "outline"}
                      aria-pressed={role === "teacher"}
                      onClick={() => setRole("teacher")}
                    >
                      Sou professor
                    </Button>
                  </div>
                  <Field>
                    <FieldLabel htmlFor="name">Seu nome</FieldLabel>
                    <Input
                      id="name"
                      autoComplete="name"
                      name="name"
                      minLength={2}
                      maxLength={80}
                      required
                    />
                  </Field>
                </>
              )}
              <Field>
                <FieldLabel htmlFor="email">E-mail</FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  maxLength={200}
                  placeholder="nome@exemplo.com"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">Senha</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={8}
                  maxLength={72}
                  required
                />
              </Field>
              {(error || connectionError) && (
                <Alert variant="destructive">
                  <AlertDescription>
                    {error || connectionError}
                  </AlertDescription>
                </Alert>
              )}
              <Button className="h-10 w-full" disabled={busy} type="submit">
                {busy ? "Aguarde…" : signup ? "Criar minha conta" : "Entrar"}
                <span className="material-icons-outlined" aria-hidden="true">
                  arrow_forward
                </span>
              </Button>
            </form>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-1 text-sm text-muted-foreground">
              {signup ? "Já tem uma conta?" : "Primeiro acesso?"}
              <Button
                type="button"
                variant="link"
                className="px-1"
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                }}
              >
                {signup ? "Voltar para o login" : "Criar uma conta"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
