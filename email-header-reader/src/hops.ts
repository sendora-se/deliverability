import type { Received } from './received.ts';
import type { Hop } from './report.ts';

interface Clock {
  /** The hop's place, counted from the newest. */
  index: number;
  /** In milliseconds since 1970. */
  time: number;
}

/**
 * The longest run of hops in which none is later than the next, the oldest first. Of runs that are
 * as long, it is the one that begins the latest, so one slow clock makes no hop look slow.
 */
function longestRun(clocks: readonly Clock[]): Clock[] {
  interface Link extends Clock {
    newer: Link | undefined;
  }
  // The latest hop that a run of each length can end with, going back from the newest hop.
  const ends: Link[] = [];
  for (const clock of clocks) {
    const length = ends.findLastIndex(({ time }) => time >= clock.time) + 1;
    ends[length] = { ...clock, newer: ends[length - 1] };
  }
  const run: Clock[] = [];
  for (let link = ends.at(-1); link !== undefined; link = link.newer) {
    run.push(link);
  }
  return run;
}

/** Turns the `Received` lines, the newest first, into hops, the oldest first. */
export function readHops(lines: readonly Received[], proven: number): Hop[] {
  const clocks = lines.flatMap(({ time }, index) => (time === null ? [] : [{ index, time }]));
  // The receiver's own clock decides, since the sender can write any number of lines below.
  const receivers = longestRun(clocks.filter(({ index }) => index < proven));
  const earliest = receivers[0]?.time ?? Infinity;
  const others = longestRun(
    clocks.filter(({ index, time }) => index >= proven && time <= earliest),
  );
  const agreed = [...others, ...receivers];

  let passed = 0;
  return lines
    .map((line, index) => ({ line, index }))
    .toReversed()
    .map(({ line: { helo, host, address, by, protocol, time }, index }) => {
      const previous = agreed[passed - 1];
      const next = agreed[passed];
      const agrees = next?.index === index;
      if (agrees) {
        passed += 1;
      }
      // It is ahead of a later hop that agrees, or else behind an earlier one.
      const nearest = next !== undefined && time !== null && time > next.time ? next : previous;
      const seconds = time === null || nearest === undefined ? null : (time - nearest.time) / 1000;
      return {
        helo,
        host,
        address,
        by,
        protocol,
        time: time === null ? null : new Date(time).toISOString(),
        delay: agrees ? seconds : null,
        clockOff: agrees ? null : seconds,
        isProven: index < proven,
      };
    });
}
