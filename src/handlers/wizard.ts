import { DEFAULT_LANGUAGE, isSupportedLanguage, t } from "../i18n.js";
import {
  addOrganizerEvent,
  addParticipant,
  deleteSession,
  generateEventId,
  getSession,
  getUserLanguage,
  saveEvent,
  saveSession,
} from "../storage.js";
import { answerCallbackQuery, editMessageText, sendMessage } from "../telegram.js";
import type {
  Env,
  InlineKeyboardMarkup,
  Language,
  SantaEvent,
  TelegramCallbackQuery,
  TelegramUser,
  WizardSession,
} from "../types.js";
import {
  buildLanguageKeyboard,
  type EditTarget,
  homeKeyboard,
  organizerDisplayName,
  organizerPanelKeyboard,
  toParticipant,
  wizardCancelKeyboard,
} from "./keyboards.js";
import { renderMessage } from "./views.js";

function buildStepView(session: WizardSession): {
  text: string;
  keyboard: InlineKeyboardMarkup;
} {
  const uiLang = session.uiLanguage;
  const s = t(uiLang);

  switch (session.step) {
    case "lang":
      return {
        text: s.wizardLangPrompt,
        keyboard: buildLanguageKeyboard("wiz_lang", uiLang, {
          text: s.wizardCancelBtn,
          callback_data: "wiz_cancel",
        }),
      };
    case "title":
      return {
        text: s.wizardTitlePrompt,
        keyboard: {
          inline_keyboard: [
            [{ text: s.btnDefaultTitle, callback_data: "wiz_title:default" }],
            [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
          ],
        },
      };
    case "budget":
      return {
        text: s.wizardBudgetPrompt,
        keyboard: {
          inline_keyboard: [
            [
              { text: "€10", callback_data: "wiz_budget:€10" },
              { text: "€15", callback_data: "wiz_budget:€15" },
              { text: "€20", callback_data: "wiz_budget:€20" },
            ],
            [
              { text: "€30", callback_data: "wiz_budget:€30" },
              { text: "€50", callback_data: "wiz_budget:€50" },
              { text: s.btnNoBudget, callback_data: "wiz_budget:none" },
            ],
            [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
          ],
        },
      };
    case "max_participants":
      return {
        text: s.wizardMaxPrompt,
        keyboard: {
          inline_keyboard: [
            [{ text: s.btnUnlimited, callback_data: "wiz_max:none" }],
            [
              { text: "4", callback_data: "wiz_max:4" },
              { text: "6", callback_data: "wiz_max:6" },
              { text: "8", callback_data: "wiz_max:8" },
              { text: "10", callback_data: "wiz_max:10" },
            ],
            [
              { text: "12", callback_data: "wiz_max:12" },
              { text: "15", callback_data: "wiz_max:15" },
              { text: "20", callback_data: "wiz_max:20" },
            ],
            [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
          ],
        },
      };
    case "notes":
      return {
        text: s.wizardNotesPrompt,
        keyboard: {
          inline_keyboard: [
            [{ text: s.btnSkipNotes, callback_data: "wiz_notes:skip" }],
            [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
          ],
        },
      };
    case "organizer_joins":
      return {
        text: s.wizardOrganizerJoinsPrompt,
        keyboard: {
          inline_keyboard: [
            [{ text: s.btnYesJoin, callback_data: "wiz_join:yes" }],
            [{ text: s.btnNoOrganizeOnly, callback_data: "wiz_join:no" }],
            [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
          ],
        },
      };
  }
}

export async function promptStep(
  env: Env,
  chatId: number,
  userId: number,
  session: WizardSession,
  editTarget?: EditTarget
): Promise<void> {
  const { text, keyboard } = buildStepView(session);
  await saveSession(env.SANTA_KV, userId, session);
  await renderMessage(env.TELEGRAM_BOT_TOKEN, chatId, text, keyboard, editTarget);
}

export async function startWizard(
  env: Env,
  user: TelegramUser,
  chatId: number,
  editTarget?: EditTarget
): Promise<void> {
  const uiLanguage = await getUserLanguage(env.SANTA_KV, user);
  const session: WizardSession = { step: "lang", uiLanguage, draft: {} };
  await promptStep(env, chatId, user.id, session, editTarget);
}

async function finalizeWizard(
  env: Env,
  user: TelegramUser,
  chatId: number,
  session: WizardSession,
  organizerJoins: boolean,
  editTarget?: EditTarget
): Promise<void> {
  const language: Language = session.draft.language ?? session.uiLanguage;
  const s = t(language);

  const organizerParticipant = organizerJoins ? toParticipant(user) : null;
  const event: SantaEvent = {
    id: generateEventId(),
    title: session.draft.title || "Secret Santa",
    organizerId: user.id,
    organizerName: organizerDisplayName(user),
    organizerChatId: chatId,
    language,
    budget: session.draft.budget || s.budgetNoLimitLabel,
    maxParticipants: session.draft.maxParticipants ?? null,
    notes: session.draft.notes ?? null,
    participants: organizerParticipant ? [organizerParticipant] : [],
    inlineMessageIds: [],
    status: "open",
    createdAt: Date.now(),
  };

  await deleteSession(env.SANTA_KV, user.id);

  const panelText = s.panelHeader(event);
  const panelMarkup = organizerPanelKeyboard(event);

  if (editTarget) {
    event.organizerPanelMessageId = editTarget.messageId;
    await editMessageText(env.TELEGRAM_BOT_TOKEN, editTarget, panelText, panelMarkup);
  } else {
    const sent = await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, panelText, panelMarkup);
    if (sent.ok && sent.result?.message_id) {
      event.organizerPanelMessageId = sent.result.message_id;
    }
  }

  await saveEvent(env.SANTA_KV, event);
  if (organizerParticipant) {
    await addParticipant(env.SANTA_KV, event.id, organizerParticipant);
  }
  await addOrganizerEvent(env.SANTA_KV, user.id, event.id);
}

export async function handleWizardText(
  env: Env,
  user: TelegramUser,
  chatId: number,
  text: string,
  session: WizardSession
): Promise<void> {
  const s = t(session.uiLanguage);

  switch (session.step) {
    case "title":
      session.draft.title = text.slice(0, 80);
      session.step = "budget";
      await promptStep(env, chatId, user.id, session);
      return;
    case "budget":
      session.draft.budget = text.slice(0, 60);
      session.step = "max_participants";
      await promptStep(env, chatId, user.id, session);
      return;
    case "max_participants": {
      const parsed = Number(text);
      if (!Number.isInteger(parsed) || parsed < 3 || parsed > 500) {
        await sendMessage(
          env.TELEGRAM_BOT_TOKEN,
          chatId,
          s.invalidMaxError,
          wizardCancelKeyboard(session.uiLanguage)
        );
        return;
      }
      session.draft.maxParticipants = parsed;
      session.step = "notes";
      await promptStep(env, chatId, user.id, session);
      return;
    }
    case "notes":
      session.draft.notes = text.slice(0, 400);
      session.step = "organizer_joins";
      await promptStep(env, chatId, user.id, session);
      return;
    default:
      await promptStep(env, chatId, user.id, session);
  }
}

export async function handleWizardCallback(
  env: Env,
  cb: TelegramCallbackQuery,
  userLang: Language,
  chatId: number,
  editTarget?: EditTarget
): Promise<void> {
  const user = cb.from;
  const data = cb.data ?? "";

  if (data === "wiz_cancel") {
    await deleteSession(env.SANTA_KV, user.id);
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        t(userLang).wizardCancelled,
        homeKeyboard(userLang)
      );
    }
    return;
  }

  const session = await getSession(env.SANTA_KV, user.id);
  if (!session) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, t(userLang).wizardExpired, true);
    return;
  }

  await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);

  if (data.startsWith("wiz_lang:")) {
    const raw = data.slice("wiz_lang:".length);
    const lang: Language = isSupportedLanguage(raw) ? raw : DEFAULT_LANGUAGE;
    session.uiLanguage = lang;
    session.draft.language = lang;
    session.step = "title";
    await promptStep(env, chatId, user.id, session, editTarget);
    return;
  }

  if (data.startsWith("wiz_title:")) {
    session.draft.title = "Secret Santa";
    session.step = "budget";
    await promptStep(env, chatId, user.id, session, editTarget);
    return;
  }

  if (data.startsWith("wiz_budget:")) {
    const raw = data.slice("wiz_budget:".length);
    session.draft.budget =
      raw === "none" ? t(session.uiLanguage).budgetNoLimitLabel : raw;
    session.step = "max_participants";
    await promptStep(env, chatId, user.id, session, editTarget);
    return;
  }

  if (data.startsWith("wiz_max:")) {
    const raw = data.slice("wiz_max:".length);
    session.draft.maxParticipants = raw === "none" ? null : Number(raw);
    session.step = "notes";
    await promptStep(env, chatId, user.id, session, editTarget);
    return;
  }

  if (data.startsWith("wiz_notes:")) {
    session.draft.notes = null;
    session.step = "organizer_joins";
    await promptStep(env, chatId, user.id, session, editTarget);
    return;
  }

  if (data.startsWith("wiz_join:")) {
    const joins = data.slice("wiz_join:".length) === "yes";
    await finalizeWizard(env, user, chatId, session, joins, editTarget);
  }
}
