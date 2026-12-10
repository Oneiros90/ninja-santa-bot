import { generateAssignments } from "./draw.js";
import { detectLanguage, escapeHtml, formatParticipantName, t } from "./i18n.js";
import {
  addOrganizerEvent,
  deleteEvent,
  deleteSession,
  generateEventId,
  getEvent,
  getOrganizerEventIds,
  getSession,
  saveEvent,
  saveSession,
} from "./storage.js";
import {
  answerCallbackQuery,
  answerInlineQuery,
  editMessageText,
  getBotUsername,
  sendMessage,
} from "./telegram.js";
import type {
  Env,
  InlineKeyboardMarkup,
  Language,
  Participant,
  SantaEvent,
  TelegramCallbackQuery,
  TelegramChosenInlineResult,
  TelegramInlineQuery,
  TelegramMessage,
  TelegramUpdate,
  TelegramUser,
  WizardSession,
} from "./types.js";

function toParticipant(user: TelegramUser): Participant {
  return {
    id: user.id,
    firstName: user.first_name,
    ...(user.last_name ? { lastName: user.last_name } : {}),
    ...(user.username ? { username: user.username } : {}),
  };
}

function organizerDisplayName(user: TelegramUser): string {
  const fullName = user.last_name
    ? `${user.first_name} ${user.last_name}`
    : user.first_name;
  return user.username ? `${fullName} (@${user.username})` : fullName;
}

function homeKeyboard(lang: Language): InlineKeyboardMarkup {
  const s = t(lang);
  return {
    inline_keyboard: [
      [{ text: s.btnNewEvent, callback_data: "new_event" }],
      [
        { text: s.btnMyEvents, callback_data: "my_events" },
        { text: s.btnHelp, callback_data: "help" },
      ],
    ],
  };
}

function organizerPanelKeyboard(event: SantaEvent): InlineKeyboardMarkup {
  const s = t(event.language);
  return {
    inline_keyboard: [
      [{ text: s.btnShareInGroup, switch_inline_query: event.id }],
      [
        { text: s.btnInviteLink, callback_data: `show_link:${event.id}` },
        { text: s.btnRefresh, callback_data: `refresh_panel:${event.id}` },
      ],
      [{ text: s.btnStartDraw, callback_data: `confirm_draw:${event.id}` }],
      [{ text: s.btnCancelEvent, callback_data: `confirm_cancel:${event.id}` }],
    ],
  };
}

function groupCardKeyboard(
  event: SantaEvent,
  botUsername: string
): InlineKeyboardMarkup {
  const s = t(event.language);
  return {
    inline_keyboard: [
      [
        {
          text: s.btnJoin,
          url: `https://t.me/${botUsername}?start=join_${event.id}`,
        },
      ],
      [{ text: s.btnRefreshCard, callback_data: `refresh_card:${event.id}` }],
    ],
  };
}

function wizardCancelKeyboard(lang: Language): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: t(lang).wizardCancelBtn, callback_data: "wiz_cancel" }],
    ],
  };
}

async function promptStep(
  env: Env,
  chatId: number,
  userId: number,
  session: WizardSession,
  editTarget?: { chatId: number; messageId: number }
): Promise<void> {
  const uiLang = session.uiLanguage;
  const s = t(uiLang);

  let text = "";
  let keyboard: InlineKeyboardMarkup = wizardCancelKeyboard(uiLang);

  switch (session.step) {
    case "lang":
      text = s.wizardLangPrompt;
      keyboard = {
        inline_keyboard: [
          [
            { text: "🇮🇹 Italiano", callback_data: "wiz_lang:it" },
            { text: "🇬🇧 English", callback_data: "wiz_lang:en" },
          ],
          [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
        ],
      };
      break;
    case "title":
      text = s.wizardTitlePrompt;
      keyboard = {
        inline_keyboard: [
          [{ text: s.btnDefaultTitle, callback_data: "wiz_title:default" }],
          [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
        ],
      };
      break;
    case "budget":
      text = s.wizardBudgetPrompt;
      keyboard = {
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
      };
      break;
    case "max_participants":
      text = s.wizardMaxPrompt;
      keyboard = {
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
      };
      break;
    case "notes":
      text = s.wizardNotesPrompt;
      keyboard = {
        inline_keyboard: [
          [{ text: s.btnSkipNotes, callback_data: "wiz_notes:skip" }],
          [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
        ],
      };
      break;
    case "organizer_joins":
      text = s.wizardOrganizerJoinsPrompt;
      keyboard = {
        inline_keyboard: [
          [{ text: s.btnYesJoin, callback_data: "wiz_join:yes" }],
          [{ text: s.btnNoOrganizeOnly, callback_data: "wiz_join:no" }],
          [{ text: s.wizardCancelBtn, callback_data: "wiz_cancel" }],
        ],
      };
      break;
  }

  await saveSession(env.SANTA_KV, userId, session);

  if (editTarget) {
    await editMessageText(env.TELEGRAM_BOT_TOKEN, editTarget, text, keyboard);
  } else {
    await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, text, keyboard);
  }
}

async function startWizard(
  env: Env,
  user: TelegramUser,
  chatId: number,
  editTarget?: { chatId: number; messageId: number }
): Promise<void> {
  const uiLanguage = detectLanguage(user.language_code);
  const session: WizardSession = {
    step: "lang",
    uiLanguage,
    draft: {},
  };
  await promptStep(env, chatId, user.id, session, editTarget);
}

async function finalizeWizard(
  env: Env,
  user: TelegramUser,
  chatId: number,
  session: WizardSession,
  organizerJoins: boolean,
  editTarget?: { chatId: number; messageId: number }
): Promise<void> {
  const language: Language = session.draft.language ?? session.uiLanguage;
  const eventId = generateEventId();
  const s = t(language);

  const event: SantaEvent = {
    id: eventId,
    title: session.draft.title || "Secret Santa",
    organizerId: user.id,
    organizerName: organizerDisplayName(user),
    organizerChatId: chatId,
    language,
    budget: session.draft.budget || s.budgetNoLimitLabel,
    maxParticipants: session.draft.maxParticipants ?? null,
    notes: session.draft.notes ?? null,
    participants: organizerJoins ? [toParticipant(user)] : [],
    inlineMessageIds: [],
    status: "open",
    createdAt: Date.now(),
  };

  await deleteSession(env.SANTA_KV, user.id);

  const panelText = s.panelHeader(event);
  const panelMarkup = organizerPanelKeyboard(event);

  if (editTarget) {
    event.organizerPanelMessageId = editTarget.messageId;
    await editMessageText(
      env.TELEGRAM_BOT_TOKEN,
      editTarget,
      panelText,
      panelMarkup
    );
  } else {
    const sent = await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      panelText,
      panelMarkup
    );
    if (sent.ok && sent.result?.message_id) {
      event.organizerPanelMessageId = sent.result.message_id;
    }
  }

  await saveEvent(env.SANTA_KV, event);
  await addOrganizerEvent(env.SANTA_KV, user.id, event.id);
}

async function syncAllEventViews(
  env: Env,
  event: SantaEvent
): Promise<void> {
  const s = t(event.language);

  if (event.organizerPanelMessageId) {
    await editMessageText(
      env.TELEGRAM_BOT_TOKEN,
      { chatId: event.organizerChatId, messageId: event.organizerPanelMessageId },
      s.panelHeader(event),
      organizerPanelKeyboard(event)
    );
  }

  if (event.inlineMessageIds.length > 0) {
    const botUsername = await getBotUsername(env);
    const cardText = s.groupCardOpen(event);
    const cardMarkup = groupCardKeyboard(event, botUsername);
    await Promise.all(
      event.inlineMessageIds.map((inlineMessageId) =>
        editMessageText(
          env.TELEGRAM_BOT_TOKEN,
          { inlineMessageId },
          cardText,
          cardMarkup
        )
      )
    );
  }
}

async function handleJoinDeepLink(
  env: Env,
  user: TelegramUser,
  chatId: number,
  eventId: string
): Promise<void> {
  const fallbackLang = detectLanguage(user.language_code);
  const event = await getEvent(env.SANTA_KV, eventId);

  if (!event || event.status !== "open") {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(fallbackLang).eventNotFound,
      homeKeyboard(fallbackLang)
    );
    return;
  }

  const s = t(event.language);
  const leaveMarkup: InlineKeyboardMarkup = {
    inline_keyboard: [
      [{ text: s.btnLeave, callback_data: `leave:${event.id}` }],
    ],
  };

  if (event.participants.some((p) => p.id === user.id)) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.alreadyJoined(event.title),
      leaveMarkup
    );
    return;
  }

  if (
    event.maxParticipants !== null &&
    event.participants.length >= event.maxParticipants
  ) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.eventFull(event.title, event.maxParticipants)
    );
    return;
  }

  event.participants.push(toParticipant(user));
  await saveEvent(env.SANTA_KV, event);

  await sendMessage(
    env.TELEGRAM_BOT_TOKEN,
    chatId,
    s.joinedSuccess(event.title, event.participants.length),
    leaveMarkup
  );

  await syncAllEventViews(env, event);
}

async function sendMyEvents(
  env: Env,
  user: TelegramUser,
  chatId: number,
  editTarget?: { chatId: number; messageId: number }
): Promise<void> {
  const lang = detectLanguage(user.language_code);
  const s = t(lang);
  const ids = await getOrganizerEventIds(env.SANTA_KV, user.id);

  const events: SantaEvent[] = [];
  for (const id of ids) {
    const ev = await getEvent(env.SANTA_KV, id);
    if (ev && ev.status === "open") {
      events.push(ev);
    }
  }

  if (events.length === 0) {
    const kb: InlineKeyboardMarkup = {
      inline_keyboard: [[{ text: s.btnNewEvent, callback_data: "new_event" }]],
    };
    if (editTarget) {
      await editMessageText(env.TELEGRAM_BOT_TOKEN, editTarget, s.myEventsEmpty, kb);
    } else {
      await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, s.myEventsEmpty, kb);
    }
    return;
  }

  const keyboard: InlineKeyboardMarkup = {
    inline_keyboard: events.map((ev) => [
      {
        text: `🎅 ${ev.title} (${ev.participants.length}${ev.maxParticipants ? `/${ev.maxParticipants}` : ""})`,
        callback_data: `open_panel:${ev.id}`,
      },
    ]),
  };

  if (editTarget) {
    await editMessageText(
      env.TELEGRAM_BOT_TOKEN,
      editTarget,
      s.myEventsHeader,
      keyboard
    );
  } else {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.myEventsHeader,
      keyboard
    );
  }
}

async function handlePrivateMessage(
  env: Env,
  message: TelegramMessage
): Promise<void> {
  const user = message.from;
  if (!user || user.is_bot) return;

  const text = (message.text ?? "").trim();
  const chatId = message.chat.id;
  const userLang = detectLanguage(user.language_code);

  if (text.startsWith("/start")) {
    const arg = text.slice("/start".length).trim();
    if (arg.startsWith("join_") && arg.length > 5) {
      const eventId = arg.slice(5).trim();
      await handleJoinDeepLink(env, user, chatId, eventId);
      return;
    }

    await deleteSession(env.SANTA_KV, user.id);
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).welcomeText,
      homeKeyboard(userLang)
    );
    return;
  }

  if (text === "/new" || text.startsWith("/new@")) {
    await startWizard(env, user, chatId);
    return;
  }

  if (text === "/events" || text.startsWith("/events@")) {
    await sendMyEvents(env, user, chatId);
    return;
  }

  if (text === "/help" || text.startsWith("/help@")) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).helpText,
      homeKeyboard(userLang)
    );
    return;
  }

  if (text === "/cancel" || text.startsWith("/cancel@")) {
    await deleteSession(env.SANTA_KV, user.id);
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).wizardCancelled,
      homeKeyboard(userLang)
    );
    return;
  }

  const session = await getSession(env.SANTA_KV, user.id);
  if (!session) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      t(userLang).welcomeText,
      homeKeyboard(userLang)
    );
    return;
  }

  const s = t(session.uiLanguage);
  if (!text) return;

  switch (session.step) {
    case "title":
      session.draft.title = text.slice(0, 80);
      session.step = "budget";
      await promptStep(env, chatId, user.id, session);
      break;
    case "budget":
      session.draft.budget = text.slice(0, 60);
      session.step = "max_participants";
      await promptStep(env, chatId, user.id, session);
      break;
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
      break;
    }
    case "notes":
      session.draft.notes = text.slice(0, 400);
      session.step = "organizer_joins";
      await promptStep(env, chatId, user.id, session);
      break;
    default:
      await promptStep(env, chatId, user.id, session);
      break;
  }
}

async function handleCallbackQuery(
  env: Env,
  cb: TelegramCallbackQuery
): Promise<void> {
  const user = cb.from;
  const data = cb.data ?? "";
  const userLang = detectLanguage(user.language_code);
  const editTarget = cb.message
    ? { chatId: cb.message.chat.id, messageId: cb.message.message_id }
    : undefined;
  const chatId = cb.message?.chat.id ?? user.id;

  // Global home actions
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
    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        t(userLang).helpText,
        homeKeyboard(userLang)
      );
    } else {
      await sendMessage(
        env.TELEGRAM_BOT_TOKEN,
        chatId,
        t(userLang).helpText,
        homeKeyboard(userLang)
      );
    }
    return;
  }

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

  // Wizard step callbacks
  if (data.startsWith("wiz_")) {
    const session = await getSession(env.SANTA_KV, user.id);
    if (!session) {
      await answerCallbackQuery(
        env.TELEGRAM_BOT_TOKEN,
        cb.id,
        t(userLang).wizardExpired,
        true
      );
      return;
    }

    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);

    if (data.startsWith("wiz_lang:")) {
      const lang = data.slice("wiz_lang:".length) === "en" ? "en" : "it";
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
      return;
    }
    return;
  }

  // Event-scoped callbacks: <action>:<eventId>
  const colonIdx = data.indexOf(":");
  if (colonIdx === -1) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    return;
  }
  const action = data.slice(0, colonIdx);
  const eventId = data.slice(colonIdx + 1);

  const event = await getEvent(env.SANTA_KV, eventId);
  if (!event) {
    await answerCallbackQuery(
      env.TELEGRAM_BOT_TOKEN,
      cb.id,
      t(userLang).eventClosedOrMissing,
      true
    );
    return;
  }

  const s = t(event.language);

  if (action === "refresh_card") {
    if (
      cb.inline_message_id &&
      !event.inlineMessageIds.includes(cb.inline_message_id)
    ) {
      event.inlineMessageIds.push(cb.inline_message_id);
      await saveEvent(env.SANTA_KV, event);
    }

    const botUsername = await getBotUsername(env);
    const target = cb.inline_message_id
      ? { inlineMessageId: cb.inline_message_id }
      : editTarget;

    if (target) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        target,
        s.groupCardOpen(event),
        groupCardKeyboard(event, botUsername)
      );
    }
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.cardUpdatedToast);
    return;
  }

  if (action === "leave") {
    const idx = event.participants.findIndex((p) => p.id === user.id);
    if (idx === -1) {
      await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.notInEvent, true);
      return;
    }
    event.participants.splice(idx, 1);
    await saveEvent(env.SANTA_KV, event);
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);

    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        s.leftSuccess(event.title)
      );
    }
    await syncAllEventViews(env, event);
    return;
  }

  // All remaining actions are organizer-only
  if (user.id !== event.organizerId) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.notOrganizer, true);
    return;
  }

  if (action === "open_panel" || action === "refresh_panel") {
    if (editTarget) {
      event.organizerPanelMessageId = editTarget.messageId;
      await saveEvent(env.SANTA_KV, event);
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        s.panelHeader(event),
        organizerPanelKeyboard(event)
      );
    }
    await answerCallbackQuery(
      env.TELEGRAM_BOT_TOKEN,
      cb.id,
      action === "refresh_panel" ? s.panelUpdatedToast : undefined
    );
    return;
  }

  if (action === "show_link") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    const botUsername = await getBotUsername(env);
    const url = `https://t.me/${botUsername}?start=join_${event.id}`;
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.inviteLinkMessage(event.title, url)
    );
    return;
  }

  if (action === "confirm_draw") {
    if (event.participants.length < 3) {
      await answerCallbackQuery(
        env.TELEGRAM_BOT_TOKEN,
        cb.id,
        s.drawNeedMin3(event.participants.length).replace(/<[^>]+>/g, ""),
        true
      );
      return;
    }
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        s.drawConfirmTitle(event.participants.length),
        {
          inline_keyboard: [
            [{ text: s.btnConfirmDraw, callback_data: `do_draw:${event.id}` }],
            [{ text: s.btnBack, callback_data: `open_panel:${event.id}` }],
          ],
        }
      );
    }
    return;
  }

  if (action === "do_draw") {
    if (event.status === "drawing") {
      await answerCallbackQuery(
        env.TELEGRAM_BOT_TOKEN,
        cb.id,
        s.drawAlreadyInProgress,
        true
      );
      return;
    }
    if (event.participants.length < 3) {
      await answerCallbackQuery(
        env.TELEGRAM_BOT_TOKEN,
        cb.id,
        s.drawNeedMin3(event.participants.length).replace(/<[^>]+>/g, ""),
        true
      );
      return;
    }

    event.status = "drawing";
    await saveEvent(env.SANTA_KV, event);
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);

    const assignments = generateAssignments(event.participants);
    const failedNames: string[] = [];

    for (const { giver, receiver } of assignments) {
      const dmRes = await sendMessage(
        env.TELEGRAM_BOT_TOKEN,
        giver.id,
        s.privateAssignment(event, receiver)
      );
      if (!dmRes.ok) {
        failedNames.push(formatParticipantName(giver));
      }
    }

    if (event.inlineMessageIds.length > 0) {
      const drawnText = s.groupCardDrawn(event);
      await Promise.all(
        event.inlineMessageIds.map((inlineMessageId) =>
          editMessageText(env.TELEGRAM_BOT_TOKEN, { inlineMessageId }, drawnText)
        )
      );
    }

    // Wipe all event data from KV immediately after draw
    await deleteEvent(env.SANTA_KV, event);

    const summaryText = s.drawSuccessSummary(
      event.title,
      event.participants.length,
      failedNames
    );
    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        summaryText,
        homeKeyboard(event.language)
      );
    } else {
      await sendMessage(
        env.TELEGRAM_BOT_TOKEN,
        chatId,
        summaryText,
        homeKeyboard(event.language)
      );
    }
    return;
  }

  if (action === "confirm_cancel") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        s.cancelConfirmText,
        {
          inline_keyboard: [
            [{ text: s.btnConfirmCancel, callback_data: `do_cancel:${event.id}` }],
            [{ text: s.btnBack, callback_data: `open_panel:${event.id}` }],
          ],
        }
      );
    }
    return;
  }

  if (action === "do_cancel") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);

    if (event.inlineMessageIds.length > 0) {
      const cancelledCard = s.groupCardCancelled(event.title);
      await Promise.all(
        event.inlineMessageIds.map((inlineMessageId) =>
          editMessageText(
            env.TELEGRAM_BOT_TOKEN,
            { inlineMessageId },
            cancelledCard
          )
        )
      );
    }

    await deleteEvent(env.SANTA_KV, event);

    if (editTarget) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        editTarget,
        s.eventCancelledText(event.title),
        homeKeyboard(event.language)
      );
    }
    return;
  }

  await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
}

async function handleInlineQuery(
  env: Env,
  iq: TelegramInlineQuery
): Promise<void> {
  const query = iq.query.trim();
  const candidates: SantaEvent[] = [];

  if (query.length > 0) {
    const ev = await getEvent(env.SANTA_KV, query);
    if (ev && ev.status === "open" && ev.organizerId === iq.from.id) {
      candidates.push(ev);
    }
  }

  if (candidates.length === 0) {
    const ids = await getOrganizerEventIds(env.SANTA_KV, iq.from.id);
    for (const id of ids) {
      const ev = await getEvent(env.SANTA_KV, id);
      if (
        ev &&
        ev.status === "open" &&
        (query.length === 0 ||
          ev.id.toLowerCase().includes(query.toLowerCase()) ||
          ev.title.toLowerCase().includes(query.toLowerCase()))
      ) {
        candidates.push(ev);
      }
    }
  }

  if (candidates.length === 0) {
    await answerInlineQuery(env.TELEGRAM_BOT_TOKEN, iq.id, []);
    return;
  }

  const botUsername = await getBotUsername(env);
  const results = candidates.slice(0, 10).map((ev) => {
    const s = t(ev.language);
    return {
      type: "article" as const,
      id: ev.id,
      title: s.inlineTitle(ev.title),
      description: s.inlineDescription(ev),
      input_message_content: {
        message_text: s.groupCardOpen(ev),
        parse_mode: "HTML" as const,
        disable_web_page_preview: true,
      },
      reply_markup: groupCardKeyboard(ev, botUsername),
    };
  });

  await answerInlineQuery(env.TELEGRAM_BOT_TOKEN, iq.id, results);
}

async function handleChosenInlineResult(
  env: Env,
  chosen: TelegramChosenInlineResult
): Promise<void> {
  if (!chosen.inline_message_id) return;

  const event = await getEvent(env.SANTA_KV, chosen.result_id);
  if (!event || event.status !== "open") return;

  if (!event.inlineMessageIds.includes(chosen.inline_message_id)) {
    event.inlineMessageIds.push(chosen.inline_message_id);
    await saveEvent(env.SANTA_KV, event);
  }
}

export async function handleUpdate(
  update: TelegramUpdate,
  env: Env
): Promise<void> {
  if (update.message) {
    if (update.message.chat.type === "private") {
      await handlePrivateMessage(env, update.message);
    } else if (
      update.message.text &&
      update.message.text.trim().startsWith("/start")
    ) {
      const lang = detectLanguage(update.message.from?.language_code);
      const botUsername = await getBotUsername(env).catch(() => "");
      const markup: InlineKeyboardMarkup | undefined = botUsername
        ? {
            inline_keyboard: [
              [
                {
                  text: t(lang).btnNewEvent,
                  url: `https://t.me/${botUsername}?start=home`,
                },
              ],
            ],
          }
        : undefined;
      await sendMessage(
        env.TELEGRAM_BOT_TOKEN,
        update.message.chat.id,
        escapeHtml(t(lang).groupStartRedirect),
        markup
      );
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
