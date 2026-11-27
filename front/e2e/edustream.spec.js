import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { execFileSync, spawn } from "node:child_process";
import { resolve } from "node:path";

const TRANSMITTER_PORT = 18091;
const startTransmitter = async () => {
  const app = spawn(
    resolve("../transmissor/build/edustream-transmissor.exe"),
    [],
    {
      cwd: resolve("../transmissor"),
      env: {
        ...process.env,
        TRANSMITTER_PORT: String(TRANSMITTER_PORT),
        TRANSMITTER_OPEN_BROWSER: "false",
        EDUSTREAM_SERVER: "http://127.0.0.1:8080",
      },
      stdio: "ignore",
    },
  );
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${TRANSMITTER_PORT}/local/state`);
      if (r.ok) return app;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  app.kill();
  throw new Error("Transmissor nao iniciou");
};

test("professor transmite pelo Transmissor, aluno reproduz audio/video e conversa; interface responsiva", async ({
  browser,
  page,
}) => {
  const suffix = Date.now();
  const users = [];
  let lessonId;
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  mkdirSync("../tests/artifacts", { recursive: true });
  const register = async (page, name, role) => {
    await page.goto("/");
    await page
      .getByRole("button", { name: "Criar uma conta", exact: true })
      .click();
    await page
      .getByRole("button", {
        name: role === "teacher" ? "Sou professor" : "Sou aluno",
      })
      .click();
    await page.getByLabel("Seu nome").fill(name);
    await page
      .getByLabel("E-mail", { exact: true })
      .fill(`${role}${suffix}@test.invalid`);
    await page.getByLabel("Senha", { exact: true }).fill("TesteNavegador!42");
    await page.getByRole("button", { name: "Criar minha conta" }).click();
    await expect(
      page.getByRole("heading", {
        name: new RegExp("Olá, " + name.split(" ")[0]),
      }),
    ).toBeVisible();
    const me = await (await page.request.get("/api/auth/me")).json();
    users.push(me.id);
  };
  let studentContext, transmitterContext, transmitterApp;
  try {
    await page.goto("/");
    await page.screenshot({
      path: "../tests/artifacts/login.png",
      fullPage: true,
    });
    await register(page, "Marina Costa", "teacher");
    for (const [title, subject, description] of [
      [
        "Da captura à transmissão: como o vídeo viaja",
        "Sistemas Multimídia",
        "Explore o caminho do áudio e do vídeo, da câmera até a sua tela.",
      ],
      [
        "Algoritmos que conectam ideias",
        "Estruturas de Dados",
        "Uma conversa sobre listas, filas e aplicações no mundo real.",
      ],
      [
        "Primeiros passos na programação C++",
        "Programação",
        "Construa uma base sólida para transformar suas ideias em código.",
      ],
    ]) {
      const response = await page.request.post("/api/lessons", {
        data: { title, subject, description },
      });
      expect(response.status()).toBe(201);
    }
    await page.reload();
    await expect(
      page.getByText("Da captura à transmissão: como o vídeo viaja", {
        exact: true,
      }),
    ).toBeVisible();
    await page.screenshot({
      path: "../tests/artifacts/dashboard.png",
      fullPage: true,
    });
    await page.getByRole("button", { name: "Nova aula", exact: true }).click();
    await page.getByLabel("Título da aula").fill("Aula ao vivo de integração");
    await page
      .getByLabel("Disciplina", { exact: true })
      .fill("Sistemas Multimídia");
    await page
      .getByLabel("Sobre a aula")
      .fill("Vídeo H.264, áudio AAC e interação com a turma.");
    await page.getByRole("button", { name: "Criar sala de aula" }).click();
    await expect(
      page.getByRole("heading", { name: "Aula ao vivo de integração" }),
    ).toBeVisible();
    lessonId = page.url().split("/").at(-1);
    await expect(
      page.getByRole("link", { name: "Abrir o Transmissor" }),
    ).toBeVisible();
    // Professor -> Aplicacao EduStream Transmissor -> Inicia aula
    transmitterApp = await startTransmitter();
    transmitterContext = await browser.newContext({
      baseURL: `http://127.0.0.1:${TRANSMITTER_PORT}`,
      viewport: { width: 1280, height: 900 },
    });
    const transmitter = await transmitterContext.newPage();
    transmitter.on("pageerror", (error) => errors.push(error.message));
    await transmitter.goto("/");
    await transmitter
      .getByLabel("Servidor de streaming")
      .fill("http://127.0.0.1:8080");
    await transmitter
      .getByLabel("E-mail do professor")
      .fill(`teacher${suffix}@test.invalid`);
    await transmitter.getByLabel("Senha").fill("TesteNavegador!42");
    await transmitter
      .getByRole("button", { name: "Conectar ao servidor" })
      .click();
    await transmitter
      .getByRole("combobox", { name: "Aula", exact: true })
      .selectOption(lessonId);
    await transmitter.getByLabel("Sinal de teste").check();
    await transmitter.screenshot({
      path: "../tests/artifacts/transmissor.png",
      fullPage: true,
    });
    await transmitter.getByRole("button", { name: "Iniciar aula" }).click();
    await expect(
      transmitter
        .getByLabel("Estado da transmissão")
        .getByText("Ao vivo", { exact: true })
        .first(),
    ).toBeVisible({ timeout: 40000 });
    await expect
      .poll(() => page.locator("video").evaluate((v) => v.readyState), {
        timeout: 30000,
      })
      .toBeGreaterThanOrEqual(3);
    studentContext = await browser.newContext({
      baseURL: "http://127.0.0.1:8080",
      viewport: { width: 1440, height: 1000 },
    });
    const student = await studentContext.newPage();
    student.on("pageerror", (error) => errors.push(error.message));
    await register(student, "Lucas Almeida", "student");
    await student.goto(`/#/aula/${lessonId}`);
    await expect(student.locator("video")).toBeVisible();
    await expect
      .poll(() => student.locator("video").evaluate((v) => v.currentTime), {
        timeout: 30000,
      })
      .toBeGreaterThan(1);
    await expect
      .poll(() => student.locator("video").evaluate((v) => v.videoWidth))
      .toBe(1280);
    await student.getByRole("button", { name: "Ativar som" }).click();
    expect(await student.locator("video").evaluate((v) => v.muted)).toBe(false);
    await student
      .getByRole("textbox", { name: "Mensagem", exact: true })
      .fill("Olá, professora! Imagem e áudio chegando.");
    await student.getByRole("button", { name: "Enviar mensagem" }).click();
    await expect(
      page.getByText("Olá, professora! Imagem e áudio chegando.", {
        exact: true,
      }),
    ).toBeVisible();
    await page.screenshot({
      path: "../tests/artifacts/room.png",
      fullPage: true,
    });
    await student.setViewportSize({ width: 390, height: 844 });
    await student.screenshot({
      path: "../tests/artifacts/mobile.png",
      fullPage: true,
    });
    expect(
      await student.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await transmitter.screenshot({
      path: "../tests/artifacts/transmissor-ao-vivo.png",
      fullPage: true,
    });
    // Professor -> Transmissor -> Encerra aula
    await transmitter
      .getByRole("button", { name: "Encerrar aula", exact: true })
      .click();
    await expect(
      transmitter.getByRole("button", { name: "Iniciar aula" }),
    ).toBeVisible();
    await expect(
      student.getByRole("heading", { name: "Esta aula foi encerrada" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  } finally {
    if (lessonId)
      await page.request.post(`/api/lessons/${lessonId}/stop`, { data: {} });
    await studentContext?.close();
    await transmitterContext?.close();
    transmitterApp?.kill();
    if (users.length)
      execFileSync("python", [resolve("../tests/cleanup.py"), ...users], {
        stdio: "pipe",
      });
  }
});
