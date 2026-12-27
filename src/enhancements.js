import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const WaqtiWidget = registerPlugin('WaqtiWidget');
const FOCUS_NOTIFICATION_ID = 8416;
const BACKUP_ITERATIONS = 260000;

export function timelineMarkup(tasks, escapeHtml, formatNumber) {
  const scheduled = tasks.filter((task) => task.startTime && !task.completedAt).sort((a, b) => a.startTime.localeCompare(b.startTime));
  if (!scheduled.length) {
    return '<section class="section-card timeline-card"><div class="section-head"><div><span class="eyebrow">مساحة اليوم</span><h2>خطّك الزمني</h2><p>أضف وقتاً اختيارياً إلى أي مهمة لترى مساحات يومك.</p></div></div><div class="timeline-empty">يومك مرن… لا توجد أوقات محددة بعد.</div></section>';
  }
  const minuteOf = (time) => {
    const parts = String(time || '00:00').split(':').map(Number);
    return (parts[0] || 0) * 60 + (parts[1] || 0);
  };
  const hhmm = (mins) => String(Math.floor(mins / 60) % 24).padStart(2, '0') + ':' + String(mins % 60).padStart(2, '0');
  let previousEnd = null;
  const rows = [];
  for (const task of scheduled) {
    const start = minuteOf(task.startTime);
    const duration = Math.max(15, Math.min(240, Number(task.durationMinutes) || 30));
    if (previousEnd !== null && start > previousEnd) {
      const gap = start - previousEnd;
      rows.push('<div class="timeline-gap"><span></span><div><strong>مساحة حرة</strong><small>' + hhmm(previousEnd) + ' – ' + hhmm(start) + ' · ' + formatNumber(gap) + ' دقيقة لنفسك</small></div></div>');
    }
    const end = start + duration;
    const overlap = previousEnd !== null && start < previousEnd;
    rows.push('<article class="timeline-item' + (overlap ? ' timeline-overlap' : '') + '"><time>' + escapeHtml(task.startTime) + '</time><div class="timeline-marker"></div><div class="timeline-item-copy"><strong>' + escapeHtml(task.title) + '</strong><small>' + hhmm(start) + ' – ' + hhmm(end) + ' · ' + formatNumber(duration) + ' دقيقة' + (overlap ? ' · يوجد تداخل مع مهمة أخرى' : '') + '</small></div></article>');
    previousEnd = Math.max(previousEnd === null ? end : previousEnd, end);
  }
  return '<section class="section-card timeline-card"><div class="section-head"><div><span class="eyebrow">بإيقاعك</span><h2>خطّك الزمني</h2><p>المساحات الحرة جزء من اليوم وليست فراغاً يجب ملؤه.</p></div></div>' + rows.join('') + '</section>';
}

export function weeklySummaryMarkup(state, todayKey, formatNumber) {
  const base = new Date(todayKey + 'T12:00:00');
  const rows = [];
  let totalCompleted = 0;
  let totalQuiet = 0;
  const rated = [];
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date(base);
    date.setDate(base.getDate() - offset);
    const key = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
    const tasks = state.tasks.filter((task) => task.completedDate === key);
    const quiet = Number((state.days[key] || {}).quietMinutes) || 0;
    tasks.filter((task) => Number(task.satisfaction) > 0).forEach((task) => rated.push(Number(task.satisfaction)));
    totalCompleted += tasks.length;
    totalQuiet += quiet;
    rows.push({ label: new Intl.DateTimeFormat('ar-IQ', { weekday: 'short' }).format(date), count: tasks.length });
  }
  const average = rated.length ? rated.reduce((sum, value) => sum + value, 0) / rated.length : null;
  const max = Math.max(1, ...rows.map((row) => row.count));
  const bars = rows.map((row) => '<div class="week-bar"><div class="week-bar-track"><span style="height:' + Math.max(row.count ? 8 : 2, row.count / max * 100) + '%"></span></div><small>' + row.label + '</small><b>' + formatNumber(row.count) + '</b></div>').join('');
  return '<section class="section-card weekly-card"><div class="section-head"><div><span class="eyebrow">سبعة أيام بلا مقارنة</span><h2>مرآة الأسبوع</h2><p>نظرة تساعدك على ملاحظة إيقاعك، لا الحكم عليه.</p></div></div><div class="week-metrics"><div><strong>' + formatNumber(totalCompleted) + '</strong><small>إنجازات</small></div><div><strong>' + formatNumber(totalQuiet) + '</strong><small>دقائق سكون</small></div><div><strong>' + (average === null ? '—' : formatNumber(average) + ' / ٥') + '</strong><small>متوسط الرضا</small></div></div><div class="week-chart" aria-label="الإنجازات خلال الأيام السبعة">' + bars + '</div><p class="gentle-note">كل يوم له ظروفه. لا يلزم أن تكون الأيام متشابهة.</p></section>';
}

export function momentsMarkup(state, escapeHtml, dayLabel, formatNumber) {
  const moments = (Array.isArray(state.moments) ? state.moments : []).slice().sort((a, b) => b.createdAt - a.createdAt);
  const entries = moments.length ? moments.map((moment) => '<article class="moment-entry"><div class="moment-entry-head"><small>' + dayLabel(moment.date) + '</small><button class="icon-button small quiet-delete" data-action="delete-moment" data-id="' + escapeHtml(moment.id) + '" aria-label="حذف اللحظة">×</button></div><p>' + escapeHtml(moment.text) + '</p></article>').join('') : '<div class="empty-state"><span>✦</span><strong>دفترك يبدأ بلحظة واحدة</strong><p>دوّن فكرة أو موقفاً جميلاً أو أمراً تود تذكره.</p></div>';
  return '<section class="view inner-view moments-view"><div class="page-intro"><span class="eyebrow">أثر صغير يبقى</span><h1>دفتر اللحظات</h1><p>مساحة لكلماتك، خارج قوائم المهام.</p></div><section class="section-card moment-compose"><form id="moment-form"><label class="field-label" for="moment-text">ما اللحظة التي تريد الاحتفاظ بها؟</label><textarea id="moment-text" maxlength="500" rows="3" required placeholder="فكرة، امتنان، ذكرى، أو شيء تعلمته اليوم…"></textarea><button class="primary-button" type="submit">حفظ اللحظة</button></form></section><section class="section-card moments-list"><div class="section-head"><div><span class="eyebrow">دفترك الشخصي</span><h2>لحظاتك المحفوظة</h2></div><span class="count-chip">' + formatNumber(moments.length) + '</span></div>' + entries + '</section></section>';
}

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
async function deriveBackupKey(passphrase, salt, iterations) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function downloadEncryptedBackup(data, todayKey, passphrase) {
  if (!globalThis.crypto || !crypto.subtle) throw new Error('جهازك لا يدعم التشفير الآمن في هذه البيئة.');
  if (String(passphrase).length < 10) throw new Error('اجعل كلمة مرور النسخة عشرة أحرف على الأقل.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(passphrase, salt, BACKUP_ITERATIONS);
  const payload = { app: 'WAQTI', version: 2, exportedAt: new Date().toISOString(), data };
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  const fileData = { format: 'WAQTI-ENCRYPTED', version: 1, kdf: 'PBKDF2-SHA256', iterations: BACKUP_ITERATIONS, cipher: 'AES-256-GCM', salt: toBase64(salt), iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(encrypted)) };
  const blob = new Blob([JSON.stringify(fileData)], { type: 'application/vnd.waqti.backup+json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'waqti-encrypted-' + todayKey + '.waqti';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function readEncryptedBackup(file, passphrase) {
  if (!globalThis.crypto || !crypto.subtle) throw new Error('جهازك لا يدعم التشفير الآمن في هذه البيئة.');
  const input = JSON.parse(await file.text());
  if (input.format !== 'WAQTI-ENCRYPTED' || input.version !== 1 || input.cipher !== 'AES-256-GCM') throw new Error('هذا الملف ليس نسخة وقتي المشفرة.');
  const iterations = Number(input.iterations);
  if (!Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000) throw new Error('إعدادات تشفير النسخة غير صالحة.');
  const key = await deriveBackupKey(passphrase, fromBase64(input.salt), iterations);
  let decrypted;
  try {
    decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(input.iv) }, key, fromBase64(input.ciphertext));
  } catch {
    throw new Error('كلمة المرور غير صحيحة أو أن ملف النسخة تالف.');
  }
  const payload = JSON.parse(new TextDecoder().decode(decrypted));
  const imported = payload && payload.data;
  if (!payload || payload.app !== 'WAQTI' || !imported || !Array.isArray(imported.tasks) || typeof imported.days !== 'object' || !imported.settings) throw new Error('محتويات النسخة لا تطابق بيانات تطبيق وقتي.');
  return imported;
}

export async function requestNotificationPermission() {
  if (!Capacitor.isNativePlatform()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

export async function scheduleFocusNotification(endAt, enabled) {
  if (!enabled || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.cancel({ notifications: [{ id: FOCUS_NOTIFICATION_ID }] });
    const permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted' || endAt <= Date.now()) return;
    await LocalNotifications.schedule({ notifications: [{ id: FOCUS_NOTIFICATION_ID, title: 'وقتي', body: 'انتهى وقت التركيز. خذ لحظة هادئة.', schedule: { at: new Date(endAt), allowWhileIdle: true } }] });
  } catch (error) {
    console.warn('WAQTI notification scheduling unavailable', error);
  }
}

export async function cancelFocusNotification() {
  if (!Capacitor.isNativePlatform()) return;
  try { await LocalNotifications.cancel({ notifications: [{ id: FOCUS_NOTIFICATION_ID }] }); } catch { /* not scheduled */ }
}

export async function syncHomeWidget(data) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await WaqtiWidget.updateWidget({ intention: data.intention || '', taskOne: data.tasks[0] || '', taskTwo: data.tasks[1] || '', taskThree: data.tasks[2] || '' });
  } catch (error) {
    console.debug('WAQTI home widget is not available yet', error);
  }
}


let browserWakeLock = null;
export async function setKeepAwake(enabled) {
  if (Capacitor.isNativePlatform()) {
    try {
      await WaqtiWidget.setKeepAwake({ enabled: Boolean(enabled) });
      return true;
    } catch (error) {
      console.debug('WAQTI native keep-awake unavailable', error);
      return false;
    }
  }
  try {
    if (enabled && navigator.wakeLock && !browserWakeLock) {
      browserWakeLock = await navigator.wakeLock.request('screen');
      browserWakeLock.addEventListener('release', () => { browserWakeLock = null; });
    } else if (!enabled && browserWakeLock) {
      await browserWakeLock.release();
      browserWakeLock = null;
    }
    return !enabled || Boolean(browserWakeLock);
  } catch (error) {
    console.debug('WAQTI browser wake lock unavailable', error);
    return false;
  }
}
