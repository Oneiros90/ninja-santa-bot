import { DEFAULT_LANGUAGE, isSupportedLanguage, t } from "../i18n.js";
import { getUserLanguage, setUserLanguage } from "../storage.js";
import { answerCallbackQuery } from "../telegram.js";
import type {
  Env,
  Language,
  TelegramCallbackQuery,
  TelegramUpdate,
} from "../types.js";
import { handleEventCallback } from "./events.js";
import { handleChosenInlineResult, handleInlineQuery } from "./inline.js";
import { type EditTarget, homeKeyboard } from "./keyboards.js";
import { handleGroupMessage, handlePrivateMessage } from "./messages.js";
import { renderMessage, sendMyEvents, showHome, showLanguagePicker } from "./views.js";
import { handleWizardCallback, startWizard } from "./wizard.js";

async function handleCallbackQuery(
  env: Env,
  cb: TelegramCallbackQuery
): Promise<void> {
  const user = cb.from;
  const data = cb.data ?? "";
  const userLang = await getUserLanguage(env.SANTA_KV, user);
  const editTarget: EditTarget | undefined = cb.message
    ? { chatId: cb.message.chat.id, messageId: cb.message.message_id }
    : undefined;
  const chatId = cb.message?.chat.id ?? user.id;

  if (data === "home") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    await showHome(env, chatId, userLang, editTarget);
    return;
  }

  if (data === "set_lang_menu") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    await showLanguagePicker(env, chatId, userLang, editTarget);
    return;
  }

  if (data.startsWith("set_lang:")) {
    const raw = data.slice("set_lang:".length);
    const newLang: Language = isSupportedLanguage(raw) ? raw : DEFAULT_LANGUAGE;
    await setUserLanguage(env.SANTA_KV, user.id, newLang);
    await answerCallbackQuery(
      env.TELEGRAM_BOT_TOKEN,
      cb.id,
      t(newLang).languageUpdatedToast
    );
    await showHome(env, chatId, newLang, editTarget);
    return;
  }

  if (data === "new_event") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    await startWizard(env, user, chatId, editTarget);
    return;
  }

  if (data === "my_events") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    await sendMyEvents(env, user, chatId, editTarget);
    return;
  }

  if (data === "help") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    await renderMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).helpText,
      homeKeyboard(userLang),
      editTarget
    );
    return;
  }

  if (data.startsWith("wiz_")) {
    await handleWizardCallback(env, cb, userLang, chatId, editTarget);
    return;
  }

  await handleEventCallback(env, cb, userLang, chatId, editTarget);
}

export async function handleUpdate(
  update: TelegramUpdate,
  env: Env
): Promise<void> {
  if (update.message) {
    if (update.message.chat.type === "private") {
      await handlePrivateMessage(env, update.message);
    } else {
      await handleGroupMessage(env, update.message);
    }
    return;
  }

  if (update.callback_query) {
    await handleCallbackQuery(env, update.callback_query);
    return;
  }

  if (update.inline_query) {
    await handleInlineQuery(env, update.inline_query);
    return;
  }

  if (update.chosen_inline_result) {
    await handleChosenInlineResult(env, update.chosen_inline_result);
  }
}
