export type DictationIssue = 'unsupported' | 'insecure' | 'permission' | 'device' | 'network' | 'service' | 'unknown';

export function mediaErrorIssue(error: unknown): DictationIssue {
  const name = typeof error === 'object' && error !== null && 'name' in error ? String(error.name) : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'permission';
  if (['NotFoundError', 'DevicesNotFoundError', 'NotReadableError', 'TrackStartError', 'OverconstrainedError'].includes(name)) return 'device';
  return 'unknown';
}

export function recognitionErrorIssue(error: string): DictationIssue | null {
  if (error === 'aborted' || error === 'no-speech') return null;
  if (error === 'not-allowed') return 'permission';
  if (error === 'service-not-allowed') return 'service';
  if (error === 'audio-capture') return 'device';
  if (error === 'network') return 'network';
  if (error === 'language-not-supported') return 'unsupported';
  return 'unknown';
}
