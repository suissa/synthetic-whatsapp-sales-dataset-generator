// src/scenarioBuilder.ts
import { DatasetInputs, Scenario, ScenarioOutcome } from "./types";
import { logger } from "./logger";

const POSSIBLE_INTENTS = [
  "novo_interesse",
  "resposta_anuncio",
  "retomada_contato",
  "renovacao_plano",
  "upgrade_plano",
  "suporte_virando_oportunidade",
  "recomendacao_amigo",
];

const POSSIBLE_CHANNELS: Scenario["channel"][] = [
  "whatsapp",
  "instagram",
  "site_chat",
];

const POSSIBLE_OUTCOMES: ScenarioOutcome[] = [
  "win",
  "lose",
  "follow_up",
  "abandoned",
];

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export interface ScenarioBuildOptions {
  minMessages?: number;
  maxMessages?: number;
}

export function buildScenariosFromInputs(
  inputs: DatasetInputs,
  desiredCount: number,
  opts: ScenarioBuildOptions = {},
): Scenario[] {
  const { phones, customers, agents, products } = inputs;
  if (!phones.length || !customers.length || !agents.length || !products.length) {
    throw new Error(
      "buildScenariosFromInputs requires non-empty phones, customers, agents and products.",
    );
  }

  if (desiredCount > phones.length) {
    throw new Error(
      `Cannot build ${desiredCount} scenarios with ${phones.length} phones. ` +
        `For 1 conversation per phone, you need at least as many phones as conversations.`,
    );
  }

  const minMessages = opts.minMessages ?? 6;
  const maxMessages = opts.maxMessages ?? 24;
  if (minMessages < 1 || maxMessages < minMessages) {
    throw new Error("Invalid minMessages/maxMessages configuration.");
  }

  // embaralha os phones e pega só o tanto necessário
  const shuffledPhones = [...phones].sort(() => Math.random() - 0.5);
  const phonesForScenarios = shuffledPhones.slice(0, desiredCount);

  const scenarios: Scenario[] = [];

  logger.task("Construindo cenários", {
    scope: "SCENARIO",
    meta: {
      desiredCount,
      minMessages,
      maxMessages,
    },
  });

  for (let i = 0; i < phonesForScenarios.length; i++) {
    const phone = phonesForScenarios[i];
    const agent = pickOne(agents);
    const product = pickOne(products);

    const scenario_id = `scn_${(i + 1).toString().padStart(5, "0")}`;
    const channel = pickOne(POSSIBLE_CHANNELS);
    const initial_intent = pickOne(POSSIBLE_INTENTS);
    const desired_outcome = pickOne(POSSIBLE_OUTCOMES);

    const range = maxMessages - minMessages + 1;
    const max_messages =
      minMessages + Math.floor(Math.random() * range);

    const max_duration_minutes = 5 + Math.floor(Math.random() * 720); // até 12h

    const emotional_trajectory_hint = (() => {
      if (desired_outcome === "win") {
        return "curioso -> interessado -> decidido";
      }
      if (desired_outcome === "abandoned") {
        return "interessado, mas distraído, some sem responder";
      }
      if (desired_outcome === "follow_up") {
        return "interessado, mas com objeções de tempo/preço; termina em agendamento.";
      }
      return "cético ou irritado; objeções fortes; termina em perda.";
    })();

    scenarios.push({
      scenario_id,
      phone_id: phone.phone_id,
      agent_id: agent.agent_id,
      main_product_id: product.product_id,
      channel,
      initial_intent,
      desired_outcome,
      max_messages,
      max_duration_minutes,
      min_messages: minMessages,
      emotional_trajectory_hint,
    });
  }

  logger.success("Cenários construídos", {
    scope: "SCENARIO",
    meta: {
      total: scenarios.length,
    },
  });

  return scenarios;
}
