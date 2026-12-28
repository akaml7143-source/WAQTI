const MOODS = [
  ['calm', 'هادئ'],
  ['balanced', 'متوازن'],
  ['energetic', 'نشيط'],
  ['rest', 'أحتاج استراحة'],
  ['scattered', 'مشتت']
];

export function moodCheckinMarkup(day) {
  const options = (stage, selected) => MOODS.map(([id, label]) =>
    '<button type="button" class="mood-choice ' + (selected === id ? 'selected' : '') +
    '" data-action="set-mood" data-stage="' + stage + '" data-mood="' + id + '">' + label + '</button>'
  ).join('');
  return '<section class="section-card mood-card">' +
    '<div class="section-head"><div><span class="eyebrow">وقفة مع نفسك</span><h2>كيف تشعر اليوم؟</h2><p>اختر وصفاً قريباً من حالك، دون حكم أو تقييم.</p></div><span class="mood-spark">◌</span></div>' +
    '<div class="mood-stage"><strong>بداية اليوم</strong><div class="mood-options">' + options('before', day.moodBefore || '') + '</div></div>' +
    '<div class="mood-stage"><strong>بعد إنجازك أو استراحتك</strong><div class="mood-options">' + options('after', day.moodAfter || '') + '</div></div>' +
    '<p class="gentle-note">ليس مطلوباً أن تتحسن حالتك؛ يكفي أن تلاحظ ما تشعر به.</p>' +
    '</section>';
}

export function dayMapMarkup(tasks, escapeHtml, formatNumber, todayKey) {
  const dayTasks = tasks.filter((task) => task.date === todayKey);
  const scheduled = dayTasks.filter((task) => task.startTime && !task.completedAt)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));
  const unscheduled = dayTasks.filter((task) => !task.startTime && !task.completedAt);
  const minuteOf = (time) => {
    const parts = String(time || '00:00').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  };
  const hhmm = (mins) => String(Math.floor(mins / 60) % 24).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  const rows = [];
  let previousEnd = 6 * 60;
  for (const task of scheduled) {
    const start = minuteOf(task.startTime);
    const duration = Math.max(15, Math.min(240, Number(task.durationMinutes) || 30));
    if (start > previousEnd) {
      rows.push('<div class="daymap-free"><span class="daymap-time">' + hhmm(previousEnd) + '</span><span class="daymap-line"></span><div><strong>وقت مفتوح</strong><small>' + formatNumber(start - previousEnd) + ' دقيقة مساحة لك</small></div></div>');
    }
    const overlap = start < previousEnd;
    rows.push('<article draggable="true" data-map-task-id="' + escapeHtml(task.id) + '" class="daymap-task ' + (overlap ? ' has-overlap' : '') + '">' +
      '<span class="daymap-time">' + escapeHtml(task.startTime) + '</span><span class="daymap-line"></span>' +
      '<div class="daymap-task-body"><strong>' + escapeHtml(task.title) + '</strong><small>' + hhmm(start + duration) + ' · ' + formatNumber(duration) + ' دقيقة' + (overlap ? ' · متداخلة' : '') + '</small>' +
      '<div class="daymap-actions"><button class="text-action" data-action="shift-task" data-id="' + escapeHtml(task.id) + '" data-delta="-15">− ١٥ د</button><button class="text-action" data-action="shift-task" data-id="' + escapeHtml(task.id) + '" data-delta="15">+ ١٥ د</button><button class="text-action" data-action="edit-task" data-id="' + escapeHtml(task.id) + '">تعديل</button></div></div></article>');
    previousEnd = Math.max(previousEnd, start + duration);
  }
  if (previousEnd < 22 * 60) {
    rows.push('<div class="daymap-free"><span class="daymap-time">' + hhmm(previousEnd) + '</span><span class="daymap-line"></span><div><strong>بقية اليوم متاحة</strong><small>حتى ٢٢:٠٠ · اتركها كما تحب</small></div></div>');
  }
  const noScheduled = !scheduled.length
    ? '<div class="empty-state"><span>◷</span><strong>لا توجد مواعيد محددة</strong><p>يمكنك إضافة وقت تقريبي لأي مهمة، أو ترك يومك مرناً.</p></div>'
    : rows.join('');
  const freeTasks = unscheduled.length
    ? '<section class="daymap-unscheduled"><div class="section-head"><div><span class="eyebrow">بلا وقت محدد</span><h2>مهام مرنة</h2></div><span class="count-chip">' + formatNumber(unscheduled.length) + '</span></div>' +
      unscheduled.map((task) => '<div class="daymap-unscheduled-item"><span>' + escapeHtml(task.title) + '</span><button class="text-action" data-action="edit-task" data-id="' + escapeHtml(task.id) + '">تحديد وقت</button></div>').join('') + '</section>'
    : '';
  return '<section class="view inner-view daymap-view"><div class="page-intro"><span class="eyebrow">مساحة اليوم من ٠٦:٠٠ إلى ٢٢:٠٠</span><h1>خريطة يومي</h1><p>خطّط لما تحتاجه فقط، واترك مساحات فارغة لا يلزم ملؤها.</p></div>' +
    '<section class="section-card daymap-card"><div class="section-head"><div><span class="eyebrow">إيقاع مرن</span><h2>المواعيد والمساحات</h2><p>اضغط تعديل لتغيير وقت المهمة أو مدتها.</p></div><span class="date-chip">' + formatNumber(scheduled.length) + ' مواعيد</span></div>' + noScheduled + '</section>' +
    freeTasks + '<button class="primary-button" data-action="open-task">＋ إضافة مهمة إلى اليوم</button></section>';
}

export function habitsMarkup(habits, todayKey, formatNumber) {
  const weekdayKeys = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayKey + 'T12:00:00');
    date.setDate(date.getDate() - (6 - index));
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  });
  const cards = habits.length ? habits.map((habit) => {
    const completed = Boolean(habit.logs && habit.logs[todayKey]);
    const weekly = weekdayKeys.filter((key) => habit.logs && habit.logs[key]).length;
    return '<article class="habit-row"><button class="habit-check ' + (completed ? 'checked' : '') + '" data-action="toggle-habit" data-id="' + habit.id + '" aria-label="تحديث العادة">' + (completed ? '✓' : '') + '</button><div class="habit-copy"><strong>' + escapeHtmlText(habit.title) + '</strong><small>' + (completed ? 'أُنجزت اليوم' : 'بلا استعجال، عندما يناسبك') + ' · ' + formatNumber(weekly) + ' من ٧ أيام هذا الأسبوع</small></div><button class="icon-button small quiet-delete" data-action="delete-habit" data-id="' + habit.id + '" aria-label="حذف العادة">×</button></article>';
  }).join('') : '<div class="empty-state"><span>✦</span><strong>ابدأ بعادة صغيرة واحدة</strong><p>مثل القراءة أو التعلم أو المشي أو وقت للذكر.</p></div>';
  return '<section class="view inner-view habits-view"><div class="page-intro"><span class="eyebrow">خطوات صغيرة بلطف</span><h1>العادات الصغيرة</h1><p>لا توجد سلاسل أو عقوبات. ضع علامة عندما تفعل العادة، واترك الأيام الأخرى تمر بسلام.</p></div>' +
    '<section class="section-card habit-add-card"><form id="habit-form"><label class="field-label" for="habit-title">ما العادة التي تود إضافتها؟</label><div class="habit-add-row"><input id="habit-title" maxlength="60" required placeholder="مثلاً: قراءة عشر صفحات"><button class="primary-button" type="submit">إضافة</button></div></form></section>' +
    '<section class="section-card habits-list"><div class="section-head"><div><span class="eyebrow">بإيقاعك</span><h2>عاداتك</h2></div><span class="count-chip">' + formatNumber(habits.length) + '</span></div>' + cards + '</section></section>';
}

function escapeHtmlText(value) {
  return String(value || '').replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[char]));
}

export function studioMarkup(settings) {
  const choices = [
    ['rain', 'مطر خفيف', 'صوت مطر اصطناعي هادئ'],
    ['stream', 'جدول ماء', 'ضجيج مائي ناعم مُولّد'],
    ['wind', 'نسيم', 'صوت هواء منخفض مُولّد']
  ];
  return '<section class="view inner-view studio-view"><div class="page-intro"><span class="eyebrow">مساحة هدوء اختيارية</span><h1>استوديو السكون</h1><p>أصوات محيطية مولّدة داخل التطبيق، تعمل دون ملفات أو اتصال بالإنترنت.</p></div>' +
    '<section class="section-card studio-card"><div class="section-head"><div><span class="eyebrow">أجواء طبيعية</span><h2>اختر ما يناسبك</h2><p>الصوت اختياري، ويمكنك الاستراحة في صمت دائماً.</p></div></div>' +
    '<div class="sound-options">' + choices.map(([id, title, detail]) => '<button class="sound-option ' + (settings.ambientSound === id ? 'selected' : '') + '" data-action="choose-ambience" data-sound="' + id + '"><span class="sound-icon">' + (id === 'rain' ? '☂' : id === 'stream' ? '≈' : '〰') + '</span><strong>' + title + '</strong><small>' + detail + '</small></button>').join('') + '</div>' +
    '<label class="field-label" for="ambient-volume">مستوى الصوت: ' + Number(settings.ambientVolume || 28) + '%</label><input id="ambient-volume" type="range" min="5" max="50" step="1" value="' + Number(settings.ambientVolume || 28) + '" data-setting="ambientVolume">' +
    '<div class="studio-controls"><button class="primary-button" data-action="play-ambience">تشغيل الصوت</button><button class="secondary-button" data-action="stop-ambience">إيقاف الصوت</button></div>' +
    '<p class="studio-note">هذه مؤثرات صوتية مُولّدة وليست تسجيلات طبيعية أصلية. لا يشغّل التطبيق أي صوت إلا بعد ضغطك على التشغيل.</p></section>' +
    '<section class="section-card studio-silent-card"><span class="eyebrow">بلا صوت</span><h2>مؤقت صامت</h2><p>يمكنك استخدام فاصل السكون واختيار «سكون صامت» أو تشغيل المؤقت دون أي صوت.</p><button class="secondary-button" data-action="quiet-offer">فتح فواصل السكون</button></section></section>';
}

export function barakahMarkup(day, tasks, quietMinutes, formatNumber) {
  const rated = tasks.filter((task) => Number(task.satisfaction) > 0);
  const average = rated.length ? rated.reduce((sum, task) => sum + Number(task.satisfaction), 0) / rated.length : null;
  const moodLabel = (id) => ({ calm:'هادئ', balanced:'متوازن', energetic:'نشيط', rest:'أحتاج استراحة', scattered:'مشتت' }[id] || 'لم يُسجل');
  const satisfiedTasks = rated.filter((task) => Number(task.satisfaction) >= 4).length;
  const description = average === null
    ? 'سجّل شعورك ورضاك عندما يناسبك؛ سيظهر هنا ملخص لطيف.'
    : average >= 4 ? 'كان الرضا حاضراً في عدد من إنجازاتك. احتفظ بما نفعك.'
    : average >= 3 ? 'لاحظ ما ساعدك وما أرهقك، وخذ منه ما يفيدك غداً.'
    : 'امنح نفسك فسحة. التقييم ملاحظة وليس حكماً على يومك.';
  return '<section class="section-card barakah-card"><div class="section-head"><div><span class="eyebrow">لا نقيس السرعة</span><h2>مؤشر البركة والتوازن</h2><p>ملامح اليوم وليست درجة أو ترتيباً.</p></div><span class="barakah-mark">✧</span></div>' +
    '<div class="barakah-grid"><div><small>شعور البداية</small><strong>' + moodLabel(day.moodBefore) + '</strong></div><div><small>شعور ما بعد اليوم</small><strong>' + moodLabel(day.moodAfter) + '</strong></div><div><small>رضا الإنجاز</small><strong>' + (average === null ? '—' : formatNumber(average) + ' / ٥') + '</strong></div><div><small>وقت السكون</small><strong>' + formatNumber(quietMinutes) + ' د</strong></div></div>' +
    '<p class="barakah-description">' + description + '</p><small class="barakah-footnote">' + formatNumber(satisfiedTasks) + ' إنجازات بتقييم رضا مرتفع · دون مقارنة بأيام أخرى</small></section>';
}

export function monthlyMemoryMarkup(state, todayKey, formatNumber) {
  const [year, month] = todayKey.split('-').map(Number);
  const tasks = state.tasks.filter((task) => task.completedDate && task.completedDate.startsWith(year + '-' + String(month).padStart(2, '0')));
  const days = Object.entries(state.days || {}).filter(([key]) => key.startsWith(year + '-' + String(month).padStart(2, '0')));
  const quiet = days.reduce((sum, [, day]) => sum + (Number(day.quietMinutes) || 0), 0);
  const moments = (state.moments || []).filter((moment) => moment.date && moment.date.startsWith(year + '-' + String(month).padStart(2, '0')));
  const title = new Intl.DateTimeFormat('ar-IQ', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  return '<section class="section-card monthly-memory-card"><div class="section-head"><div><span class="eyebrow">ذاكرة هذا الشهر</span><h2>' + title + '</h2><p>ما حدث يستحق التذكر، وليس المحاسبة.</p></div></div>' +
    '<div class="month-memory-grid"><div><strong>' + formatNumber(tasks.length) + '</strong><small>إنجازات محفوظة</small></div><div><strong>' + formatNumber(quiet) + '</strong><small>دقائق سكون</small></div><div><strong>' + formatNumber(moments.length) + '</strong><small>لحظات مكتوبة</small></div></div>' +
    '<button class="secondary-button" data-action="print-monthly-report">عرض تقرير الشهر للطباعة أو الحفظ PDF</button></section>';
}

export function moreMarkup() {
  const links = [
    ['harvest', 'حصاد اليوم', 'رضاك وإنجازاتك ومرآة الأسبوع', '✧'],
    ['moments', 'دفتر اللحظات', 'أفكارك وذكرياتك الشخصية', '✎'],
    ['history', 'ذاكرة الأيام', 'سجل الأيام والتقرير الشهري', '◷'],
    ['settings', 'الإعدادات', 'المظهر والخصوصية والتخصيص', '⚙']
  ];
  return '<section class="view inner-view more-view"><div class="page-intro"><span class="eyebrow">كل ما تحتاجه عند الطلب</span><h1>المزيد</h1><p>تبقى الأدوات الإضافية هنا حتى تبقى الصفحة الرئيسية هادئة.</p></div>' +
    links.map(([tab, title, desc, symbol]) => '<button class="more-link-card" data-tab="' + tab + '"><span>' + symbol + '</span><div><strong>' + title + '</strong><small>' + desc + '</small></div><b>←</b></button>').join('') + '</section>';
}

export function downloadMonthlyReport(state, todayKey, formatNumber) {
  const [year, month] = todayKey.split('-').map(Number);
  const monthKey = year + '-' + String(month).padStart(2, '0');
  const tasks = state.tasks.filter((task) => task.completedDate && task.completedDate.startsWith(monthKey));
  const days = Object.entries(state.days || {}).filter(([key]) => key.startsWith(monthKey));
  const quiet = days.reduce((sum, [, day]) => sum + (Number(day.quietMinutes) || 0), 0);
  const rated = tasks.filter((task) => Number(task.satisfaction) > 0);
  const avg = rated.length ? rated.reduce((sum, task) => sum + Number(task.satisfaction), 0) / rated.length : null;
  const title = new Intl.DateTimeFormat('ar-IQ', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
  const rows = tasks.map((task) => '<tr><td>' + escapeHtmlText(task.title) + '</td><td>' + task.completedDate + '</td><td>' + (task.satisfaction || '—') + '</td></tr>').join('');
  const html = '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>تقرير وقتي - ' + title + '</title><style>body{font-family:Tahoma,Arial,sans-serif;margin:32px;color:#1c3032;line-height:1.8}h1{color:#087f78}table{width:100%;border-collapse:collapse;margin-top:24px}td,th{border-bottom:1px solid #d7e2df;padding:9px;text-align:right}.summary{display:flex;gap:28px;flex-wrap:wrap;margin:22px 0}.summary div{padding:12px;background:#edf5f2;border-radius:12px}button{padding:10px 16px;border:0;border-radius:8px;background:#087f78;color:white;font-size:15px}@media print{button{display:none}body{margin:8mm}}</style><h1>وقتي | ذاكرة الشهر</h1><h2>' + title + '</h2><p>ملخص هادئ لما أنجزته وما خصصته للسكون.</p><div class="summary"><div>الإنجازات: ' + formatNumber(tasks.length) + '</div><div>دقائق السكون: ' + formatNumber(quiet) + '</div><div>متوسط الرضا: ' + (avg === null ? '—' : formatNumber(avg) + ' / ٥') + '</div><div>أيام محفوظة: ' + formatNumber(days.length) + '</div></div><table><thead><tr><th>المهمة</th><th>تاريخ الإنجاز</th><th>الرضا</th></tr></thead><tbody>' + rows + '</tbody></table><p>لا تقارن يوماً بآخر؛ لكل يوم ظروفه.</p><button onclick="window.print()">طباعة / حفظ PDF</button></html>';
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'waqti-month-' + monthKey + '.html';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

let ambienceContext = null;
let ambienceNodes = [];
export async function playAmbientSound(type = 'rain', volume = 0.28) {
  stopAmbientSound();
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) throw new Error('الصوت غير مدعوم في هذا الجهاز.');
  ambienceContext = new AudioContextClass();
  if (ambienceContext.state === 'suspended') await ambienceContext.resume();
  const context = ambienceContext;
  const seconds = 3;
  const buffer = context.createBuffer(1, context.sampleRate * seconds, context.sampleRate);
  const channel = buffer.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < channel.length; i += 1) {
    const white = Math.random() * 2 - 1;
    brown = (brown + 0.025 * white) / 1.025;
    channel[i] = type === 'wind' ? brown * 3.5 : white * 0.7 + brown * 1.5;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  if (type === 'rain') {
    filter.type = 'highpass'; filter.frequency.value = 420;
    gain.gain.value = Math.max(0.01, Math.min(0.5, volume)) * 0.32;
  } else if (type === 'stream') {
    filter.type = 'bandpass'; filter.frequency.value = 1200; filter.Q.value = 0.55;
    gain.gain.value = Math.max(0.01, Math.min(0.5, volume)) * 0.42;
  } else {
    filter.type = 'lowpass'; filter.frequency.value = 520;
    gain.gain.value = Math.max(0.01, Math.min(0.5, volume)) * 0.5;
  }
  source.connect(filter); filter.connect(gain); gain.connect(context.destination);
  source.start();
  ambienceNodes = [source, filter, gain];
  return true;
}
export function stopAmbientSound() {
  try {
    ambienceNodes[0]?.stop();
    ambienceNodes[0]?.disconnect();
    ambienceNodes[1]?.disconnect();
    ambienceNodes[2]?.disconnect();
    ambienceContext?.close();
  } catch { /* already stopped */ }
  ambienceNodes = [];
  ambienceContext = null;
}
