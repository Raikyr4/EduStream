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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, post } from "./api";

const localSetup =
  import.meta.env.VITE_TRANSMITTER_URL ||
  "http://localhost:8090/transmissor.html";

export default function Studio({ lesson, onRefresh }) {
  const [devices, setDevices] = useState([]);
  const [selected, setSelected] = useState("");
  const [source, setSource] = useState("camera");
  const [video, setVideo] = useState("default");
  const [audio, setAudio] = useState("default");
  const [pairing, setPairing] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pollError, setPollError] = useState("");
  const [request, setRequest] = useState(null);

  useEffect(() => {
    let active = true;
    let timer;
    async function load() {
      try {
        const items = await api("/transmitters");
        if (active) {
          setDevices(items);
          setPollError("");
        }
      } catch (failure) {
        if (active) setPollError(failure.message);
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

  const active = ["live", "starting"].includes(lesson.status);
  const running = devices.find((item) => item.report.lesson_id === lesson.id);
  const device =
    active && running
      ? running
      : devices.find((item) => item.id === selected) ||
        devices.find((item) => item.online) ||
        devices[0];
  const available = device?.report.devices;
  const selectedVideo = available?.video?.some((item) => item.id === video)
    ? video
    : "default";
  const selectedAudio = available?.audio?.some((item) => item.id === audio)
    ? audio
    : "default";
  const inOtherRoom =
    device?.report.lesson_id &&
    device.report.lesson_id !== lesson.id &&
    ["live", "connecting"].includes(device.report.phase);
  const hasAcknowledged = request && device?.report.completed === request.id;
  const outstanding = request && !hasAcknowledged;
  const pending =
    Boolean(outstanding && Date.now() < request.expiresAt) || device?.pending;
  const commandError = hasAcknowledged ? device.report.command_error : "";
  const timeout =
    outstanding && !pending
      ? "O transmissor não confirmou o comando. Atualize a sala e tente novamente."
      : "";
  const studioError =
    pollError ||
    (!pairing && error) ||
    commandError ||
    timeout ||
    (device?.online && !device.report.gstreamer
      ? "O GStreamer está indisponível no computador selecionado."
      : "") ||
    (inOtherRoom ? "Este computador está transmitindo outra aula." : "") ||
    (device?.report.lesson_id === lesson.id ? device.report.error : "");

  async function claim(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const item = await post("/transmitters/claim", { code: code.trim() });
      setDevices((items) => [
        ...items.filter((device) => device.id !== item.id),
        { ...item, online: false, report: {} },
      ]);
      setSelected(item.id);
      setCode("");
      setPairing(false);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function command(action) {
    setError("");
    setBusy(true);
    try {
      const response = await post(`/transmitters/${device.id}/command`, {
        action,
        lesson_id: lesson.id,
        ...(action === "start"
          ? { source, video: selectedVideo, audio: selectedAudio }
          : {}),
      });
      setRequest({ id: response.id, expiresAt: Date.now() + 23000 });
      onRefresh();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    setBusy(true);
    setError("");
    try {
      await post(`/transmitters/${device.id}/revoke`);
      setDevices((items) => items.filter((item) => item.id !== device.id));
      setSelected("");
      setRequest(null);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="gap-4" aria-label="Estúdio de transmissão">
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <span
              className="material-icons-outlined text-primary"
              aria-hidden="true"
            >
              tune
            </span>{" "}
            Estúdio de transmissão
          </CardTitle>
          <Badge
            variant="outline"
            className={
              device?.online && !pollError
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "text-muted-foreground"
            }
          >
            {device?.online && !pollError
              ? "Transmissor conectado"
              : device
                ? "Transmissor offline"
                : "Sem transmissor vinculado"}
          </Badge>
        </div>
        <CardDescription>
          {pollError
            ? "Não foi possível consultar o estado do transmissor."
            : device?.online
              ? "O computador selecionado já está vinculado à sua conta. Você pode iniciar a transmissão por aqui."
              : device
                ? "O computador já está vinculado. Abra o EduStream Transmissor nele para ficar online."
                : "Vincule o computador que fará a captura à sua conta de professor."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {devices.length > 0 && (
          <Field>
            <FieldLabel htmlFor="computer">Computador</FieldLabel>
            <Select
              value={device?.id || ""}
              disabled={active || busy || pending}
              onValueChange={(id) => {
                setSelected(id);
                setVideo("default");
                setAudio("default");
                setRequest(null);
                setError("");
              }}
            >
              <SelectTrigger id="computer" className="w-full">
                <SelectValue placeholder="Escolha o transmissor" />
              </SelectTrigger>
              <SelectContent>
                {devices.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                    {item.online ? "" : " (offline)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
        {!active && device?.online && !inOtherRoom && (
          <div className="grid gap-3 sm:grid-cols-3">
            <Field>
              <FieldLabel htmlFor="source">Fonte</FieldLabel>
              <Select
                value={source}
                onValueChange={setSource}
                disabled={busy || pending}
              >
                <SelectTrigger id="source" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="camera">Câmera e microfone</SelectItem>
                  <SelectItem value="test">Sinal de teste</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {source === "camera" && (
              <>
                <Field>
                  <FieldLabel htmlFor="video">Câmera</FieldLabel>
                  <Select
                    value={selectedVideo}
                    onValueChange={setVideo}
                    disabled={busy || pending}
                  >
                    <SelectTrigger id="video" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Padrão do sistema</SelectItem>
                      {available?.video?.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel htmlFor="audio">Microfone</FieldLabel>
                  <Select
                    value={selectedAudio}
                    onValueChange={setAudio}
                    disabled={busy || pending}
                  >
                    <SelectTrigger id="audio" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="default">Padrão do sistema</SelectItem>
                      {available?.audio?.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          {item.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </>
            )}
          </div>
        )}
        {studioError && (
          <Alert variant="destructive">
            <AlertDescription>{studioError}</AlertDescription>
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          {active ? (
            <Button
              variant="destructive"
              onClick={() => command("stop")}
              disabled={busy || pending || pollError || !running?.online}
            >
              <span className="material-icons-outlined" aria-hidden="true">
                stop_circle
              </span>
              {pending ? "Aguardando transmissor…" : "Encerrar transmissão"}
            </Button>
          ) : (
            device?.online && (
              <>
                <Button
                  onClick={() => command("start")}
                  disabled={
                    busy ||
                    pending ||
                    pollError ||
                    inOtherRoom ||
                    !device.report.gstreamer
                  }
                >
                  <span className="material-icons-outlined" aria-hidden="true">
                    sensors
                  </span>
                  {pending ? "Aguardando transmissor…" : "Iniciar transmissão"}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => command("refresh")}
                  disabled={busy || pending || pollError || inOtherRoom}
                >
                  <span className="material-icons-outlined" aria-hidden="true">
                    refresh
                  </span>
                  Atualizar dispositivos
                </Button>
              </>
            )
          )}
          <Dialog
            open={pairing}
            onOpenChange={(open) => {
              setPairing(open);
              setError("");
            }}
          >
            <DialogTrigger asChild>
              <Button variant={device ? "outline" : "default"} disabled={busy}>
                <span className="material-icons-outlined" aria-hidden="true">
                  link
                </span>
                {devices.length
                  ? "Vincular outro computador"
                  : "Vincular transmissor"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>
                  {devices.length
                    ? "Vincular outro computador"
                    : "Vincular transmissor"}
                </DialogTitle>
                <DialogDescription>
                  No computador que vai transmitir, abra o Transmissor, clique
                  em “Gerar código de vinculação” e cole o código abaixo. Se
                  aparecer outra conta vinculada, clique em “Trocar conta
                  vinculada” primeiro.
                </DialogDescription>
              </DialogHeader>
              <Button asChild variant="outline" className="w-fit">
                <a href={localSetup} target="_blank" rel="noreferrer">
                  <span className="material-icons-outlined" aria-hidden="true">
                    open_in_new
                  </span>
                  Abrir configuração local
                </a>
              </Button>
              <form className="space-y-4" onSubmit={claim}>
                <Field>
                  <FieldLabel htmlFor="pairing-code">
                    Código de vinculação
                  </FieldLabel>
                  <Input
                    id="pairing-code"
                    autoComplete="off"
                    spellCheck={false}
                    minLength={10}
                    maxLength={10}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    required
                  />
                </Field>
                {error && (
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <Button type="submit" disabled={busy}>
                  {busy ? "Vinculando…" : "Vincular computador"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          {device && !active && !inOtherRoom && (
            <Button variant="ghost" disabled={busy || pending} onClick={revoke}>
              Remover vínculo
            </Button>
          )}
        </div>
        {active && !running?.online && (
          <p className="text-sm text-muted-foreground">
            Para interromper a captura enquanto o transmissor estiver offline,
            use o controle de parada no aplicativo local.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
