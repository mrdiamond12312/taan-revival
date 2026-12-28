import { DefaultNamingStrategy } from 'typeorm';

/** Columns only: `userName` is `user_name`. Tables are named in their entities. */
export class SnakeNamingStrategy extends DefaultNamingStrategy {
  override columnName(propertyName: string, customName?: string): string {
    return customName ?? propertyName.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}
