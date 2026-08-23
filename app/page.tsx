'use client';

import { useEffect, useMemo, useState } from 'react';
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
  const changes: Record<RegenerationSection, Partial<LessonPlan>> = {
    slos: { slos: draft.slos },
    vocabulary: { vocabulary: draft.vocabulary },
    questions: { questions: draft.questions },
    activities: {
      activity1Title: draft.activity1Title,
      activity1: draft.activity1,
      activity2Title: draft.activity2Title,
      activity2: draft.activity2,
      differentiated: draft.differentiated,
      extension: draft.extension,
    },
    assessment: {
      successCriteria: draft.successCriteria,
      afl: draft.afl,
      classwork: draft.classwork,
      homework: draft.homework,
      onlineAssignment: draft.onlineAssignment,
      plenary: draft.plenary,
      evaluation: draft.evaluation,
    },
  };
  return { ...plan, ...changes[section] };
}

async function requestGeneratedLesson(plan: LessonPlan): Promise<Partial<LessonPlan>> {
  const response = await fetch('/api/generate-lesson', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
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
  const data = await response.json() as { lesson?: Partial<LessonPlan>; error?: string };
  if (!response.ok || !data.lesson) throw new Error(data.error || 'Generation failed');
  return data.lesson;
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  wide = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'field field--wide' : 'field'}>
      <span>{label}</span>
      <input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

type EditableListKey = 'slos' | 'vocabulary' | 'questions' | 'successCriteria' | 'evaluation';
type PreviewUpdate = (key: keyof LessonPlan, value: LessonPlan[keyof LessonPlan]) => void;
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
              <strong>SLO (s):</strong> <EditableText value={plan.slos[0] ?? ''} editing={editing} onSave={(value) => onListUpdate('slos', 0, value)} />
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
              <p><strong>Vocabulary Words:</strong> <EditableText value={plan.vocabulary.join(', ')} editing={editing} onSave={(value) => onUpdate('vocabulary', value.split(',').map((item) => item.trim()).filter(Boolean))} />.</p>
              <p><strong>Brainstorming will be done by asking questions:</strong></p>
              <ul className="question-list">{plan.questions.map((question, index) => <li key={`${question}-${index}`}><EditableText value={question} editing={editing} onSave={(value) => onListUpdate('questions', index, value)} /></li>)}</ul>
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
              <ul>{plan.successCriteria.map((criterion, index) => <li key={`${criterion}-${index}`}><EditableText value={criterion} editing={editing} onSave={(value) => onListUpdate('successCriteria', index, value)} /></li>)}</ul>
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
              <ul>{plan.evaluation.map((item, index) => <li key={`${item}-${index}`}><EditableText value={item} editing={editing} onSave={(value) => onListUpdate('evaluation', index, value)} /></li>)}</ul>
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
  const [activePane, setActivePane] = useState<'editor' | 'preview'>('editor');
  const [notice, setNotice] = useState('Ready to plan');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPreviewEditing, setIsPreviewEditing] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    const restoreTimer = window.setTimeout(() => {
      const stored = window.localStorage.getItem(draftStorageKey);
      if (stored) {
        try {
          setPlan({ ...referencePlan, ...JSON.parse(stored) });
          setNotice('Local draft restored');
        } catch {
          window.localStorage.removeItem(draftStorageKey);
        }
      }
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, []);

  const topicLabel = useMemo(() => displayTopic(plan), [plan]);
  const update = <K extends keyof LessonPlan>(key: K, value: LessonPlan[K]) => {
    setPlan((current) => ({ ...current, [key]: value }));
    setNotice('Unsaved changes');
  };

  const updateListItem = (key: EditableListKey, index: number, value: string) => {
    setPlan((current) => {
      const items = [...current[key]];
      items[index] = value;
      return { ...current, [key]: items };
    });
    setNotice('Changes are ready to save');
  };

  const generateTopicDraft = async () => {
    if (!plan.topic.trim()) {
      setNotice('Please add the lesson topic first');
      return;
    }
    setIsGenerating(true);
    setNotice('Creating your lesson plan…');
    try {
      const generated = await requestGeneratedLesson(plan);
      setPlan((current) => ({
        ...current,
        ...generated,
        // A teacher's own additions take priority over generated suggestions.
        digitalResource: current.digitalResource.trim() || generated.digitalResource || '',
        values: current.values.trim() || generated.values || '',
        classwork: current.classwork.trim() || generated.classwork || '',
        homework: current.homework.trim() || generated.homework || '',
      }));
      setNotice('Your lesson draft is ready to review');
      setHasGenerated(true);
      setActivePane('preview');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The lesson could not be created. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const regenerateSection = async (section: RegenerationSection) => {
    setIsGenerating(true);
    setNotice(`Refreshing ${regenerationLabels[section]}…`);
    try {
      const generated = await requestGeneratedLesson(plan);
      setPlan((current) => applyGeneratedSection(current, generated, section));
      setNotice(`${regenerationLabels[section]} refreshed`);
      setActivePane('preview');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const saveDraft = () => {
    window.localStorage.setItem(draftStorageKey, JSON.stringify(plan));
    setNotice('Draft saved on this device');
  };

  const sharePreview = async () => {
    const shareData = { title: `Lesson Planner: ${topicLabel}`, text: `${plan.subject} · Class ${plan.classLevel} · Week ${plan.week}` };
    if (navigator.share) {
      await navigator.share(shareData).catch(() => undefined);
      return;
    }
    await navigator.clipboard?.writeText(`${shareData.title}\n${shareData.text}`);
    setNotice('Planner summary copied');
  };

  const downloadDocx = async () => {
    try {
      await downloadLessonPlannerDocx(plan);
      setNotice('Word document downloaded');
    } catch {
      setNotice('The Word download could not be created. Please try again.');
    }
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <img className="brand-mark" src="/brand/kks-logo.png" alt="KKS" />
          <div><p>My School Planner <span className="version-label">ver-1.0</span></p><span>Plan · Review · Save</span></div>
        </div>
        <div className="topbar-actions">
          <span className="status-pill"><i /> Ready</span>
          <button className="quiet-button" onClick={saveDraft}>Save draft</button>
        </div>
      </header>

      <div className="workspace">
        <aside className="module-rail" aria-label="My school tools">
          <p className="rail-label">My tools</p>
          {schoolModules.map((module) => (
            <button className={module.status === 'active' ? 'module-card module-card--active' : 'module-card'} key={module.id} disabled={module.status !== 'active'}>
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
              <Field label="Class" value={plan.classLevel} onChange={(value) => update('classLevel', value)} />
              <Field label="Subject" value={plan.subject} onChange={(value) => update('subject', value)} />
              <Field label="Lesson topic" value={plan.topic} onChange={(value) => update('topic', value)} wide />
              <Field label="Sub topic (optional)" value={plan.subTopic} onChange={(value) => update('subTopic', value)} wide />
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
            <button className="primary-button" onClick={generateTopicDraft} disabled={isGenerating}><span aria-hidden="true">✦</span> {isGenerating ? 'Creating your lesson plan…' : 'Create topic-based draft'}</button>
          </div>

          {hasGenerated && (
            <div className="improve-card">
              <div><h2>Improve one part</h2><p>Choose only the part that needs a new version.</p></div>
              <div className="regenerate-grid">
                {(Object.keys(regenerationLabels) as RegenerationSection[]).map((section) => (
                  <button key={section} type="button" onClick={() => regenerateSection(section)} disabled={isGenerating}>Refresh {regenerationLabels[section]}</button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="preview-panel" data-active={activePane === 'preview'}>
          <div className="preview-toolbar">
            <div><span className="eyebrow">Live A4 preview</span><p>{plan.subject} · Class {plan.classLevel} · Week {plan.week}</p></div>
            <div className="preview-actions">
              <button className={isPreviewEditing ? 'icon-button icon-button--active' : 'icon-button'} onClick={() => setIsPreviewEditing((editing) => !editing)} aria-label="Edit document">{isPreviewEditing ? 'Done editing' : 'Edit document'}</button>
              <button className="icon-button" onClick={sharePreview} aria-label="Share planner">Share</button>
              <button className="icon-button" onClick={downloadDocx} aria-label="Download Word document">Download .docx</button>
              <button className="icon-button" onClick={() => window.print()} aria-label="Print planner">Print / PDF</button>
            </div>
          </div>
          <div className="paper-stage"><PlannerSheet plan={plan} editing={isPreviewEditing} onUpdate={update} onListUpdate={updateListItem} /></div>
        </section>
      </div>

      <nav className="mobile-tabs" aria-label="Prototype view">
        <button className={activePane === 'editor' ? 'active' : ''} onClick={() => setActivePane('editor')}>Edit</button>
        <button className={activePane === 'preview' ? 'active' : ''} onClick={() => setActivePane('preview')}>Preview</button>
      </nav>
      <div className="mobile-brand" aria-label="AI With Kamran">
        <img src="/brand/ai-with-kamran-banner.png" alt="AI With Kamran — Learn, Create, Automate" />
      </div>
      <div className="notice" role="status">{notice}</div>
    </main>
  );
}
