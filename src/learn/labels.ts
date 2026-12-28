import { clockLabel } from '../../vendor/learning/practice';
import type { Label } from '../../vendor/learning/model';
const en = {
  learn: 'Learn',
  recording: 'Recording',
  coptic: 'Coptic',
  english: 'English',
  arabic: 'Arabic',
  text: 'Text',
  horizontal: 'Hazzat',
  vertical: 'Vertical Hazzat',
  translations: 'Show translations',
  play: 'Play',
  pause: 'Pause',
  restart: 'Restart',
  back: 'Back 5 seconds',
  forward: 'Forward 5 seconds',
  seek: 'Playback position',
  rate: 'Playback speed',
  jump: 'Jump to',
  repeat: 'Practice section',
  stop: 'Stop practicing',
  custom: 'Select a part of the hymn',
  keyboardSeek: 'Use the left and right arrows to browse, Enter to seek, and Escape to follow the laser.',
  keyboard: 'Use the left and right arrows to move and Enter to select.',
  confirm: 'Repeat selection',
  change: 'Start over',
  cancel: 'Cancel',
  follow: 'Follow laser',
  pickStart: 'Select the first group or syllable.',
  pickEnd: 'Select the last group or syllable.',
  missingLink: 'This recording is unavailable with your current settings.',
  browse: 'Show available recordings',
  unavailable: 'No learning recordings available for the selected languages.',
  retry: 'Try again',
  buffer: 'Buffering…',
  error: 'Recording unavailable. Try again.',
  score: 'Some notation positions could not be displayed.',
  missing: 'This passage has no timing in this view.',
  noMatch: 'No shared position in this view.',
  skips: 'This recording skips this part.',
  next: 'Switch at next shared passage',
  previous: 'Switch at previous shared passage',
  keep: 'Keep listening',
};
const ar: typeof en = {
  learn: 'تعلّم',
  recording: 'التسجيل',
  coptic: 'قبطي',
  english: 'إنجليزي',
  arabic: 'عربي',
  text: 'نص',
  horizontal: 'هزّات',
  vertical: 'هزّات عمودية',
  translations: 'إظهار الترجمات',
  play: 'تشغيل',
  pause: 'إيقاف مؤقت',
  restart: 'العودة إلى البداية',
  back: 'رجوع ٥ ثوانٍ',
  forward: 'تقدّم ٥ ثوانٍ',
  seek: 'موضع التشغيل',
  rate: 'سرعة التشغيل',
  jump: 'انتقل إلى',
  repeat: 'تدرّب على مقطع',
  stop: 'إيقاف التدريب',
  custom: 'تحديد جزء من اللحن',
  keyboardSeek: 'استخدم السهمين الأيمن والأيسر للتنقل، ومفتاح الإدخال للانتقال إلى الموضع المحدد، ومفتاح Escape لمتابعة الليزر.',
  keyboard: 'استخدم السهمين الأيمن والأيسر للتنقل ومفتاح الإدخال للتحديد.',
  confirm: 'تكرار الجزء المحدد',
  change: 'تحديد جديد',
  cancel: 'إلغاء',
  follow: 'تتبّع الليزر',
  pickStart: 'اختر أول مجموعة هزّات أو مقطع صوتي.',
  pickEnd: 'اختر آخر مجموعة هزّات أو مقطع صوتي.',
  missingLink: 'هذا التسجيل غير متاح بالإعدادات الحالية.',
  browse: 'عرض التسجيلات المتاحة',
  unavailable: 'لا تتوفر تسجيلات للتعلّم باللغات المختارة.',
  retry: 'حاول مرة أخرى',
  buffer: 'جارٍ التحميل…',
  error: 'التسجيل غير متاح. حاول مرة أخرى.',
  score: 'تعذّر عرض بعض مواضع الهزّات.',
  missing: 'لا يوجد توقيت لهذا الجزء في هذا العرض.',
  noMatch: 'لا يوجد موضع مشترك في هذا العرض.',
  skips: 'هذا الجزء غير موجود في التسجيل الآخر.',
  next: 'الانتقال عند الجزء المشترك التالي',
  previous: 'الانتقال عند الجزء المشترك السابق',
  keep: 'متابعة الاستماع',
};
export function labels(rtl: boolean) {
  const number = (value: string | number) =>
    rtl
      ? String(value)
          .replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
          .replace('.', '٫')
      : String(value);
  return {
    ...(rtl ? ar : en),
    number,
    time: (ms: number) => number(clockLabel(ms)),
    rangeTime: (start: number, end: number) => {
      const precise = clockLabel(start) === clockLabel(end);
      const stamp = (ms: number) => clockLabel(ms) +
        (precise ? '.' + String(Math.floor(ms % 1000)).padStart(3, '0') : '');
      return number(stamp(start)) + ' – ' + number(stamp(end));
    },
    name: (label: Label) => (rtl && label.ar) || label.en,
  };
}
export type Words = ReturnType<typeof labels>;
