/**
 * How a boomerang flies in a wind of `full` or more, in three parts that each have a formula, so that
 * players can work it out. In less wind it flies between this and the plain arc of other weapons, by
 * the share of `full` there is: the turn grows with the wind, without a wind where it starts.
 * 1. It rises as if there were no wind: to its top when thrown against it, and for the share `rise` of
 *    that time when thrown with it.
 * 2. The wind catches it: it goes around a circle of `radius` pixels, no faster or slower, until it
 *    heads where the wind blows to, `exit` degrees below level. That is a hairpin against the wind, and
 *    a loop with it.
 * 3. It glides away without falling any faster, while the wind pushes it along with `push` pixels per
 *    second squared for each wind, so that it flattens out.
 *
 * In Mobi Army Tarzan's boomerang is pulled back from its top on; the curl is the user's drawing. All
 * numbers are estimates.
 */
export type TCurl = {
  full: number;
  rise: number;
  radius: number;
  exit: number;
  push: number;
  /** What a full curl does to the damage of a hit after it: the reward for whoever masters it. */
  bonus: number;
};

type TVector = { x: number; y: number };

/** Where it is after so many seconds, and when it has turned. Downwards is positive, as everywhere. */
export const curlAway = (
  start: TVector,
  speed: TVector,
  wind: number,
  gravity: number,
  { rise, radius, exit, push }: TCurl,
): { turnedAt: number; positionAt: (seconds: number) => TVector } => {
  const riseTime = (Math.max(0, -speed.y) / gravity) * (speed.x * wind > 0 ? rise : 1);
  const riseTo = (seconds: number): TVector => ({
    x: start.x + speed.x * seconds,
    y: start.y + speed.y * seconds + (gravity * seconds ** 2) / 2,
  });
  const caught = riseTo(riseTime);
  const speedY = speed.y + gravity * riseTime;
  const pace = Math.max(1, Math.hypot(speed.x, speedY));

  const side = Math.sign(wind);
  const exitRadians = (exit * Math.PI) / 180;
  const heading = Math.atan2(speedY, speed.x);
  const leaving = Math.atan2(Math.sin(exitRadians), Math.cos(exitRadians) * side);
  // Up and over when the wind blows to the right, and the mirror image when it blows to the left.
  const circle = 2 * Math.PI;
  const turn = ((((heading - leaving) * side) % circle) + circle) % circle;
  const turnTo = (turned: number): TVector => {
    const now = heading - side * turned;
    return {
      x: caught.x + side * radius * (Math.sin(heading) - Math.sin(now)),
      y: caught.y - side * radius * (Math.cos(heading) - Math.cos(now)),
    };
  };
  const turnTime = (turn * radius) / pace;
  const left = turnTo(turn);

  const positionAt = (seconds: number): TVector => {
    if (seconds <= riseTime) return riseTo(seconds);
    const turning = seconds - riseTime;
    if (turning <= turnTime) return turnTo((turning * pace) / radius);
    const gliding = turning - turnTime;
    return {
      x: left.x + pace * Math.cos(leaving) * gliding + (push * wind * gliding ** 2) / 2,
      y: left.y + pace * Math.sin(leaving) * gliding,
    };
  };
  return { turnedAt: riseTime + turnTime, positionAt };
};
