import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, retryAfterOf } from '../core/api';
import { waitText, WaitTimer } from './wait-timer';

describe('the wait after too many wrong passwords', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('counts down and ends', () => {
    const w = new WaitTimer();
    w.start(30, 'Ana@Example.org ');
    expect(w.left()).toBe(30);
    expect(w.holds('ana@example.org')).toBe(true);
    expect(w.holds('ben@example.org')).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(w.text()).toBe('20 seconds');
    vi.advanceTimersByTime(20_000);
    expect(w.left()).toBe(0);
    expect(w.holds('ana@example.org')).toBe(false);
  });

  it('ends on time after the computer slept', () => {
    const w = new WaitTimer();
    w.start(300, 'ana@example.org');
    vi.setSystemTime(Date.now() + 299_000);
    vi.advanceTimersByTime(250);
    expect(w.left()).toBe(1);
  });

  it('a new wait replaces the old one', () => {
    const w = new WaitTimer();
    w.start(30, 'a');
    w.start(60, 'a');
    vi.advanceTimersByTime(31_000);
    expect(w.left()).toBe(29);
    w.stop();
    expect(w.left()).toBe(0);
  });

  it('says the time in words', () => {
    expect([1, 30, 60, 245].map(waitText)).toEqual(['1 second', '30 seconds', '1 min 00 s', '4 min 05 s']);
  });

  it('reads the seconds from the server’s answer', () => {
    expect(retryAfterOf(new ApiError(429, 'Too many', { retryAfter: 30 }))).toBe(30);
    expect(retryAfterOf(new ApiError(429, 'Too many', {}))).toBe(0);
    expect(retryAfterOf(new ApiError(401, 'No', { retryAfter: 30 }))).toBe(0);
    expect(retryAfterOf(new Error('x'))).toBe(0);
  });
});
