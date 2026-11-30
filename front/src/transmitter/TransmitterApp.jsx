import { useEffect, useState } from "react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { local, localPost } from "./local";

export default function TransmitterApp() {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let active = true;
    let timer;
    async function load() {
      try {
        const status = await local("/state");
        if (active) {
          setState(status);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        if (active) timer = setTimeout(load, 1500);
      }
    }
    load();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  async function action(path) {
    setError("");
    setBusy(true);
    try {
      await localPost(path);
      setState(await local("/state"));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center p-5 sm:p-10">
      <Card className="w-full max-w-lg gap-5 shadow-sm">
        <CardHeader className="gap-3">
          <Badge className="size-10 rounded-xl">
            <span
              className="material-icons-outlined !text-2xl"
              aria-hidden="true"
            >
              sensors
            </span>
          </Badge>
          <CardTitle>
            <h1 className="text-2xl font-extrabold tracking-tight">
              EduStream Transmissor
            </h1>
          </CardTitle>
          <CardDescription>
            {state?.paired
              ? "Use a conta vinculada na sala de aula do portal ou troque o vínculo para usar outra conta de professor."
              : "Gere um código para vincular este computador pelo estúdio de transmissão no portal."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {(offline || error || state?.control_error) && (
            <Alert variant="destructive">
              <AlertDescription>
                {offline
                  ? "O Transmissor local não está respondendo."
                  : error || state.control_error}
              </AlertDescription>
            </Alert>
          )}
          {!state && !offline && <Skeleton className="h-10" aria-busy="true" />}
          {state && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={state.paired ? "default" : "secondary"}>
                  {state.paired ? "Computador vinculado" : "Aguardando vínculo"}
                </Badge>
                <Badge variant="outline">
                  {state.gstreamer
                    ? "GStreamer disponível"
                    : "GStreamer indisponível"}
                </Badge>
              </div>
              {state.paired && state.paired_owner && (
                <p className="text-sm">
                  Conta vinculada <strong>{state.paired_owner}</strong>
                </p>
              )}
              <p className="text-sm break-all text-muted-foreground">
                Servidor: {state.server}
              </p>
              {state.code && (
                <Field>
                  <FieldLabel htmlFor="local-code">
                    Código de vinculação
                  </FieldLabel>
                  <Input
                    id="local-code"
                    className="font-mono text-lg tracking-widest"
                    value={state.code.toUpperCase()}
                    readOnly
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <p className="text-sm text-muted-foreground">
                    Digite o código no estúdio de transmissão da sua aula. Ele
                    vale por dez minutos.
                  </p>
                </Field>
              )}
              {!state.paired && !state.code && (
                <Button
                  onClick={() => action("/pair")}
                  disabled={busy || offline}
                >
                  <span className="material-icons-outlined" aria-hidden="true">
                    link
                  </span>
                  Gerar código de vinculação
                </Button>
              )}
              {state.paired && (
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline">
                    <a href={state.server}>Abrir portal</a>
                  </Button>
                  {!["connecting", "live"].includes(state.phase) && (
                    <Button
                      variant="outline"
                      disabled={busy || offline}
                      onClick={() => action("/unlink")}
                    >
                      Trocar conta vinculada
                    </Button>
                  )}
                </div>
              )}
              {["connecting", "live"].includes(state.phase) && (
                <Alert>
                  <AlertDescription className="space-y-3">
                    <p>Captura em andamento: {state.lesson?.title}</p>
                    <Button
                      variant="destructive"
                      onClick={() => action("/stop")}
                      disabled={busy || offline}
                    >
                      <span
                        className="material-icons-outlined"
                        aria-hidden="true"
                      >
                        stop_circle
                      </span>
                      Parar captura neste computador
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
              {state.error && (
                <Alert variant="destructive">
                  <AlertDescription>{state.error}</AlertDescription>
                </Alert>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
