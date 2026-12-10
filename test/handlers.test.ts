import { beforeEach, describe, expect, it } from "vitest";
import { isSingleCycleWithoutCliques } from "../src/draw.js";
import worker from "../src/index.js";
import type { SantaEvent } from "../src/types.js";
import {
  createTestHarness,
  makeEnv,
  makeUser,
  type MockKV,
  type RecordedApiCall,
  sendUpdate,
} from "./helpers.js";

describe("Worker HTTP & Bot flow", () => {
  let kv: MockKV;
  let apiCalls: RecordedApiCall[];

  beforeEach(() => {
    const harness = createTestHarness();
    kv = harness.kv;
    apiCalls = harness.apiCalls;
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

    const badWebhook = await sendUpdate(
      env,
      {
        message: {
          message_id: 1,
          chat: { id: 1, type: "private" },
          from: makeUser(1, "Mario"),
          text: "/start",
        },
      },
      "wrong-secret"
    );
    expect(badWebhook.status).toBe(401);

    const okWebhook = await sendUpdate(
      env,
      {
        message: {
          message_id: 1,
          chat: { id: 1, type: "private" },
          from: makeUser(1, "Mario"),
          text: "/start",
        },
      },
      "super-secret"
    );
    expect(okWebhook.status).toBe(200);
  });

  it("runs complete wizard, inline share, joins, clique-free draw, and wipes KV", async () => {
    const env = makeEnv(kv);
    const organizer = makeUser(10, "Marco", "marco");
    const friend1 = makeUser(20, "Luca", "luca");
    const friend2 = makeUser(30, "Giulia", "giulia");
    const friend3 = makeUser(40, "Sara", "sara");

    await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "/new",
      },
    });
    await sendUpdate(env, {
      callback_query: {
        id: "cb1",
        from: organizer,
        message: { message_id: 100, chat: { id: organizer.id, type: "private" } },
        data: "wiz_lang:it",
      },
    });
    await sendUpdate(env, {
      message: {
        message_id: 2,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "Natale Amici 2026",
      },
    });
    await sendUpdate(env, {
      callback_query: {
        id: "cb2",
        from: organizer,
        message: { message_id: 101, chat: { id: organizer.id, type: "private" } },
        data: "wiz_budget:€20",
      },
    });
    await sendUpdate(env, {
      callback_query: {
        id: "cb3",
        from: organizer,
        message: { message_id: 101, chat: { id: organizer.id, type: "private" } },
        data: "wiz_max:6",
      },
    });
    await sendUpdate(env, {
      message: {
        message_id: 3,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "Scambio il 24 sera!",
      },
    });
    await sendUpdate(env, {
      callback_query: {
        id: "cb4",
        from: organizer,
        message: { message_id: 102, chat: { id: organizer.id, type: "private" } },
        data: "wiz_join:yes",
      },
    });

    const orgEvents = (await kv.get(`org_events:${organizer.id}`, "json")) as string[];
    expect(orgEvents).toHaveLength(1);
    const eventId = orgEvents[0];

    const createdEvent = (await kv.get(`event:${eventId}`, "json")) as SantaEvent;
    expect(createdEvent.title).toBe("Natale Amici 2026");
    expect(createdEvent.budget).toBe("€20");
    expect(createdEvent.maxParticipants).toBe(6);
    expect(createdEvent.notes).toBe("Scambio il 24 sera!");
    expect(createdEvent.participants.map((p) => p.id)).toEqual([10]);

    await sendUpdate(env, {
      inline_query: { id: "iq1", from: organizer, query: eventId },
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

    await sendUpdate(env, {
      chosen_inline_result: {
        result_id: eventId,
        from: organizer,
        inline_message_id: "INLINE_MSG_1",
        query: eventId,
      },
    });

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

    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_draw",
        from: organizer,
        message: { message_id: 102, chat: { id: organizer.id, type: "private" } },
        data: `do_draw:${eventId}`,
      },
    });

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

    const inlineEdit = apiCalls.find(
      (c) =>
        c.method === "editMessageText" &&
        c.payload.inline_message_id === "INLINE_MSG_1"
    );
    expect(inlineEdit).toBeDefined();
    expect(inlineEdit!.payload.text as string).toContain("Estrazione completata!");

    expect(kv.store.size).toBe(0);
  });
});
