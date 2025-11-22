// src/generateSyntheticDataset.ts
import {
  Conversation,
  ConversationMessage,
  DatasetGenerationOptions,
  DatasetInputs,
  PhoneEntry,
  Scenario,
} from "./types";
import { OllamaClient } from "./ollamaClient";
import { buildTimestampsForConversation } from "./timestamps";
import * as fs from "fs";
import * as path from "path";
import { logger, withLoggedStep } from "./logger";

export interface GenerateSyntheticResult {
  conversations: Conversation[];
  updatedPhones: PhoneEntry[];
  scenarios: Scenario[];
}

interface LlmsConversationMessage {
  role: "agent" | "customer";
  text: string;
  intent?: string;
  sentiment?: string;
  funnel_stage?: string;
}

interface LlmsConversation {
  messages: LlmsConversationMessage[];
}

function buildPromptForScenario(
  inputs: DatasetInputs,
  scenario: Scenario,
): string {
  const phone = inputs.phones.find((p) => p.phone_id === scenario.phone_id);
  const customer = inputs.customers.find(
    (c) => c.phone_id === scenario.phone_id,
  );
  const agent = inputs.agents.find((a) => a.agent_id === scenario.agent_id);
  const product = inputs.products.find(
    (p) => p.product_id === scenario.main_product_id,
  );

  if (!phone || !customer || !agent || !product) {
    throw new Error(
      `Missing metadata for scenario ${scenario.scenario_id} (phone/agent/product).`,
    );
  }

  const ctx = {
    scenario,
    phone,
    customer,
    agent,
    product,
  };

  const ctxJson = JSON.stringify(ctx, null, 2);

  return `
Você vai simular uma CONVERSA de vendas entre um AGENTE e um CLIENTE pelo WhatsApp.

O contexto abaixo contém:
- perfil do cliente (demografia + comportamento + segmento)
- perfil do agente (estilo, experiência, poder de desconto, etc.)
- produto principal (nome, ticket, categoria)
- cenário (intenção inicial, resultado desejado, canal, limites)

Use linguagem brasileira natural, com variação de formalidade conforme o perfil.

Formato de SAÍDA:
Um JSON ÚNICO no formato:

{
  "messages": [
    {
      "role": "agent" | "customer",
      "text": "conteúdo da mensagem",
      "intent": "rótulo de intenção da mensagem (opcional)",
      "sentiment": "positivo|neutro|negativo (opcional)",
      "funnel_stage": "topo|meio|fundo|pos_venda (opcional)"
    }
  ]
}

Regras:
- Comece SEMPRE pelo agente se o cenário for "novo_interesse" ou "retomada_contato".
- Respeite "max_messages" e "max_duration_minutes" para o tamanho da conversa.
- Ajuste tom, nível de detalhes e pressão de venda conforme:
  - style e experience_level do agente
  - segment e behavior_profile do cliente
  - ticket e complexity do produto
- Se o desired_outcome for:
  - "win": feche a venda com clareza (confirmação de dados / pagamento / contrato).
  - "follow_up": termine com agendamento ou promessa concreta de volta.
  - "lose": registre objeção final clara.
  - "abandoned": cliente simplesmente para de responder em algum momento.
- NÃO use markdown nem listas, apenas texto de chat.

Contexto para a conversa:

${ctxJson}

Responda APENAS com o JSON descrito, nenhum texto adicional.
`;
}

/**
 * Simple concurrency helper.
 */
async function runWithConcurrency<T>(
  maxParallel: number,
  items: T[],
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  const queue = items.map((_, idx) => idx);
  let active = 0;
  return new Promise((resolve, reject) => {
    const next = () => {
      if (queue.length === 0 && active === 0) {
        resolve();
        return;
      }
      while (active < maxParallel && queue.length > 0) {
        const idx = queue.shift()!;
        active++;
        worker(items[idx], idx)
          .then(() => {
            active--;
            next();
          })
          .catch((err) => {
            reject(err);
          });
      }
    };
    next();
  });
}

export async function generateSyntheticDataset(
  inputs: DatasetInputs,
  options: DatasetGenerationOptions,
): Promise<GenerateSyntheticResult> {
  const {
    model,
    ollamaUrl,
    numConversations,
    parallel = 4,
    outDir,
    baseDate = new Date(),
  } = options;

  const client = new OllamaClient({ baseUrl: ollamaUrl });

  logger.task("Iniciando geração sintética de conversas", {
    scope: "GEN",
    meta: {
      model,
      numConversations,
      parallel,
      outDir,
    },
  });

  const scenarios: Scenario[] = inputs.scenarios
    ? [...inputs.scenarios]
    : (() => {
        throw new Error(
          "generateSyntheticDataset requires scenarios in DatasetInputs.",
        );
      })();

  const selectedScenarios = scenarios.slice(0, numConversations);
  const conversations: Conversation[] = [];
  const phoneById = new Map<string, PhoneEntry>();
  for (const p of inputs.phones) phoneById.set(p.phone_id, { ...p });

  let convCounter = 0;
  const progressInterval = Math.max(1, Math.floor(selectedScenarios.length / 10));

  await runWithConcurrency(
    parallel,
    selectedScenarios,
    async (scenario, idx) => {
      const prompt = buildPromptForScenario(inputs, scenario);
      const raw = await withLoggedStep(
        "LLM - conversa sintética",
        () => client.generate(model, prompt),
        {
          scope: "LLM",
          meta: {
            scenario: scenario.scenario_id,
            model,
            channel: scenario.channel,
          },
        },
      );
      const parsed = client.extractJson<LlmsConversation>(raw);

      if (!parsed.messages || !Array.isArray(parsed.messages)) {
        throw new Error(
          `Invalid LLM output for scenario ${scenario.scenario_id}`,
        );
      }

      const timestamps = buildTimestampsForConversation(
        new Date(baseDate.getTime() + idx * 60_000),
        parsed.messages.length,
      );

      const messages: ConversationMessage[] = parsed.messages.map((m, i) => ({
        message_id: `msg_${(i + 1).toString().padStart(4, "0")}`,
        role: m.role,
        channel: scenario.channel,
        timestamp: timestamps[i],
        text: m.text,
        intent: m.intent,
        sentiment: m.sentiment,
        funnel_stage: m.funnel_stage,
      }));

      const conversation_id = `conv_${(++convCounter)
        .toString()
        .padStart(6, "0")}`;

      const conv: Conversation = {
        conversation_id,
        phone_id: scenario.phone_id,
        scenario_id: scenario.scenario_id,
        messages,
      };

      conversations.push(conv);

      const phone = phoneById.get(scenario.phone_id);
      if (phone) {
        phone.used = true;
        phone.used_in_conversations.push(conversation_id);
      }

      if (
        (idx + 1) % progressInterval === 0 ||
        idx === selectedScenarios.length - 1
      ) {
        logger.info("Conversas em andamento", {
          scope: "GEN",
          meta: {
            prontas: idx + 1,
            total: selectedScenarios.length,
          },
        });
      }
    },
  );

  const updatedPhones = Array.from(phoneById.values());

  if (outDir) {
    logger.task("Persistindo arquivos em disco", {
      scope: "GEN",
      meta: {
        outDir,
      },
    });
    fs.mkdirSync(outDir, { recursive: true });
    const convDir = path.join(outDir, "conversations");
    fs.mkdirSync(convDir, { recursive: true });

    for (const conv of conversations) {
      const filePath = path.join(convDir, `${conv.conversation_id}.json`);
      fs.writeFileSync(filePath, JSON.stringify(conv, null, 2), "utf-8");
    }

    fs.writeFileSync(
      path.join(outDir, "phones_updated.json"),
      JSON.stringify(updatedPhones, null, 2),
      "utf-8",
    );

    fs.writeFileSync(
      path.join(outDir, "scenarios_used.json"),
      JSON.stringify(selectedScenarios, null, 2),
      "utf-8",
    );

    const metadataOut: DatasetInputs = {
      phones: updatedPhones,
      customers: inputs.customers,
      agents: inputs.agents,
      products: inputs.products,
      scenarios: selectedScenarios,
    };

    fs.writeFileSync(
      path.join(outDir, "metadata.json"),
      JSON.stringify(metadataOut, null, 2),
      "utf-8",
    );

    logger.success("Arquivos escritos com sucesso", {
      scope: "GEN",
      meta: {
        conversations: conversations.length,
      },
    });
  }

  logger.success("Geração concluída", {
    scope: "GEN",
    meta: {
      conversations: conversations.length,
      updatedPhones: updatedPhones.length,
    },
  });

  return {
    conversations,
    updatedPhones,
    scenarios: selectedScenarios,
  };
}
