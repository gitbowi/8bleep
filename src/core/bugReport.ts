import type { SourceType, WorkspaceTier } from '../types';

export const APP_VERSION = 'v0.0.1';
export const GITHUB_ISSUES_URL = 'https://github.com/gitbowi/Bleepforge/issues/new';

export interface BugReportContext {
  version?: string;
  isDesktop: boolean;
  platform: string;
  tier: WorkspaceTier;
  sourceType: SourceType;
  sampleRate?: number | null;
  userAgent?: string;
}

function formatTierLabel(tier: WorkspaceTier): string {
  if (tier === 'easy') return 'Beginner';
  if (tier === 'creator') return 'Creator';
  return 'Lab';
}

export function buildDebugInfoText(ctx: BugReportContext): string {
  const version = ctx.version || APP_VERSION;
  const runtime = ctx.isDesktop ? 'Desktop app (8bleep.exe)' : 'Browser / 8bleep.html';
  const sr = ctx.sampleRate ? `${ctx.sampleRate} Hz` : 'Not initialized yet';
  const lines = [
    `- App: 8bleep ${version}`,
    `- Runtime: ${runtime}`,
    `- Platform: ${ctx.platform || 'unknown'}`,
    `- Workspace mode: ${formatTierLabel(ctx.tier)}`,
    `- Audio source: ${ctx.sourceType}`,
    `- AudioContext sample rate: ${sr}`
  ];
  if (ctx.userAgent) {
    lines.push(`- User-Agent: ${ctx.userAgent}`);
  }
  return lines.join('\n');
}

export function buildBugReportUrl(ctx: BugReportContext): string {
  const debugBlock = buildDebugInfoText(ctx);
  const body = [
    '**What happened?**',
    'Describe the bug clearly here.',
    '',
    '**Steps to reproduce**',
    '1. ',
    '2. ',
    '',
    '**Environment (auto-filled by 8bleep)**',
    debugBlock
  ].join('\n');

  const params = new URLSearchParams({
    labels: 'bug',
    title: '[Bug] ',
    body
  });
  return `${GITHUB_ISSUES_URL}?${params.toString()}`;
}
