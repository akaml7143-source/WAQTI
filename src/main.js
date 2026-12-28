import './style.css';
import { timelineMarkup, weeklySummaryMarkup, momentsMarkup, downloadEncryptedBackup, readEncryptedBackup, requestNotificationPermission, scheduleFocusNotification, cancelFocusNotification, syncHomeWidget, setKeepAwake } from './enhancements.js';
import { moodCheckinMarkup, dayMapMarkup, habitsMarkup, studioMarkup, barakahMarkup, monthlyMemoryMarkup, moreMarkup, downloadMonthlyReport, playAmbientSound, stopAmbientSound } from './features.js';

const $ = (selector, root = document) => root.querySelector(selector);
const STORAGE_KEY = 'waqti.data.v1';
const numberFormat = new Intl.NumberFormat('ar-IQ', { maximumFractionDigits: 1 });
const formatNumber = (value) => numberFormat.format(value);
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const phrases = [
  'على مهل… فالبركة لا تُقاس بسرعة الخطوات.',
  'خطوة صادقة اليوم خير من قائمة طويلة تؤجلها.',
  'امنح قلبك فسحة بين عمل وآخر.',
  'ليس عليك أن تنجز كل شيء في يوم واحد.',
  'يكفي أن تعطي هذه اللحظة حقها.',
  'السكينة ليست وقتاً ضائعاً؛ إنها عودة إلى نفسك.',
  'ابدأ بما تستطيع، ودع الباقي لوقته.',
  'رتّب أولوياتك، واترك مساحة لما لا تخطط له.',
  'الإنجاز الهادئ يبقى أثره أطول.',
  'خذ نفساً عميقاً… ثم أكمل برفق.',
  'قليل مستمر، بقلب حاضر، خير من كثير يرهقك.',
  'لا تجعل الساعة تقودك؛ استخدمها لتعينك.',
  'الرضا رفيق الإنجاز، وليس رقماً في نهاية اليوم.',
  'لكل يوم طاقته، ولكل مهمة وقتها.',
  'استراحة قصيرة قد تعيد إلى يومك اتزانه.',
  'أحسن إلى وقتك، ولا تقسُ على نفسك.',
  'أنجز المهم، ثم اترك لنفسك فسحة للحياة.',
  'ليس التأخر فشلاً؛ يمكنك أن تبدأ من هذه اللحظة.',
  'الحضور أهم من الاستعجال.',
  'اجعل نيتك طيبة وخطوتك واضحة.'
];

const defaultState = () => ({
  tasks: [], days: {}, moments: [], habits: [],
  focusTimer: { endAt: null, remainingSeconds: null, totalSeconds: null },
  quietTimer: null,
  settings: { clockMode: 'both', focusMinutes: 25, quietMinutes: 3, autoBreak: true, sound: false, theme: 'ivory', notifications: false, dailyMessage: true, fontSize: 'medium', reducedMotion: false, ambientSound: 'rain', ambientVolume: 28 }
});

function loadState() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return defaultState();
    const settings = { ...defaultState().settings, ...(parsed.settings || {}) };
    // Migrate the former default navy theme to the newly requested ivory/black/gold palette.
    if (!parsed.settings?.theme || parsed.settings.theme === 'dark') settings.theme = 'ivory';
    return {
      ...defaultState(),
      ...parsed,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
      moments: Array.isArray(parsed.moments) ? parsed.moments : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      focusTimer: { ...defaultState().focusTimer, ...(parsed.focusTimer || {}) },
      quietTimer: parsed.quietTimer || null,
      settings
    };
  } catch {
    return defaultState();
  }
}

let state = loadState();
let activeTab = 'today';
let ratingTaskId = null;
let ratingValue = 0;
let draggedMapTaskId = null;
let widgetSyncTimer = null;
let timerInterval = null;
let focusTotal = Number(state.focusTimer.totalSeconds) || state.settings.focusMinutes * 60;
let focusEndAt = Number(state.focusTimer.endAt) || null;
let focusRunning = Boolean(focusEndAt && focusEndAt > Date.now());
let focusRemaining = focusRunning ? Math.max(0, Math.ceil((focusEndAt - Date.now()) / 1000)) : (state.focusTimer.remainingSeconds !== null && Number.isFinite(Number(state.focusTimer.remainingSeconds)) ? Number(state.focusTimer.remainingSeconds) : focusTotal);
if (focusEndAt && focusEndAt <= Date.now()) focusRemaining = 0;
let quietInterval = null, quietRemaining = 0, quietTotal = 0, quietStartedAt = 0, quietEndAt = null, quietKind = 'breathing';
let backupMode = 'export', pendingBackupFile = null;
const quietModes = {
 breathing: { title: 'تنفس هادئ', text: 'خذ شهيقاً لطيفاً، ثم أخرج النفس ببطء. لا شيء مطلوب منك الآن.' },
 dhikr: { title: 'ذكر وطمأنينة', text: 'اجعل هذه الدقائق للذكر الهادئ والتسبيح بما يطمئن قلبك.' },
 screen: { title: 'استراحة من الشاشة', text: 'ضع الجهاز جانباً، وانظر بعيداً عن الشاشة وأرح عينيك.' },
 silence: { title: 'سكون صامت', text: 'اجلس بهدوء دون مهمة أو صوت. امنح ذهنك فسحة.' },
 free: { title: 'استراحة حرة', text: 'اختر ما يريحك في هذه اللحظة، دون تعليمات أو استعجال.' }
};

function scheduleHomeWidgetSync() {
  if (widgetSyncTimer) clearTimeout(widgetSyncTimer);
  widgetSyncTimer = setTimeout(() => {
    widgetSyncTimer = null;
    const day = state.days[todayKey()] || {};
    const tasks = todayTasks().filter((task) => !task.completedAt).slice(0, 3).map((task) => task.title);
    syncHomeWidget({ intention: day.intention || '', tasks }).catch(() => undefined);
  }, 300);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    scheduleHomeWidgetSync();
    return true;
  } catch {
    toast('تعذّر الحفظ على الجهاز. صدّر نسخة احتياطية أو حرّر مساحة.');
    return false;
  }
}

function ensureToday() {
  const key = todayKey();
  if (!state.days[key]) state.days[key] = { quietMinutes: 0, quietSessions: [], intention: '', lightMode: false, reflection: '' };
  if (!Array.isArray(state.days[key].quietSessions)) state.days[key].quietSessions = [];
  if (typeof state.days[key].intention !== 'string') state.days[key].intention = '';
  if (typeof state.days[key].lightMode !== 'boolean') state.days[key].lightMode = false;
  if (!state.days[key].moodBefore) state.days[key].moodBefore = '';
  if (!state.days[key].moodAfter) state.days[key].moodAfter = '';
  return state.days[key];
}

function todayTasks() {
  const today = todayKey();
  return state.tasks
    .filter((task) => task.date === today || !task.completedAt)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function completedToday() {
  const key = todayKey();
  return state.tasks.filter((task) => task.completedDate === key);
}

function satisfactionAverage(tasks) {
  const rated = tasks.filter((task) => Number.isFinite(task.satisfaction) && task.satisfaction > 0);
  if (!rated.length) return null;
  return rated.reduce((total, task) => total + task.satisfaction, 0) / rated.length;
}

function dayLabel(key) {
  const date = new Date(`${key}T12:00:00`);
  return new Intl.DateTimeFormat('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' }).format(date);
}

function currentPhrase() {
  const key = todayKey().replaceAll('-', '');
  const seed = [...key].reduce((sum, char) => sum + Number(char), 0);
  return phrases[seed % phrases.length];
}

function icon(name, size = 20) {
  const paths = {
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    spark: '<path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7z"/><path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21z"/><path d="M4 5.5v15A2.5 2.5 0 0 1 6.5 18H20"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    leaf: '<path d="M20 4c-8 0-14 3-14 10a6 6 0 0 0 6 6c7 0 10-6 8-16Z"/><path d="M4 21c3-5 6-8 12-12"/>',
    play: '<path d="m8 5 11 7-11 7z"/>',
    pause: '<path d="M8 5h3v14H8zM15 5h3v14h-3z"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.5-3"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    edit: '<path d="m4 16.5-.8 4.3 4.3-.8L19 8.5 15.5 5z"/><path d="m13.5 7 3.5 3.5"/>',
    download: '<path d="M12 3v12m-5-5 5 5 5-5"/><path d="M4 18v3h16v-3"/>',
    upload: '<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 18v3h16v-3"/>',
    heart: '<path d="M20.8 8.8c0 5-8.8 10-8.8 10s-8.8-5-8.8-10A4.8 4.8 0 0 1 12 6.2a4.8 4.8 0 0 1 8.8 2.6Z"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>'
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.spark}</svg>`;
}

function clockMarkup() {
  const ticks = Array.from({ length: 60 }, (_, i) =>
    `<span class="clock-tick ${i % 5 === 0 ? 'major' : ''}" style="--tick:${i}"></span>`
  ).join('');
  const mode = state.settings.clockMode;
  return `<div class="clock-card">
    <div class="clock-heading"><span class="eyebrow">مساحة وقتك</span><div class="clock-heading-actions"><span class="live-dot">الآن</span><button class="clock-full-button" data-action="clock-fullscreen" aria-label="وضع الساعة المستقلة">${icon('clock', 17)}</button></div></div>
    <div class="clock-layout">
      ${mode !== 'digital' ? `<div class="analog-clock" aria-label="ساعة تناظرية">
        <div class="clock-glow"></div><div class="clock-ticks">${ticks}</div>
        <span class="clock-hand hour-hand" id="hour-hand"></span>
        <span class="clock-hand minute-hand" id="minute-hand"></span>
        <span class="clock-hand second-hand" id="second-hand"></span>
        <span class="clock-pin"></span>
        <span class="clock-orbit"></span>
      </div>` : ''}
      <div class="digital-clock-block ${mode === 'analog' ? 'visually-hidden' : ''}">
        <div id="digital-clock" class="digital-clock">--:--</div>
        <div id="digital-date" class="digital-date"></div>
        <p class="clock-note">ليس المهم أن تسبق الوقت، بل أن تعيشه بوعي.</p>
      </div>
    </div>
  </div>`;
}

function taskCard(task, index) {
  const older = task.date !== todayKey();
  const done = Boolean(task.completedAt);
  return `<article class="task-row ${done ? 'is-done' : ''}">
    <button class="task-check ${done ? 'checked' : ''}" data-action="toggle-task" data-id="${escapeHtml(task.id)}" aria-label="${done ? 'إعادة فتح المهمة' : 'إتمام المهمة'}">${done ? icon('check', 17) : ''}</button>
    <div class="task-copy">
      <div class="task-title-line"><span class="task-title">${escapeHtml(task.title)}</span>${older ? '<span class="soft-tag">من يوم سابق</span>' : ''}</div>
      ${task.startTime ? `<span class="task-time">${escapeHtml(task.startTime)} · ${formatNumber(task.durationMinutes || 30)} دقيقة</span>` : ''}
      ${task.note ? `<p class="task-note">${escapeHtml(task.note)}</p>` : ''}
      ${done ? `<span class="done-caption">${task.satisfaction ? `رضاك: ${'★'.repeat(task.satisfaction)}` : 'أُنجزت بهدوء'}</span>` : ''}
    </div>
    <div class="task-actions">
      <button class="icon-button small" data-action="edit-task" data-id="${escapeHtml(task.id)}" aria-label="تعديل">${icon('edit', 16)}</button>
      <button class="icon-button small quiet-delete" data-action="delete-task" data-id="${escapeHtml(task.id)}" aria-label="حذف">${icon('trash', 16)}</button>
    </div>
  </article>`;
}

function todayTasksForDisplay(tasks) {
  return ensureToday().lightMode ? tasks.slice(0, 1) : tasks.slice(0, 3);
}

function homeMarkup() {
  const tasks = todayTasks();
  const primary = todayTasksForDisplay(tasks);
  const extra = tasks.slice(primary.length);
  const doneCount = completedToday().length;
  const today = ensureToday();
  return `<section class="view home-view">
    <div class="welcome-row"><div><p class="eyebrow">${dayLabel(todayKey())}</p><h1>يومك يبدأ <span>بطمأنينة</span></h1><p class="subheading">${today.lightMode ? 'اليوم الخفيف: مهمة أساسية واحدة تكفي، والباقي حسب طاقتك.' : 'اختر ما يستحق وقتك… واترك مساحة للسكينة.'}</p></div><div class="entry-count"><span class="entry-icon">${icon('spark', 20)}</span><span class="entry-number">${formatNumber(doneCount)}</span><span>مكتملة اليوم</span></div></div>
    ${clockMarkup()}
    <section class="section-card intention-card">
      <div class="section-head"><div><span class="eyebrow">ابدأ بالمعنى</span><h2>نية اليوم</h2><p>ما الشيء الذي تتمنى أن يكون له أثر جميل اليوم؟</p></div><span class="intention-symbol">✦</span></div>
      <textarea id="intention-input" maxlength="180" rows="2" placeholder="اكتب نيتك بكلمات بسيطة…">${escapeHtml(today.intention || '')}</textarea>
      <div class="intention-actions"><button class="secondary-button" data-action="save-intention">${icon('check', 16)} حفظ النية</button><button class="soft-mode-button ${today.lightMode ? 'selected' : ''}" data-action="toggle-light-day">${icon('leaf', 16)} ${today.lightMode ? 'إيقاف اليوم الخفيف' : 'اليوم الخفيف'}</button></div>
    </section>
    ${moodCheckinMarkup(today)}
    <section class="section-card tasks-section">
      <div class="section-head"><div><span class="eyebrow">بلا ازدحام</span><h2>أولويات اليوم</h2><p>ثلاث مهام رئيسية تكفي كبداية، والزيادة بيدك.</p></div><span class="count-chip">${formatNumber(tasks.length)} مهام</span></div>
      ${primary.length ? primary.map(taskCard).join('') : `<div class="empty-tasks"><span class="empty-spark">${icon('spark', 22)}</span><strong>اترك مساحة لبداية هادئة</strong><p>أضف مهمة واحدة مهمة، ولا تحتاج إلى ملء القائمة.</p></div>`}
      ${extra.length ? `<details class="extra-tasks" ${today.lightMode ? '' : 'open'}><summary>مهام إضافية <span>${formatNumber(extra.length)}</span></summary>${extra.map((task, index) => taskCard(task, index + 3)).join('')}</details>` : ''}
      <button class="secondary-button add-task-button" data-action="open-task">${icon('plus', 17)} إضافة مهمة</button>
    </section>
    ${timelineMarkup(tasks.filter((task) => task.date === todayKey()), escapeHtml, formatNumber)}
    <section class="section-card timer-section">
      <div class="section-head"><div><span class="eyebrow">وقت التركيز</span><h2>مؤقتك</h2><p>ركّز في مهمة واحدة، وخذ وقتك.</p></div><span class="timer-chip">${formatNumber(state.settings.focusMinutes)} دقيقة</span></div>
      <div class="focus-timer">
        <div class="timer-ring" id="focus-ring" style="--progress:0deg"><div class="timer-inner"><span id="focus-time">${formatTime(focusRemaining)}</span><small id="focus-label">جاهز للبدء</small></div></div>
      </div>
      <div class="timer-presets"><button data-action="set-focus" data-value="15">١٥ د</button><button data-action="set-focus" data-value="25" class="${state.settings.focusMinutes === 25 ? 'selected' : ''}">٢٥ د</button><button data-action="set-focus" data-value="45">٤٥ د</button><button data-action="set-focus" data-value="60">٦٠ د</button></div>
      <div class="timer-controls">
        <button class="primary-button" data-action="toggle-focus">${focusRunning ? icon('pause', 17) : icon('play', 17)} ${focusRunning ? 'إيقاف مؤقت' : 'ابدأ التركيز'}</button>
        <button class="icon-button reset-button" data-action="reset-focus" aria-label="إعادة ضبط المؤقت">${icon('refresh', 19)}</button>
      </div>
    </section>
    <section class="calm-card" ${state.settings.dailyMessage === false ? 'hidden' : ''}>
      <div class="calm-icon">${icon('leaf', 21)}</div><div><span class="eyebrow">رسالة اليوم</span><p id="calm-phrase">${escapeHtml(currentPhrase())}</p></div><button class="icon-button" data-action="refresh-phrase" aria-label="عبارة أخرى">${icon('refresh', 17)}</button>
    </section>
    <section class="quiet-strip">
      <div class="quiet-strip-icon">${icon('leaf', 21)}</div><div><strong>فاصل سكون</strong><p>دقائق بسيطة تعيد التوازن بين مهامك.</p></div><button class="round-arrow" data-action="quiet-offer" aria-label="ابدأ فاصل سكون">${icon('arrow', 18)}</button>
    </section>
    <div class="today-footnote"><span>${icon('heart', 15)}</span> لا بأس إن بقيت مهمة إلى الغد. الرفق جزء من الرحلة.</div>
  </section>`;
}

function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function harvestMarkup() {
  const tasks = completedToday();
  const average = satisfactionAverage(tasks);
  const quiet = ensureToday().quietMinutes || 0;
  const rated = tasks.filter((task) => task.satisfaction);
  return `<section class="view inner-view">
    <div class="page-intro"><span class="eyebrow">وقفة امتنان</span><h1>حصاد اليوم</h1><p>تأمل ما أنجزته، ولو كان قليلاً. لكل خطوة قيمتها.</p></div>
    <div class="harvest-grid">
      <div class="metric-card"><span class="metric-icon teal">${icon('check', 20)}</span><strong>${formatNumber(tasks.length)}</strong><span>مهام أُنجزت</span></div>
      <div class="metric-card"><span class="metric-icon gold">${icon('heart', 20)}</span><strong>${average === null ? '—' : `${formatNumber(average)} / ٥`}</strong><span>متوسط الرضا</span></div>
      <div class="metric-card"><span class="metric-icon blue">${icon('leaf', 20)}</span><strong>${formatNumber(quiet)}</strong><span>دقائق سكون</span></div>
    </div>
    ${barakahMarkup(ensureToday(), tasks, quiet, formatNumber)}
    <section class="section-card harvest-card"><div class="section-head"><div><span class="eyebrow">تفاصيل اليوم</span><h2>ما يستحق التقدير</h2></div><span class="date-chip">${dayLabel(todayKey())}</span></div>
      ${tasks.length ? tasks.map((task) => `<div class="harvest-item"><span class="harvest-check">${icon('check', 15)}</span><div><strong>${escapeHtml(task.title)}</strong><small>${task.satisfaction ? `تقييم الرضا: ${'★'.repeat(task.satisfaction)}` : 'أُنجزت دون تقييم'}</small>${task.satisfactionNote ? `<p>${escapeHtml(task.satisfactionNote)}</p>` : ''}</div></div>`).join('') : `<div class="empty-state"><span>${icon('spark', 24)}</span><strong>لم يبدأ الحصاد بعد</strong><p>عندما تنجز شيئاً مهماً، سيظهر هنا. لا يوجد سباق.</p></div>`}
    </section>
    ${weeklySummaryMarkup(state, todayKey(), formatNumber)}
    <section class="section-card reflection-card"><span class="eyebrow">مساحة للتأمل</span><h2>ما الشيء الذي جعلك راضياً اليوم؟</h2><p>يمكنك تدوين ملاحظة لنفسك، دون تقييم أو مقارنة.</p><textarea id="reflection-input" maxlength="500" placeholder="اكتب فكرة أو لحظة جميلة…">${escapeHtml((state.days[todayKey()] || {}).reflection || '')}</textarea><button class="secondary-button" data-action="save-reflection">${icon('check', 16)} حفظ التأمل</button></section>
  </section>`;
}

function historyMarkup() {
  const keys = Object.keys(state.days).concat(state.tasks.map((task) => task.completedDate || task.date)).filter(Boolean);
  const unique = [...new Set(keys)].sort().reverse();
  const past = unique.filter((key) => key !== todayKey());
  return `<section class="view inner-view">
    <div class="page-intro"><span class="eyebrow">أثر الأيام</span><h1>سجلّك الهادئ</h1><p>احتفظ بذكرى ما أنجزت، دون سلاسل أو أحكام.</p></div>
    ${monthlyMemoryMarkup(state, todayKey(), formatNumber)}
    <section class="section-card history-card">
      ${past.length ? past.map((key) => {
        const day = state.days[key] || {};
        const completed = state.tasks.filter((task) => task.completedDate === key);
        const avg = satisfactionAverage(completed);
        return `<article class="history-day"><div class="history-date"><strong>${dayLabel(key)}</strong><small>${key}</small></div><div class="history-stats"><span>${formatNumber(completed.length)} إنجاز</span><span>${formatNumber(day.quietMinutes || 0)} د سكون</span>${avg === null ? '' : `<span>رضا ${formatNumber(avg)} / ٥</span>`}</div><div class="history-tasks">${completed.map((task) => `<span>${escapeHtml(task.title)}</span>`).join('')}</div></article>`;
      }).join('') : `<div class="empty-state"><span>${icon('book', 24)}</span><strong>ستظهر الأيام هنا</strong><p>كل يوم جديد فرصة هادئة، وليس اختباراً.</p></div>`}
    </section>
  </section>`;
}

function settingsMarkup() {
  return `<section class="view inner-view">
    <div class="page-intro"><span class="eyebrow">كما يناسب إيقاعك</span><h1>الإعدادات</h1><p>عدّل وقتك وفواصل السكون، وتحكم ببياناتك على جهازك.</p></div>
    <section class="section-card settings-card">
      <div class="setting-row"><div><strong>طريقة عرض الساعة</strong><small>اختر الشكل الذي ترتاح إليه.</small></div><select data-setting="clockMode"><option value="both" ${state.settings.clockMode === 'both' ? 'selected' : ''}>تناظرية ورقمية</option><option value="analog" ${state.settings.clockMode === 'analog' ? 'selected' : ''}>تناظرية فقط</option><option value="digital" ${state.settings.clockMode === 'digital' ? 'selected' : ''}>رقمية فقط</option></select></div>
      <div class="setting-row"><div><strong>مدة التركيز الافتراضية</strong><small>يمكن تغييرها أيضاً من الصفحة الرئيسية.</small></div><select data-setting="focusMinutes"><option value="15" ${state.settings.focusMinutes === 15 ? 'selected' : ''}>١٥ دقيقة</option><option value="25" ${state.settings.focusMinutes === 25 ? 'selected' : ''}>٢٥ دقيقة</option><option value="45" ${state.settings.focusMinutes === 45 ? 'selected' : ''}>٤٥ دقيقة</option><option value="60" ${state.settings.focusMinutes === 60 ? 'selected' : ''}>٦٠ دقيقة</option></select></div>
      <div class="setting-row"><div><strong>مدة فاصل السكون</strong><small>اختر استراحة قصيرة بين المهام.</small></div><select data-setting="quietMinutes"><option value="1" ${state.settings.quietMinutes === 1 ? 'selected' : ''}>دقيقة واحدة</option><option value="3" ${state.settings.quietMinutes === 3 ? 'selected' : ''}>٣ دقائق</option><option value="5" ${state.settings.quietMinutes === 5 ? 'selected' : ''}>٥ دقائق</option><option value="10" ${state.settings.quietMinutes === 10 ? 'selected' : ''}>١٠ دقائق</option></select></div>
      <div class="setting-row"><div><strong>اقتراح السكون بعد الإنجاز</strong><small>يمكنك قبول الفاصل أو تجاوزه دائماً.</small></div><label class="switch"><input type="checkbox" data-setting="autoBreak" ${state.settings.autoBreak ? 'checked' : ''}><span></span></label></div>
      <div class="setting-row"><div><strong>نغمة لطيفة عند انتهاء المؤقت</strong><small>تبقى مغلقة افتراضياً حتى تختار تشغيلها.</small></div><label class="switch"><input type="checkbox" data-setting="sound" ${state.settings.sound ? 'checked' : ''}><span></span></label></div>
      <div class="setting-row"><div><strong>مظهر التطبيق</strong><small>اختر اللون الذي يريح عينيك.</small></div><select data-setting="theme"><option value="ivory" ${state.settings.theme === 'ivory' ? 'selected' : ''}>عاجي وأسود وذهبي</option><option value="dark" ${state.settings.theme === 'dark' ? 'selected' : ''}>كحلي ليلي</option><option value="emerald" ${state.settings.theme === 'emerald' ? 'selected' : ''}>زمردي هادئ</option><option value="light" ${state.settings.theme === 'light' ? 'selected' : ''}>أبيض هادئ</option></select></div>
      <div class="setting-row"><div><strong>حجم الخط</strong><small>اختر قراءة أريح على شاشتك.</small></div><select data-setting="fontSize"><option value="small" ${state.settings.fontSize === 'small' ? 'selected' : ''}>صغير</option><option value="medium" ${state.settings.fontSize === 'medium' ? 'selected' : ''}>متوسط</option><option value="large" ${state.settings.fontSize === 'large' ? 'selected' : ''}>كبير</option></select></div>
      <div class="setting-row"><div><strong>تقليل الحركة</strong><small>إيقاف الحركات الزخرفية لتجربة أهدأ.</small></div><label class="switch"><input type="checkbox" data-setting="reducedMotion" ${state.settings.reducedMotion ? 'checked' : ''}><span></span></label></div>
      <div class="setting-row"><div><strong>إظهار رسالة اليوم</strong><small>عبارة هادئة واحدة يمكنك إظهارها أو إخفاؤها.</small></div><label class="switch"><input type="checkbox" data-setting="dailyMessage" ${state.settings.dailyMessage !== false ? 'checked' : ''}><span></span></label></div>
      <div class="setting-row"><div><strong>إشعار انتهاء التركيز</strong><small>إشعار محلي اختياري على Android عند انتهاء المؤقت.</small></div><label class="switch"><input type="checkbox" data-setting="notifications" ${state.settings.notifications ? 'checked' : ''}><span></span></label></div>
      <div class="setting-row"><div><strong>ويدجت الشاشة الرئيسية</strong><small>بعد تثبيت التطبيق، افتح قائمة الأدوات في هاتفك وأضف ويدجت «وقتي» لعرض الساعة والنية وأولوياتك.</small></div><span class="widget-hint">Android</span></div>
    </section>
    <section class="section-card privacy-card"><span class="eyebrow">بياناتك ملكك</span><h2>الخصوصية والنسخ الاحتياطي</h2><p>كل بياناتك محفوظة على هذا الجهاز فقط. لا يوجد تسجيل دخول أو إرسال إلى خادم.</p>
      <div class="backup-actions"><button class="secondary-button" data-action="export-encrypted">${icon('download', 17)} تصدير نسخة مشفرة</button><button class="secondary-button" data-action="import-encrypted">${icon('upload', 17)} استعادة نسخة احتياطية</button></div>
      <p class="privacy-hint">تُشفّر النسخة الجديدة بكلمة مرور تختارها. ويمكن استعادة ملفات JSON من النسخة التجريبية السابقة أيضاً.</p>
      <button class="danger-text-button" data-action="clear-data">${icon('trash', 16)} حذف بيانات التطبيق من هذا الجهاز</button>
      <p class="privacy-hint">احفظ نسخة احتياطية قبل حذف التطبيق أو بيانات المتصفح.</p>
    </section>
    <div class="about-card"><img src="${import.meta.env.BASE_URL}brand-icon.png" alt="أيقونة وقتي"><div><strong>وقتي | WAQTI</strong><span>نسخة أولية • تعمل دون إنترنت</span></div><span class="version-label">١.٠</span></div>
  </section>`;
}

function render() {
  document.documentElement.dataset.theme = state.settings.theme || 'dark';
  document.documentElement.dataset.fontSize = state.settings.fontSize || 'medium';
  document.documentElement.dataset.motion = state.settings.reducedMotion ? 'reduced' : 'full';
  const content = activeTab === 'today' ? homeMarkup()
    : activeTab === 'daymap' ? dayMapMarkup(state.tasks, escapeHtml, formatNumber, todayKey())
    : activeTab === 'habits' ? habitsMarkup(state.habits, todayKey(), formatNumber)
    : activeTab === 'studio' ? studioMarkup(state.settings)
    : activeTab === 'harvest' ? harvestMarkup()
    : activeTab === 'moments' ? momentsMarkup(state, escapeHtml, dayLabel, formatNumber)
    : activeTab === 'history' ? historyMarkup()
    : activeTab === 'more' ? moreMarkup()
    : settingsMarkup();

  $('#app').innerHTML = `<div class="app-shell">
    <header class="topbar"><a class="brand" href="#" data-action="go-home"><img src="${import.meta.env.BASE_URL}brand-icon.png" alt=""><span><strong>وقتي</strong><small>WAQTI</small></span></a><div class="topbar-message"><span class="topbar-orb"></span> وقتك ببركة</div><button class="icon-button settings-shortcut" data-action="go-settings" aria-label="الإعدادات">${icon('settings', 20)}</button></header>
    <main class="main-content">${content}</main>
    <nav class="bottom-nav" aria-label="التنقل">
      <button data-tab="today" class="${activeTab === 'today' ? 'active' : ''}">${icon('home', 19)}<span>اليوم</span></button>
      <button data-tab="daymap" class="${activeTab === 'daymap' ? 'active' : ''}">${icon('clock', 19)}<span>الخريطة</span></button>
      <button data-tab="habits" class="${activeTab === 'habits' ? 'active' : ''}">${icon('check', 19)}<span>العادات</span></button>
      <button data-tab="studio" class="${activeTab === 'studio' ? 'active' : ''}">${icon('leaf', 19)}<span>السكون</span></button>
      <button data-tab="more" class="${activeTab === 'more' ? 'active' : ''}">${icon('settings', 19)}<span>المزيد</span></button>
    </nav>
  </div>`;
  updateClock();
  updateFocusTimer();
}

function updateClock() {
  const now = new Date();
  const digital = $('#digital-clock');
  const date = $('#digital-date');
  const fullTime = $('#fullscreen-clock-time');
  const fullDate = $('#fullscreen-clock-date');
  if (digital) digital.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now);
  if (date) date.textContent = new Intl.DateTimeFormat('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  if (fullTime) fullTime.textContent = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(now);
  if (fullDate) fullDate.textContent = new Intl.DateTimeFormat('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' }).format(now);
  const seconds = now.getSeconds();
  const minutes = now.getMinutes() + seconds / 60;
  const hours = (now.getHours() % 12) + minutes / 60;
  const hourHand = $('#hour-hand');
  const minuteHand = $('#minute-hand');
  const secondHand = $('#second-hand');
  if (hourHand) hourHand.style.transform = `translateX(-50%) rotate(${hours * 30}deg)`;
  if (minuteHand) minuteHand.style.transform = `translateX(-50%) rotate(${minutes * 6}deg)`;
  if (secondHand) secondHand.style.transform = `translateX(-50%) rotate(${seconds * 6}deg)`;
}

function updateFocusTimer() {
  const display = $('#focus-time');
  if (display) display.textContent = formatTime(focusRemaining);
  const label = $('#focus-label');
  if (label) label.textContent = focusRunning ? 'وقت تركيز هادئ' : focusRemaining === focusTotal ? 'جاهز للبدء' : focusRemaining === 0 ? 'أحسنت، انتهى الوقت' : 'متوقف مؤقتاً';
  const ring = $('#focus-ring');
  if (ring) ring.style.setProperty('--progress', `${focusTotal ? ((focusTotal - focusRemaining) / focusTotal) * 360 : 0}deg`);
  const toggle = $('[data-action="toggle-focus"]');
  if (toggle) toggle.innerHTML = `${focusRunning ? icon('pause', 17) : icon('play', 17)} ${focusRunning ? 'إيقاف مؤقت' : 'استئناف التركيز'}`;
}

function toast(message) {
  let el = $('#toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.className = 'toast';
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(el._timeout);
  el._timeout = setTimeout(() => el.classList.remove('show'), 2600);
}

function setupDialogs() {
  if ($('#task-dialog')) return;
  document.body.insertAdjacentHTML('beforeend', `
    <dialog class="app-dialog" id="task-dialog"><form id="task-form"><div class="dialog-top"><span class="eyebrow">خطوة واحدة تكفي</span><button type="button" class="icon-button" data-action="close-dialog" aria-label="إغلاق">×</button></div><h2 id="task-dialog-title">أضف مهمة مهمة</h2><label class="field-label" for="task-title">ما الذي تريد إنجازه؟</label><input id="task-title" maxlength="100" required placeholder="اكتب المهمة هنا"><div class="task-schedule-fields"><div><label class="field-label" for="task-time">وقت اختياري</label><input id="task-time" type="time"></div><div><label class="field-label" for="task-duration">المدة التقريبية</label><select id="task-duration"><option value="15">١٥ دقيقة</option><option value="30" selected>٣٠ دقيقة</option><option value="45">٤٥ دقيقة</option><option value="60">ساعة</option><option value="90">ساعة ونصف</option><option value="120">ساعتان</option></select></div></div><label class="field-label" for="task-note">ملاحظة (اختيارية)</label><textarea id="task-note" maxlength="240" rows="2" placeholder="تفصيل يساعدك على البدء…"></textarea><div class="dialog-actions"><button class="primary-button" type="submit">حفظ المهمة</button><button class="secondary-button" type="button" data-action="close-dialog">إلغاء</button></div></form></dialog>
    <dialog class="app-dialog rating-dialog" id="rating-dialog"><form id="rating-form"><div class="dialog-top"><span class="eyebrow">الرضا بعد الإنجاز</span><button type="button" class="icon-button" data-action="close-dialog" aria-label="إغلاق">×</button></div><h2>كيف تشعر تجاه إنجازك؟</h2><p class="dialog-description">لا يوجد تقييم صحيح أو خاطئ. اختر ما يعبر عن شعورك.</p><div class="rating-options" role="group" aria-label="مستوى الرضا"><button type="button" data-rate="1">١</button><button type="button" data-rate="2">٢</button><button type="button" data-rate="3">٣</button><button type="button" data-rate="4">٤</button><button type="button" data-rate="5">٥</button></div><div id="rating-caption" class="rating-caption">اختر درجة رضاك</div><label class="field-label" for="rating-note">كلمة لنفسك (اختيارية)</label><textarea id="rating-note" rows="2" maxlength="240" placeholder="ما الذي سار بشكل جيد؟"></textarea><div class="dialog-actions"><button class="primary-button" type="submit">حفظ التقييم</button><button class="secondary-button" type="button" data-action="skip-rating">تجاوز</button></div></form></dialog>
    <dialog class="app-dialog quiet-offer-dialog" id="quiet-offer-dialog"><div class="quiet-offer-symbol">${icon('leaf', 27)}</div><span class="eyebrow">فاصل سكون</span><h2>اختر فسحتك</h2><p class="dialog-description">لا توجد طريقة واحدة للراحة. اختر ما يناسب هذه اللحظة.</p><div class="quiet-kind-options"><button data-action="start-quiet" data-kind="breathing">تنفس هادئ</button><button data-action="start-quiet" data-kind="dhikr">ذكر وطمأنينة</button><button data-action="start-quiet" data-kind="screen">استراحة من الشاشة</button><button data-action="start-quiet" data-kind="silence">سكون صامت</button><button data-action="start-quiet" data-kind="free">استراحة حرة</button></div><div class="dialog-actions"><button class="secondary-button" data-action="close-dialog">ليس الآن</button></div></dialog>
    <dialog class="app-dialog quiet-timer-dialog" id="quiet-timer-dialog"><div class="quiet-offer-symbol">${icon('leaf', 27)}</div><span class="eyebrow">كن هنا… الآن</span><h2>فاصل سكون</h2><p class="quiet-breath-text">تنفّس بهدوء، واترك هذه الدقائق لك.</p><div id="quiet-time" class="quiet-time">03:00</div><div class="breath-orb"><span></span></div><div class="dialog-actions"><button class="secondary-button" data-action="stop-quiet">إنهاء الفاصل</button></div></dialog>
    <dialog class="app-dialog backup-dialog" id="backup-dialog"><form id="backup-form"><div class="dialog-top"><span class="eyebrow">خصوصية بياناتك</span><button type="button" class="icon-button" data-action="close-dialog" aria-label="إغلاق">×</button></div><h2 id="backup-dialog-title">نسخة وقتي المشفرة</h2><p class="dialog-description" id="backup-dialog-description">اختر كلمة مرور قوية واحتفظ بها في مكان آمن؛ لا يمكن استعادة النسخة دونها.</p><label class="field-label" for="backup-password">كلمة المرور</label><input id="backup-password" type="password" minlength="10" autocomplete="new-password" required placeholder="عشرة أحرف على الأقل"><div id="backup-confirm-wrap"><label class="field-label" for="backup-confirm">تأكيد كلمة المرور</label><input id="backup-confirm" type="password" minlength="10" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور"></div><div class="dialog-actions"><button class="primary-button" type="submit" id="backup-submit">تشفير وتنزيل</button><button class="secondary-button" type="button" data-action="close-dialog">إلغاء</button></div></form></dialog>
    <dialog class="app-dialog clock-fullscreen-dialog" id="clock-fullscreen-dialog"><button class="icon-button" data-action="close-dialog" aria-label="إغلاق الساعة">×</button><div class="fullscreen-clock-time" id="fullscreen-clock-time">--:--:--</div><div class="fullscreen-clock-date" id="fullscreen-clock-date"></div><label class="clock-awake-toggle"><input type="checkbox" id="clock-keep-awake"><span>إبقاء الشاشة مضاءة أثناء عرض الساعة</span></label><p>خذ وقتك… وعش هذه اللحظة بوعي.</p></dialog>
    <input type="file" id="import-file" accept=".waqti,.json,application/json" hidden>
  `);
}

function openTaskDialog(task = null) {
  $('#task-form').reset();
  $('#task-form').dataset.editId = task?.id || '';
  $('#task-dialog-title').textContent = task ? 'عدّل المهمة' : 'أضف مهمة مهمة';
  $('#task-title').value = task?.title || '';
  $('#task-note').value = task?.note || '';
  $('#task-time').value = task?.startTime || '';
  $('#task-duration').value = String(task?.durationMinutes || 30);
  $('#task-dialog').showModal();
  setTimeout(() => $('#task-title').focus(), 60);
}

function showRating(taskId) {
  ratingTaskId = taskId;
  ratingValue = 0;
  $('#rating-form').reset();
  $('#rating-caption').textContent = 'اختر درجة رضاك';
  $('#rating-dialog').querySelectorAll('[data-rate]').forEach((button) => button.classList.remove('chosen'));
  $('#rating-dialog').showModal();
}

function finishRating(skip = false) {
  const task = state.tasks.find((item) => item.id === ratingTaskId);
  if (task && !skip) {
    task.satisfaction = ratingValue || null;
    task.satisfactionNote = $('#rating-note').value.trim();
    saveState();
  }
  ratingTaskId = null;
  $('#rating-dialog').close();
  render();
  if (state.settings.autoBreak) $('#quiet-offer-dialog').showModal();
}

function addTask(form) {
  const title = $('#task-title').value.trim();
  if (!title) return;
  const note = $('#task-note').value.trim();
  const startTime = $('#task-time').value || '';
  const durationMinutes = Number($('#task-duration').value) || 30;
  const editId = form.dataset.editId;
  if (editId) {
    const task = state.tasks.find((item) => item.id === editId);
    if (task) Object.assign(task, { title, note, startTime, durationMinutes });
  } else {
    state.tasks.push({ id: uid(), title, note, startTime, durationMinutes, date: todayKey(), createdAt: Date.now(), completedAt: null, completedDate: null, satisfaction: null, satisfactionNote: '' });
  }
  saveState();
  $('#task-dialog').close();
  render();
  toast(editId ? 'تم تحديث المهمة.' : 'أُضيفت المهمة بهدوء.');
}

function toggleTask(id) {
  const task = state.tasks.find((item) => item.id === id);
  if (!task) return;
  if (task.completedAt) {
    task.completedAt = null;
    task.completedDate = null;
    task.satisfaction = null;
    task.satisfactionNote = '';
    saveState();
    render();
    toast('أُعيدت المهمة إلى قائمتك، دون أي مشكلة.');
  } else {
    task.completedAt = Date.now();
    task.completedDate = todayKey();
    task.satisfaction = null;
    task.satisfactionNote = '';
    saveState();
    render();
    showRating(id);
  }
}

function completeFocus() {
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  focusRemaining = 0;
  focusRunning = false;
  focusEndAt = null;
  state.focusTimer = { endAt: null, remainingSeconds: 0, totalSeconds: focusTotal };
  saveState();
  cancelFocusNotification();
  updateFocusTimer();
  toast('انتهى وقت التركيز. خذ لحظة هادئة.');
  if (state.settings.sound) playSoftBell();
}

function syncFocusTimer() {
  if (focusRunning && focusEndAt) {
    focusRemaining = Math.max(0, Math.ceil((focusEndAt - Date.now()) / 1000));
    if (focusRemaining <= 0) {
      completeFocus();
      return;
    }
  }
  updateFocusTimer();
}

function startFocus() {
  if (focusRemaining <= 0) focusRemaining = focusTotal;
  if (focusRunning) return;
  focusRunning = true;
  focusEndAt = Date.now() + focusRemaining * 1000;
  state.focusTimer = { endAt: focusEndAt, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
  saveState();
  scheduleFocusNotification(focusEndAt, state.settings.notifications);
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = setInterval(syncFocusTimer, 1000);
  updateFocusTimer();
}

function pauseFocus() {
  if (focusRunning && focusEndAt) focusRemaining = Math.max(0, Math.ceil((focusEndAt - Date.now()) / 1000));
  focusRunning = false;
  focusEndAt = null;
  if (timerInterval) clearInterval(timerInterval);
  timerInterval = null;
  state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
  saveState();
  cancelFocusNotification();
  updateFocusTimer();
}

function resetFocus() {
  pauseFocus();
  focusRemaining = focusTotal;
  state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
  saveState();
  updateFocusTimer();
}

function setFocus(minutes) {
  pauseFocus();
  state.settings.focusMinutes = minutes;
  focusRemaining = minutes * 60;
  focusTotal = focusRemaining;
  state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
  saveState();
  render();
}

function playSoftBell() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(660, context.currentTime);
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.045, context.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.9);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 1);
    oscillator.onended = () => context.close();
  } catch { /* Audio is optional. */ }
}

function syncQuietTimer() {
  if (!quietEndAt) return;
  quietRemaining = Math.max(0, Math.ceil((quietEndAt - Date.now()) / 1000));
  const display = $('#quiet-time');
  if (display) display.textContent = formatTime(quietRemaining);
  if (quietRemaining <= 0) finishQuiet(true);
}

function startQuiet(kind = 'breathing') {
  $('#quiet-offer-dialog').close();
  quietKind = quietModes[kind] ? kind : 'breathing';
  quietTotal = Number(state.settings.quietMinutes) * 60;
  quietRemaining = quietTotal;
  quietStartedAt = Date.now();
  quietEndAt = quietStartedAt + quietTotal * 1000;
  const text = $('#quiet-timer-dialog .quiet-breath-text');
  if (text) text.textContent = quietModes[quietKind].text;
  const heading = $('#quiet-timer-dialog h2');
  if (heading) heading.textContent = quietModes[quietKind].title;
  $('#quiet-time').textContent = formatTime(quietRemaining);
  $('#quiet-timer-dialog').showModal();
  clearInterval(quietInterval);
  quietInterval = setInterval(syncQuietTimer, 1000);
}

function finishQuiet(completed = false) {
  clearInterval(quietInterval);
  quietInterval = null;
  const elapsed = Math.max(0, Math.floor((Date.now() - quietStartedAt) / 1000));
  const seconds = completed ? quietTotal : Math.min(quietTotal, elapsed);
  quietEndAt = null;
  if (seconds >= 30) {
    const day = ensureToday();
    day.quietMinutes = Number((day.quietMinutes + seconds / 60).toFixed(1));
    day.quietSessions.push({ at: Date.now(), seconds, kind: quietKind });
    saveState();
  }
  $('#quiet-timer-dialog').close();
  render();
  toast(completed ? 'اكتمل فاصل السكون. أحسنت منح نفسك وقتاً.' : 'تم حفظ وقت السكون الذي أخذته.');
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const imported = parsed?.data || parsed;
      if (!Array.isArray(imported.tasks) || !imported.days || typeof imported.days !== 'object' || !imported.settings) {
        throw new Error('invalid');
      }

      pauseFocus();
      state = {
        ...defaultState(),
        ...imported,
        tasks: imported.tasks,
        days: imported.days || {},
        moments: Array.isArray(imported.moments) ? imported.moments : [],
        habits: Array.isArray(imported.habits) ? imported.habits : [],
        focusTimer: { ...defaultState().focusTimer },
        settings: { ...defaultState().settings, ...imported.settings }
      };
      focusTotal = state.settings.focusMinutes * 60;
      focusRemaining = focusTotal;
      focusEndAt = null;
      focusRunning = false;
      state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
      saveState();
      activeTab = 'today';
      render();
      toast('تم استيراد النسخة القديمة بنجاح.');
    } catch {
      toast('الملف غير صالح أو لا يحتوي نسخة وقتي.');
    }
  };
  reader.readAsText(file);
}

function openBackupDialog(mode, file = null) {
  backupMode = mode;
  pendingBackupFile = file;
  $('#backup-form').reset();
  const exporting = mode === 'export';
  $('#backup-dialog-title').textContent = exporting ? 'تشفير نسخة وقتي الاحتياطية' : 'استعادة نسخة وقتي المشفرة';
  $('#backup-dialog-description').textContent = exporting
    ? 'أنشئ كلمة مرور من عشرة أحرف على الأقل واحتفظ بها؛ لن نستطيع استعادة النسخة دونها.'
    : 'أدخل كلمة المرور التي استُخدمت عند إنشاء هذه النسخة.';
  $('#backup-confirm-wrap').hidden = !exporting;
  $('#backup-confirm').required = exporting;
  $('#backup-submit').textContent = exporting ? 'تشفير وتنزيل' : 'فك التشفير والاستعادة';
  $('#backup-dialog').showModal();
}

async function processEncryptedBackup(event) {
  event.preventDefault();
  const password = $('#backup-password').value;
  try {
    if (backupMode === 'export') {
      if (password.length < 10) throw new Error('كلمة المرور يجب ألا تقل عن عشرة أحرف.');
      if (password !== $('#backup-confirm').value) throw new Error('كلمتا المرور غير متطابقتين.');
      await downloadEncryptedBackup(state, todayKey(), password);
      $('#backup-dialog').close();
      toast('تم إنشاء نسخة احتياطية مشفرة. احتفظ بكلمة المرور.');
      return;
    }
    if (!pendingBackupFile) throw new Error('اختر ملف النسخة الاحتياطية أولاً.');
    const imported = await readEncryptedBackup(pendingBackupFile, password);
    pauseFocus();
    state = {
      ...defaultState(), ...imported,
      tasks: imported.tasks,
      days: imported.days || {},
      moments: Array.isArray(imported.moments) ? imported.moments : [],
      habits: Array.isArray(imported.habits) ? imported.habits : [],
      focusTimer: { ...defaultState().focusTimer, ...(imported.focusTimer || {}) },
      settings: { ...defaultState().settings, ...(imported.settings || {}) }
    };
    saveState();
    focusTotal = state.settings.focusMinutes * 60;
    focusRemaining = focusTotal;
    focusEndAt = null;
    activeTab = 'today';
    $('#backup-dialog').close();
    render();
    toast('تم فك التشفير واستعادة بياناتك بنجاح.');
  } catch (error) {
    toast(error.message || 'تعذرت استعادة النسخة المشفرة.');
  }
}

function saveIntention() {
  ensureToday().intention = $('#intention-input')?.value.trim() || '';
  saveState();
  toast('حُفظت نية اليوم.');
}

function addMoment() {
  const text = $('#moment-text')?.value.trim();
  if (!text) return;
  state.moments.push({ id: uid(), text, date: todayKey(), createdAt: Date.now() });
  saveState();
  render();
  toast('حُفظت اللحظة في دفترك.');
}

function handleClick(event) {
  const tab = event.target.closest('[data-tab]');
  if (tab) {
    const nextTab = tab.dataset.tab;
    if (activeTab === 'studio' && nextTab !== 'studio') stopAmbientSound();
    activeTab = nextTab;
    render();
    return;
  }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const id = button.dataset.id;

  switch (action) {
    case 'go-home': event.preventDefault(); activeTab = 'today'; render(); break;
    case 'go-settings': activeTab = 'settings'; render(); break;
    case 'save-intention': saveIntention(); break;
    case 'toggle-light-day': { const day = ensureToday(); day.lightMode = !day.lightMode; saveState(); render(); break; }
    case 'clock-fullscreen': $('#clock-fullscreen-dialog').showModal(); updateClock(); break;
    case 'export-encrypted': openBackupDialog('export'); break;
    case 'import-encrypted': $('#import-file').click(); break;
    case 'delete-moment': {
      state.moments = state.moments.filter((moment) => moment.id !== id);
      saveState(); render(); toast('حُذفت اللحظة من الدفتر.'); break;
    }
    case 'set-mood': {
      const day = ensureToday();
      if (button.dataset.stage === 'after') day.moodAfter = button.dataset.mood;
      else day.moodBefore = button.dataset.mood;
      saveState(); render(); toast('تم حفظ ملاحظتك عن شعورك.'); break;
    }
    case 'toggle-habit': {
      const habit = state.habits.find((item) => item.id === id);
      if (!habit) break;
      habit.logs = habit.logs || {};
      if (habit.logs[todayKey()]) delete habit.logs[todayKey()];
      else habit.logs[todayKey()] = true;
      saveState(); render(); break;
    }
    case 'delete-habit': {
      const habit = state.habits.find((item) => item.id === id);
      if (habit && window.confirm('حذف عادة «' + habit.title + '»؟')) {
        state.habits = state.habits.filter((item) => item.id !== id);
        saveState(); render(); toast('تم حذف العادة.'); 
      }
      break;
    }
    case 'choose-ambience': {
      state.settings.ambientSound = button.dataset.sound;
      saveState(); render(); toast('تم اختيار الصوت. اضغط تشغيل لبدئه.'); break;
    }
    case 'play-ambience': {
      playAmbientSound(state.settings.ambientSound, Number(state.settings.ambientVolume || 28) / 100)
        .then(() => toast('بدأ الصوت المحيطي.'))
        .catch((error) => toast(error.message || 'تعذر تشغيل الصوت.'));
      break;
    }
    case 'stop-ambience': stopAmbientSound(); toast('تم إيقاف الصوت.'); break;
    case 'print-monthly-report':
      downloadMonthlyReport(state, todayKey(), formatNumber);
      toast('تم تنزيل تقرير الشهر HTML. افتحه واختر طباعة / حفظ PDF.');
      break;
    case 'shift-task': {
      const task = state.tasks.find((item) => item.id === id);
      if (task && task.startTime) {
        const [hours, minutes] = task.startTime.split(':').map(Number);
        const total = Math.max(0, Math.min(23 * 60 + 45, hours * 60 + minutes + Number(button.dataset.delta)));
        task.startTime = String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
        saveState(); render(); toast('تم تعديل وقت المهمة.');
      }
      break;
    }
    case 'open-task': openTaskDialog(); break;
    case 'close-dialog': button.closest('dialog')?.close(); break;
    case 'toggle-task': toggleTask(id); break;
    case 'edit-task': openTaskDialog(state.tasks.find((task) => task.id === id)); break;
    case 'delete-task': {
      const task = state.tasks.find((item) => item.id === id);
      if (task && window.confirm(`حذف مهمة «${task.title}»؟`)) {
        state.tasks = state.tasks.filter((item) => item.id !== id);
        saveState(); render(); toast('حُذفت المهمة.');
      }
      break;
    }
    case 'toggle-focus': focusRunning ? pauseFocus() : startFocus(); break;
    case 'reset-focus': resetFocus(); break;
    case 'set-focus': setFocus(Number(button.dataset.value)); break;
    case 'quiet-offer': $('#quiet-offer-dialog').showModal(); break;
    case 'start-quiet': startQuiet(button.dataset.kind || 'breathing'); break;
    case 'stop-quiet': finishQuiet(false); break;
    case 'refresh-phrase': {
      const phrase = phrases[Math.floor(Math.random() * phrases.length)];
      const target = $('#calm-phrase');
      if (target) target.textContent = phrase;
      break;
    }
    case 'skip-rating': finishRating(true); break;
    case 'save-reflection': {
      const day = ensureToday();
      day.reflection = $('#reflection-input')?.value.trim() || '';
      saveState(); toast('حُفظت ملاحظتك لهذا اليوم.'); break;
    }

    case 'clear-data': {
      if (window.confirm('سيتم حذف المهام والتقييمات والسجل والإعدادات المحفوظة على هذا الجهاز. هل أنشأت نسخة احتياطية وتريد المتابعة؟')) {
        stopAmbientSound();
        cancelFocusNotification();
        setKeepAwake(false);
        if (timerInterval) clearInterval(timerInterval);
        if (quietInterval) clearInterval(quietInterval);
        timerInterval = null;
        quietInterval = null;
        quietEndAt = null;
        focusRunning = false;
        focusEndAt = null;
        localStorage.removeItem(STORAGE_KEY);
        state = defaultState();
        focusRemaining = state.settings.focusMinutes * 60;
        focusTotal = focusRemaining;
        state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
        activeTab = 'today';
        ensureToday();
        render();
        scheduleHomeWidgetSync();
        toast('حُذفت البيانات المحلية.');
      }
      break;
    }
  }
}

function setupEvents() {
  document.addEventListener('dragstart', (event) => {
    const item = event.target.closest('[data-map-task-id]');
    if (!item) return;
    draggedMapTaskId = item.dataset.mapTaskId;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', draggedMapTaskId);
    }
    item.classList.add('is-dragging');
  });
  document.addEventListener('dragend', (event) => {
    event.target.closest('[data-map-task-id]')?.classList.remove('is-dragging');
    draggedMapTaskId = null;
  });
  document.addEventListener('dragover', (event) => {
    if (event.target.closest('[data-map-task-id]')) event.preventDefault();
  });
  document.addEventListener('drop', (event) => {
    const target = event.target.closest('[data-map-task-id]');
    if (!target) return;
    event.preventDefault();
    const fromId = event.dataTransfer?.getData('text/plain') || draggedMapTaskId;
    const from = state.tasks.find((task) => task.id === fromId);
    const to = state.tasks.find((task) => task.id === target.dataset.mapTaskId);
    if (!from || !to || from === to) return;
    const oldTime = from.startTime;
    from.startTime = to.startTime;
    to.startTime = oldTime;
    draggedMapTaskId = null;
    saveState();
    render();
    toast('تم تبديل موضع المهمتين في خريطة اليوم.');
  });
  document.addEventListener('click', handleClick);
  document.addEventListener('submit', (event) => {
    if (event.target.id === 'task-form') {
      event.preventDefault();
      addTask(event.target);
    } else if (event.target.id === 'rating-form') {
      event.preventDefault();
      finishRating(false);
    } else if (event.target.id === 'moment-form') {
      event.preventDefault();
      addMoment();
    } else if (event.target.id === 'habit-form') {
      event.preventDefault();
      const title = $('#habit-title')?.value.trim();
      if (title) {
        state.habits.push({ id: uid(), title, createdAt: Date.now(), logs: {} });
        saveState(); render(); toast('أُضيفت العادة. خذها على مهل.');
      }
    } else if (event.target.id === 'backup-form') {
      processEncryptedBackup(event);
    }
  });
  document.addEventListener('click', (event) => {
    const rate = event.target.closest('[data-rate]');
    if (rate) {
      ratingValue = Number(rate.dataset.rate);
      $('#rating-dialog').querySelectorAll('[data-rate]').forEach((button) => button.classList.toggle('chosen', Number(button.dataset.rate) <= ratingValue));
      $('#rating-caption').textContent = ['','رضا قليل','رضا مقبول','رضا جيد','رضا كبير','رضا عالٍ'][ratingValue];
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'clock-keep-awake') {
      const enabled = event.target.checked;
      setKeepAwake(enabled).then((ok) => {
        if (!ok && enabled) {
          event.target.checked = false;
          toast('تعذر إبقاء الشاشة مضاءة على هذا الجهاز.');
        }
      });
      return;
    }
    const setting = event.target.dataset.setting;
    if (!setting) return;
    const value = event.target.type === 'checkbox' ? event.target.checked
      : ['focusMinutes', 'quietMinutes', 'ambientVolume'].includes(setting) ? Number(event.target.value)
      : event.target.value;
    if (setting === 'notifications' && value) {
      requestNotificationPermission().then((granted) => {
        state.settings.notifications = granted;
        saveState();
        render();
        toast(granted ? 'تم تفعيل إشعار انتهاء التركيز.' : 'لم تُمنح صلاحية الإشعارات؛ بقي المؤقت يعمل داخل التطبيق.');
      });
      return;
    }
    state.settings[setting] = value;
    saveState();
    if (setting === 'notifications' && !value) cancelFocusNotification();
    if (setting === 'ambientVolume') stopAmbientSound();
    if (setting === 'focusMinutes') {
      pauseFocus();
      focusRemaining = value * 60;
      focusTotal = focusRemaining;
      focusEndAt = null;
      state.focusTimer = { endAt: null, remainingSeconds: focusRemaining, totalSeconds: focusTotal };
      saveState();
    }
    render();
    toast('تم حفظ الإعداد.');
  });
  $('#import-file').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.name.toLowerCase().endsWith('.waqti')) openBackupDialog('import', file);
      else importData(file);
    }
    event.target.value = '';
  });
  $('#clock-fullscreen-dialog').addEventListener('close', () => {
    setKeepAwake(false);
    const toggle = $('#clock-keep-awake');
    if (toggle) toggle.checked = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopAmbientSound();
      return;
    }
    syncFocusTimer();
    syncQuietTimer();
    updateClock();
    if ($('#clock-fullscreen-dialog')?.open && $('#clock-keep-awake')?.checked) setKeepAwake(true);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      document.querySelectorAll('dialog[open]').forEach((dialog) => {
        if (dialog.id !== 'quiet-timer-dialog') dialog.close();
      });
    }
  });
}

setupDialogs();
setupEvents();
ensureToday();
render();
syncFocusTimer();
scheduleHomeWidgetSync();
setInterval(updateClock, 1000);
if (state.settings.notifications) scheduleFocusNotification(focusEndAt, true);
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined));
}
