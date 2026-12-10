import { beforeEach, describe, expect, it, vi } from "vitest";
import { isSingleCycleWithoutCliques } from "../src/draw.js";
import worker from "../src/index.js";
import { resetCachedBotUsername } from "../src/telegram.js";
import type { Env, SantaEvent, TelegramUpdate, TelegramUser } from "../src/types.js";

class MockKV {
  store = new Map<string, string>();

  async get(key: string, type?: string): Promise<unknown> {
    const raw = this.store.get(key);
    if (raw === undefined) return null;
    if (type === "json") return JSON.parse(raw);
    return raw;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

interface RecordedApiCall {
  method: string;
  payload: Record<string, unknown>;
}

function makeEnv(kv: MockKV, secret?: string): Env {
  return {
    SANTA_KV: kv as unknown as KVNamespace,
    TELEGRAM_BOT_TOKEN: "123456:TEST_TOKEN",
    TELEGRAM_WEBHOOK_SECRET: secret,
  };
}

function user(id: number, firstName: string, username?: string): TelegramUser {
  return {
    id,
    first_name: firstName,
    username,
    language_code: "it",
  };
}

let updateSeq = 1;

async function sendUpdate(
  env: Env,
  update: Omit<TelegramUpdate, "update_id">,
  secretHeader?: string
): Promise<Response> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (secretHeader !== undefined) {
    headers["X-Telegram-Bot-Api-Secret-Token"] = secretHeader;
  }

  const req = new Request("https://worker.example/webhook", {
    method: "POST",
    headers,
    body: JSON.stringify({ update_id: updateSeq++, ...update }),
  });

  return worker.fetch(req, env, {} as ExecutionContext);
}

describe("Worker HTTP & Bot flow", () => {
  let kv: MockKV;
  let apiCalls: RecordedApiCall[];
  let nextMessageId: number;
  let blockedUserIds: Set<number>;

  beforeEach(() => {
    kv = new MockKV();
    apiCalls = [];
    nextMessageId = 100;
    blockedUserIds = new Set();
    resetCachedBotUsername();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = url.split("/").pop() ?? "";
        const payload = init?.body
          ? (JSON.parse(init.body as string) as Record<string, unknown>)
          : {};
        apiCalls.push({ method, payload });

        if (method === "getMe") {
          return Response.json({
            ok: true,
            result: { id: 999, is_bot: true, first_name: "NinjaSanta", username: "ninja_santa_test_bot" },
          });
        }

        if (method === "sendMessage") {
          const chatId = Number(payload.chat_id);
          if (blockedUserIds.has(chatId)) {
            return Response.json({
              ok: false,
              error_code: 403,
              description: "Forbidden: bot was blocked by the user",
            });
          }
          return Response.json({
            ok: true,
            result: { message_id: nextMessageId++ },
          });
        }

        return Response.json({ ok: true, result: true });
      })
    );
  });

  it("handles /health and validates webhook secret header", async () => {
    const env = makeEnv(kv, "super-secret");

    const healthRes = await worker.fetch(
      new Request("https://worker.example/health"),
      env,
      {} as ExecutionContext
    );
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({
      status: "ok",
      service: "ninja-santa-bot",
    });

    const badWebhook = await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: 1, type: "private" },
        from: user(1, "Mario"),
        text: "/start",
      },
    }, "wrong-secret");
    expect(badWebhook.status).toBe(401);

    const okWebhook = await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: 1, type: "private" },
        from: user(1, "Mario"),
        text: "/start",
      },
    }, "super-secret");
    expect(okWebhook.status).toBe(200);
  });

  it("runs complete wizard, inline share, joins, clique-free draw, and wipes KV", async () => {
    const env = makeEnv(kv);
    const organizer = user(10, "Marco", "marco");
    const friend1 = user(20, "Luca", "luca");
    const friend2 = user(30, "Giulia", "giulia");
    const friend3 = user(40, "Sara", "sara");

    // 1. Organizer starts /new wizard
    await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "/new",
      },
    });

    // Select language IT
    await sendUpdate(env, {
      callback_query: {
        id: "cb1",
        from: organizer,
        message: { message_id: 100, chat: { id: organizer.id, type: "private" } },
        data: "wiz_lang:it",
      },
    });

    // Enter title
    await sendUpdate(env, {
      message: {
        message_id: 2,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "Natale Amici 2026",
      },
    });

    // Pick budget €20
    await sendUpdate(env, {
      callback_query: {
        id: "cb2",
        from: organizer,
        message: { message_id: 101, chat: { id: organizer.id, type: "private" } },
        data: "wiz_budget:€20",
      },
    });

    // Pick max 6 participants
    await sendUpdate(env, {
      callback_query: {
        id: "cb3",
        from: organizer,
        message: { message_id: 101, chat: { id: organizer.id, type: "private" } },
        data: "wiz_max:6",
      },
    });

    // Enter notes
    await sendUpdate(env, {
      message: {
        message_id: 3,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "Scambio il 24 sera!",
      },
    });

    // Organizer joins too
    await sendUpdate(env, {
      callback_query: {
        id: "cb4",
        from: organizer,
        message: { message_id: 102, chat: { id: organizer.id, type: "private" } },
        data: "wiz_join:yes",
      },
    });

    // Verify event stored in KV
    const orgEvents = (await kv.get(`org_events:${organizer.id}`, "json")) as string[];
    expect(orgEvents).toHaveLength(1);
    const eventId = orgEvents[0];

    const createdEvent = (await kv.get(`event:${eventId}`, "json")) as SantaEvent;
    expect(createdEvent.title).toBe("Natale Amici 2026");
    expect(createdEvent.budget).toBe("€20");
    expect(createdEvent.maxParticipants).toBe(6);
    expect(createdEvent.notes).toBe("Scambio il 24 sera!");
    expect(createdEvent.participants.map((p) => p.id)).toEqual([10]);

    // 2. Organizer shares inline card in group
    await sendUpdate(env, {
      inline_query: {
        id: "iq1",
        from: organizer,
        query: eventId,
      },
    });

    const inlineReply = apiCalls.find((c) => c.method === "answerInlineQuery");
    expect(inlineReply).toBeDefined();
    const results = inlineReply!.payload.results as Array<{
      id: string;
      reply_markup: { inline_keyboard: Array<Array<{ url?: string }>> };
    }>;
    expect(results).toHaveLength(1);
    expect(results[0].reply_markup.inline_keyboard[0][0].url).toBe(
      `https://t.me/ninja_santa_test_bot?start=join_${eventId}`
    );

    // Telegram notifies chosen_inline_result with inline_message_id
    await sendUpdate(env, {
      chosen_inline_result: {
        result_id: eventId,
        from: organizer,
        inline_message_id: "INLINE_MSG_1",
        query: eventId,
      },
    });

    // 3. Draw fails when < 3 participants
    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_early_draw",
        from: organizer,
        message: { message_id: 102, chat: { id: organizer.id, type: "private" } },
        data: `confirm_draw:${eventId}`,
      },
    });
    const earlyAlert = apiCalls.find((c) => c.method === "answerCallbackQuery");
    expect(earlyAlert?.payload.show_alert).toBe(true);

    // 4. Three friends join via deep link; friend1 joins twice (idempotent), friend3 leaves and rejoins
    for (const friend of [friend1, friend1, friend2, friend3]) {
      await sendUpdate(env, {
        message: {
          message_id: 10,
          chat: { id: friend.id, type: "private" },
          from: friend,
          text: `/start join_${eventId}`,
        },
      });
    }

    // friend3 leaves and rejoins
    await sendUpdate(env, {
      callback_query: {
        id: "cb_leave",
        from: friend3,
        message: { message_id: 110, chat: { id: friend3.id, type: "private" } },
        data: `leave:${eventId}`,
      },
    });
    await sendUpdate(env, {
      message: {
        message_id: 11,
        chat: { id: friend3.id, type: "private" },
        from: friend3,
        text: `/start join_${eventId}`,
      },
    });

    const beforeDrawEvent = (await kv.get(`event:${eventId}`, "json")) as SantaEvent;
    expect(beforeDrawEvent.participants.map((p) => p.id)).toEqual([10, 20, 30, 40]);

    // 5. Organizer executes draw
    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_draw",
        from: organizer,
        message: { message_id: 102, chat: { id: organizer.id, type: "private" } },
        data: `do_draw:${eventId}`,
      },
    });

    // Check 4 private assignment DMs were sent forming a single 4-cycle
    const dms = apiCalls.filter(
      (c) =>
        c.method === "sendMessage" &&
        typeof c.payload.text === "string" &&
        c.payload.text.includes("Devi fare il regalo a:")
    );
    expect(dms).toHaveLength(4);

    const participantsById = new Map(
      beforeDrawEvent.participants.map((p) => [p.id, p])
    );
    const assignments = dms.map((dm) => {
      const giverId = Number(dm.payload.chat_id);
      const match = /tg:\/\/user\?id=(\d+)/.exec(dm.payload.text as string);
      expect(match).not.toBeNull();
      const receiverId = Number(match![1]);
      return {
        giver: participantsById.get(giverId)!,
        receiver: participantsById.get(receiverId)!,
      };
    });

    expect(isSingleCycleWithoutCliques(assignments)).toBe(true);

    // Inline group card was updated to drawn state
    const inlineEdit = apiCalls.find(
      (c) =>
        c.method === "editMessageText" &&
        c.payload.inline_message_id === "INLINE_MSG_1"
    );
    expect(inlineEdit).toBeDefined();
    expect(inlineEdit!.payload.text as string).toContain("Estrazione completata!");

    // All KV data for the event is wiped!
    expect(kv.store.size).toBe(0);
  });
});
