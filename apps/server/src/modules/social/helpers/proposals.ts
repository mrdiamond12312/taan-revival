/** As the community's public server has it. */
const LIFETIME = 2 * 60 * 1000;

/** Questions to players who are here, each from someone and good for a while. */
export class Proposals<T = undefined> {
  private readonly open = new Map<string, { askedAt: number; subject: T }>();

  add(from: string, to: string, subject: T): void {
    const now = Date.now();
    for (const [key, { askedAt }] of this.open) {
      if (now - askedAt > LIFETIME) this.open.delete(key);
    }
    this.open.set(`${from} ${to}`, { askedAt: now, subject });
  }

  /** What was asked, once. Undefined when it was not, or too long ago. */
  take(from: string, to: string): { subject: T } | undefined {
    const key = `${from} ${to}`;
    const found = this.open.get(key);
    this.open.delete(key);
    return found && Date.now() - found.askedAt <= LIFETIME ? found : undefined;
  }
}
