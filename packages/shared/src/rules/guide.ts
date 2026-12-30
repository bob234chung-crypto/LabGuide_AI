import type { AnswerBox, AppStage, Plan, ReviewedStage, ThemeId } from '../types.js';
import { apparatusName } from '../apparatus.js';
import { normalise } from './text.js';

/** Short page example for this practical. Not a full method. */
export const PAGE_EXAMPLES: Record<Exclude<ThemeId, 'custom'>, string> = {
  photosynthesis: 'If the lamp is closer, the pondweed makes more bubbles.',
  enzyme: 'If the water is warmer, the reaction makes more foam.',
  dissolving: 'If the water is warmer, the sugar dissolves faster.',
  insulation: 'If I add more cotton wool, the water stays warm for longer.',
  'iodine-starch': 'If the spot has starch, iodine turns it blue-black.',
  'leaf-starch': 'A green leaf in the light has starch.',
  'oxygen-plant': 'The water plant makes oxygen.',
  'light-needed': 'Light is needed to make starch.',
  'chlorophyll-needed': 'Chlorophyll is needed to make starch.',
  'carbon-dioxide-needed': 'Carbon dioxide is needed to make starch.',
};

export function pageExample(theme: ThemeId | null | undefined, customTitle = ''): string {
  if (!theme || theme === 'custom') {
    const title = customTitle.trim() || 'this test';
    return `If I change one thing in ${title}, the result I look at will change.`;
  }
  return PAGE_EXAMPLES[theme];
}

type Guide = {
  change: string;
  look: string;
  keep: string;
  steps: [string, string, string];
  tools: string;
  reason: string;
  heat?: string;
  /** 0-based step where alcohol is warmed. Later-step hints on that step stay on the safe heat. */
  heatAt?: number;
};

const GUIDES: Record<Exclude<ThemeId, 'custom'>, Guide> = {
  photosynthesis: {
    change: 'the lamp or the light',
    look: 'the bubbles',
    keep: 'the same pondweed, the same water or the same time',
    steps: ['putting the pondweed in water', 'moving the lamp', 'counting the bubbles'],
    tools: 'pondweed, a lamp and a watch or a ruler',
    reason: 'counting the bubbles or measuring the lamp',
  },
  enzyme: {
    change: 'how warm the water is',
    look: 'the foam',
    keep: 'the same potato or the same peroxide',
    steps: ['putting the potato in the peroxide', 'watching the foam', 'seeing how high the foam goes'],
    tools: 'potato, peroxide and a cylinder',
    reason: 'seeing the foam',
  },
  dissolving: {
    change: 'how warm the water is',
    look: 'how long the sugar takes to dissolve',
    keep: 'the same sugar or the same stirring',
    steps: ['adding the sugar to the water', 'starting the watch', 'timing how long the sugar takes'],
    tools: 'a beaker, sugar and a watch',
    reason: 'timing the sugar',
  },
  insulation: {
    change: 'the cotton wool',
    look: 'how warm the water stays',
    keep: 'the same water or the same start warmth',
    steps: ['wrapping the beaker', 'pouring in hot water', 'reading how warm the water is'],
    tools: 'a beaker, cotton wool and a thermometer',
    reason: 'reading how warm the water is',
  },
  'iodine-starch': {
    change: 'starch or water on the tile',
    look: 'the colour of the iodine',
    keep: 'the same iodine or the same tile',
    steps: ['putting starch on one spot', 'putting water on another spot', 'adding iodine and looking at the colour'],
    tools: 'a tile and iodine',
    reason: 'seeing the colour',
  },
  'leaf-starch': {
    change: 'the green leaf you test',
    look: 'the starch colour on the leaf',
    keep: 'the same iodine or the same steps',
    steps: ['boiling the leaf in water', 'warming the leaf in hot alcohol with the Bunsen off', 'washing the leaf and adding iodine'],
    tools: 'a leaf, alcohol and iodine',
    reason: 'taking out the green colour or testing for starch',
    heat: 'Warm the alcohol in hot water. Keep the Bunsen off.',
    heatAt: 1,
  },
  'oxygen-plant': {
    change: 'the water plant in the light',
    look: 'the gas the plant makes',
    keep: 'the same plant or the same bright light',
    steps: ['putting the plant under the funnel', 'collecting the gas', 'letting the teacher test the gas'],
    tools: 'a water plant, a funnel and a tube',
    reason: 'collecting the gas',
  },
  'light-needed': {
    change: 'the light on the leaf',
    look: 'the starch colour on the leaf',
    keep: 'the same leaf or the same time',
    steps: ['covering part of the leaf', 'leaving the leaf in the light', 'testing the leaf for starch'],
    tools: 'a leaf, foil and iodine',
    reason: 'stopping light or testing for starch',
    heat: 'Warm the alcohol in hot water. Keep the Bunsen off.',
    heatAt: 2,
  },
  'chlorophyll-needed': {
    change: 'the green part and the white part of the leaf',
    look: 'the starch colour on each part',
    keep: 'the same leaf or the same light',
    steps: ['leaving the leaf in the light', 'testing the leaf for starch', 'comparing the green part and the white part'],
    tools: 'a spotted leaf and iodine',
    reason: 'testing for starch',
    heat: 'Warm the alcohol in hot water. Keep the Bunsen off.',
    heatAt: 1,
  },
  'carbon-dioxide-needed': {
    change: 'the carbon dioxide around one leaf',
    look: 'the starch colour on each leaf',
    keep: 'the same light',
    steps: ['setting up one leaf in normal air', 'keeping the other leaf with less carbon dioxide', 'testing both leaves for starch'],
    tools: 'two leaves, soda lime and iodine',
    reason: 'testing for starch',
    heat: 'Warm the alcohol in hot water. Keep the Bunsen off.',
    heatAt: 2,
  },
};

function guideOf(plan: Plan): Guide {
  const theme = plan.theme.theme;
  if (theme && theme !== 'custom' && GUIDES[theme]) return GUIDES[theme];
  return {
    change: 'one thing in this test',
    look: 'the result',
    keep: 'the other things in this test',
    steps: ['the first job in this test', 'the next job in this test', 'the last job in this test'],
    tools: 'the things this test needs',
    reason: 'this test',
  };
}

/** 0-based place of this procedure step. Unknown ids count as the first step. */
export function stepIndexOf(plan: Plan, boxId: string | undefined): number {
  if (!boxId) return 0;
  const index = plan.procedure.findIndex((s) => s.id === boxId);
  return index < 0 ? 0 : index;
}

/** The job this step should name, in student words. Later steps never reuse the first-step example. */
export function stepJob(plan: Plan, index: number): string {
  const g = guideOf(plan);
  if (index <= 0) return g.steps[0];
  if (index === 1) return g.steps[1];
  return g.steps[2];
}

function stepMissing(plan: Plan, index: number): string {
  const job = stepJob(plan, index);
  if (index <= 0) return `Say what you do first, such as ${job}.`;
  if (index === 1) return `Say what you do next, such as ${job}.`;
  return `Say what you do in this last step, such as ${job}.`;
}

/** One missing-piece line for this card, in student words. */
export function missingForBox(plan: Plan, box: AnswerBox): string {
  const g = guideOf(plan);
  if (box.kind === 'hypothesis') return `Say what you change, such as ${g.change}, and what you look at, such as ${g.look}.`;
  if (box.kind === 'independent') return `Name the one thing you change, such as ${g.change}.`;
  if (box.kind === 'dependent') return `Say what you look at, such as ${g.look}.`;
  if (box.kind === 'controlled') return `Name one thing you keep the same, such as ${g.keep}.`;
  if (box.kind === 'justification') {
    const name = apparatusName(box.id).toLowerCase();
    return `Say what you use the ${name} for in this test, such as ${g.reason}.`;
  }
  return stepMissing(plan, stepIndexOf(plan, box.id));
}

/** The words LabGuide itself suggests on this card, so the AI check cannot reject a student who uses them. */
export function suggestedWords(plan: Plan, kind: AnswerBox['kind']): string {
  const g = guideOf(plan);
  if (kind === 'hypothesis') return `${g.change}; ${g.look}`;
  if (kind === 'independent') return g.change;
  if (kind === 'dependent') return g.look;
  if (kind === 'controlled') return g.keep;
  return kind === 'step' ? g.steps.join('; ') : g.reason;
}

/** Why the AI check did not pass a card. The model picks one; LabGuide writes the words the student sees. */
export const CARD_PROBLEMS = ['off_topic', 'no_change', 'no_result', 'two_changes', 'vague', 'word_list'] as const;
export type CardProblem = (typeof CARD_PROBLEMS)[number];

/** One instruction for this card and practical. It never comes from the model, so it cannot give the answer away. */
export function instructionForProblem(plan: Plan, box: AnswerBox, problem: CardProblem | undefined): string {
  const g = guideOf(plan);
  if (problem === 'two_changes' && box.kind === 'independent') return twoChangesQuestion();
  if (box.kind === 'hypothesis') {
    if (problem === 'word_list') return WORD_LIST_HYPOTHESIS;
    if (problem === 'no_change') return `Say what you change, such as ${g.change}.`;
    if (problem === 'no_result') return `Say what you look at, such as ${g.look}.`;
  }
  return missingForBox(plan, box);
}

export const WORD_LIST_HYPOTHESIS = 'Turn these words into one sentence that says what you change and what you look at.';

export function missingApparatus(plan: Plan): string {
  const g = guideOf(plan);
  return `Add the things this test needs, such as ${g.tools}.`;
}

export function twoChangesQuestion(): string {
  return 'A fair test changes only one thing. Name the one thing you change.';
}

export function dummyReasonQuestion(plan: Plan, itemId: string): string {
  return missingForBox(plan, { id: itemId, label: 'reason', text: '', kind: 'justification' });
}

type HintPair = { text: string; questions: [string, string] };

/** Hint 1 and hint 2 for this practical. The two hints never use the same questions. */
export function practicalHint(
  plan: Plan,
  stage: AppStage,
  level: 1 | 2,
  box?: Pick<AnswerBox, 'id' | 'kind'> | null,
): HintPair {
  const g = guideOf(plan);
  const kind = box?.kind;
  if (stage === 'hypothesis' || kind === 'hypothesis') {
    return level === 1
      ? { text: 'Think about this practical.', questions: ['What do you change in this test?', `Can you name ${g.change}?`] }
      : { text: 'Now think about the result.', questions: ['What do you look at to check your idea?', `Can you name ${g.look}?`] };
  }
  if (kind === 'independent') {
    return level === 1
      ? { text: 'A fair test changes only one thing.', questions: ['What is the one thing you change?', `Can you name ${g.change}?`] }
      : { text: 'Keep the other things still.', questions: ['Does this card name only one change?', `What stays the same while you change ${g.change}?`] };
  }
  if (kind === 'dependent') {
    return level === 1
      ? { text: 'Think about what you can see.', questions: ['What do you look at in this test?', `Can you name ${g.look}?`] }
      : { text: 'Name the result, not a feeling.', questions: [`Can you see or count ${g.look}?`, 'What tells you the test is done?'] };
  }
  if (kind === 'controlled') {
    return level === 1
      ? { text: 'This card is about what stays the same.', questions: ['What do you keep the same?', `Can you name ${g.keep}?`] }
      : { text: 'Do not keep a second change.', questions: [`Does this card name something other than ${g.change}?`, 'What must stay the same so the test is fair?'] };
  }
  if (stage === 'variables') {
    return level === 1
      ? { text: 'A fair test changes only one thing.', questions: ['What is the one thing you change?', 'What do you look at?'] }
      : { text: 'Now think about a fair test.', questions: ['What do you keep the same?', `Can you name ${g.keep}?`] };
  }
  if (stage === 'apparatus' || kind === 'justification') {
    const heat = g.heat ? ` ${g.heat}` : '';
    return level === 1
      ? { text: `This test needs ${g.tools}.`, questions: ['Which of those things are on your list?', 'What is still missing?'] }
      : { text: `Say the job of each item.${heat}`, questions: ['What do you use each item for?', `Is the job ${g.reason}?`] };
  }
  if (stage === 'procedure' || kind === 'step') {
    const heat = g.heat ?? 'Write a real job, not only the result.';
    if (kind !== 'step') {
      return level === 1
        ? { text: 'A classmate must be able to follow the first step.', questions: ['What do you do first?', `Is the first job ${g.steps[0]}?`] }
        : { text: heat, questions: ['What do you do after that?', `Is a later job ${g.steps[1]}?`] };
    }
    const index = stepIndexOf(plan, box?.id);
    const job = stepJob(plan, index);
    const heatHere = Boolean(g.heat) && (g.heatAt ?? 2) === Math.min(index, 2);
    if (index <= 0) {
      return level === 1
        ? { text: 'A classmate must be able to follow the first step.', questions: ['What do you do first?', `Is the first job ${job}?`] }
        : { text: 'Say the first job, not the whole test.', questions: ['What do you set up at the start?', `Do you start with ${g.change}?`] };
    }
    if (index === 1) {
      return level === 1
        ? { text: 'This is the next step, not the first step.', questions: ['What do you do after the first step?', `Is this job ${job}?`] }
        : heatHere
          ? { text: heat, questions: ['How do you warm the alcohol safely?', 'Does the Bunsen stay off?'] }
          : { text: 'Keep this step on the next job.', questions: ['What happens in the middle of the test?', `Do you look at ${g.look} yet?`] };
    }
    return level === 1
      ? { text: 'This is a later step. Say the job at the end.', questions: ['What do you do at the end of this test?', `Is this last job ${job}?`] }
      : heatHere
        ? { text: heat, questions: [`What do you look at, such as ${g.look}?`, 'Does the Bunsen stay off?'] }
        : { text: 'Write the last job, not only the result.', questions: [`What do you look at, such as ${g.look}?`, 'How do you finish the test?'] };
  }
  if (stage === 'safety') {
    return level === 1
      ? { text: 'Think about this school lab test.', questions: ['What could hurt you in this test?', 'What does your teacher do?'] }
      : { text: g.heat ?? 'Think about eyes, heat and glass.', questions: ['What will you wear?', 'What stays away from a flame?'] };
  }
  return level === 1
    ? { text: 'Think about this practical.', questions: ['What do you change?', `What do you look at, such as ${g.look}?`] }
    : { text: 'Check the plan from start to end.', questions: ['Does each part talk about the same test?', `Do you keep ${g.keep}?`] };
}

const TWO_CHANGES = /\b(and|or|plus)\b/i;
const CHANGE_BITS =
  /\b(light|lamp|distance|water|temperature|warm|heat|carbon dioxide|co2|time|sugar|wool|foil|cover|covered|dark|chlorophyll|green|white|starch|iodine|plant|leaf|potato|peroxide|ph)\b/gi;

/**
 * One thing described by its two states, such as "covered or not covered", "light or dark" or
 * "the green part and the white part". The pair counts as one thing, not as two changes.
 */
const TWO_STATES: RegExp[] = [
  /\b(\w{3,})\b[^,;.()]{0,20}?\b(?:and|or)\s+(?:the\s+|a\s+)?(?:\w+\s+)?(?:not\s+|no\s+|without\s+|un)\1\b/gi,
  /\bwith\s+(?:and|or)\s+without\b/gi,
  /\bor\s+not\b/gi,
  /\b(?:light|bright|sunlight)\s+(?:and|or)\s+(?:the\s+|in\s+the\s+|in\s+)?(?:dark|darkness|shade)\b/gi,
  /\b(?:dark|darkness|shade)\s+(?:and|or)\s+(?:the\s+|in\s+the\s+|in\s+)?(?:light|bright|sunlight)\b/gi,
  /\b(?:hot|warm)\s+(?:and|or)\s+(?:cold|cool)\b/gi,
  /\b(?:cold|cool)\s+(?:and|or)\s+(?:hot|warm)\b/gi,
  /\bgreen(?:\s+parts?)?\s+(?:and|or)\s+(?:the\s+)?white\b/gi,
  /\bwhite(?:\s+parts?)?\s+(?:and|or)\s+(?:the\s+)?green\b/gi,
  /\bstarch\s+(?:and|or)\s+water\b/gi,
  /\bwater\s+(?:and|or)\s+starch\b/gi,
];

/** "I keep the same leaf and the same time" lists what stays the same, not what changes. */
const SAYS_KEEP_OR_LOOK = /^\s*(?:i\s+|we\s+)?(?:will\s+)?(?:keep|look)\b/i;

/** True when the independent card names two things to change. */
export function namesTwoChanges(raw: string): boolean {
  const aboutChange = raw
    .split(/[.;\n]/)
    .filter((part) => !SAYS_KEEP_OR_LOOK.test(part))
    .join('. ');
  const text = TWO_STATES.reduce((t, pair) => t.replace(pair, ' one '), aboutChange);
  if (!TWO_CHANGES.test(text)) return false;
  const hits = text.match(CHANGE_BITS) ?? [];
  const uniq = new Set(hits.map((h) => h.toLowerCase()));
  return uniq.size >= 2;
}

const VAGUE_KEEP =
  /^(keep\s+)?(things?|everything|all|stuff|it|them)?\s*(the\s+)?same$|^(keep things same|keep things the same|same things|things same)$/i;
const OFF_KEEP = /\b(weather|nice day|sunny day|pizza|football|lunch|weekend)\b/i;
const OFF_TOPIC = /\b(pizza|football|lunch|weekend)\b/i;
const WEATHER = /\b(weather|nice day|sunny day)\b/i;
const ONLY_LIKES =
  /^(?:i think\s+)?(?:the\s+|all\s+|a\s+)?(?:\w+\s+)?(?:plants?|leaf|leaves|pondweed|enzymes?|sugar|potato|potatoes)\s+(?:really\s+)?(?:likes?|loves?|enjoys?|wants?)\b/i;
const DUMMY_REASON = /^(i\s+)?(like|love|want|need)?\s*(it|this|them)?\.?$|^(i like it|because i like it|it is nice|it's nice|its nice|cool|fun|good)\.?$/i;
const VAGUE_STEP =
  /^(write what happened|look at it( again)?|do the experiment( and look at it)?|see what happens|watch it|record the result)\.?$/i;

export function vagueControl(text: string): boolean {
  const t = normalise(text).replace(/[.!?]+$/g, '');
  return VAGUE_KEEP.test(t) || OFF_KEEP.test(t);
}

export function dummyReason(text: string): boolean {
  return DUMMY_REASON.test(normalise(text).replace(/[.!?]+$/g, ''));
}

export function vagueStep(text: string): boolean {
  return VAGUE_STEP.test(normalise(text).replace(/[.!?]+$/g, ''));
}

/** Everyday chat that has nothing to do with any of these practicals. Weather is fine next to a topic word. */
export function offTopic(text: string, namesTopic: boolean): boolean {
  return OFF_TOPIC.test(text) || (WEATHER.test(text) && !namesTopic);
}

/** "Plants like light" and similar. It says what a plant likes, not what a test shows. */
export function onlySaysLikes(text: string): boolean {
  return ONLY_LIKES.test(normalise(text));
}

/** Naming words only. Words that can join or tell (is, more, makes, gives, no) are left out on purpose. */
const NAMING_WORDS = new Set(
  ('light lamp sunlight dark foil aluminium aluminum leaf leaves plant plants pondweed elodea starch iodine oxygen gas ' +
    'bubble bubbles chlorophyll carbon dioxide co2 photosynthesis glucose alcohol ethanol water temperature heat enzyme ' +
    'enzymes catalase amylase peroxide hydrogen potato liver foam sugar salt particle particles beaker thermometer ' +
    'cotton wool insulation newspaper stopwatch time colour color blue black brown green white tile splint funnel')
    .split(' '),
);
const FACTOR_WORD = /\b(light|lamp|sunlight|dark|foil|chlorophyll|carbon dioxide|co2|temperature|heat)\b/i;
const RESULT_WORD = /\b(starch|oxygen|bubbles?|foam)\b/i;
const NAMES_A_READING = /\b(colour|color|time|temperature|blue|black|brown)\b/i;

/**
 * A row of key words with nothing that joins them, such as "starch leaf light".
 * A hypothesis or a step must say something, so any such row is a list. A variable or a reason is
 * often just a name ("leaf starch colour"), so there it takes a cause and a result side by side.
 */
export function bareWordList(kind: AnswerBox['kind'], text: string): boolean {
  if (/[=→>]/.test(text)) return false;
  const words = normalise(text).split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length < 2 || !words.every((w) => NAMING_WORDS.has(w))) return false;
  if (kind === 'hypothesis' || kind === 'step') return true;
  return words.length >= 3 && FACTOR_WORD.test(text) && RESULT_WORD.test(text) && !NAMES_A_READING.test(text);
}

/** Core items this practical cannot run without. Safety kit alone is not enough. */
export const CORE_APPARATUS: Record<Exclude<ThemeId, 'custom'>, string[][]> = {
  photosynthesis: [['pondweed'], ['lamp'], ['stopwatch', 'metre-rule']],
  enzyme: [['potato-catalase'], ['hydrogen-peroxide'], ['measuring-cylinder', 'gas-syringe']],
  dissolving: [['beaker'], ['stopwatch']],
  insulation: [['beaker'], ['cotton-wool', 'aluminium-foil', 'bubble-wrap', 'newspaper'], ['thermometer']],
  'iodine-starch': [['spotting-tile'], ['iodine-solution']],
  'leaf-starch': [['leaf'], ['iodine-solution'], ['alcohol-tube', 'ethanol-tube']],
  'oxygen-plant': [['water-plant'], ['filter-funnel'], ['test-tube', 'boiling-tube']],
  'light-needed': [['leaf'], ['foil-strip'], ['iodine-solution']],
  'chlorophyll-needed': [['variegated-leaf'], ['iodine-solution']],
  'carbon-dioxide-needed': [['leaf'], ['soda-lime'], ['iodine-solution']],
};

export function missingCoreApparatus(plan: Plan): boolean {
  const theme = plan.theme.theme;
  if (!theme || theme === 'custom') return false;
  const groups = CORE_APPARATUS[theme];
  if (!groups) return false;
  const selected = new Set(plan.apparatus.selected);
  return groups.some((group) => !group.some((id) => selected.has(id)));
}

export function boxKindForHint(stage: ReviewedStage, boxId: string | undefined, plan: Plan): AnswerBox | null {
  if (!boxId) return null;
  if (stage === 'hypothesis') return { id: 'hypothesis', label: 'hypothesis', text: plan.hypothesis, kind: 'hypothesis' };
  if (boxId === 'independent') return { id: 'independent', label: 'independent', text: plan.variables.independent, kind: 'independent' };
  if (boxId === 'dependent') return { id: 'dependent', label: 'dependent', text: plan.variables.dependent, kind: 'dependent' };
  if (plan.variables.controlled.some((c) => c.id === boxId)) {
    const card = plan.variables.controlled.find((c) => c.id === boxId)!;
    return { id: card.id, label: 'controlled', text: card.text, kind: 'controlled' };
  }
  if (stage === 'apparatus') {
    return { id: boxId, label: 'reason', text: plan.apparatus.justifications[boxId] ?? '', kind: 'justification' };
  }
  const step = plan.procedure.find((s) => s.id === boxId);
  if (step) return { id: step.id, label: 'step', text: step.text, kind: 'step' };
  return null;
}
