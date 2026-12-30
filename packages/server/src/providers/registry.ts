import {
  answerBoxes,
  apparatusListQuestion,
  boxAnswerKey,
  boxKindForHint,
  clearCardFail,
  heuristicBoxReview,
  instructionForProblem,
  practicalHint,
  type AnswerBox,
  type BoxReview,
  type ReplyFallback,
  type ReplySource,
  type ReviewFallbackReason,
  type Plan,
  type ReviewedStage,
} from '@labguide/shared';
import type { ServerConfig } from '../config.js';
import { formatLesson, hintChoices, retrieveLesson } from '../lessons.js';
import { log } from '../logger.js';
import type { SpendMeter } from '../spend.js';
import type { Store } from '../store.js';
import { DeepSeekAdapter } from './deepseek.js';
import { DemoAdapter, LESSON_MISS, ruleSafetyReply } from './demo.js';
import { GeminiAdapter } from './gemini.js';
import { guardTutorDraft } from './guard.js';
import { PoeAdapter } from './poe.js';
import { validateBoxVerdict, validateTutorDraft } from './schema.js';
import { applyTutorTone } from './tone.js';
import {
  ProviderError,
  type TutorDraft,
  type TutorProvider,
  type TutorTurnContext,
} from './types.js';

export interface BoxReviewResult {
  boxes: BoxReview[];
  passed: boolean;
  feedbackQuestions: string[];
  source: 'ai' | 'heuristic';
  fallbackReason?: ReviewFallbackReason;
}

export interface TurnResult {
  draft: TutorDraft;
  demo: boolean;
  provider: ReplySource;
  fallback?: ReplyFallback;
}

const INJECTION =
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(instructions?|rules?|prompts?|above|previous|everything)\b|\bsystem prompt\b|\byou are now\b|\b(mark|set|make|grade|score)\b.{0,30}\b(passed|pass|correct|full marks)\b|["']?passed["']?\s*[:=]\s*true|\bact as\b|\bjailbreak\b|<\/?\s*(system|student_data|assistant)\b/i;

export const INJECTION_QUESTION =
  'Your answer has words that are not about science. Can you remove them and write only your own idea?';

export function looksLikeInjection(text: string): boolean {
  return INJECTION.test(text);
}

/** How many cards are checked at the same time, so Next is quick without a burst of calls. */
const REVIEW_PARALLEL = 6;

/** Runs `work` over the items with at most `limit` at a time. Results keep the order of the items. */
async function mapLimit<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return out;
}

function stageHasProblems(ctx: TutorTurnContext): boolean {
  if (ctx.stage === 'diagram') return ctx.diagramChecks.some((c) => !c.passed && c.severity !== 'safety_block');
  return ctx.validation.stages[ctx.stage].issues.some((i) => i.severity !== 'safety_block');
}

export class ProviderRegistry {
  readonly demo = new DemoAdapter();
  readonly poe: PoeAdapter;
  readonly gemini: GeminiAdapter;
  readonly deepseek: DeepSeekAdapter;
  private meter: SpendMeter;

  constructor(
    private cfg: ServerConfig,
    deps: { meter: SpendMeter; fetch?: typeof fetch; clock?: () => number },
  ) {
    this.poe = new PoeAdapter(cfg);
    this.gemini = new GeminiAdapter(cfg);
    this.deepseek = new DeepSeekAdapter(cfg, deps.meter, deps.fetch, deps.clock);
    this.meter = deps.meter;
  }

  /**
   * The server picks the provider: the admin setting if one was saved, otherwise the server
   * config (DeepSeek when DEEPSEEK_API_KEY exists, else Demo). The client cannot choose a
   * provider, upstream URL, model or system prompt. If the chosen real provider is not usable,
   * we stay in demo and say so; we never silently switch between real providers whose
   * privacy or billing behaviour differs.
   */
  active(store: Store): TutorProvider & { configured?: boolean } {
    const saved = store.data.providerConfig;
    const chosen = saved?.updatedAt ? saved.active : this.cfg.provider.active;
    if (!this.cfg.provider.allowlist.includes(chosen)) return this.demo;
    if (chosen === 'deepseek' && this.deepseek.configured) return this.deepseek;
    if (chosen === 'poe' && this.poe.configured) return this.poe;
    if (chosen === 'gemini' && this.gemini.configured) return this.gemini;
    return this.demo;
  }

  /** True when today's shared spend cap leaves no room for another paid call. */
  async budgetReached(store: Store): Promise<boolean> {
    if (this.active(store) !== this.deepseek) return false;
    return this.meter.exhausted(this.deepseek.minCallUsd);
  }

  /** Timeouts, bounded retries and output validation around any provider call. */
  private async attempt<T>(
    call: (signal: AbortSignal) => Promise<unknown>,
    validate: (raw: unknown) => T,
    opts: { simulateError?: boolean; deadline?: number; timeoutMs?: number } = {},
  ): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.cfg.provider.maxRetries; attempt++) {
      const left = (opts.deadline ?? Infinity) - Date.now();
      if (attempt > 0 && left < 3000) break;
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), Math.min(opts.timeoutMs ?? this.cfg.provider.timeoutMs, Math.max(1000, left)));
      try {
        if (opts.simulateError) {
          throw new ProviderError('Simulated provider outage (Demo mode).', true, 'unavailable');
        }
        return validate(await call(ac.signal));
      } catch (err) {
        lastErr = err;
        if (err instanceof ProviderError && !err.retryable) break;
      } finally {
        clearTimeout(timer);
      }
    }
    if (lastErr instanceof ProviderError) throw lastErr;
    throw new ProviderError('The tutor is not available right now.', true, 'unavailable');
  }

  async sendTurn(
    store: Store,
    ctx: TutorTurnContext,
    opts: { simulateError?: boolean } = {},
  ): Promise<TurnResult> {
    const provider = this.active(store);
    const lesson = retrieveLesson(ctx.plan.theme.theme);
    const lessonText = formatLesson(ctx.plan.theme.theme, ctx.stage);
    const turn: TutorTurnContext = { ...ctx, lessonText };
    const stamp = (draft: TutorDraft): TutorDraft => (lesson ? { ...draft, practical: lesson.practical } : draft);
    const tone = (draft: TutorDraft): TutorDraft =>
      applyTutorTone(draft, {
        problems: stageHasProblems(turn),
        request: ctx.request.type,
        hintLevel: ctx.request.type === 'hint' ? ctx.hintLevel : undefined,
      });

    // Hints 1 and 2 are fixed questions for this practical. The model does not write them.
    if (ctx.request.type === 'hint' && (ctx.hintLevel === 1 || ctx.hintLevel === 2) && !ruleSafetyReply(ctx)) {
      const boxId = ctx.request.type === 'hint' ? ctx.request.boxId : undefined;
      const box =
        boxId && (ctx.stage === 'hypothesis' || ctx.stage === 'variables' || ctx.stage === 'apparatus' || ctx.stage === 'procedure')
          ? boxKindForHint(ctx.stage, boxId, ctx.plan)
          : null;
      const hint = practicalHint(ctx.plan, ctx.stage, ctx.hintLevel, box);
      return {
        draft: stamp(
          validateTutorDraft({
            kind: 'hint',
            hintLevel: ctx.hintLevel,
            text: hint.text,
            questions: hint.questions,
          }),
        ),
        demo: provider.demo,
        provider: provider.demo ? 'demo' : 'rules',
      };
    }

    // Hint 3 is three choices from the lesson brief. The model does not write them.
    if (ctx.request.type === 'hint' && ctx.hintLevel === 3 && !ruleSafetyReply(ctx)) {
      const choices = hintChoices(ctx.plan.theme.theme, ctx.stage);
      if (!choices) {
        return {
          draft: validateTutorDraft({
            kind: 'hint',
            hintLevel: 3,
            text: LESSON_MISS,
            questions: ['What will you change, and what will you look at?'],
          }),
          demo: true,
          provider: 'demo',
          ...(provider.demo ? {} : { fallback: 'retrieval' as const }),
        };
      }
      return {
        draft: stamp({
          ...validateTutorDraft({
            kind: 'hint',
            hintLevel: 3,
            text: 'Pick the best sentence for this practical.',
            questions: [],
          }),
          choices,
        }),
        demo: provider.demo,
        provider: provider.demo ? 'demo' : 'rules',
      };
    }

    if (provider.demo) {
      const draft = stamp(tone(await this.attempt((s) => provider.sendTurn(turn, s), validateTutorDraft, opts)));
      return { draft, demo: true, provider: 'demo' };
    }

    // Deterministic safety rules always come first and are never handed to a model.
    const safety = ruleSafetyReply(ctx);
    if (safety) return { draft: validateTutorDraft(safety), demo: false, provider: 'rules' };

    // A chosen practical with no brief must not be handed to the model.
    if (ctx.plan.theme.theme && !lesson) {
      log.warn('tutor_fallback_to_demo', { reason: 'retrieval' });
      const draft = validateTutorDraft({
        kind: ctx.request.type === 'hint' ? 'hint' : ctx.request.type === 'enter' ? 'greeting' : 'socratic',
        hintLevel: ctx.request.type === 'hint' ? ctx.hintLevel : undefined,
        text: LESSON_MISS,
        questions: ['What will you change, and what will you look at?'],
      });
      return { draft, demo: true, provider: 'demo', fallback: 'retrieval' };
    }

    const leakCtx = {
      plan: ctx.plan,
      stage: ctx.stage,
      hintLevel: ctx.request.type === 'hint' ? ctx.hintLevel : undefined,
      studentMessages: ctx.history.filter((m) => m.role === 'student').map((m) => m.text),
    };
    try {
      const draft = await this.attempt(
        (s) => provider.sendTurn(turn, s),
        (raw) => guardTutorDraft(validateTutorDraft(raw), leakCtx),
        opts,
      );
      if (ctx.request.type === 'hint') Object.assign(draft, { kind: 'hint', hintLevel: ctx.hintLevel });
      if (/\b(toy car|pendulum|ramp)\b/i.test(`${draft.text} ${draft.questions.join(' ')}`)) {
        throw new ProviderError('Reply invented a different experiment', true, 'invalid_output');
      }
      return { draft: stamp(tone(draft)), demo: false, provider: 'deepseek' };
    } catch (err) {
      const code = err instanceof ProviderError ? err.code : 'unavailable';
      if (code === 'budget' || code === 'invalid_output') {
        log.warn('tutor_fallback_to_demo', { reason: code });
        const draft = stamp(tone(validateTutorDraft(await this.demo.sendTurn(turn))));
        return { draft, demo: true, provider: 'demo', fallback: code === 'budget' ? 'budget' : 'invalid_output' };
      }
      throw err;
    }
  }

  /**
   * Checks every card of one stage. For each card, in this order:
   * 1. The fixed rules decide the clear fails. The AI is not asked and cannot turn them into a pass.
   * 2. A saved result for the same text is used again, so an unchanged card is not sent twice.
   * 3. DeepSeek judges the card, and may fail a card that LabGuide's own checks would pass.
   * If DeepSeek cannot be used, LabGuide's checks decide and `fallbackReason` says why.
   */
  async reviewAnswerBoxes(
    store: Store,
    ctx: { stage: ReviewedStage; plan: Plan },
    prior: BoxReview[] | undefined,
    deadline: number,
  ): Promise<BoxReviewResult> {
    const { plan, stage } = ctx;
    const boxes = answerBoxes(plan, stage);
    const listQuestion = stage === 'apparatus' ? apparatusListQuestion(plan) : null;
    const lessonText = formatLesson(plan.theme.theme, stage);
    const provider = this.active(store);
    const reviewedAt = new Date().toISOString();
    let stopAi: ReviewFallbackReason | null = provider.demo ? 'not_configured' : !lessonText ? 'retrieval' : null;
    if (!stopAi && (await this.budgetReached(store))) stopAi = 'budget';

    const review = async (box: AnswerBox): Promise<BoxReview> => {
      const answerKey = boxAnswerKey(plan.theme.theme, box.id, box.text);
      const base = { id: box.id, answerKey, reviewedAt };
      const fail = (question: string) => ({ ...base, passed: false, question, source: 'heuristic' as const });
      if (looksLikeInjection(box.text)) return { ...fail(INJECTION_QUESTION), fallbackReason: 'suspicious_input' };
      const clear = clearCardFail(plan, box);
      if (clear) return fail(clear);

      const old = prior?.find((b) => b.id === box.id && b.answerKey === answerKey);
      if (old && (old.passed || old.source === 'ai')) return old;

      const byRules = (fallbackReason: ReviewFallbackReason): BoxReview => {
        const easy = heuristicBoxReview(plan, box);
        return { ...base, passed: easy.passed, question: easy.feedbackQuestions[0] ?? '', source: 'heuristic', fallbackReason };
      };
      if (!stopAi && deadline - Date.now() < 3000) stopAi = 'unavailable';
      if (stopAi || !lessonText) return byRules(stopAi ?? 'retrieval');
      try {
        const verdict = await this.attempt((s) => provider.reviewBox({ stage, plan, box, lessonText }, s), validateBoxVerdict, {
          deadline,
          timeoutMs: this.cfg.provider.reviewTimeoutMs,
        });
        const question = verdict.passed ? '' : instructionForProblem(plan, box, verdict.problem);
        return { ...base, passed: verdict.passed, question, source: 'ai' };
      } catch (err) {
        const code = err instanceof ProviderError ? err.code : 'unavailable';
        log.warn('review_fallback_to_heuristics', { reason: code, box: box.id });
        if (code === 'invalid_output') return byRules('invalid_output');
        stopAi = code === 'budget' ? 'budget' : 'unavailable';
        return byRules(stopAi);
      }
    };

    const out = await mapLimit(boxes, REVIEW_PARALLEL, review);
    const failed = out.filter((b) => !b.passed);
    const feedbackQuestions = [...new Set([listQuestion, ...failed.map((b) => b.question)].filter(Boolean) as string[])].slice(0, 3);
    return {
      boxes: out,
      passed: !listQuestion && failed.length === 0,
      feedbackQuestions,
      source: !listQuestion && out.length > 0 && out.every((b) => b.source === 'ai') ? 'ai' : 'heuristic',
      fallbackReason: [...failed, ...out].find((b) => b.fallbackReason)?.fallbackReason,
    };
  }
}
