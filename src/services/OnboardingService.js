import { z } from "zod";
import {
  EQUIPMENT,
  MAX_SESSION_MINUTES,
  MAX_TRAINING_DAYS,
  MIN_SESSION_MINUTES,
  MIN_TRAINING_DAYS,
  PAINS,
  ProfileSchema,
  WEEKDAYS,
} from "@/core/profile";
import { checkPlan } from "@/core/planRules";
import { InputError } from "./InputError";

const FIELD_ORDER = ["level", "trainingDays", "sessionMinutes", "equipment", "pains"];

const QUESTIONS = {
  level: {
    ask: "Kokia tavo patirtis: pradedantysis, vidutinis ar pažengęs?",
    retry: "Nesupratau tavo lygio. Esi pradedantysis, vidutinis ar pažengęs?",
  },
  trainingDays: {
    ask: "Kuriomis savaitės dienomis gali sportuoti? Parašyk dienas, pavyzdžiui: pirmadienis, trečiadienis, penktadienis.",
    retry: `Pasirink nuo ${MIN_TRAINING_DAYS} iki ${MAX_TRAINING_DAYS} konkrečių dienų, nes reikia bent vienos poilsio dienos. Pavyzdžiui: pirmadienis, trečiadienis, penktadienis.`,
  },
  sessionMinutes: {
    ask: "Kiek minučių turi vienai treniruotei?",
    retry: `Treniruotė turi trukti nuo ${MIN_SESSION_MINUTES} iki ${MAX_SESSION_MINUTES} minučių. Kiek laiko gali skirti?`,
  },
  equipment: {
    ask: "Kokią įrangą gali naudoti? Pavyzdžiui, hantelius, štangą, suoliuką, skersinį ar visą sporto salę.",
    retry: "Ką iš šių turi: hantelius, štangą, suoliuką, skersinį, girą, lyninį treniruoklį, kojų treniruoklius?",
  },
  pains: {
    ask: "Ar skauda kelius, nugarą ar pečius?",
    retry: "Parašyk, ar skauda kelius, nugarą ar pečius, arba kad niekas neskauda.",
  },
};

const ChatSchema = z
  .array(z.object({ role: z.enum(["assistant", "user"]), text: z.string().trim().min(1).max(2000) }))
  .min(1)
  .max(40);

export class OnboardingService {
  #store;
  #ai;

  constructor(store, ai) {
    this.#store = store;
    this.#ai = ai;
  }

  findProfile() {
    return this.#store.findProfile();
  }

  async reply(input) {
    const messages = ChatSchema.safeParse(input);
    if (!messages.success) throw new InputError("Netinkamas pokalbis.");

    const extracted = await this.#ai.generateJson(buildExtractionPrompt(messages.data));
    const fields = extracted !== null && typeof extracted === "object" ? extracted : {};

    // The AI writes the next question in its own words; the fixed questions are only a fallback.
    const aiReply = typeof fields.reply === "string" && fields.reply.trim() ? fields.reply.trim().slice(0, 600) : null;
    for (const field of FIELD_ORDER) {
      const value = fields[field];
      if (value === null || value === undefined) return { message: aiReply ?? QUESTIONS[field].ask, profile: null };
      if (!ProfileSchema.shape[field].safeParse(value).success) return { message: aiReply ?? QUESTIONS[field].retry, profile: null };
    }

    return {
      message: "Ačiū! Štai tavo profilis. Patikrink ir patvirtink, jei viskas teisinga.",
      profile: ProfileSchema.parse(fields),
    };
  }

  confirm(input) {
    const profile = ProfileSchema.safeParse(input);
    if (!profile.success) throw new InputError("Profilis neužpildytas arba netinkamas.");

    this.#store.saveProfile(profile.data);
    // A plan built for the old profile (other days, equipment, pains) no longer fits, so drop it.
    const stored = this.#store.findPlan();
    if (stored && checkPlan(stored.plan, profile.data).violations.length > 0) this.#store.deletePlan();
    return profile.data;
  }
}

function buildExtractionPrompt(messages) {
  const transcript = messages.map((message) => `${message.role}: ${message.text}`).join("\n");
  return [
    "You are Spotter, a friendly fitness assistant collecting a training profile in a chat.",
    "Read the whole conversation and understand what the user means, not exact words: typos, slang, Lithuanian without diacritics.",
    "Each user message usually answers the assistant question right before it (\"ne\" after a pain question means nothing hurts).",
    "Keep every value the user gave in earlier messages unless they changed it later.",
    "Return JSON with exactly these keys, using null for anything the user has not answered yet:",
    '- "level": 1 beginner, 2 intermediate, 3 advanced. Infer it from experience: under 1 year = 1, 1-3 years = 2, more than 3 years = 3.',
    `- "trainingDays": weekdays from ${JSON.stringify(WEEKDAYS)}. If the user gave only a count, or said any day or always, use null.`,
    '- "sessionMinutes": minutes per workout as an integer ("valanda" = 60, "pusvalandis" = 30).',
    `- "equipment": items from ${JSON.stringify(EQUIPMENT)}. A gym or "everything" means all items; "everything except X" means all items without X. No equipment means [].`,
    `- "pains": items from ${JSON.stringify(PAINS)}. Nothing hurts means []. Use null if the user mentions pain that is not clearly one of these items.`,
    `- "reply": if any value is null or invalid, one or two short friendly sentences in Lithuanian: briefly confirm what you understood from the last message, then ask for the first missing or invalid item in this order: level, trainingDays, sessionMinutes, equipment, pains. Limits: ${MIN_TRAINING_DAYS}-${MAX_TRAINING_DAYS} specific weekdays (at least one rest day), ${MIN_SESSION_MINUTES}-${MAX_SESSION_MINUTES} minutes. If the user said "any day" or "always", suggest concrete days that fit, e.g. Monday, Wednesday, Friday, and ask to confirm. Use null when everything is filled and valid.`,
    `Conversation:\n${transcript}`,
  ].join("\n");
}
