import { beforeEach, describe, expect, it } from "vitest";
import { isSingleCycleWithoutCliques } from "../src/draw.js";
import worker from "../src/index.js";
import { getEvent } from "../src/storage.js";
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
  let blockedUserIds: Set<number>;

  beforeEach(() => {
    const harness = createTestHarness();
    kv = harness.kv;
    apiCalls = harness.apiCalls;
    blockedUserIds = harness.blockedUserIds;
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

  it("supports instant 1-tap join, concurrent joins, deep-link fallback for new users, auto-sync, and full KV wipe", async () => {
    const env = makeEnv(kv);
    const kvNs = env.SANTA_KV;
    const organizer = makeUser(10, "Marco", "marco");
    const friend1 = makeUser(20, "Luca", "luca");
    const friend2 = makeUser(30, "Giulia", "giulia");
    const friend3 = makeUser(40, "Sara", "sara");

    // 1. Organizer creates event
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

    // No manual refresh button on organizer panel
    const panelEdit = apiCalls.filter((c) => c.method === "editMessageText").pop();
    const panelButtons = (
      panelEdit?.payload.reply_markup as {
        inline_keyboard: Array<Array<{ callback_data?: string }>>;
      }
    ).inline_keyboard.flat();
    expect(panelButtons.some((b) => b.callback_data?.startsWith("refresh_panel"))).toBe(false);

    const orgEvents = (await kv.get(`org_events:${organizer.id}`, "json")) as string[];
    expect(orgEvents).toHaveLength(1);
    const eventId = orgEvents[0];

    const createdEvent = (await getEvent(kvNs, eventId)) as SantaEvent;
    expect(createdEvent.title).toBe("Natale Amici 2026");
    expect(createdEvent.participants.map((p) => p.id)).toEqual([10]);

    // 2. Organizer shares inline card -> single instant Join callback button (no Refresh button)
    apiCalls.length = 0;
    await sendUpdate(env, {
      inline_query: { id: "iq1", from: organizer, query: eventId },
    });

    const inlineReply = apiCalls.find((c) => c.method === "answerInlineQuery");
    expect(inlineReply).toBeDefined();
    const results = inlineReply!.payload.results as Array<{
      id: string;
      reply_markup: { inline_keyboard: Array<Array<{ callback_data?: string }>> };
    }>;
    expect(results).toHaveLength(1);
    expect(results[0].reply_markup.inline_keyboard).toHaveLength(1);
    expect(results[0].reply_markup.inline_keyboard[0][0].callback_data).toBe(`join:${eventId}`);

    // 3. Concurrent instant 1-tap joins from friend1 and friend2 (before chosen_inline_result!)
    apiCalls.length = 0;
    await Promise.all([
      sendUpdate(env, {
        callback_query: {
          id: "cb_join_1",
          from: friend1,
          inline_message_id: "INLINE_MSG_1",
          data: `join:${eventId}`,
        },
      }),
      sendUpdate(env, {
        callback_query: {
          id: "cb_join_2",
          from: friend2,
          inline_message_id: "INLINE_MSG_1",
          data: `join:${eventId}`,
        },
      }),
    ]);

    // Both friends joined without pressing Start, and inline card auto-updated
    const afterConcurrent = (await getEvent(kvNs, eventId)) as SantaEvent;
    expect(afterConcurrent.participants.map((p) => p.id).sort()).toEqual([10, 20, 30]);
    expect(afterConcurrent.inlineMessageIds).toEqual(["INLINE_MSG_1"]);

    const inlineAutoEdits = apiCalls.filter(
      (c) =>
        c.method === "editMessageText" &&
        c.payload.inline_message_id === "INLINE_MSG_1"
    );
    expect(inlineAutoEdits.length).toBeGreaterThanOrEqual(1);

    // 4. First-time user (friend3 has never started the bot -> 403 on DM) gets redirected via deep link
    blockedUserIds.add(friend3.id);
    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_join_3_new",
        from: friend3,
        inline_message_id: "INLINE_MSG_1",
        data: `join:${eventId}`,
      },
    });
    const redirectCb = apiCalls.find((c) => c.method === "answerCallbackQuery");
    expect(redirectCb?.payload.url).toBe(
      `https://t.me/ninja_santa_test_bot?start=join_${eventId}`
    );
    expect(((await getEvent(kvNs, eventId)) as SantaEvent).participants).toHaveLength(3);

    // friend3 presses Start -> deep link completes join
    blockedUserIds.delete(friend3.id);
    await sendUpdate(env, {
      message: {
        message_id: 11,
        chat: { id: friend3.id, type: "private" },
        from: friend3,
        text: `/start join_${eventId}`,
      },
    });

    const beforeDrawEvent = (await getEvent(kvNs, eventId)) as SantaEvent;
    expect(beforeDrawEvent.participants.map((p) => p.id).sort()).toEqual([10, 20, 30, 40]);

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

    const inlineDrawnEdit = apiCalls.find(
      (c) =>
        c.method === "editMessageText" &&
        c.payload.inline_message_id === "INLINE_MSG_1"
    );
    expect(inlineDrawnEdit).toBeDefined();
    expect(inlineDrawnEdit!.payload.text as string).toContain("Estrazione completata!");

    // All KV keys (event:*, p:*, card:*, org_events:*) are completely wiped!
    expect(kv.store.size).toBe(0);
  });
});
