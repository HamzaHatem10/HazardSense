import { useCallback, useEffect, useState } from 'react';
import { Pause, Play, RefreshCw } from 'lucide-react';
import { AiStatus, Language } from '../types';
import { fetchAiHealth } from '../ai/safetyModel';

interface TrainingStatus {
  state: string;
  running?: boolean;
  epoch?: number;
  epochs?: number;
  batch?: number;
  batches?: number;
  etaText?: string;
  finishAt?: string;
  trainText?: string;
  bestMap50?: number | null;
  baselineMap50?: number | null;
  metrics?: { map50?: number | null; map5095?: number | null };
  message?: string;
  resumable?: boolean;
}

const STATE_TEXT: Record<string, { en: string; ar: string }> = {
  not_started: { en: 'Not started', ar: 'لم يبدأ' },
  starting: { en: 'Starting…', ar: 'جارٍ البدء…' },
  training: { en: 'Training', ar: 'قيد التدريب' },
  pausing: { en: 'Pausing after this epoch…', ar: 'سيتوقف بعد هذه الدورة…' },
  paused: { en: 'Paused', ar: 'متوقف مؤقتًا' },
  interrupted: { en: 'Stopped (can resume)', ar: 'توقف (يمكن الاستئناف)' },
  finished: { en: 'Finished', ar: 'اكتمل' },
  error: { en: 'Error', ar: 'خطأ' },
};

export function AiModelPanel({ lang }: { lang: Language }) {
  const ar = lang === 'ar';
  const [health, setHealth] = useState<AiStatus | null>(null);
  const [training, setTraining] = useState<TrainingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setHealth(await fetchAiHealth());
    try {
      const res = await fetch('/api/training/status');
      setTraining(res.ok ? await res.json() : null);
    } catch {
      setTraining(null);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = window.setInterval(refresh, 5000);
    return () => window.clearInterval(id);
  }, [refresh]);

  const act = async (action: 'pause' | 'resume') => {
    setBusy(true);
    try {
      const res = await fetch(`/api/training/${action}`, { method: 'POST' });
      const body = await res.json();
      setNotice(body.message ?? null);
    } catch {
      setNotice(ar ? 'تعذر الاتصال بخادم الذكاء الاصطناعي.' : 'Could not reach the AI server.');
    } finally {
      setBusy(false);
      refresh();
    }
  };

  const state = training?.state ?? 'not_started';
  const pct =
    training?.epochs && training.epoch
      ? Math.min(
          100,
          (((training.epoch - 1) + (training.batch ?? 0) / Math.max(1, training.batches ?? 1)) /
            training.epochs) *
            100
        )
      : state === 'finished'
        ? 100
        : 0;
  const canPause = !!training?.running && state === 'training';
  const canResume = !training?.running && state !== 'finished' && state !== 'pausing';
  const map50 = training?.metrics?.map50;

  return (
    <section className="rounded bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant shadow-sm p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-title text-[16px] font-semibold">
          {ar ? 'نموذج الذكاء الاصطناعي والتدريب' : 'AI Model & Fine-tuning'}
        </h2>
        <button
          type="button"
          onClick={refresh}
          aria-label="Refresh"
          className="p-1.5 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Inference server */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13px]">
        <span className="inline-flex items-center gap-2 font-medium">
          <span
            className={`w-2 h-2 rounded-full ${health?.online ? 'bg-compliant' : 'bg-severity-critical'}`}
          />
          {health?.online
            ? ar
              ? 'خادم الذكاء الاصطناعي يعمل'
              : 'AI server online'
            : ar
              ? 'خادم الذكاء الاصطناعي متوقف — شغّل ml\\server.cmd'
              : 'AI server offline — start ml\\server.cmd'}
        </span>
        {health?.online && (
          <>
            <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {ar ? 'النموذج' : 'Model'}: {health.weights}
            </span>
            <span className="font-mono text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {ar ? 'الجهاز' : 'Device'}: {health.device}
            </span>
          </>
        )}
      </div>

      {/* Training */}
      {health?.online && training && (
        <div className="flex flex-col gap-3 pt-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-[14px] font-semibold">
              {(STATE_TEXT[state] ?? { en: state, ar: state })[ar ? 'ar' : 'en']}
            </span>
            {training.epochs ? (
              <span className="font-mono text-[12px] tabular-nums">
                {ar ? 'الدورة' : 'Epoch'} {training.epoch}/{training.epochs} · {pct.toFixed(1)}%
              </span>
            ) : null}
          </div>

          <div
            className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full bg-light-primary transition-all" style={{ width: `${pct}%` }} />
          </div>

          <dl className="grid grid-cols-2 md:grid-cols-4 gap-3 text-[13px]">
            <div>
              <dt className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {ar ? 'الوقت المتبقي' : 'Time left'}
              </dt>
              <dd className="font-semibold tabular-nums">{state === 'finished' ? '—' : training.etaText ?? '…'}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {ar ? 'ينتهي تقريبًا' : 'Finishes around'}
              </dt>
              <dd className="font-semibold tabular-nums">
                {training.running && training.finishAt ? training.finishAt : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {ar ? 'مدة التدريب حتى الآن' : 'Trained so far'}
              </dt>
              <dd className="font-semibold tabular-nums">{training.trainText ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                mAP@0.5 ({ar ? 'الأفضل' : 'best'})
              </dt>
              <dd className="font-semibold tabular-nums">
                {map50 != null ? map50.toFixed(3) : '—'}
                {training.bestMap50 != null ? ` (${training.bestMap50.toFixed(3)})` : ''}
              </dd>
              {training.baselineMap50 != null && (
                <dd className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {ar ? 'النموذج الأصلي' : 'original model'}: {training.baselineMap50.toFixed(3)}
                </dd>
              )}
            </div>
          </dl>

          {training.message && (
            <p className="text-[12px] text-severity-critical font-mono break-all">{training.message}</p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canPause || busy}
              onClick={() => act('pause')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded border border-light-outline-variant dark:border-dark-outline-variant text-[13px] font-semibold disabled:opacity-40"
            >
              <Pause className="w-4 h-4" />
              {ar ? 'إيقاف مؤقت' : 'Pause'}
            </button>
            <button
              type="button"
              disabled={!canResume || busy}
              onClick={() => act('resume')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-light-primary text-light-on-primary text-[13px] font-semibold disabled:opacity-40"
            >
              <Play className="w-4 h-4" />
              {state === 'not_started' ? (ar ? 'بدء التدريب' : 'Start training') : ar ? 'استئناف' : 'Resume'}
            </button>
            {notice && <span className="text-[12px]">{notice}</span>}
          </div>
          <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {ar
              ? 'الإيقاف المؤقت ينتظر حفظ الدورة الحالية ثم يتوقف، لذا لا يضيع أي تقدم. يمكنك إغلاق الجهاز بعدها.'
              : 'Pause waits for the current epoch to be saved, then stops — no progress is lost. You can then shut the laptop down.'}
          </p>
        </div>
      )}
    </section>
  );
}
