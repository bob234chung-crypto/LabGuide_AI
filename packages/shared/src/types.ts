export type ThemeId =
  | 'photosynthesis'
  | 'enzyme'
  | 'dissolving'
  | 'insulation'
  | 'iodine-starch'
  | 'leaf-starch'
  | 'oxygen-plant'
  | 'light-needed'
  | 'chlorophyll-needed'
  | 'carbon-dioxide-needed'
  | 'custom';

export const PLAN_STAGES = [
  'theme',
  'hypothesis',
  'variables',
  'apparatus',
  'procedure',
  'safety',
  'summary',
] as const;
export type PlanStage = (typeof PLAN_STAGES)[number];
export type AppStage = PlanStage | 'diagram';

export const STAGE_TITLES: Record<PlanStage, string> = {
  theme: 'Theme',
  hypothesis: 'Hypothesis',
  variables: 'Variables',
  apparatus: 'Apparatus',
  procedure: 'Procedure',
  safety: 'Safety review',
  summary: 'Plan summary',
};

export interface TextCard {
  id: string;
  text: string;
}

export interface ThemeAnswer {
  theme: ThemeId | null;
  customTitle: string;
}

export interface VariablesAnswer {
  independent: string;
  dependent: string;
  controlled: TextCard[];
}

export interface ApparatusAnswer {
  selected: string[];
  justifications: Record<string, string>;
}

export interface SafetyAnswer {
  checklist: Record<string, boolean>;
}

export interface Plan {
  theme: ThemeAnswer;
  hypothesis: string;
  variables: VariablesAnswer;
  apparatus: ApparatusAnswer;
  procedure: TextCard[];
  safety: SafetyAnswer;
}

export type StageAnswer =
  | { stage: 'theme'; value: ThemeAnswer }
  | { stage: 'hypothesis'; value: string }
  | { stage: 'variables'; value: VariablesAnswer }
  | { stage: 'apparatus'; value: ApparatusAnswer }
  | { stage: 'procedure'; value: TextCard[] }
  | { stage: 'safety'; value: SafetyAnswer };

export type Severity = 'info' | 'hint' | 'safety_block';

export interface Issue {
  ruleId: string;
  stage: PlanStage;
  severity: Severity;
  /** Plain, short message. Hints are phrased as questions, never as answers. */
  message: string;
  /** For safety blocks: the hazard, then the safe alternative. */
  hazard?: string;
  alternative?: string;
  /** Optional pointer to the field or card the issue is about. */
  field?: string;
  /** True when this must be fixed before the stage counts as complete. */
  required?: boolean;
}

export interface StageValidation {
  stage: PlanStage;
  complete: boolean;
  issues: Issue[];
  /** Specific praise for things done well (used by the tutor templates). */
  praise: string[];
}

export interface PlanValidation {
  stages: Record<PlanStage, StageValidation>;
  safetyBlocks: Issue[];
  /** The highest stage the student may open (all earlier stages complete). */
  furthestUnlocked: PlanStage;
  canGenerateDiagram: boolean;
}

export interface ChecklistItem {
  id: string;
  text: string;
  /** Present only when a hazard rule makes this item necessary. */
  reason?: string;
}

/* ---------- Diagram ---------- */

export type DiagramMethod = 'canvas' | 'photo';

export interface SceneItem {
  id: string;
  apparatusId: string;
  x: number;
  y: number;
  rotation: number;
  label: string;
}

export interface Containment {
  childId: string;
  parentId: string;
}

export interface Connection {
  fromId: string;
  toId: string;
}

export interface LeaderLabel {
  itemId: string;
  text: string;
  anchor: { x: number; y: number };
}

export interface Scene {
  items: SceneItem[];
  containment: Containment[];
  connections: Connection[];
  labels: LeaderLabel[];
}

export interface DiagramCheck {
  ruleId: string;
  severity: Severity;
  passed: boolean;
  message: string;
  hazard?: string;
  alternative?: string;
  itemIds?: string[];
}

export interface Diagram {
  id: string;
  sessionId: string;
  version: number;
  method: DiagramMethod;
  scene: Scene;
  checks: DiagramCheck[];
  status: 'draft' | 'submitted';
  createdAt: string;
}

/* ---------- Apparatus library ---------- */

export interface SnapPoint {
  /** Where a contained child's bottom-centre sits, relative to the container's top-left. */
  x: number;
  y: number;
}

export interface Apparatus {
  id: string;
  name: string;
  /** Inner SVG markup in a viewBox of 0 0 width height. Static, first-party content. */
  svg: string;
  width: number;
  height: number;
  themes: ThemeId[];
  common?: boolean;
  /** Search keywords for the plan/diagram consistency rules. */
  measures?: string[];
  /** Measuring instruments need a justification in Stage 4. */
  measuring?: boolean;
  /** Which apparatus ids may be placed inside this one. */
  canContain?: string[];
  /** Snap point per child apparatus id, with a default for the rest. */
  containSnap?: { default: SnapPoint; [childApparatusId: string]: SnapPoint };
  /** Which apparatus ids this item may be connected to (for tubes). */
  canConnect?: string[];
  heatSource?: boolean;
  flammable?: boolean;
  gasCollector?: boolean;
  eyeProtection?: boolean;
  handProtection?: boolean;
  /** Corrosive solid or solution. The teacher handles it. */
  corrosive?: boolean;
  /** A step the teacher demonstrates. Students do not do it alone. */
  teacherDemo?: boolean;
  /** Relationship words used in announcements, e.g. "under" for a lamp target. */
  containVerb?: 'inside' | 'under' | 'on' | 'in';
  note?: string;
}

export interface ThemeInfo {
  id: ThemeId;
  title: string;
  blurb: string;
  note?: string;
  /** Theme-screen group heading. Themes with no group stay in the main list. */
  group?: string;
}

/* ---------- Tutor ---------- */

export type TutorReplyKind = 'socratic' | 'hint' | 'praise' | 'safety' | 'greeting';

/** Who wrote a tutor reply: the simulated demo tutor, the real AI, or LabGuide's own rules. */
export type ReplySource = 'demo' | 'deepseek' | 'rules';

/** Why a demo/template reply was shown while a real provider is active. */
export type ReplyFallback = 'budget' | 'invalid_output' | 'retrieval';

/** One hint-3 choice about this practical. A weak choice explains itself in `why`. */
export interface HintChoice {
  id: string;
  text: string;
  /** One sentence. Present only when this choice is a weak idea. */
  why?: string;
}

export interface TutorReply {
  id: string;
  role: 'tutor';
  kind: TutorReplyKind;
  text: string;
  questions: string[];
  hintLevel?: 1 | 2 | 3;
  stage: AppStage;
  demo: boolean;
  /** Missing on replies saved before real providers existed (they were all demo). */
  provider?: ReplySource;
  fallback?: ReplyFallback;
  /** Set on a card-check result: who judged the cards. The words themselves are LabGuide's. */
  checkedBy?: 'ai' | 'rules' | 'both';
  /** Hint 3 only: three short choices about this practical. Not sent for other replies. */
  choices?: HintChoice[];
  /** Set when this hint belongs to one answer card, not the whole stage. */
  boxId?: string;
  /**
   * Short practical name when a lesson brief was used.
   * The tutor panel may show "Using this practical: …".
   */
  practical?: string;
  createdAt: string;
}

export interface StudentMessage {
  id: string;
  role: 'student';
  text: string;
  stage: AppStage;
  createdAt: string;
}

export type ChatMessage = TutorReply | StudentMessage;

export type ChatRequest =
  | { type: 'message'; stage: AppStage; text: string }
  | { type: 'hint'; stage: AppStage; boxId?: string }
  | { type: 'check'; stage: AppStage }
  | { type: 'enter'; stage: AppStage };

/* ---------- Session ---------- */

export interface Session {
  id: string;
  ownerId: string;
  title: string;
  plan: Plan;
  currentStage: AppStage;
  diagramMethod: DiagramMethod | null;
  workingDiagram: Diagram | null;
  chat: ChatMessage[];
  hintLevels: Partial<Record<AppStage, number>>;
  /** Hint count for one card, keyed by `${stage}:${boxId}`. */
  boxHintLevels?: Partial<Record<string, number>>;
  /** Quality reviews that gate moving on. Missing on sessions created before gating existed. */
  stageReviews?: Partial<Record<ReviewedStage, StageReview>>;
  /**
   * Failed quality checks per stage. Stored on the server so a refresh does not reset it.
   * Editing an answer never decreases this count.
   */
  failedChecks?: Partial<Record<ReviewedStage, number>>;
  /** Example answers the student has chosen to open. Hidden until they click. */
  shownExamples?: Partial<Record<ReviewedStage, ShownExample>>;
  createdAt: string;
  updatedAt: string;
}

/** Stages whose answer quality is reviewed before the student may move past them. */
export type ReviewedStage = 'hypothesis' | 'variables' | 'apparatus' | 'procedure' | 'summary';

export type ReviewFallbackReason = 'not_configured' | 'budget' | 'unavailable' | 'invalid_output' | 'suspicious_input' | 'retrieval';

/** One small answer box. Hypothesis is a single box; later stages have one box per card. */
export type AnswerBoxKind = 'hypothesis' | 'independent' | 'dependent' | 'controlled' | 'justification' | 'step';

export interface AnswerBox {
  id: string;
  /** Plain name for the checker, such as "independent variable". */
  label: string;
  text: string;
  kind: AnswerBoxKind;
}

/** The check for one card. Shown on that card after the student presses Next. */
export interface BoxReview {
  id: string;
  passed: boolean;
  /** One guiding question when the card did not pass. Empty when it passed. */
  question: string;
  /** 'ai' = DeepSeek judged this card; 'heuristic' = LabGuide's fixed rules did. */
  source: 'ai' | 'heuristic';
  /** Set when the rules had to stand in for the AI check. Missing when a fixed rule decided on purpose. */
  fallbackReason?: ReviewFallbackReason;
  /** Fingerprint of this card's text. A result only counts while the text is unchanged. */
  answerKey: string;
  reviewedAt: string;
}

export interface StageReview {
  stage: ReviewedStage;
  passed: boolean;
  /** Socratic questions only. Never the answer. At most 3. */
  feedbackQuestions: string[];
  /** 'ai' = DeepSeek judged every card; 'heuristic' = LabGuide's fixed rules judged at least one. */
  source: 'ai' | 'heuristic';
  fallbackReason?: ReviewFallbackReason;
  /** Fingerprint of the answers that were reviewed. A review only counts while the answers are unchanged. */
  answerKey: string;
  reviewedAt: string;
  /** Per-card results for hypothesis, variables, apparatus and procedure. Summary has none. */
  boxes?: BoxReview[];
}

/** A sample answer for this student's topic. Shown only after they click the button. */
export interface ShownExample {
  text: string;
  /** True when Demo mode supplied this from a template (show the Demo badge). */
  demo: boolean;
}

export interface SessionSummary {
  id: string;
  title: string;
  theme: ThemeId | null;
  currentStage: AppStage;
  updatedAt: string;
  diagramVersions: number;
}

/* ---------- Provider / settings ---------- */

export type ProviderId = 'demo' | 'poe' | 'gemini' | 'deepseek';

export type ConnectionState =
  | 'demo_simulated'
  | 'demo_not_connected'
  | 'not_configured'
  | 'managed_by_school'
  | 'error';

export interface ProviderStatus {
  activeProvider: ProviderId;
  demoMode: boolean;
  poe: {
    state: ConnectionState;
    label: string;
    configuredOnServer: boolean;
  };
  gemini: {
    state: ConnectionState;
    label: string;
    configuredOnServer: boolean;
  };
  deepseek: {
    /** 'connected' only when the key exists on the server AND the health check passed. */
    state: 'connected' | 'configured_unreachable' | 'not_configured';
    label: string;
    configuredOnServer: boolean;
    model: string | null;
    /** Today's shared spending limit has been reached; the Demo tutor is used until tomorrow. */
    budgetReached: boolean;
    dailyCapUsd: number;
  };
  retentionDays: number;
  simulateErrors: boolean;
}

export interface Me {
  studentId: string;
  nickname: string;
}
