// One rep = bend up to the target, then straighten again.
export const REACH_MARGIN = 5; // degrees short of the target that still counts
export const STRAIGHT = 20; // below this the leg counts as straightened

export const newSession = () => ({ reps: 0, max: 0, atTarget: false });

export function addReading(session, angle, target) {
  let { reps, atTarget } = session;
  let reached = false;
  if (!atTarget && angle >= target - REACH_MARGIN) {
    atTarget = true;
    reached = true;
  } else if (atTarget && angle < Math.min(STRAIGHT, target - REACH_MARGIN)) {
    atTarget = false;
    reps += 1;
  }
  return { reps, atTarget, reached, max: Math.max(session.max, angle) };
}
