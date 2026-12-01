/** The current time, injected so tests can pin the 24h boundary and "in the future" exactly. */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
