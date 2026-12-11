import { generateAssignments } from "../draw.js";
import { formatParticipantName, t } from "../i18n.js";
import {
  addInlineMessageId,
  addParticipant,
  deleteEvent,
  getEvent,
  getUserLanguage,
  removeParticipant,
  saveEvent,
} from "../storage.js";
import {
  answerCallbackQuery,
  editMessageText,
  getBotUsername,
  sendMessage,
} from "../telegram.js";
import type {
  Env,
  InlineKeyboardMarkup,
  Language,
  SantaEvent,
  TelegramCallbackQuery,
  TelegramUser,
} from "../types.js";
import {
  type EditTarget,
  groupCardKeyboard,
  homeKeyboard,
  organizerPanelKeyboard,
  toParticipant,
} from "./keyboards.js";
import { renderMessage, syncAllEventViews } from "./views.js";

function stripHtml(text: string): string {
  return text.replace(/<[^>]+>/g, "");
}

function leaveKeyboard(eventId: string, label: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: label, callback_data: `leave:${eventId}` }]],
  };
}

export async function handleJoinDeepLink(
  env: Env,
  user: TelegramUser,
  chatId: number,
  eventId: string
): Promise<void> {
  const fallbackLang = await getUserLanguage(env.SANTA_KV, user);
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
  const leaveMarkup = leaveKeyboard(event.id, s.btnLeave);

  if (event.participants.some((p) => p.id === user.id)) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.alreadyJoined(event.title),
      leaveMarkup
    );
    return;
  }

  if (event.maxParticipants !== null && event.participants.length >= event.maxParticipants) {
    await sendMessage(
      env.TELEGRAM_BOT_TOKEN,
      chatId,
      s.eventFull(event.title, event.maxParticipants)
    );
    return;
  }

  const participant = await addParticipant(env.SANTA_KV, event.id, toParticipant(user));
  const updated =
    (await getEvent(env.SANTA_KV, event.id, { ensureParticipant: participant })) ?? event;

  await sendMessage(
    env.TELEGRAM_BOT_TOKEN,
    chatId,
    s.joinedSuccess(updated.title, updated.participants.length),
    leaveMarkup
  );
  await syncAllEventViews(env, updated);
}

async function handleJoinCallback(
  env: Env,
  cb: TelegramCallbackQuery,
  event: SantaEvent
): Promise<void> {
  const user = cb.from;
  const s = t(event.language);

  if (cb.inline_message_id) {
    await addInlineMessageId(env.SANTA_KV, event.id, cb.inline_message_id);
  }

  if (event.status !== "open") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.eventClosedOrMissing, true);
    return;
  }

  if (event.participants.some((p) => p.id === user.id)) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.alreadyJoinedToast);
    return;
  }

  if (event.maxParticipants !== null && event.participants.length >= event.maxParticipants) {
    await answerCallbackQuery(
      env.TELEGRAM_BOT_TOKEN,
      cb.id,
      stripHtml(s.eventFull(event.title, event.maxParticipants)),
      true
    );
    return;
  }

  const expectedCount = event.participants.length + 1;
  const dmRes = await sendMessage(
    env.TELEGRAM_BOT_TOKEN,
    user.id,
    s.joinedSuccess(event.title, expectedCount),
    leaveKeyboard(event.id, s.btnLeave)
  );

  if (!dmRes.ok) {
    // First-time user who has never pressed Start with the bot: redirect once via deep link
    const botUsername = await getBotUsername(env);
    const deepLink = `https://t.me/${botUsername}?start=join_${event.id}`;
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, undefined, false, deepLink);
    return;
  }

  const participant = await addParticipant(env.SANTA_KV, event.id, toParticipant(user));
  await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.joinedToast);

  const updated =
    (await getEvent(env.SANTA_KV, event.id, {
      ensureParticipant: participant,
      ensureInlineMessageId: cb.inline_message_id,
    })) ?? event;

  await syncAllEventViews(env, updated);
}

async function executeDraw(
  env: Env,
  cb: TelegramCallbackQuery,
  event: SantaEvent,
  chatId: number,
  editTarget?: EditTarget
): Promise<void> {
  const s = t(event.language);
  if (event.status === "drawing") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.drawAlreadyInProgress, true);
    return;
  }
  if (event.participants.length < 3) {
    await answerCallbackQuery(
      env.TELEGRAM_BOT_TOKEN,
      cb.id,
      stripHtml(s.drawNeedMin3(event.participants.length)),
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

  await deleteEvent(env.SANTA_KV, event);

  const summaryText = s.drawSuccessSummary(event.title, event.participants.length, failedNames);
  await renderMessage(
    env.TELEGRAM_BOT_TOKEN,
    chatId,
    summaryText,
    homeKeyboard(event.language),
    editTarget
  );
}

export async function handleEventCallback(
  env: Env,
  cb: TelegramCallbackQuery,
  userLang: Language,
  chatId: number,
  editTarget?: EditTarget
): Promise<void> {
  const user = cb.from;
  const data = cb.data ?? "";
  const colonIdx = data.indexOf(":");
  if (colonIdx === -1) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    return;
  }

  const action = data.slice(0, colonIdx);
  const eventId = data.slice(colonIdx + 1);
  const event = await getEvent(env.SANTA_KV, eventId);

  if (!event) {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, t(userLang).eventClosedOrMissing, true);
    return;
  }

  const s = t(event.language);

  if (action === "join") {
    await handleJoinCallback(env, cb, event);
    return;
  }

  if (action === "refresh_card") {
    if (cb.inline_message_id) {
      await addInlineMessageId(env.SANTA_KV, event.id, cb.inline_message_id);
    }
    const target = cb.inline_message_id ? { inlineMessageId: cb.inline_message_id } : editTarget;
    if (target) {
      await editMessageText(
        env.TELEGRAM_BOT_TOKEN,
        target,
        s.groupCardOpen(event),
        groupCardKeyboard(event)
      );
    }
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.cardUpdatedToast);
    return;
  }

  if (action === "leave") {
    if (!event.participants.some((p) => p.id === user.id)) {
      await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id, s.notInEvent, true);
      return;
    }
    await removeParticipant(env.SANTA_KV, event.id, user.id);
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (editTarget) {
      await editMessageText(env.TELEGRAM_BOT_TOKEN, editTarget, s.leftSuccess(event.title));
    }
    const updated =
      (await getEvent(env.SANTA_KV, event.id, { excludeParticipantId: user.id })) ?? event;
    await syncAllEventViews(env, updated);
    return;
  }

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
    await sendMessage(env.TELEGRAM_BOT_TOKEN, chatId, s.inviteLinkMessage(event.title, url));
    return;
  }

  if (action === "confirm_draw") {
    if (event.participants.length < 3) {
      await answerCallbackQuery(
        env.TELEGRAM_BOT_TOKEN,
        cb.id,
        stripHtml(s.drawNeedMin3(event.participants.length)),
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
    await executeDraw(env, cb, event, chatId, editTarget);
    return;
  }

  if (action === "confirm_cancel") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (editTarget) {
      await editMessageText(env.TELEGRAM_BOT_TOKEN, editTarget, s.cancelConfirmText, {
        inline_keyboard: [
          [{ text: s.btnConfirmCancel, callback_data: `do_cancel:${event.id}` }],
          [{ text: s.btnBack, callback_data: `open_panel:${event.id}` }],
        ],
      });
    }
    return;
  }

  if (action === "do_cancel") {
    await answerCallbackQuery(env.TELEGRAM_BOT_TOKEN, cb.id);
    if (event.inlineMessageIds.length > 0) {
      const cancelledCard = s.groupCardCancelled(event.title);
      await Promise.all(
        event.inlineMessageIds.map((inlineMessageId) =>
          editMessageText(env.TELEGRAM_BOT_TOKEN, { inlineMessageId }, cancelledCard)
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
