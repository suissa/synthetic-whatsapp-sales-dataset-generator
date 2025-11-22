// src/ollamaClient.ts
import { Agent, setGlobalDispatcher } from "undici";
import { logger } from "./logger";

export interface OllamaClientConfig {
  baseUrl?: string;
  timeoutMs?: number; // opcional, se quiser um abort "manual" depois
}

// configura o dispatcher global do undici com timeouts bem altos
setGlobalDispatcher(
  new Agent({
    // tempo máximo esperando HEADERS antes de declarar timeout
    headersTimeout: 3000_000, // 5 minutos
    // tempo máximo para o corpo; 0 = sem limite
    bodyTimeout: 0,
  }),
);

export class OllamaClient {
  private baseUrl: string;
  private timeoutMs: number;

  constructor(cfg: OllamaClientConfig = {}) {
    this.baseUrl = cfg.baseUrl ?? "http://localhost:11434";

    // timeout opcional nosso (abortController). Se não quiser, pode remover.
    this.timeoutMs =
      cfg.timeoutMs ??
      (process.env.OLLAMA_TIMEOUT_MS
        ? Number(process.env.OLLAMA_TIMEOUT_MS)
        : 3000_000); // 5 min default
  }

  async generate(model: string, prompt: string): Promise<string> {
    const url = `${this.baseUrl.replace(/\/$/, "")}/api/generate`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);
    const startedAt = Date.now();

    try {
      logger.task("Chamando Ollama", {
        scope: "OLLAMA",
        meta: {
          url,
          model,
        },
      });

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          stream: false,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const text = await res.text();
        logger.warn("Resposta inválida do Ollama", {
          scope: "OLLAMA",
          meta: {
            status: res.status,
            bodyPreview: text.slice(0, 200),
            durationMs: Date.now() - startedAt,
          },
        });
        throw new Error(`Ollama error (${res.status}): ${text}`);
      }

      const data = (await res.json()) as { response: string };
      logger.success("Resposta recebida do Ollama", {
        scope: "OLLAMA",
        meta: {
          bytes: data.response.length,
          durationMs: Date.now() - startedAt,
        },
      });
      return data.response;
    } catch (err: any) {
      if (err?.name === "AbortError") {
        logger.error("Timeout ao chamar Ollama", {
          scope: "OLLAMA",
          meta: {
            timeoutMs: this.timeoutMs,
            model,
            durationMs: Date.now() - startedAt,
          },
        });
        throw new Error(
          `Ollama request timed out after ${this.timeoutMs}ms for model "${model}"`,
        );
      }
      logger.error("Falha desconhecida no Ollama", {
        scope: "OLLAMA",
        meta: {
          message: err instanceof Error ? err.message : String(err),
          durationMs: Date.now() - startedAt,
        },
      });
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  extractJson<T = any>(raw: string): T {
    const first = raw.indexOf("{");
    const last = raw.lastIndexOf("}");
    if (first === -1 || last === -1 || last <= first) {
      throw new Error("Could not find JSON object in LLM response.");
    }
    const sliced = raw.slice(first, last + 1);
    return JSON.parse(sliced) as T;
  }
}
