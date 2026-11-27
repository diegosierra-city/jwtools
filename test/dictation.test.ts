import { describe, expect, test } from 'bun:test';
import { mediaErrorIssue, recognitionErrorIssue } from '../src/lib/dictation';

describe('dictation errors', () => {
  test('distinguishes a blocked microphone from a missing device', () => {
    expect(mediaErrorIssue({ name: 'NotAllowedError' })).toBe('permission');
    expect(mediaErrorIssue({ name: 'SecurityError' })).toBe('permission');
    expect(mediaErrorIssue({ name: 'NotFoundError' })).toBe('device');
    expect(mediaErrorIssue({ name: 'NotReadableError' })).toBe('device');
    expect(mediaErrorIssue({ name: 'UnexpectedError' })).toBe('unknown');
  });

  test('maps speech recognition failures to actionable issues', () => {
    expect(recognitionErrorIssue('not-allowed')).toBe('permission');
    expect(recognitionErrorIssue('service-not-allowed')).toBe('service');
    expect(recognitionErrorIssue('audio-capture')).toBe('device');
    expect(recognitionErrorIssue('network')).toBe('network');
    expect(recognitionErrorIssue('language-not-supported')).toBe('unsupported');
  });

  test('does not treat silence or deliberate cancellation as failures', () => {
    expect(recognitionErrorIssue('no-speech')).toBeNull();
    expect(recognitionErrorIssue('aborted')).toBeNull();
  });
});
