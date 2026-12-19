import { NextResponse } from 'next/server';

export const maxDuration = 60;

type PlannerInput = {
  classLevel?: string;
  subject?: string;
  topic?: string;
  subTopic?: string;
  lessonFocus?: string;
  teacherNote?: string;
};

type RegenerationSection = 'slos' | 'vocabulary' | 'questions' | 'activities' | 'assessment';

const ALL_STRING_FIELDS = [
  'skills',
  'resources',
  'methodology',
  'digitalResource',
  'activity1Title',
  'activity1',
  'activity2Title',
  'activity2',
  'differentiated',
  'extension',
  'values',
  'afl',
  'classwork',
  'homework',
  'onlineAssignment',
  'plenary',
] as const;

const ALL_LIST_FIELDS = ['slos', 'vocabulary', 'questions', 'successCriteria', 'evaluation'] as const;

const SECTION_FIELDS: Record<RegenerationSection, { strings: readonly string[]; lists: readonly string[]; label: string }> = {
  slos: { strings: [], lists: ['slos'], label: '3 Student Learning Outcomes (SLOs)' },
  vocabulary: { strings: [], lists: ['vocabulary'], label: '5 to 8 key vocabulary terms' },
  questions: { strings: [], lists: ['questions'], label: '3 brainstorming questions' },
  activities: {
    strings: ['activity1Title', 'activity1', 'activity2Title', 'activity2', 'differentiated', 'extension'],
    lists: [],
    label: 'Activity 1, Activity 2, Differentiated Instructions, and Extension Activity',
  },
  assessment: {
    strings: ['afl', 'classwork', 'homework', 'onlineAssignment', 'plenary'],
    lists: ['successCriteria', 'evaluation'],
    label: 'Success Criteria, AFL Strategies, Classwork, Homework, Online Assignment, Plenary, and Lesson Evaluation',
  },
};

const FULL_SCHEMA_PROPERTIES: Record<string, { type: string; items?: { type: string } }> = {
  slos: { type: 'ARRAY', items: { type: 'STRING' } },
  skills: { type: 'STRING' },
  resources: { type: 'STRING' },
  methodology: { type: 'STRING' },
  vocabulary: { type: 'ARRAY', items: { type: 'STRING' } },
  questions: { type: 'ARRAY', items: { type: 'STRING' } },
  digitalResource: { type: 'STRING' },
  activity1Title: { type: 'STRING' },
  activity1: { type: 'STRING' },
  activity2Title: { type: 'STRING' },
  activity2: { type: 'STRING' },
  differentiated: { type: 'STRING' },
  extension: { type: 'STRING' },
  values: { type: 'STRING' },
  successCriteria: { type: 'ARRAY', items: { type: 'STRING' } },
  afl: { type: 'STRING' },
  classwork: { type: 'STRING' },
  homework: { type: 'STRING' },
  onlineAssignment: { type: 'STRING' },
  plenary: { type: 'STRING' },
  evaluation: { type: 'ARRAY', items: { type: 'STRING' } },
};

const DEFAULT_MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'];
const RETRYABLE_STATUSES = new Set([404, 429, 500, 502, 503, 504]);
const PER_MODEL_TIMEOUT_MS = 14_000;

function cleanText(value: unknown, fallback = '') {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : fallback;
}

function limitWords(value: string, maximum: number) {
  const words = value.split(/\s+/).filter(Boolean);
  return words.length > maximum ? `${words.slice(0, maximum).join(' ')}…` : value;
}

function buildSchema(fields: string[]) {
  const properties: Record<string, { type: string; items?: { type: string } }> = {};
  for (const field of fields) {
    if (FULL_SCHEMA_PROPERTIES[field]) properties[field] = FULL_SCHEMA_PROPERTIES[field];
  }
  return {
    type: 'OBJECT',
    required: fields,
    properties,
  };
}

function getModelChain(): string[] {
  const configuredPrimary = cleanText(process.env.GEMINI_MODEL);
  const configuredFallbacks = cleanText(process.env.GEMINI_FALLBACK_MODELS)
    .split(',')
    .map((m) => cleanText(m))
    .filter(Boolean);

  const candidates = [
    ...(configuredPrimary ? [configuredPrimary] : []),
    ...configuredFallbacks,
    ...DEFAULT_MODEL_CHAIN,
  ];
  return Array.from(new Set(candidates));
}

function isRegenerationSection(value: unknown): value is RegenerationSection {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SECTION_FIELDS, value);
}

function normalizeLesson(value: unknown, section?: RegenerationSection) {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const lesson: Record<string, string | string[]> = {};
  const stringLimits: Record<string, number> = {
    skills: 20,
    resources: 24,
    methodology: 22,
    digitalResource: 24,
    activity1Title: 8,
    activity1: 34,
    activity2Title: 8,
    activity2: 34,
    differentiated: 28,
    extension: 28,
    values: 14,
    afl: 22,
    classwork: 26,
    homework: 26,
    onlineAssignment: 26,
    plenary: 26,
  };
  const listLimits: Record<string, number> = {
    slos: 20,
    vocabulary: 5,
    questions: 16,
    successCriteria: 16,
    evaluation: 24,
  };
  const maxItems: Record<string, number> = {
    slos: 3,
    vocabulary: 8,
    questions: 4,
    successCriteria: 3,
    evaluation: 3,
  };

  const targetStrings = section ? SECTION_FIELDS[section].strings : ALL_STRING_FIELDS;
  const targetLists = section ? SECTION_FIELDS[section].lists : ALL_LIST_FIELDS;

  for (const field of targetStrings) {
    lesson[field] = limitWords(cleanText(raw[field]), stringLimits[field] ?? 26);
  }
  for (const field of targetLists) {
    const items = Array.isArray(raw[field])
      ? raw[field].map((item) => limitWords(cleanText(item), listLimits[field] ?? 20)).filter(Boolean)
      : [];
    lesson[field] = items.slice(0, maxItems[field] ?? 8);
  }
  return lesson;
}

function parseJsonObject(text: string): unknown {
  const cleaned = text.trim();
  try {
    const direct = JSON.parse(cleaned);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) return direct;
  } catch {
    // Fall through to brace slicing in case the model wrapped output in markdown fences.
  }
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Gemini returned no JSON object');
  const sliced = JSON.parse(cleaned.slice(start, end + 1));
  if (!sliced || typeof sliced !== 'object' || Array.isArray(sliced)) {
    throw new Error('Gemini returned invalid JSON shape');
  }
  return sliced;
}

function jsonResponse(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function extractApiErrorMessage(rawText: string): string {
  try {
    const parsed = JSON.parse(rawText) as { error?: { message?: string } };
    return cleanText(parsed.error?.message).slice(0, 180);
  } catch {
    return cleanText(rawText).slice(0, 180);
  }
}

export async function POST(request: Request) {
  const apiKey = cleanText(process.env.GEMINI_API_KEY);
  if (!apiKey) return jsonResponse({ error: 'Gemini API key is not configured on the server.' }, 503);

  let body: { plan?: PlannerInput; section?: unknown };
  try {
    body = (await request.json()) as { plan?: PlannerInput; section?: unknown };
  } catch {
    return jsonResponse({ error: 'Could not read the lesson details. Please try again.' }, 400);
  }

  const plan = body.plan ?? {};
  const section = isRegenerationSection(body.section) ? body.section : undefined;
  const classLevel = cleanText(plan.classLevel);
  const subject = cleanText(plan.subject);
  const topic = cleanText(plan.topic);
  if (!classLevel || !subject || !topic) {
    return jsonResponse({ error: 'Class, subject and lesson topic are needed.' }, 400);
  }

  const fields = section
    ? [...SECTION_FIELDS[section].strings, ...SECTION_FIELDS[section].lists]
    : [...ALL_STRING_FIELDS, ...ALL_LIST_FIELDS];

  const baseInstructions = `You are an experienced school teacher creating a concise one-page daily lesson plan for a Pakistani school context. Create accurate, age-appropriate, practical content tailored specifically to the supplied class, subject, topic and optional focus. Do not use vague filler such as "the selected topic". Use correct subject vocabulary and realistic classroom activities. Use Pakistan only where educationally natural; never force it.`;
  const instructions = section
    ? `${baseInstructions} Refresh ONLY: ${SECTION_FIELDS[section].label}. Keep each item concise so the final A4 planner fits on one page (SLO <= 18 words, vocabulary 5-8 short terms, questions <= 14 words, activities <= 30 words, differentiation/extension <= 24 words, success criteria <= 14 words, classwork/homework/onlineAssignment/plenary/evaluation <= 24 words). Return valid JSON matching the schema.`
    : `${baseInstructions} Keep every item short so the final A4 Word planner remains one page: exactly 3 SLOs (each <= 18 words); skills/resources/methodology concise comma-separated lists (<= 10 items each); vocabulary 5-8 short terms; 3 brainstorming questions (<= 14 words each); each activity <= 30 words; differentiation and extension <= 24 words; 3 success criteria (<= 14 words each); classwork, homework, online assignment, plenary and 3 evaluation items <= 24 words. Leave digitalResource and values empty strings because the teacher selects those manually. Return valid JSON matching the schema.`;

  const userPrompt = `Lesson details:\n${JSON.stringify({
    class: classLevel,
    subject,
    topic,
    subTopic: cleanText(plan.subTopic),
    learningFocus: cleanText(plan.lessonFocus),
    specialInstruction: cleanText(plan.teacherNote),
  })}`;

  const models = getModelChain();
  let lastStatus = 502;
  let lastReason = 'The lesson could not be created right now. Please try again in a moment.';

  for (const model of models) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), PER_MODEL_TIMEOUT_MS);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instructions }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature: 0.55,
              maxOutputTokens: 4096,
              responseMimeType: 'application/json',
              responseSchema: buildSchema(fields),
            },
          }),
        },
      );

      const rawResponse = await response.text();
      if (!response.ok) {
        const detail = extractApiErrorMessage(rawResponse);
        console.error(`Gemini failed (${model}) HTTP ${response.status}:`, detail);

        if (response.status === 401 || response.status === 403) {
          return jsonResponse({ error: 'The Gemini API key was rejected or lacks permission. Please check the server key.' }, 502);
        }
        if (!RETRYABLE_STATUSES.has(response.status)) {
          lastStatus = 502;
          lastReason = `Gemini could not create the lesson (status ${response.status}).`;
          break;
        }
        lastStatus = response.status === 429 ? 429 : 502;
        lastReason = response.status === 429
          ? 'The AI service is busy (rate limit reached). Please wait a moment and try again.'
          : 'The AI service is temporarily busy. Please try again in a moment.';
        continue;
      }

      const payload = parseJsonObject(rawResponse) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
      };
      const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim() ?? '';
      if (!text) {
        console.error(`Gemini empty response (${model}), finishReason=${payload.candidates?.[0]?.finishReason ?? 'unknown'}`);
        lastReason = 'The AI returned an empty response. Please try again.';
        continue;
      }

      const parsedLesson = parseJsonObject(text);
      const lesson = normalizeLesson(parsedLesson, section);

      const hasValidContent = section
        ? SECTION_FIELDS[section].lists.every((k) => {
            const value = lesson[k];
            return Array.isArray(value) && value.length > 0;
          }) &&
          (SECTION_FIELDS[section].strings.length === 0 ||
            SECTION_FIELDS[section].strings.some((k) => {
              const value = lesson[k];
              return typeof value === 'string' && value.trim().length > 0;
            }))
        : Array.isArray(lesson.slos) && lesson.slos.length > 0;

      if (!hasValidContent) {
        console.error(`Gemini returned incomplete lesson (${model})`);
        lastReason = 'The AI returned an incomplete draft. Please try again.';
        continue;
      }

      return jsonResponse({ lesson, model }, 200);
    } catch (caught) {
      const isTimeout = caught instanceof Error && caught.name === 'AbortError';
      console.error(`Gemini attempt failed (${model}):`, isTimeout ? 'timeout' : caught);
      lastReason = isTimeout
        ? 'The AI took too long to respond. Please try again.'
        : 'The lesson could not be created right now. Please try again.';
    } finally {
      clearTimeout(timeoutId);
    }
  }

  return jsonResponse({ error: lastReason }, lastStatus);
}
