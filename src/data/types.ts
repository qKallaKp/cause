export type VerdictKind =
  | 'provider' | 'mobile' | 'site' | 'ip' | 'cert'
  | 'service' | 'unknown' | 'ok' | 'local';
export type Tone = 'info' | 'warning' | 'danger' | 'violet' | 'teal' | 'neutral' | 'success';
export type Confidence = 'high' | 'medium' | 'low';
export type StepState = 'pending' | 'running' | 'done' | 'failed' | 'skipped';
export type GroupId = 'ok' | 'blocks' | 'local' | 'unknown';

export interface StepInfo { label: string; state: StepState; note?: string }
export interface TechRow { param: string; value: string; error?: boolean }

export interface Scenario {
  id: string;
  group: GroupId;
  navLabel: string;
  kind: VerdictKind;
  title: string;
  owner: string;
  confidence: Confidence;
  why: string;
  todo: string;
  vpn?: boolean;
  steps: StepInfo[];
  tech: TechRow[];
}

export const KIND_TONE: Record<VerdictKind, Tone> = {
  provider: 'info',
  mobile: 'warning',
  site: 'danger',
  ip: 'violet',
  cert: 'teal',
  service: 'neutral',
  unknown: 'neutral',
  ok: 'success',
  local: 'neutral'
};
