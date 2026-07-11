import { computeRunCompletion } from './run-progress';

describe('computeRunCompletion', () => {
  it('returns null while documents are still outstanding', () => {
    expect(computeRunCompletion({ total: 3, done: 1, failed: 0 })).toBeNull();
    expect(computeRunCompletion({ total: 3, done: 1, failed: 1 })).toBeNull();
    expect(computeRunCompletion({ total: 3, done: 0, failed: 0 })).toBeNull();
  });

  it('returns completed when every document succeeded', () => {
    expect(computeRunCompletion({ total: 3, done: 3, failed: 0 })).toBe(
      'completed',
    );
    expect(computeRunCompletion({ total: 1, done: 1, failed: 0 })).toBe(
      'completed',
    );
  });

  it('returns completed for an empty run', () => {
    expect(computeRunCompletion({ total: 0, done: 0, failed: 0 })).toBe(
      'completed',
    );
  });

  it('returns partial when the run finished with failures', () => {
    expect(computeRunCompletion({ total: 3, done: 2, failed: 1 })).toBe(
      'partial',
    );
    expect(computeRunCompletion({ total: 2, done: 0, failed: 2 })).toBe(
      'partial',
    );
  });

  it('treats counter overshoot as finished', () => {
    expect(computeRunCompletion({ total: 2, done: 3, failed: 0 })).toBe(
      'completed',
    );
    expect(computeRunCompletion({ total: 2, done: 2, failed: 1 })).toBe(
      'partial',
    );
  });
});
