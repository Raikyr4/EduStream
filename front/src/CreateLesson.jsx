import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { post } from "./api";

export default function CreateLesson({ onClose, onCreated }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      onCreated(await post("/lessons", data));
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent data-panel-role="teacher">
        <DialogHeader>
          <DialogTitle>Nova aula</DialogTitle>
          <DialogDescription>
            Crie a sala e configure a transmissão em seguida.
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <Field>
            <FieldLabel htmlFor="lesson-title">Título da aula</FieldLabel>
            <Input
              id="lesson-title"
              name="title"
              required
              minLength={3}
              maxLength={120}
              placeholder="Ex.: Introdução aos sistemas multimídia"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="lesson-subject">Disciplina</FieldLabel>
            <Input
              id="lesson-subject"
              name="subject"
              required
              minLength={2}
              maxLength={60}
              placeholder="Ex.: Sistemas Multimídia"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="lesson-description">Sobre a aula</FieldLabel>
            <Textarea
              id="lesson-description"
              name="description"
              rows={3}
              maxLength={2000}
              placeholder="Descrição opcional"
            />
          </Field>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={busy}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Criando…" : "Criar sala de aula"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
