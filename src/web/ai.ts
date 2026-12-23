// AI assistant tool surface for strategy building.
// Exposes OpenAI-compatible tool call endpoints that mutate/validate recipe JSON.
// Example conversation:
//   User: "add a holders >= 500 gate and a 30% TP"
//   Model calls tools: list_ingredients, validate_recipe, suggest_mutation
//   Result: updated recipe JSON appears in the editor.

import { Hono } from "hono";
import { llmComplete } from "../llm/LlmClient.ts";
import { RecipeSchema } from "../recipes/schema.ts";
import { compileRecipe } from "../recipes/compile.ts";
import { INGREDIENTS } from "../recipes/ingredients.ts";
import { configService } from "../services/ConfigService.ts";

// 39d-2: llm_* absorbed into the config plane (locked Decision; the boot
// migration copied any settings.db rows into these keys). Per-request
// plane reads keep the hot-read semantics the legacy store had; empty
// plane values fall through to LlmClient's env defaults exactly like the
// old empty-string guard did.
function llmPlaneOptions(): { base_url?: string; api_key?: string; model?: string } {
  const opts: { base_url?: string; api_key?: string; model?: string } = {};
  const baseUrl = configService.getString("LLM_BASE_URL");
  const apiKey = configService.get("OPENAI_API_KEY");
  const model = configService.getString("LLM_MODEL");
  if (baseUrl) opts.base_url = baseUrl;
  if (apiKey) opts.api_key = apiKey;
  if (model) opts.model = model;
  return opts;
}

export const aiRouter = new Hono();

// System prompt fragment
const RSB_AI_SYSTEM = `You are inside RidSolBot (eliza-sol-agent).
Strategies are versioned recipe JSON objects with the structure:
{
  "version": 1,
  "name": "string",
  "sources": ["mig_edge" | "ds_profile" | "ds_boost" | "custom"],
  "gates": [
    {
      "field": string,
      "op": "gte" | "lte" | "eq" | "present" | "absent",
      "value": number | string | boolean (optional)
    }
  ],
  "exits": {
    "tp_pct": number,
    "stop_pct": number,
    "trail_pct": number,
    "clock_sec": number,
    "pool_drop_pct": number
  },
  "entry_delay_sec": number (optional),
  "size_sol": number (optional),
  "plan": {
    "beta": boolean (optional),
    "alpha": boolean (optional),
    "weights": { "alpha": number 0-1, "beta": number 0-1 } (optional),
    "buy_threshold": number 0-1 (optional)
  },
  "meta": { ... }
}

Available gate fields:
- liq_usd: pool liquidity in USD
- holders: number of token holders
- top10: presence of top 10 holders data
- creator_close: presence of creator wallet info
- nuke_ratio: max supply in single wallet (recorded on tape; enforced in backtest, NOT enforced live yet — live value usually absent)
- pool_age_sec: seconds since pool creation (enforced live and in backtest)
- vol_1h: 1-hour volume (recorded on tape; enforced in backtest, NOT enforced live yet — live value usually absent)

Available exit keys:
- tp_pct: take-profit percentage (e.g. 30 for 30%)
- stop_pct: stop-loss percentage (e.g. 15 for 15%)
- trail_pct: trailing stop percentage
- clock_sec: max holding time in seconds
- pool_drop_pct: exit if pool liquidity drops by X%

The plan block (40a/40b policy, compiled into the candidate's frozen plan):
- beta: run the beta ingredient (mint/freeze authority hard vetoes + security
  score). Default ON. Turning it off removes those vetoes for this recipe.
- alpha: run the alpha ingredient (narrative score + organicity veto).
  Default OFF — alpha runs only for recipes that include it.
- weights: conviction weights, renormalized over the scorers actually present.
  Engine default 0.45 alpha / 0.55 beta. Conviction =
  (wA*(alphaScore*alphaConf) + wB*(betaScore*betaConf)) / (wA+wB over present).
- buy_threshold: conviction bar for BUY. Default 0.72. The DEFER floor is
  always 2/3 of it (0.48 at default). Below the floor: PRUNE.
Every field optional; omit what the operator did not choose so engine
defaults stay authoritative.

Always validate a recipe before suggesting it be enabled.
Prefer pair-scoped tape numbers.
Do not invent live cuts that the compiler rejects.
Fail closed on missing fields.

IMPORTANT: Never include a JSON code block or the full recipe in your chat reply. The UI applies the recipe directly. Reply with one or two sentences describing the change you made.`;

// Tool definitions (OpenAI-compatible format)
const TOOLS = [
  {
    type: "function",
    function: {
      name: "list_ingredients",
      description: "List available strategy ingredients: sources, gate fields, operators, exit keys with examples.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "validate_recipe",
      description: "Validate a recipe JSON and return compilation result.",
      parameters: {
        type: "object",
        required: ["recipe"],
        properties: {
          recipe: { type: "object", description: "Recipe JSON object" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "suggest_mutation",
      description: "Given natural language and an optional base recipe, suggest a recipe mutation (add gate, change exit).",
      parameters: {
        type: "object",
        required: ["instruction"],
        properties: {
          instruction: { type: "string", description: "Natural language instruction" },
          base_recipe: { type: "object", description: "Optional current recipe" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "sample_tape",
      description: "Run a quick backtest on recent tape data using the current recipe to estimate how it would have performed. Returns n (clocks), policies with median return and hit rate.",
      parameters: {
        type: "object",
        properties: {
          window_hours: { type: "integer", description: "Optional window in hours (default 24)" },
        },
      },
    },
  },
];

// Tool executor
async function executeTool(name: string, args: any) {
  switch (name) {
    case "list_ingredients":
      return INGREDIENTS;

    case "validate_recipe": {
      const result = RecipeSchema.safeParse(args.recipe);
      if (!result.success) {
        return { ok: false, errors: result.error.errors, compiled: false };
      }
      try {
        const compiled = compileRecipe(result.data);
        // 40b: compiled_info carries the plan the compiler materialized so a
        // suggested plan block is verifiable (defaults vs authored).
        return { ok: true, errors: [], compiled: true, compiled_info: { sources: compiled.sources, requiredFields: compiled.requiredFields, plan: compiled.plan } };
      } catch (e: any) {
        return { ok: false, errors: [{ message: e.message }], compiled: false };
      }
    }

    case "sample_tape": {
      try {
        // 39a: "../../tape/backtest.ts" resolved OUTSIDE src/ (repo-root
        // tape/, nonexistent) — the tool ALWAYS returned this error shape.
        // runBacktest takes (CompiledRecipe, windowHours,...); no recipe is
        // in scope for the assistant here, so pass a minimal probe recipe
        // and return runBacktest's REAL shape ({strategy_id, n, median,
        // green, rugs, rugRate}) — the old `result.policies.map` mapped a
        // field the function never returned.
        const { runBacktest } = await import("../tape/backtest.ts");
        const probeRecipe = {
          id: "assistant:sample-tape-probe",
          sources: ["mig_edge"],
          requiredFields: [],
          filter: {},
          predicates: [],
          exits: {},
          entry_delay_sec: 0,
          size_sol: 0.75,
        } as any;
        const result = await runBacktest(probeRecipe, args.window_hours ?? 24);
        return {
          ok: true,
          n: result.n,
          median: result.median,
          green: result.green,
          rugs: result.rugs,
          rug_rate: result.rugRate,
        };
      } catch (e: any) {
        return { ok: false, errors: [e.message] };
      }
    }

    case "suggest_mutation": {
      // Use the LLM to suggest a mutation, then validate it
      const prompt = `${RSB_AI_SYSTEM}

Current recipe: ${args.base_recipe ? JSON.stringify(args.base_recipe) : "(none)"}

Instruction: ${args.instruction}

Suggest a complete, valid recipe JSON that implements this change. Return ONLY the JSON object.`;

      // 39d-2: LLM config comes from the config plane (absorbed store).
      const llmOpts: any = { json: true, ...llmPlaneOptions() };

      const llmResult = await llmComplete(prompt, llmOpts);
      if (!llmResult.parsed) {
        return { ok: false, errors: ["LLM failed to produce JSON"], recipe: null };
      }

      // Validate the suggested recipe
      const validation = await executeTool("validate_recipe", { recipe: llmResult.parsed });
      if (!validation.ok) {
        return {
          ok: false,
          errors: [validation.errors.map((e: any) => e.message).join(", ")],
          recipe: llmResult.parsed,
        };
      }

      return {
        ok: true,
        errors: [],
        recipe: llmResult.parsed,
        explanation: `Suggested recipe based on: ${args.instruction}`,
      };
    }

    default:
      return { ok: false, errors: [`Unknown tool: ${name}`] };
  }
}

// Chat endpoint
aiRouter.post("/chat", async (c) => {
  const body = await c.req.json();
  const { messages, recipe, strategy_id, strategies } = body;

  if (!messages || messages.length === 0) {
    return c.json({ ok: false, error: "messages required" }, 400);
  }

  // Build system prompt with strategy context
  let systemPrompt = RSB_AI_SYSTEM;

  if (strategy_id) {
    const sel = strategies?.find((s: any) => s.id === strategy_id);
    systemPrompt += `\n\nYou are editing strategy: ${sel?.name || strategy_id}. Use suggest_mutation with the current recipe as base_recipe when changing the recipe.`;
  } else {
    systemPrompt += "\n\nNo strategy is currently selected. If the user wants to create a strategy, call suggest_mutation without base_recipe and give it a clear name in the instruction.";
  }

  if (strategies && strategies.length > 0) {
    const strategyList = strategies
      .map((s: any) => `${s.id} (${s.name || s.id}, ${s.status})`)
      .join(", ");
    systemPrompt += `\n\nExisting strategies: ${strategyList}`;
  }

  systemPrompt += "\n\nTo change a recipe, call suggest_mutation with an instruction and base_recipe. To check a recipe, call validate_recipe. Do not paste the full recipe JSON in your reply; the UI applies the tool result. Name the strategy in your short reply.";

  // Build conversation with system prompt
  const conversation = [
    { role: "system", content: systemPrompt },
    ...messages,
  ];

  // If recipe is provided, inject it into context
  if (recipe) {
    conversation.splice(1, 0, {
      role: "system",
      content: `Current recipe being edited:
${JSON.stringify(recipe, null, 2)}`,
    });
  }

  // 39d-2: LLM config comes from the config plane (absorbed store).
  const llmOptions: any = { json: false, ...llmPlaneOptions() };

  // Call LLM with tools
  llmOptions.tools = TOOLS;
  llmOptions.tool_choice = "auto";
  const result = await llmComplete(conversation as Array<{ role: string; content: string }>, llmOptions);

  // If model made tool calls, execute them
  const tool_calls = result.tool_calls;
  if (tool_calls.length > 0) {
    const tool_results = [];
    for (const tc of tool_calls) {
      let parsedArgs: any = {};
      try {
        parsedArgs = JSON.parse(tc.function.arguments);
      } catch {
        parsedArgs = {};
      }
      try {
        const tool_result = await executeTool(tc.function.name, parsedArgs);
        tool_results.push({
          tool_call_id: tc.id,
          name: tc.function.name,
          ok: true,
          result: tool_result,
        });
      } catch (e: any) {
        tool_results.push({
          tool_call_id: tc.id,
          name: tc.function.name,
          ok: false,
          result: { ok: false, errors: [e.message] },
        });
      }
    }

    return c.json({
      ok: true,
      assistant: result.raw,
      tool_calls,
      tool_results,
      latency_ms: result.latency_ms,
    });
  }

  return c.json({
    ok: true,
    assistant: result.raw,
    latency_ms: result.latency_ms,
  });
});

// Tools list endpoint
aiRouter.get("/tools", (c) => {
  return c.json({ ok: true, tools: TOOLS });
});

// Single tool execution endpoint
aiRouter.post("/tools/:name", async (c) => {
  const name = c.req.param("name");
  const body = await c.req.json();
  try {
    const result = await executeTool(name, body);
    return c.json({ ok: true, result });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

export default aiRouter;
