import { describe, expect, it } from "vitest";
import {
  DEFAULT_LANGUAGE,
  detectLanguage,
  LANGUAGE_LABELS,
  LOCALES,
  SUPPORTED_LANGUAGES,
  t,
} from "../src/i18n.js";
import type { Participant, SantaEvent } from "../src/types.js";

const sampleParticipants: Participant[] = [
  { id: 1, firstName: "Alice", username: "alice" },
  { id: 2, firstName: "Bob", lastName: "Smith" },
  { id: 3, firstName: "Carol" },
];

const sampleEvent: SantaEvent = {
  id: "AbCd1234",
  title: "Holiday Exchange",
  organizerId: 1,
  organizerName: "Alice (@alice)",
  organizerChatId: 1,
  language: "en",
  budget: "€20",
  maxParticipants: 6,
  notes: "Bring cookies!",
  participants: sampleParticipants,
  inlineMessageIds: [],
  status: "open",
  createdAt: 1700000000000,
};

describe("i18n localization", () => {
  it("defaults to English for missing, empty, or unsupported language codes", () => {
    expect(DEFAULT_LANGUAGE).toBe("en");
    expect(detectLanguage(undefined)).toBe("en");
    expect(detectLanguage("")).toBe("en");
    expect(detectLanguage("xx")).toBe("en");
    expect(detectLanguage("zz-ZZ")).toBe("en");
  });

  it("maps locale tags to supported primary languages", () => {
    expect(detectLanguage("it-IT")).toBe("it");
    expect(detectLanguage("pt-BR")).toBe("pt");
    expect(detectLanguage("fr_CA")).toBe("fr");
    expect(detectLanguage("ja-JP")).toBe("ja");
    expect(detectLanguage("uk")).toBe("uk");
    expect(detectLanguage("tr-TR")).toBe("tr");
  });

  it("has identical JSON keys across all 12 locale files and resolves all placeholders", () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(12);
    const expectedKeys = Object.keys(LOCALES.en).sort();

    for (const lang of SUPPORTED_LANGUAGES) {
      expect(LANGUAGE_LABELS[lang]).toBeTruthy();
      expect(Object.keys(LOCALES[lang]).sort()).toEqual(expectedKeys);

      const s = t(lang);
      for (const [key, val] of Object.entries(s)) {
        if (typeof val === "string") {
          expect(val.trim().length, `${lang}.${key} should be non-empty`).toBeGreaterThan(0);
        }
      }

      const ev: SantaEvent = { ...sampleEvent, language: lang };
      const outputs = [
        s.panelHeader(ev),
        s.groupCardOpen(ev),
        s.groupCardDrawn(ev),
        s.groupCardCancelled(ev.title),
        s.privateAssignment(ev, sampleParticipants[1]),
        s.privateAssignment({ ...ev, notes: null }, sampleParticipants[1]),
        s.drawSuccessSummary(ev.title, 3, []),
        s.drawSuccessSummary(ev.title, 3, ["Carol"]),
        s.joinedSuccess(ev.title, 3),
        s.eventFull(ev.title, 6),
        s.inviteLinkMessage(ev.title, "https://t.me/bot?start=join_1"),
        s.drawConfirmTitle(3),
        s.drawNeedMin3(2),
        s.alreadyJoined(ev.title),
        s.leftSuccess(ev.title),
        s.eventCancelledText(ev.title),
        s.inlineTitle(ev.title),
        s.inlineDescription(ev),
      ];

      for (const out of outputs) {
        expect(out).not.toMatch(/\{\{\w+\}\}/);
      }

      const allText = Object.values(LOCALES[lang]).join(" ");
      expect(allText).not.toMatch(/cricc|\bcliques?\b|panelinh|kliek|A↔B|Grüppchen|круж|замкнен|小グループ|相互ペア/i);

      expect(s.panelHeader(ev)).toContain("Holiday Exchange");
      expect(s.privateAssignment(ev, sampleParticipants[1])).toContain("Bob Smith");
      expect(s.drawSuccessSummary(ev.title, 3, [])).toContain("3/3");
      expect(s.drawSuccessSummary(ev.title, 3, ["Carol"])).toContain("Carol");
      expect(s.inlineDescription(ev)).toContain("€20");
    }
  });
});
