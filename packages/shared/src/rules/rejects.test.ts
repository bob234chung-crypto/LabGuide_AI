import { describe, expect, it } from 'vitest';
import type { Plan } from '../types.js';
import { emptyPlan } from './plan.js';
import { pageExample, practicalHint } from './guide.js';
import { answerBoxes, heuristicBoxReview, heuristicStageReview } from './quality.js';
import { notYetReply } from './tone.js';
import { detectPlanHazards } from './hazards.js';

function lightPlan(): Plan {
  const p = emptyPlan();
  p.theme.theme = 'light-needed';
  p.hypothesis = 'Light is needed to make starch.';
  p.variables = {
    independent: 'the light on the leaf',
    dependent: 'the starch colour',
    controlled: [
      { id: 'c1', text: 'same leaf' },
      { id: 'c2', text: 'same time' },
    ],
  };
  p.apparatus.selected = ['leaf', 'foil-strip', 'iodine-solution'];
  p.procedure = [
    { id: 's1', text: 'Cover part of the leaf with foil.' },
    { id: 's2', text: 'Leave the leaf in the light.' },
    { id: 's3', text: 'Test the leaf for starch.' },
  ];
  return p;
}

function pondPlan(): Plan {
  const p = emptyPlan();
  p.theme.theme = 'photosynthesis';
  p.hypothesis = 'If the lamp is closer, the pondweed makes more bubbles.';
  p.variables = {
    independent: 'lamp distance',
    dependent: 'bubbles',
    controlled: [
      { id: 'c1', text: 'same pondweed' },
      { id: 'c2', text: 'same water' },
    ],
  };
  p.apparatus.selected = ['pondweed', 'lamp', 'stopwatch'];
  return p;
}

describe('rejected answers', () => {
  it('does not pass plants like light, two changes, vague controls, dummy reasons or write what happened', () => {
    const light = lightPlan();
    light.hypothesis = 'plants like light';
    expect(heuristicBoxReview(light, answerBoxes(light, 'hypothesis')[0]).passed).toBe(false);

    const pond = pondPlan();
    pond.variables.independent = 'light and water';
    expect(heuristicBoxReview(pond, answerBoxes(pond, 'variables')[0]).passed).toBe(false);

    pond.variables.independent = 'lamp distance';
    pond.variables.controlled[0] = { id: 'c1', text: 'the weather is nice' };
    expect(heuristicBoxReview(pond, answerBoxes(pond, 'variables').find((b) => b.id === 'c1')!).passed).toBe(false);
    pond.variables.controlled[0] = { id: 'c1', text: 'keep things same' };
    expect(heuristicBoxReview(pond, answerBoxes(pond, 'variables').find((b) => b.id === 'c1')!).passed).toBe(false);

    const kit = lightPlan();
    kit.apparatus.selected = ['safety-goggles', 'bunsen-burner'];
    expect(heuristicStageReview(kit, 'apparatus').passed).toBe(false);

    const step = lightPlan();
    step.procedure[2] = { id: 's3', text: 'write what happened' };
    expect(heuristicBoxReview(step, answerBoxes(step, 'procedure').find((b) => b.id === 's3')!).passed).toBe(false);

    const reason = pondPlan();
    reason.apparatus.justifications.stopwatch = 'I like it';
    expect(heuristicBoxReview(reason, answerBoxes(reason, 'apparatus')[0]).passed).toBe(false);
  });

  it('still passes a simple on-topic idea with weak grammar', () => {
    const pond = pondPlan();
    pond.hypothesis = 'more light more bubbles';
    expect(heuristicStageReview(pond, 'hypothesis').passed).toBe(true);
    const light = lightPlan();
    light.hypothesis = 'I change the light on the leaf and look at the leaf';
    expect(heuristicStageReview(light, 'hypothesis').passed).toBe(true);
    expect(heuristicStageReview(lightPlan(), 'variables').passed).toBe(true);
    expect(heuristicStageReview(lightPlan(), 'procedure').passed).toBe(true);
  });

  it('uses this practical in Not yet lines and keeps hint 1 different from hint 2', () => {
    const light = lightPlan();
    light.hypothesis = 'plants like light';
    const q = heuristicBoxReview(light, answerBoxes(light, 'hypothesis')[0]).feedbackQuestions[0];
    expect(q).toMatch(/light|leaf|starch/i);
    expect(q).not.toMatch(/dependent variable|unit/i);
    const reply = notYetReply(q);
    expect(reply.startsWith('Not yet.')).toBe(true);
    expect(reply).not.toMatch(/\bGood\b/);

    const h1 = practicalHint(light, 'hypothesis', 1);
    const h2 = practicalHint(light, 'hypothesis', 2);
    expect(h1.questions.join(' ')).not.toBe(h2.questions.join(' '));
    expect(h1.questions.join(' ')).toMatch(/light|leaf/i);
    expect(h2.questions.join(' ')).toMatch(/starch|colour|leaf/i);

    const cv1 = practicalHint(light, 'variables', 1, { id: 'c1', kind: 'controlled' });
    const cv2 = practicalHint(light, 'variables', 2, { id: 'c1', kind: 'controlled' });
    expect(cv1.questions.join(' ')).toMatch(/same/i);
    expect(cv1.questions.join(' ')).not.toMatch(/dependent variable|unit/i);
    expect(cv2.questions.join(' ')).not.toBe(cv1.questions.join(' '));

    const proc = practicalHint(light, 'procedure', 2);
    expect(`${proc.text} ${proc.questions.join(' ')}`).toMatch(/hot water|Bunsen off/i);
    expect(`${proc.text} ${proc.questions.join(' ')}`).not.toMatch(/heat the alcohol with a flame/i);
  });

  it('gives each weak procedure step its own Not yet line and later-step hints', () => {
    const light = lightPlan();
    light.procedure = [
      { id: 's1', text: 'do the experiment and look at it' },
      { id: 's2', text: 'look at it again' },
      { id: 's3', text: 'write what happened' },
    ];
    const boxes = answerBoxes(light, 'procedure');
    const q1 = heuristicBoxReview(light, boxes[0]).feedbackQuestions[0];
    const q2 = heuristicBoxReview(light, boxes[1]).feedbackQuestions[0];
    const q3 = heuristicBoxReview(light, boxes[2]).feedbackQuestions[0];
    expect(heuristicBoxReview(light, boxes[0]).passed).toBe(false);
    expect(heuristicBoxReview(light, boxes[1]).passed).toBe(false);
    expect(heuristicBoxReview(light, boxes[2]).passed).toBe(false);
    expect(q1).toMatch(/covering part of the leaf/i);
    expect(q2).toMatch(/leaving the leaf in the light/i);
    expect(q3).toMatch(/testing the leaf for starch/i);
    expect(q2).not.toMatch(/covering part of the leaf/i);
    expect(q3).not.toMatch(/covering part of the leaf/i);
    expect(new Set([q1, q2, q3]).size).toBe(3);
    for (const q of [q1, q2, q3]) {
      const reply = notYetReply(q);
      expect(reply.startsWith('Not yet.')).toBe(true);
      expect(reply).not.toMatch(/\bGood\b/);
    }

    const s2h1 = practicalHint(light, 'procedure', 1, { id: 's2', kind: 'step' });
    const s2h2 = practicalHint(light, 'procedure', 2, { id: 's2', kind: 'step' });
    const s3h1 = practicalHint(light, 'procedure', 1, { id: 's3', kind: 'step' });
    const s3h2 = practicalHint(light, 'procedure', 2, { id: 's3', kind: 'step' });
    expect(s2h1.questions.join(' ')).not.toBe(s2h2.questions.join(' '));
    expect(s3h1.questions.join(' ')).not.toBe(s3h2.questions.join(' '));
    expect(`${s2h1.text} ${s2h1.questions.join(' ')}`).toMatch(/leaving the leaf in the light|after the first step/i);
    expect(`${s2h1.text} ${s2h1.questions.join(' ')} ${s2h2.text} ${s2h2.questions.join(' ')}`).not.toMatch(/covering part of the leaf/i);
    expect(`${s3h1.text} ${s3h1.questions.join(' ')}`).toMatch(/testing the leaf for starch|end of this test/i);
    expect(`${s3h1.text} ${s3h1.questions.join(' ')} ${s3h2.text} ${s3h2.questions.join(' ')}`).not.toMatch(/covering part of the leaf/i);
    expect(`${s3h2.text} ${s3h2.questions.join(' ')}`).toMatch(/hot water|Bunsen/i);
    expect(`${s3h2.text} ${s3h2.questions.join(' ')}`).not.toMatch(/heat the alcohol with a flame/i);
  });

  it('shows a page example for this practical, not the pondweed lamp sentence on the light practical', () => {
    expect(pageExample('light-needed')).toBe('Light is needed to make starch.');
    expect(pageExample('light-needed')).not.toMatch(/pondweed|lamp is closer/i);
    expect(pageExample('photosynthesis')).toMatch(/lamp|pondweed|bubbles/i);
  });

  it('still blocks alcohol plus a direct flame, and allows a hot water bath with the Bunsen off', () => {
    const p = lightPlan();
    p.procedure = [{ id: 's1', text: 'Heat the alcohol over a Bunsen burner.' }];
    expect(detectPlanHazards(p).some((b) => b.ruleId === 'ethanol_flame')).toBe(true);
    p.apparatus.selected = ['alcohol-tube', 'bunsen-burner', 'safety-goggles', 'leaf', 'foil-strip', 'iodine-solution'];
    p.procedure = [{ id: 's1', text: 'Warm the alcohol in a hot water bath with the Bunsen burner off.' }];
    expect(detectPlanHazards(p).some((b) => b.ruleId === 'ethanol_flame')).toBe(false);
  });
});
