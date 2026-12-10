import de from "./locales/de.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import it from "./locales/it.json";
import ja from "./locales/ja.json";
import nl from "./locales/nl.json";
import pl from "./locales/pl.json";
import pt from "./locales/pt.json";
import ru from "./locales/ru.json";
import tr from "./locales/tr.json";
import uk from "./locales/uk.json";
import type { Language, Participant, SantaEvent } from "./types.js";

export type LocaleData = typeof en;

export const DEFAULT_LANGUAGE: Language = "en";

export const SUPPORTED_LANGUAGES: readonly Language[] = [
  "en",
  "it",
  "es",
  "fr",
  "de",
  "pt",
  "nl",
  "pl",
  "ru",
  "uk",
  "tr",
  "ja",
] as const;

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "🇬🇧 English",
  it: "🇮🇹 Italiano",
  es: "🇪🇸 Español",
  fr: "🇫🇷 Français",
  de: "🇩🇪 Deutsch",
  pt: "🇧🇷 Português",
  nl: "🇳🇱 Nederlands",
  pl: "🇵🇱 Polski",
  ru: "🇷🇺 Русский",
  uk: "🇺🇦 Українська",
  tr: "🇹🇷 Türkçe",
  ja: "🇯🇵 日本語",
};

export const LOCALES: Record<Language, LocaleData> = {
  en,
  it,
  es,
  fr,
  de,
  pt,
  nl,
  pl,
  ru,
  uk,
  tr,
  ja,
};

export function isSupportedLanguage(code: string): code is Language {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(code);
}

export function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function detectLanguage(langCode?: string): Language {
  if (!langCode) return DEFAULT_LANGUAGE;
  const primary = langCode.toLowerCase().split(/[-_]/)[0];
  return isSupportedLanguage(primary) ? primary : DEFAULT_LANGUAGE;
}

export function formatParticipantName(p: Participant): string {
  const fullName = p.lastName ? `${p.firstName} ${p.lastName}` : p.firstName;
  const safeName = escapeHtml(fullName);
  return p.username ? `${safeName} (@${escapeHtml(p.username)})` : safeName;
}

export function formatParticipantMention(p: Participant): string {
  const fullName = p.lastName ? `${p.firstName} ${p.lastName}` : p.firstName;
  const safeName = escapeHtml(fullName);
  const link = `<a href="tg://user?id=${p.id}">${safeName}</a>`;
  return p.username ? `${link} (@${escapeHtml(p.username)})` : link;
}

function interpolate(
  template: string,
  vars: Record<string, string | number>
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
    key in vars ? String(vars[key]) : `{{${key}}}`
  );
}

function formatEventSummary(
  event: SantaEvent,
  data: LocaleData,
  isPanel: boolean
): string {
  const maxStr =
    event.maxParticipants !== null
      ? `${event.participants.length}/${event.maxParticipants}`
      : `${event.participants.length} (${data.labelUnlimitedLower})`;

  const lines: string[] = [
    `🎅 <b>${escapeHtml(event.title)}</b>`,
    "",
    `👤 ${data.labelOrganizer}: ${escapeHtml(event.organizerName)}`,
    `💶 Budget: <b>${escapeHtml(event.budget)}</b>`,
    `👥 ${data.labelParticipants}: <b>${maxStr}</b>`,
  ];

  if (event.notes) {
    lines.push(`📝 ${data.labelNotes}: ${escapeHtml(event.notes)}`);
  }

  lines.push("");
  if (event.participants.length === 0) {
    lines.push(`<i>${data.labelNoParticipants}</i>`);
  } else {
    lines.push(`<b>${data.labelJoined}:</b>`);
    event.participants.forEach((p, idx) => {
      lines.push(`${idx + 1}. ${formatParticipantName(p)}`);
    });
  }

  lines.push("");
  lines.push(`<i>${isPanel ? data.panelFooter : data.groupCardFooter}</i>`);
  return lines.join("\n");
}

type TemplateKeys =
  | "drawConfirmTitle"
  | "drawNeedMin3"
  | "eventCancelledText"
  | "joinedSuccess"
  | "alreadyJoined"
  | "eventFull"
  | "leftSuccess"
  | "inviteLinkMessage"
  | "inlineTitle"
  | "inlineDescription"
  | "groupCardDrawn"
  | "groupCardCancelled"
  | "privateAssignment"
  | "drawSuccessSummary";

export type Strings = Omit<LocaleData, TemplateKeys> & {
  drawConfirmTitle: (count: number) => string;
  drawNeedMin3: (count: number) => string;
  eventCancelledText: (title: string) => string;
  joinedSuccess: (title: string, count: number) => string;
  alreadyJoined: (title: string) => string;
  eventFull: (title: string, max: number) => string;
  leftSuccess: (title: string) => string;
  inviteLinkMessage: (title: string, url: string) => string;
  inlineTitle: (title: string) => string;
  inlineDescription: (event: SantaEvent) => string;
  panelHeader: (event: SantaEvent) => string;
  groupCardOpen: (event: SantaEvent) => string;
  groupCardDrawn: (event: SantaEvent) => string;
  groupCardCancelled: (title: string) => string;
  privateAssignment: (event: SantaEvent, receiver: Participant) => string;
  drawSuccessSummary: (title: string, total: number, failedNames: string[]) => string;
};

function buildStrings(data: LocaleData): Strings {
  return {
    ...data,
    drawConfirmTitle: (count) => interpolate(data.drawConfirmTitle, { count }),
    drawNeedMin3: (count) => interpolate(data.drawNeedMin3, { count }),
    eventCancelledText: (title) =>
      interpolate(data.eventCancelledText, { title: escapeHtml(title) }),
    joinedSuccess: (title, count) =>
      interpolate(data.joinedSuccess, { title: escapeHtml(title), count }),
    alreadyJoined: (title) =>
      interpolate(data.alreadyJoined, { title: escapeHtml(title) }),
    eventFull: (title, max) =>
      interpolate(data.eventFull, { title: escapeHtml(title), max }),
    leftSuccess: (title) =>
      interpolate(data.leftSuccess, { title: escapeHtml(title) }),
    inviteLinkMessage: (title, url) =>
      interpolate(data.inviteLinkMessage, {
        title: escapeHtml(title),
        url: escapeHtml(url),
      }),
    inlineTitle: (title) => interpolate(data.inlineTitle, { title }),
    inlineDescription: (event) =>
      interpolate(data.inlineDescription, {
        budget: event.budget,
        participants: `${event.participants.length}${event.maxParticipants ? `/${event.maxParticipants}` : ""}`,
      }),
    panelHeader: (event) => formatEventSummary(event, data, true),
    groupCardOpen: (event) => formatEventSummary(event, data, false),
    groupCardDrawn: (event) =>
      interpolate(data.groupCardDrawn, {
        title: escapeHtml(event.title),
        count: event.participants.length,
      }),
    groupCardCancelled: (title) =>
      interpolate(data.groupCardCancelled, { title: escapeHtml(title) }),
    privateAssignment: (event, receiver) =>
      interpolate(data.privateAssignment, {
        title: escapeHtml(event.title),
        receiver: formatParticipantMention(receiver),
        budget: escapeHtml(event.budget),
        notesLine: event.notes
          ? interpolate(data.privateAssignmentNotesLine, {
              notes: escapeHtml(event.notes),
            })
          : "",
      }),
    drawSuccessSummary: (title, total, failedNames) =>
      interpolate(data.drawSuccessSummary, {
        title: escapeHtml(title),
        delivered: total - failedNames.length,
        total,
        failedWarning:
          failedNames.length > 0
            ? interpolate(data.drawFailedWarning, {
                failedNames: failedNames.join(", "),
              })
            : "",
      }),
  };
}

const STRING_CACHE = new Map<Language, Strings>();

export function t(lang: Language): Strings {
  const resolved = isSupportedLanguage(lang) ? lang : DEFAULT_LANGUAGE;
  let cached = STRING_CACHE.get(resolved);
  if (!cached) {
    cached = buildStrings(LOCALES[resolved]);
    STRING_CACHE.set(resolved, cached);
  }
  return cached;
}
