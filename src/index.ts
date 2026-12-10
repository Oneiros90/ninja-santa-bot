import { handleUpdate } from "./handlers/index.js";
import type { Env, TelegramUpdate } from "./types.js";

export default {
  async fetch(
    request: Request,
    env: Env,
    _ctx: ExecutionContext
  ): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({ status: "ok", service: "ninja-santa-bot" });
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      if (!env.TELEGRAM_BOT_TOKEN) {
        console.error("TELEGRAM_BOT_TOKEN is not configured on this Worker");
      }

      if (env.TELEGRAM_WEBHOOK_SECRET) {
        const receivedSecret = request.headers.get(
          "X-Telegram-Bot-Api-Secret-Token"
        );
        if (receivedSecret !== env.TELEGRAM_WEBHOOK_SECRET) {
          return new Response("Unauthorized", { status: 401 });
        }
      }

      try {
        const update = (await request.json()) as TelegramUpdate;
        await handleUpdate(update, env);
      } catch (err) {
        console.error("Failed to process Telegram update:", err);
      }

      return new Response("OK", { status: 200 });
    }

    return new Response("Not Found", { status: 404 });
  },
};
