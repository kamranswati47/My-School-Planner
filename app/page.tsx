'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { schoolModules } from './school-modules';
import { downloadLessonPlannerDocx } from './docx-export';

export type LessonPlan = {
  week: string;
  date: string;
  developedBy: string;
  taughtBy: string;
  classLevel: string;
  subject: string;
  period: string;
  topic: string;
  subTopic: string;
  lessonFocus: string;
  teacherNote: string;
  slos: string[];
  skills: string;
  resources: string;
  methodology: string;
  vocabulary: string[];
  questions: string[];
  digitalResource: string;
  activity1Title: string;
  activity1: string;
  activity2Title: string;
  activity2: string;
  differentiated: string;
  extension: string;
  values: string;
  successCriteria: string[];
  afl: string;
  classwork: string;
  homework: string;
  onlineAssignment: string;
  plenary: string;
  evaluation: string[];
};

type SavedLessonEntry = {
  id: string;
  title: string;
  meta: string;
  savedAt: string;
  plan: LessonPlan;
};

type NoticeTone = 'neutral' | 'success' | 'error' | 'busy';
type StatusTone = 'ready' | 'busy' | 'offline' | 'error' | 'saved';

const referencePlan: LessonPlan = {
  week: '9',
  date: '22-08-26',
  developedBy: 'Mizna',
  taughtBy: 'Mizna',
  classLevel: '7',
  subject: 'Geography',
  period: '1P',
  topic: 'Bar graph and line graph',
  subTopic: '',
  lessonFocus: '',
  teacherNote: '',
  slos: [
    'Students will differentiate between bar and line graphs.',
    'Students will interpret simple data shown on graphs.',
    'Students will construct a basic graph accurately.',
  ],
  skills: 'Observing, Organizing, Critical thinking, Reasoning, Communicating, Using ICT',
  resources: 'Whiteboard, markers, graph paper, student handouts',
  methodology: 'Brainstorming, Discussion, Explanation, Group Work, Hands-on Activity',
  vocabulary: ['Bar graph', 'line graph', 'axis', 'data', 'frequency', 'trend', 'interpretation', 'construction'],
  questions: [
    'What kind of graphs have we seen before?',
    'Can you think of where data is shown visually?',
    'When do we use graphs?',
  ],
  digitalResource: '',
  activity1Title: 'Reading a graph',
  activity1: 'Students will compare a bar graph and a line graph and identify what each one communicates.',
  activity2Title: 'Data to Graph',
  activity2: 'Students will plot simple temperature data for a Pakistani city on a line graph.',
  differentiated: 'Provide partially completed graphs for students needing more support.',
  extension: 'Students will research a geographical phenomenon in Pakistan and present its data using a suitable graph.',
  values: '',
  successCriteria: [
    'Correctly identify bar versus line graphs.',
    'Accurately read data points from graphs.',
    'Successfully draw basic graphs.',
  ],
  afl: 'Brainstorming, group work, class discussions, KWL chart',
  classwork: '',
  homework: 'Find a newspaper or magazine article with a graph; identify its type and what it shows.',
  onlineAssignment: 'Create a simple bar graph using an online tool based on provided population data.',
  plenary: 'Quick quiz: bar graph for categories, line graph for trends.',
  evaluation: [
    'Students actively participated in identifying graph types.',
    'Most students could interpret data accurately from given graphs.',
    'Graph construction activity showed developing understanding.',
  ],
};

const draftStorageKey = 'codex-school-planner-draft-v1';
const libraryStorageKey = 'codex-school-planner-library-v1';
const requestTimeoutMs = 45_000;

const stringKeys = [
  'week', 'date', 'developedBy', 'taughtBy', 'classLevel', 'subject', 'period',
  'topic', 'subTopic', 'lessonFocus', 'teacherNote', 'skills', 'resources',
  'methodology', 'digitalResource', 'activity1Title', 'activity1', 'activity2Title',
  'activity2', 'differentiated', 'extension', 'values', 'afl', 'classwork',
  'homework', 'onlineAssignment', 'plenary',
] as const;

const listKeys = ['slos', 'vocabulary', 'questions', 'successCriteria', 'evaluation'] as const;

function formatTodayDate() {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = String(now.getFullYear()).slice(-2);
  return `${day}-${month}-${year}`;
}

function createBlankPlan(current: LessonPlan): LessonPlan {
  return {
    week: current.week,
    date: formatTodayDate(),
    developedBy: current.developedBy,
    taughtBy: current.taughtBy,
    classLevel: current.classLevel,
    subject: current.subject,
    period: '1P',
    topic: '',
    subTopic: '',
    lessonFocus: '',
    teacherNote: '',
    slos: ['', '', ''],
    skills: '',
    resources: '',
    methodology: '',
    vocabulary: [],
    questions: ['', '', ''],
    digitalResource: '',
    activity1Title: '',
    activity1: '',
    activity2Title: '',
    activity2: '',
    differentiated: '',
    extension: '',
    values: '',
    successCriteria: ['', '', ''],
    afl: '',
    classwork: '',
    homework: '',
    onlineAssignment: '',
    plenary: '',
    evaluation: ['', '', ''],
  };
}

function sanitizePlan(raw: unknown, fallback: LessonPlan = referencePlan): LessonPlan | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Record<string, unknown>;
  const next: LessonPlan = {
    ...fallback,
    slos: [...fallback.slos],
    vocabulary: [...fallback.vocabulary],
    questions: [...fallback.questions],
    successCriteria: [...fallback.successCriteria],
    evaluation: [...fallback.evaluation],
  };

  for (const key of stringKeys) {
    if (typeof source[key] === 'string') {
      next[key] = source[key];
    }
  }
  for (const key of listKeys) {
    const value = source[key];
    if (Array.isArray(value)) {
      next[key] = value.filter((item): item is string => typeof item === 'string');
    }
  }
  return next;
}

function sanitizeLibrary(raw: unknown): SavedLessonEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: SavedLessonEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const sanitizedPlan = sanitizePlan(record.plan);
    if (!sanitizedPlan) continue;
    if (typeof record.id !== 'string' || typeof record.title !== 'string') continue;
    entries.push({
      id: record.id,
      title: record.title,
      meta: typeof record.meta === 'string' ? record.meta : '',
      savedAt: typeof record.savedAt === 'string' ? record.savedAt : '',
      plan: sanitizedPlan,
    });
  }
  return entries.slice(0, 30);
}

function displayTopic(plan: LessonPlan) {
  return plan.subTopic.trim() ? `${plan.topic} - ${plan.subTopic}` : plan.topic;
}

type RegenerationSection = 'slos' | 'vocabulary' | 'questions' | 'activities' | 'assessment';

const regenerationLabels: Record<RegenerationSection, string> = {
  slos: 'SLO',
  vocabulary: 'Vocabulary',
  questions: 'Questions',
  activities: 'Activities',
  assessment: 'Assessment',
};

function applyGeneratedSection(plan: LessonPlan, draft: Partial<LessonPlan>, section: RegenerationSection): LessonPlan {
  if (section === 'slos') return { ...plan, slos: draft.slos ?? plan.slos };
  if (section === 'vocabulary') return { ...plan, vocabulary: draft.vocabulary ?? plan.vocabulary };
  if (section === 'questions') return { ...plan, questions: draft.questions ?? plan.questions };
  if (section === 'activities') {
    return {
      ...plan,
      activity1Title: draft.activity1Title ?? plan.activity1Title,
      activity1: draft.activity1 ?? plan.activity1,
      activity2Title: draft.activity2Title ?? plan.activity2Title,
      activity2: draft.activity2 ?? plan.activity2,
      differentiated: draft.differentiated ?? plan.differentiated,
      extension: draft.extension ?? plan.extension,
    };
  }
  return {
    ...plan,
    successCriteria: draft.successCriteria ?? plan.successCriteria,
    afl: draft.afl ?? plan.afl,
    classwork: draft.classwork ?? plan.classwork,
    homework: draft.homework ?? plan.homework,
    onlineAssignment: draft.onlineAssignment ?? plan.onlineAssignment,
    plenary: draft.plenary ?? plan.plenary,
    evaluation: draft.evaluation ?? plan.evaluation,
  };
}

function friendlyHttpError(status: number): string {
  if (status === 504) return 'The server took too long to respond. Please try again.';
  if (status === 503 || status === 502) return 'The AI service is temporarily unavailable. Please try again shortly.';
  if (status === 429) return 'Too many requests right now. Please wait a few seconds and try again.';
  if (status === 404) return 'The lesson generator endpoint could not be found.';
  return `Could not create the lesson plan right now (status ${status}).`;
}

async function requestGeneratedLesson(
  plan: LessonPlan,
  section?: RegenerationSection,
): Promise<Partial<LessonPlan>> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You appear to be offline. Connect to the internet to generate a draft.');
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), requestTimeoutMs);

  try {
    const response = await fetch('/api/generate-lesson', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        section,
        plan: {
          classLevel: plan.classLevel,
          subject: plan.subject,
          topic: plan.topic,
          subTopic: plan.subTopic,
          lessonFocus: plan.lessonFocus,
          teacherNote: plan.teacherNote,
        },
      }),
    });

    const rawText = await response.text();
    let data: { lesson?: Partial<LessonPlan>; error?: string } | null = null;
    if (rawText.trim()) {
      try {
        const parsed = JSON.parse(rawText);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          data = parsed as { lesson?: Partial<LessonPlan>; error?: string };
        }
      } catch {
        data = null;
      }
    }

    if (!response.ok) {
      throw new Error(data?.error || friendlyHttpError(response.status));
    }
    if (!data?.lesson || typeof data.lesson !== 'object') {
      throw new Error('The server returned an unexpected response. Please try again.');
    }
    return data.lesson;
  } catch (caught) {
    if (caught instanceof Error && caught.name === 'AbortError') {
      throw new Error('Request timed out. Please check your connection and try again.');
    }
    if (caught instanceof Error) throw caught;
    throw new Error('The lesson could not be created. Please try again.');
  } finally {
    window.clearTimeout(timeoutId);
  }
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  wide = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'field field--wide' : 'field'}>
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

type EditableListKey = 'slos' | 'vocabulary' | 'questions' | 'successCriteria' | 'evaluation';
type PreviewUpdate = <K extends keyof LessonPlan>(key: K, value: LessonPlan[K]) => void;
type PreviewListUpdate = (key: EditableListKey, index: number, value: string) => void;

function EditableText({ value, editing, onSave, placeholder = 'Tap to add' }: { value: string; editing: boolean; onSave: (value: string) => void; placeholder?: string }) {
  return (
    <span
      className={editing ? 'preview-editable' : undefined}
      contentEditable={editing}
      suppressContentEditableWarning
      data-placeholder={placeholder}
      onBlur={(event) => onSave(event.currentTarget.textContent?.trim() ?? '')}
    >{value}</span>
  );
}

function PlannerSheet({ plan, editing, onUpdate, onListUpdate }: { plan: LessonPlan; editing: boolean; onUpdate: PreviewUpdate; onListUpdate: PreviewListUpdate }) {
  const slosToShow = editing
    ? (plan.slos.length > 0 ? plan.slos : ['', '', ''])
    : plan.slos.filter((item) => item.trim());

  return (
    <article className="sheet" aria-label="A4 lesson planner preview">
      <table className="lesson-table">
        <colgroup>
          <col className="col-week" />
          <col className="col-title" />
          <col className="col-teacher" />
        </colgroup>
        <tbody>
          <tr className="masthead-row">
            <td><strong>Week:</strong> <EditableText value={plan.week} editing={editing} onSave={(value) => onUpdate('week', value)} /></td>
            <td className="plan-title">DAILY LESSON PLAN</td>
            <td><strong>Developed by:</strong> <EditableText value={plan.developedBy} editing={editing} onSave={(value) => onUpdate('developedBy', value)} /></td>
          </tr>
          <tr className="masthead-row">
            <td><strong>Date:</strong> <EditableText value={plan.date} editing={editing} onSave={(value) => onUpdate('date', value)} /></td>
            <td aria-hidden="true" />
            <td><strong>Taught by:</strong> <EditableText value={plan.taughtBy} editing={editing} onSave={(value) => onUpdate('taughtBy', value)} /></td>
          </tr>
          <tr><td colSpan={3}><div className="split-line"><span className="metadata-left"><strong>Class:</strong><span className="metadata-value"><EditableText value={plan.classLevel} editing={editing} onSave={(value) => onUpdate('classLevel', value)} /></span></span><span className="metadata-right"><strong>Subject:</strong> <EditableText value={plan.subject} editing={editing} onSave={(value) => onUpdate('subject', value)} /></span></div></td></tr>
          <tr><td colSpan={3}><div className="split-line"><span className="metadata-left"><strong>Period:</strong><span className="metadata-value"><EditableText value={plan.period} editing={editing} onSave={(value) => onUpdate('period', value)} /></span></span><span className="metadata-right"><strong>Topic:</strong> <EditableText value={editing ? plan.topic : displayTopic(plan)} editing={editing} onSave={(value) => onUpdate('topic', value)} /></span></div></td></tr>
          <tr>
            <td colSpan={3}>
              <strong>SLO (s):</strong>
              {slosToShow.length <= 1 ? (
                <> <EditableText value={slosToShow[0] ?? ''} editing={editing} onSave={(value) => onListUpdate('slos', 0, value)} placeholder="Add learning outcome" /></>
              ) : (
                <ul className="slo-list">
                  {slosToShow.map((slo, index) => (
                    <li key={index}>
                      <EditableText value={slo} editing={editing} onSave={(value) => onListUpdate('slos', index, value)} placeholder={`SLO ${index + 1}`} />
                    </li>
                  ))}
                </ul>
              )}
            </td>
          </tr>
          <tr><td colSpan={3}><strong>Skills focused on:</strong> <EditableText value={plan.skills} editing={editing} onSave={(value) => onUpdate('skills', value)} /></td></tr>
          <tr><td colSpan={3}><strong>Resources:</strong> <span className="resource-text"><EditableText value={plan.resources} editing={editing} onSave={(value) => onUpdate('resources', value)} /></span></td></tr>
          <tr><td colSpan={3}><strong>Methodology:</strong> <EditableText value={plan.methodology} editing={editing} onSave={(value) => onUpdate('methodology', value)} /></td></tr>
          <tr>
            <td colSpan={3} className="method-cell">
              <ul>
                <li>The topic will be introduced, and the SLOs will be shared with students.</li>
                <li>Students will be introduced to key vocabulary words before the lesson begins.</li>
              </ul>
              <p><strong>Vocabulary Words:</strong> <EditableText value={plan.vocabulary.join(', ')} editing={editing} onSave={(value) => onUpdate('vocabulary', value.split(',').map((item) => item.trim()).filter(Boolean))} />{plan.vocabulary.length > 0 ? '.' : ''}</p>
              <p><strong>Brainstorming will be done by asking questions:</strong></p>
              <ul className="question-list">{plan.questions.map((question, index) => <li key={index}><EditableText value={question} editing={editing} onSave={(value) => onListUpdate('questions', index, value)} /></li>)}</ul>
              <p>Students&apos; responses will be written on the board.</p>
              <p className="subheading"><strong>Digital Resource</strong> {editing ? <EditableText value={plan.digitalResource} editing={editing} onSave={(value) => onUpdate('digitalResource', value)} placeholder="Add a link, video or visual" /> : (plan.digitalResource || <span className="blank-line" />)}</p>
              <p className="subheading"><strong>Activity 1</strong> <EditableText value={plan.activity1Title} editing={editing} onSave={(value) => onUpdate('activity1Title', value)} /></p>
              <ul><li><EditableText value={plan.activity1} editing={editing} onSave={(value) => onUpdate('activity1', value)} /></li></ul>
              <p className="subheading"><strong>Activity 2</strong> <EditableText value={plan.activity2Title} editing={editing} onSave={(value) => onUpdate('activity2Title', value)} /></p>
              <ul><li><EditableText value={plan.activity2} editing={editing} onSave={(value) => onUpdate('activity2', value)} /></li></ul>
              <p className="subheading"><strong>Differentiated Instructions</strong></p>
              <ul><li><EditableText value={plan.differentiated} editing={editing} onSave={(value) => onUpdate('differentiated', value)} /></li></ul>
              <p className="subheading"><strong>Extension Activity</strong></p>
              <ul><li><EditableText value={plan.extension} editing={editing} onSave={(value) => onUpdate('extension', value)} /></li></ul>
            </td>
          </tr>
          <tr><td colSpan={3}><strong><span className="values-mark" aria-hidden="true">◎</span> Values:</strong> <EditableText value={plan.values} editing={editing} onSave={(value) => onUpdate('values', value)} placeholder="Add a value" /></td></tr>
          <tr>
            <td colSpan={3}>
              <strong>Success Criteria: Remember to</strong>
              <ul>{plan.successCriteria.map((criterion, index) => <li key={index}><EditableText value={criterion} editing={editing} onSave={(value) => onListUpdate('successCriteria', index, value)} /></li>)}</ul>
            </td>
          </tr>
          <tr><td colSpan={3}><strong>AFL Strategies:</strong> <EditableText value={plan.afl} editing={editing} onSave={(value) => onUpdate('afl', value)} /></td></tr>
          <tr><td colSpan={3}><strong>C.W:</strong> <EditableText value={plan.classwork} editing={editing} onSave={(value) => onUpdate('classwork', value)} placeholder="Add classwork" /></td></tr>
          <tr><td colSpan={3}><strong>H.W:</strong> <EditableText value={plan.homework} editing={editing} onSave={(value) => onUpdate('homework', value)} placeholder="Add homework" /></td></tr>
          <tr><td colSpan={3}><strong>Online Assignment:</strong> <EditableText value={plan.onlineAssignment} editing={editing} onSave={(value) => onUpdate('onlineAssignment', value)} placeholder="Add online assignment" /></td></tr>
          <tr><td colSpan={3}><strong>Plenary/wrap-up:</strong><ul><li><EditableText value={plan.plenary} editing={editing} onSave={(value) => onUpdate('plenary', value)} /></li></ul></td></tr>
          <tr>
            <td colSpan={3}>
              <strong>Lesson Evaluation:</strong>
              <ul>{plan.evaluation.map((item, index) => <li key={index}><EditableText value={item} editing={editing} onSave={(value) => onListUpdate('evaluation', index, value)} /></li>)}</ul>
            </td>
          </tr>
        </tbody>
      </table>
      <div className="signatures">
        <p><strong>Sign / Name &amp; Date: Subject Coordinator</strong> <span /></p>
        <p><strong>Sign / Name &amp; Date: Section Head</strong> <span /></p>
      </div>
    </article>
  );
}

export default function Home() {
  const [plan, setPlan] = useState(referencePlan);
  const [savedLessons, setSavedLessons] = useState<SavedLessonEntry[]>([]);
  const [activePane, setActivePane] = useState<'editor' | 'preview'>('editor');
  const [notice, setNotice] = useState<{ text: string; tone: NoticeTone }>({ text: 'Ready to plan', tone: 'neutral' });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const hasRestoredRef = useRef(false);
  const saveDraftRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const updateOnline = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);

    const restoreTimer = window.setTimeout(() => {
      setIsOnline(navigator.onLine);
      try {
        const stored = window.localStorage.getItem(draftStorageKey);
        if (stored) {
          const parsed = sanitizePlan(JSON.parse(stored));
          if (parsed) {
            setPlan(parsed);
            setNotice({ text: 'Local draft restored', tone: 'neutral' });
          } else {
            window.localStorage.removeItem(draftStorageKey);
          }
        }
      } catch {
        try {
          window.localStorage.removeItem(draftStorageKey);
        } catch {
          // Storage unavailable
        }
      }

      try {
        const storedLibrary = window.localStorage.getItem(libraryStorageKey);
        if (storedLibrary) {
          setSavedLessons(sanitizeLibrary(JSON.parse(storedLibrary)));
        }
      } catch {
        try {
          window.localStorage.removeItem(libraryStorageKey);
        } catch {
          // Storage unavailable
        }
      }

      hasRestoredRef.current = true;
    }, 0);

    return () => {
      window.clearTimeout(restoreTimer);
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  useEffect(() => {
    if (!hasRestoredRef.current) return;
    const saveTimer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(draftStorageKey, JSON.stringify(plan));
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // Ignore auto-save quota errors; explicit Save draft shows feedback.
      }
    }, 900);
    return () => window.clearTimeout(saveTimer);
  }, [plan]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        saveDraftRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const topicLabel = useMemo(() => displayTopic(plan), [plan]);

  const statusInfo = useMemo<{ label: string; tone: StatusTone }>(() => {
    if (isGenerating) return { label: 'Generating…', tone: 'busy' };
    if (!isOnline) return { label: 'Offline', tone: 'offline' };
    if (hasError) return { label: 'Needs retry', tone: 'error' };
    if (lastSavedAt) return { label: `Saved ${lastSavedAt}`, tone: 'saved' };
    return { label: 'Ready', tone: 'ready' };
  }, [isGenerating, isOnline, hasError, lastSavedAt]);

  const update = <K extends keyof LessonPlan>(key: K, value: LessonPlan[K]) => {
    setPlan((current) => ({ ...current, [key]: value }));
    setHasError(false);
    setNotice({ text: 'Auto-saving changes…', tone: 'neutral' });
  };

  const updateListItem = (key: EditableListKey, index: number, value: string) => {
    setPlan((current) => {
      const items = [...current[key]];
      while (items.length <= index) items.push('');
      items[index] = value;
      return { ...current, [key]: items };
    });
    setHasError(false);
    setNotice({ text: 'Changes updated', tone: 'neutral' });
  };

  const generateTopicDraft = async () => {
    if (!plan.classLevel.trim() || !plan.subject.trim() || !plan.topic.trim()) {
      setHasError(true);
      setNotice({ text: 'Please fill in Class, Subject and Lesson topic first.', tone: 'error' });
      return;
    }
    setIsGenerating(true);
    setHasError(false);
    setNotice({ text: 'Creating your lesson plan…', tone: 'busy' });
    try {
      const generated = await requestGeneratedLesson(plan);
      setPlan((current) => ({
        ...current,
        ...generated,
        // Keep teacher-entered optional values when already provided.
        digitalResource: current.digitalResource.trim() || generated.digitalResource || '',
        values: current.values.trim() || generated.values || '',
        classwork: current.classwork.trim() || generated.classwork || '',
        homework: current.homework.trim() || generated.homework || '',
      }));
      setNotice({ text: 'Your lesson draft is ready to review', tone: 'success' });
      setHasGenerated(true);
      setActivePane('preview');
    } catch (error) {
      setHasError(true);
      setNotice({
        text: error instanceof Error ? error.message : 'The lesson could not be created. Please try again.',
        tone: 'error',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const regenerateSection = async (section: RegenerationSection) => {
    if (!plan.classLevel.trim() || !plan.subject.trim() || !plan.topic.trim()) {
      setHasError(true);
      setNotice({ text: 'Please fill in Class, Subject and Lesson topic first.', tone: 'error' });
      return;
    }
    setIsGenerating(true);
    setHasError(false);
    setNotice({ text: `Refreshing ${regenerationLabels[section]}…`, tone: 'busy' });
    try {
      const generated = await requestGeneratedLesson(plan, section);
      setPlan((current) => applyGeneratedSection(current, generated, section));
      setNotice({ text: `${regenerationLabels[section]} refreshed`, tone: 'success' });
      setActivePane('preview');
    } catch (error) {
      setHasError(true);
      setNotice({ text: error instanceof Error ? error.message : 'Please try again.', tone: 'error' });
    } finally {
      setIsGenerating(false);
    }
  };

  const flushActiveEdit = () => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const saveDraft = () => {
    flushActiveEdit();
    try {
      window.localStorage.setItem(draftStorageKey, JSON.stringify(plan));
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastSavedAt(time);
      const entryTitle = displayTopic(plan).trim() || 'Untitled lesson';
      const entry: SavedLessonEntry = {
        id: `${Date.now()}`,
        title: entryTitle,
        meta: `${plan.subject || 'Subject'} · Class ${plan.classLevel || '-'} · Week ${plan.week || '-'}`,
        savedAt: `${formatTodayDate()} ${time}`,
        plan,
      };
      const updatedLibrary = [
        entry,
        ...savedLessons.filter((item) => !(item.title === entry.title && item.meta === entry.meta)),
      ].slice(0, 30);
      setSavedLessons(updatedLibrary);
      window.localStorage.setItem(libraryStorageKey, JSON.stringify(updatedLibrary));
      setHasError(false);
      setNotice({ text: 'Saved to this device & lesson library', tone: 'success' });
    } catch {
      setHasError(true);
      setNotice({ text: 'Could not save on this device (storage full or blocked).', tone: 'error' });
    }
  };

  useEffect(() => {
    saveDraftRef.current = saveDraft;
  });

  const loadSavedLesson = (entry: SavedLessonEntry) => {
    setPlan(entry.plan);
    setHasGenerated(true);
    setHasError(false);
    setActivePane('preview');
    setNotice({ text: `Loaded "${entry.title}"`, tone: 'success' });
  };

  const deleteSavedLesson = (id: string) => {
    const next = savedLessons.filter((item) => item.id !== id);
    setSavedLessons(next);
    try {
      window.localStorage.setItem(libraryStorageKey, JSON.stringify(next));
      setNotice({ text: 'Removed saved lesson', tone: 'neutral' });
    } catch {
      setNotice({ text: 'Could not update saved library.', tone: 'error' });
    }
  };

  const startNewPlan = () => {
    setPlan((current) => createBlankPlan(current));
    setHasGenerated(false);
    setIsPreviewEditing(false);
    setHasError(false);
    setActivePane('editor');
    setNotice({ text: 'Started a new blank lesson plan', tone: 'neutral' });
  };

  const sharePreview = async () => {
    const shareData = { title: `Lesson Planner: ${topicLabel}`, text: `${plan.subject} · Class ${plan.classLevel} · Week ${plan.week}` };
    if (navigator.share) {
      await navigator.share(shareData).catch(() => undefined);
      return;
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(`${shareData.title}\n${shareData.text}`);
      setNotice({ text: 'Planner summary copied', tone: 'success' });
    } catch {
      setNotice({ text: 'Could not copy summary on this device.', tone: 'error' });
    }
  };

  const downloadDocx = async () => {
    flushActiveEdit();
    try {
      await downloadLessonPlannerDocx(plan);
      setNotice({ text: 'Word document downloaded', tone: 'success' });
    } catch {
      setHasError(true);
      setNotice({ text: 'The Word download could not be created. Please try again.', tone: 'error' });
    }
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <img className="brand-mark" src="/brand/kks-logo.png" alt="KKS" />
          <div><p>My School Planner <span className="version-label">ver-2.0</span></p><span>Plan · Review · Save</span></div>
        </div>
        <div className="topbar-actions">
          <span className={`status-pill status-pill--${statusInfo.tone}`}><i /> {statusInfo.label}</span>
          <button className="quiet-button" type="button" onClick={startNewPlan}>New plan</button>
          <button className="quiet-button quiet-button--primary" type="button" onClick={saveDraft}>Save draft</button>
        </div>
      </header>

      <div className="workspace">
        <aside className="module-rail" aria-label="My school tools">
          <p className="rail-label">My tools</p>
          {schoolModules.map((module) => (
            <button className={module.status === 'active' ? 'module-card module-card--active' : 'module-card'} key={module.id} type="button" disabled={module.status !== 'active'}>
              <span className="module-icon" aria-hidden="true">{module.shortLabel}</span>
              <span><strong>{module.label}</strong><small>{module.description}</small></span>
              {module.status === 'planned' && <em>Later</em>}
            </button>
          ))}
          <div className="module-note"><strong>More school tools coming soon</strong></div>
          <div className="rail-brand" aria-label="AI With Kamran">
            <img src="/brand/ai-with-kamran-banner.png" alt="AI With Kamran — Learn, Create, Automate" />
          </div>
        </aside>

        <section className="editor-panel" data-active={activePane === 'editor'}>
          <div className="panel-heading">
            <div><span className="eyebrow">Daily lesson plan</span><h1>Plan your lesson</h1><p>Choose a class, subject and topic to begin.</p></div>
          </div>

          <div className="step-card">
            <div className="step-heading"><span>1</span><div><h2>Start with the lesson</h2><p>Only three details are needed to create a useful first draft.</p></div></div>
            <div className="form-grid">
              <Field label="Class" value={plan.classLevel} placeholder="e.g. 7" onChange={(value) => update('classLevel', value)} />
              <Field label="Subject" value={plan.subject} placeholder="e.g. Geography" onChange={(value) => update('subject', value)} />
              <Field label="Lesson topic" value={plan.topic} placeholder="e.g. Bar graph and line graph" onChange={(value) => update('topic', value)} wide />
              <Field label="Sub topic (optional)" value={plan.subTopic} placeholder="Optional sub topic" onChange={(value) => update('subTopic', value)} wide />
            </div>
            <button className="advanced-toggle" type="button" onClick={() => setShowAdvanced((visible) => !visible)} aria-expanded={showAdvanced}>
              {showAdvanced ? '− Hide more lesson settings' : '+ Add SLO focus, teacher note or planner details'}
            </button>
            {showAdvanced && (
              <div className="advanced-settings">
                <p>Optional details help create a more specific lesson. Leave them blank for a quick draft.</p>
                <div className="form-grid">
                  <Field label="What should students especially learn?" value={plan.lessonFocus} onChange={(value) => update('lessonFocus', value)} wide />
                  <Field label="Special instruction (optional)" value={plan.teacherNote} onChange={(value) => update('teacherNote', value)} wide />
                  <Field label="Week" value={plan.week} onChange={(value) => update('week', value)} />
                  <Field label="Date" value={plan.date} onChange={(value) => update('date', value)} />
                  <Field label="Period" value={plan.period} onChange={(value) => update('period', value)} />
                  <Field label="Developed by" value={plan.developedBy} onChange={(value) => update('developedBy', value)} />
                  <Field label="Taught by" value={plan.taughtBy} onChange={(value) => update('taughtBy', value)} />
                  <Field label="Digital Resource (optional)" value={plan.digitalResource} onChange={(value) => update('digitalResource', value)} wide />
                  <Field label="Values (optional)" value={plan.values} onChange={(value) => update('values', value)} />
                  <Field label="C.W. (optional)" value={plan.classwork} onChange={(value) => update('classwork', value)} />
                  <Field label="H.W. (optional)" value={plan.homework} onChange={(value) => update('homework', value)} wide />
                </div>
              </div>
            )}
          </div>

          <div className="step-card step-card--action">
            <div className="step-heading"><span>2</span><div><h2>Create your lesson plan</h2><p>Review and edit any detail after the draft is created.</p></div></div>
            <p className="coverage-line">Includes 3 SLOs · methodology · vocabulary · questions · activities · differentiated work · success criteria · C.W/H.W · online assignment · plenary · evaluation</p>
            <button className="primary-button" type="button" onClick={generateTopicDraft} disabled={isGenerating || !isOnline}><span aria-hidden="true">✦</span> {isGenerating ? 'Creating your lesson plan…' : 'Create topic-based draft'}</button>
            {!isOnline && <p className="offline-hint">You are offline. Editing, saving, and Word export still work locally.</p>}
          </div>

          {hasGenerated && (
            <div className="improve-card">
              <div><h2>Improve one part</h2><p>Choose only the part that needs a new version.</p></div>
              <div className="regenerate-grid">
                {(Object.keys(regenerationLabels) as RegenerationSection[]).map((section) => (
                  <button key={section} type="button" onClick={() => regenerateSection(section)} disabled={isGenerating || !isOnline}>Refresh {regenerationLabels[section]}</button>
                ))}
              </div>
            </div>
          )}

          <div className="library-card">
            <button className="library-toggle" type="button" onClick={() => setShowLibrary((open) => !open)} aria-expanded={showLibrary}>
              <span><strong>Saved lessons</strong> ({savedLessons.length})</span>
              <em>{showLibrary ? 'Hide' : 'Open'}</em>
            </button>
            {showLibrary && (
              <div className="library-list">
                {savedLessons.length === 0 ? (
                  <p className="library-empty">No saved lessons yet. Click &ldquo;Save draft&rdquo; to keep a copy here.</p>
                ) : (
                  savedLessons.map((entry) => (
                    <div className="library-item" key={entry.id}>
                      <button type="button" className="library-item-open" onClick={() => loadSavedLesson(entry)}>
                        <strong>{entry.title}</strong>
                        <span>{entry.meta} · {entry.savedAt}</span>
                      </button>
                      <button type="button" className="library-item-del" onClick={() => deleteSavedLesson(entry.id)} aria-label={`Delete ${entry.title}`}>Remove</button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        <section className="preview-panel" data-active={activePane === 'preview'}>
          <div className="preview-toolbar">
            <div><span className="eyebrow">Live A4 preview</span><p>{plan.subject || 'Subject'} · Class {plan.classLevel || '-'} · Week {plan.week || '-'}</p></div>
            <div className="preview-actions">
              <button className={isPreviewEditing ? 'icon-button icon-button--active' : 'icon-button'} type="button" onClick={() => setIsPreviewEditing((editing) => !editing)} aria-label="Edit document">{isPreviewEditing ? 'Done editing' : 'Edit document'}</button>
              <button className="icon-button" type="button" onClick={sharePreview} aria-label="Share planner">Share</button>
              <button className="icon-button" type="button" onClick={downloadDocx} aria-label="Download Word document">Download .docx</button>
              <button className="icon-button" type="button" onClick={() => { flushActiveEdit(); window.print(); }} aria-label="Print planner">Print / PDF</button>
            </div>
          </div>
          {isPreviewEditing && (
            <div className="edit-banner" role="note">
              Click any highlighted section on the sheet below to edit it, then click <strong>Done editing</strong> when finished.
            </div>
          )}
          <div className="paper-stage"><PlannerSheet plan={plan} editing={isPreviewEditing} onUpdate={update} onListUpdate={updateListItem} /></div>
        </section>
      </div>

      <nav className="mobile-tabs" aria-label="Lesson planner view">
        <button type="button" className={activePane === 'editor' ? 'active' : ''} onClick={() => setActivePane('editor')}>Edit</button>
        <button type="button" className={activePane === 'preview' ? 'active' : ''} onClick={() => setActivePane('preview')}>Preview</button>
      </nav>
      <div className="mobile-brand" aria-label="AI With Kamran">
        <img src="/brand/ai-with-kamran-banner.png" alt="AI With Kamran — Learn, Create, Automate" />
      </div>
      <button
        type="button"
        className={`notice notice--${notice.tone}`}
        role="status"
        onClick={() => setNotice({ text: 'Ready to plan', tone: 'neutral' })}
        title="Click to reset status"
      >
        {notice.text}
      </button>
    </main>
  );
}
