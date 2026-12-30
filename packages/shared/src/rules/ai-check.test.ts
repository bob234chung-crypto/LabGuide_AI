import { describe, expect, it } from 'vitest';
import { emptyPlan } from './plan.js';
import { CARD_PROBLEMS, instructionForProblem } from './guide.js';
import { answerBoxes, clearCardFail, heuristicBoxReview } from './quality.js';
import { notYetReply } from './tone.js';
import type { AnswerBox, Plan, ThemeId } from '../types.js';

type Kind = AnswerBox['kind'];

function card(theme: ThemeId, kind: Kind, text: string, independent = ''): [Plan, AnswerBox] {
  const p = emptyPlan();
  p.theme.theme = theme;
  p.variables.independent = independent;
  if (kind === 'hypothesis') p.hypothesis = text;
  if (kind === 'independent') p.variables.independent = text;
  if (kind === 'dependent') p.variables.dependent = text;
  if (kind === 'controlled') p.variables.controlled = [{ id: 'c1', text }];
  if (kind === 'justification') {
    p.apparatus.selected = ['lamp'];
    p.apparatus.justifications = { lamp: text };
  }
  if (kind === 'step') p.procedure = [{ id: 's1', text }];
  const stage = kind === 'hypothesis' ? 'hypothesis' : kind === 'justification' ? 'apparatus' : kind === 'step' ? 'procedure' : 'variables';
  return [p, answerBoxes(p, stage).find((b) => b.kind === kind)!];
}

const clear = (...args: Parameters<typeof card>) => clearCardFail(...card(...args));

describe('clear fails, decided by the rules and never sent to the AI', () => {
  it.each<Parameters<typeof card>>([
    ['light-needed', 'independent', 'light and water'],
    ['photosynthesis', 'independent', 'temperature and light'],
    ['light-needed', 'controlled', 'keep things same', 'light'],
    ['light-needed', 'step', 'write what happened'],
    ['light-needed', 'justification', 'I like it'],
    ['light-needed', 'hypothesis', 'plants like light'],
    ['photosynthesis', 'hypothesis', 'Plants like light and water.'],
    ['light-needed', 'hypothesis', 'starch leaf light'],
    ['light-needed', 'hypothesis', 'leaf, starch, light, iodine'],
    ['light-needed', 'independent', 'starch leaf light'],
    ['light-needed', 'dependent', 'starch leaf light'],
    ['light-needed', 'step', 'starch leaf light'],
  ])('%s %s: %s', (...args) => {
    expect(clear(...args)).toBeTruthy();
    expect(heuristicBoxReview(...card(...args)).passed).toBe(false);
  });

  it('"the weather is nice" fails in every kind of card', () => {
    for (const kind of ['hypothesis', 'independent', 'dependent', 'controlled', 'justification', 'step'] as const) {
      expect(clear('light-needed', kind, 'the weather is nice', kind === 'controlled' ? 'light' : ''), kind).toBeTruthy();
    }
  });
});

describe('simple answers that the rules leave to the AI and pass without it', () => {
  it.each<Parameters<typeof card>>([
    ['light-needed', 'independent', 'light on the leaf (covered or not covered)'],
    ['light-needed', 'independent', 'with light and without light'],
    ['light-needed', 'independent', 'foil or no foil'],
    ['chlorophyll-needed', 'independent', 'the green part and the white part of the leaf'],
    ['iodine-starch', 'independent', 'starch or water on the tile'],
    ['enzyme', 'independent', 'hot or cold water'],
    ['dissolving', 'independent', 'stir or not stir'],
    ['carbon-dioxide-needed', 'independent', 'air with carbon dioxide and air without carbon dioxide'],
    ['photosynthesis', 'independent', 'lamp distance'],
    ['light-needed', 'dependent', 'starch colour'],
    ['light-needed', 'dependent', 'leaf starch colour'],
    ['photosynthesis', 'dependent', 'oxygen bubbles'],
    ['photosynthesis', 'hypothesis', 'if the carbon dioxide is needed for the photosynthesis rate increase'],
    ['photosynthesis', 'hypothesis', 'more light more bubbles'],
    ['light-needed', 'hypothesis', 'leaf no light no starch'],
    ['photosynthesis', 'hypothesis', 'the plant likes light so it makes more bubbles'],
    ['light-needed', 'controlled', 'same leaf', 'leaf in light or in dark'],
    ['light-needed', 'step', 'add iodine'],
    ['light-needed', 'justification', 'give light'],
  ])('%s %s: %s', (...args) => {
    expect(clear(...args)).toBeNull();
    expect(heuristicBoxReview(...card(...args)).passed).toBe(true);
  });

  it('still sees a second change when the kept thing is what the student changes', () => {
    expect(clear('light-needed', 'controlled', 'the light', 'light on the leaf (covered or not covered)')).toBeTruthy();
    expect(clear('photosynthesis', 'controlled', 'distance to lamp', 'distance of lamp')).toBeTruthy();
  });
});

describe('the words for a Not yet from the AI', () => {
  const THEMES: ThemeId[] = [
    'photosynthesis', 'enzyme', 'dissolving', 'insulation', 'iodine-starch', 'leaf-starch',
    'oxygen-plant', 'light-needed', 'chlorophyll-needed', 'carbon-dioxide-needed',
  ];
  it('is one instruction that starts with Not yet and has no praise, for every practical, card and problem', () => {
    for (const theme of THEMES) {
      for (const kind of ['hypothesis', 'independent', 'dependent', 'controlled', 'justification', 'step'] as const) {
        const [plan, box] = card(theme, kind, 'my own words here');
        for (const problem of [...CARD_PROBLEMS, undefined]) {
          const text = notYetReply(instructionForProblem(plan, box, problem));
          expect(text.startsWith('Not yet. '), text).toBe(true);
          expect(text.length, text).toBeGreaterThan(20);
          expect(text).not.toMatch(/\bgood\b/i);
        }
      }
    }
  });
});
