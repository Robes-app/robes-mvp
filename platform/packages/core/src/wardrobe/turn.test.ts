import { describe, expect, it, vi } from 'vitest';
import {
  spinDone,
  TURN_IDLE,
  TURN_SPIN_MS,
  type TurnEvent,
  type TurnState,
  turnDegrees,
  turnNext,
  turnScale,
} from './turn';

function run(events: TurnEvent[]) {
  let state: TurnState = TURN_IDLE;
  const sent: (number | null)[] = [];
  for (const event of events) {
    const next = turnNext(state, event);
    state = next.state;
    sent.push(next.send);
  }
  return { state, sent };
}

describe('turnNext', () => {
  it('spins at the tap and sends one quarter', () => {
    const { state, sent } = run(['tap']);
    expect(sent).toEqual([90]);
    expect(turnDegrees(state)).toBe(90);
    expect(state.animate).toBe(true);
  });

  it('holds taps made while a turn is out, and sends them together once it lands', () => {
    const { state, sent } = run(['tap', 'tap', 'tap']);
    expect(sent).toEqual([90, null, null]);
    expect(turnDegrees(state)).toBe(270);
    const landed = turnNext(state, 'landed');
    expect(landed.send).toBe(180);
    // The turned photograph stands where the spun one stood: 90 is in it, 180 still on screen.
    expect(turnDegrees(landed.state)).toBe(180);
    expect(landed.state.animate).toBe(false);
  });

  it('settles at rest when the last turn lands', () => {
    const { state, sent } = run(['tap', 'landed']);
    expect(sent).toEqual([90, null]);
    expect(state).toEqual(TURN_IDLE);
  });

  it('sends nothing for a full turn of waiting taps', () => {
    const { state, sent } = run(['tap', 'tap', 'tap', 'tap', 'tap', 'landed']);
    expect(sent.at(-1)).toBeNull();
    expect(turnDegrees(state)).toBe(0);
  });

  it('spins back to the stored photograph when a turn fails', () => {
    const { state } = run(['tap', 'tap', 'failed']);
    expect(turnDegrees(state)).toBe(0);
    expect(state.animate).toBe(true);
  });
});

describe('turnScale', () => {
  const frame = { width: 400, height: 500 };

  it('leaves a photograph upright or upside down at its own size', () => {
    expect(turnScale(0, frame, { width: 4, height: 3 })).toBe(1);
    expect(turnScale(180, frame, { width: 4, height: 3 })).toBe(1);
  });

  it('turned a quarter, sizes it as the turned photograph will stand', () => {
    // 4:3 shows 400×300; turned it is 300×400, and a 3:4 photo contained shows 375×500.
    expect(turnScale(90, frame, { width: 4, height: 3 })).toBeCloseTo(1.25);
    // 3:4 shows 375×500; turned it is 500×375, and a 4:3 photo contained shows 400×300.
    expect(turnScale(270, frame, { width: 3, height: 4 })).toBeCloseTo(0.8);
  });

  it('without the photograph’s size, takes the scale that fits any', () => {
    expect(turnScale(90, frame, null)).toBeCloseTo(0.8);
  });
});

describe('spinDone', () => {
  it('waits out the rest of a spin, and not at all once it is over', async () => {
    vi.useFakeTimers();
    let done = false;
    void spinDone(1000, 1100).then(() => {
      done = true;
    });
    await vi.advanceTimersByTimeAsync(TURN_SPIN_MS - 101);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toBe(true);
    vi.useRealTimers();
    await expect(spinDone(0, 10_000)).resolves.toBeUndefined();
  });
});
