import { beforeEach, describe, expect, it } from "vitest";
import type { SantaEvent, TelegramUser } from "../src/types.js";
import {
  createTestHarness,
  makeEnv,
  type MockKV,
  type RecordedApiCall,
  sendUpdate,
} from "./helpers.js";

describe("Language switching & multi-language wizard", () => {
  let kv: MockKV;
  let apiCalls: RecordedApiCall[];

  beforeEach(() => {
    const harness = createTestHarness();
    kv = harness.kv;
    apiCalls = harness.apiCalls;
  });

  it("defaults to English when language_code is missing/unsupported and persists /language switches", async () => {
    const env = makeEnv(kv);
    const anonUser: TelegramUser = { id: 77, first_name: "Alex" };

    await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: anonUser.id, type: "private" },
        from: anonUser,
        text: "/start",
      },
    });
    const welcomeEn = apiCalls.find((c) => c.method === "sendMessage");
    expect(welcomeEn?.payload.text).toContain("Welcome to Ninja Santa Bot!");
    const homeKb = (
      welcomeEn?.payload.reply_markup as {
        inline_keyboard: Array<Array<{ callback_data?: string }>>;
      }
    ).inline_keyboard;
    expect(homeKb.flat().some((b) => b.callback_data === "set_lang_menu")).toBe(true);

    apiCalls.length = 0;
    await sendUpdate(env, {
      message: {
        message_id: 2,
        chat: { id: anonUser.id, type: "private" },
        from: anonUser,
        text: "/language",
      },
    });
    const picker = apiCalls.find((c) => c.method === "sendMessage");
    expect(picker?.payload.text).toContain("Choose your preferred language");

    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_set_es",
        from: anonUser,
        message: { message_id: 101, chat: { id: anonUser.id, type: "private" } },
        data: "set_lang:es",
      },
    });

    expect(await kv.get(`user_lang:${anonUser.id}`)).toBe("es");
    const switchedEs = apiCalls.find((c) => c.method === "editMessageText");
    expect(switchedEs?.payload.text).toContain("¡Bienvenido a Ninja Santa Bot!");

    apiCalls.length = 0;
    await sendUpdate(env, {
      message: {
        message_id: 3,
        chat: { id: anonUser.id, type: "private" },
        from: anonUser,
        text: "/help",
      },
    });
    const helpEs = apiCalls.find((c) => c.method === "sendMessage");
    expect(helpEs?.payload.text).toContain("Comandos disponibles");

    apiCalls.length = 0;
    await sendUpdate(env, {
      callback_query: {
        id: "cb_menu_ja",
        from: anonUser,
        message: { message_id: 102, chat: { id: anonUser.id, type: "private" } },
        data: "set_lang_menu",
      },
    });
    await sendUpdate(env, {
      callback_query: {
        id: "cb_set_ja",
        from: anonUser,
        message: { message_id: 102, chat: { id: anonUser.id, type: "private" } },
        data: "set_lang:ja",
      },
    });
    expect(await kv.get(`user_lang:${anonUser.id}`)).toBe("ja");
    const switchedJa = apiCalls.filter((c) => c.method === "editMessageText").pop();
    expect(switchedJa?.payload.text).toContain("Ninja Santa Bot へようこそ！");
  });

  it("supports creating an event in any of the 12 languages via wizard", async () => {
    const env = makeEnv(kv);
    const organizer: TelegramUser = { id: 88, first_name: "Claire" };

    await sendUpdate(env, {
      message: {
        message_id: 1,
        chat: { id: organizer.id, type: "private" },
        from: organizer,
        text: "/new",
      },
    });
    for (const [id, data] of [
      ["cb_fr", "wiz_lang:fr"],
      ["cb_t", "wiz_title:default"],
      ["cb_b", "wiz_budget:none"],
      ["cb_m", "wiz_max:none"],
      ["cb_n", "wiz_notes:skip"],
      ["cb_j", "wiz_join:yes"],
    ] as const) {
      await sendUpdate(env, {
        callback_query: {
          id,
          from: organizer,
          message: { message_id: 100, chat: { id: organizer.id, type: "private" } },
          data,
        },
      });
    }

    const orgEvents = (await kv.get(`org_events:${organizer.id}`, "json")) as string[];
    const created = (await kv.get(`event:${orgEvents[0]}`, "json")) as SantaEvent;
    expect(created.language).toBe("fr");
    expect(created.budget).toBe("Sans limite");

    const panelEdit = apiCalls.filter((c) => c.method === "editMessageText").pop();
    expect(panelEdit?.payload.text).toContain("Organisateur: Claire");
  });
});
