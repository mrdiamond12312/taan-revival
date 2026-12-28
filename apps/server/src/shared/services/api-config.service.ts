import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const EXAMPLE_JWT_SECRET = 'change-me-to-a-long-random-string';

@Injectable()
export class ApiConfigService {
  constructor(private readonly configService: ConfigService) {}

  get isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  get port(): number {
    return this.getNumber('PORT');
  }

  get documentationEnabled(): boolean {
    return this.getBoolean('ENABLE_DOCUMENTATION');
  }

  get databaseUrl(): string {
    return this.getString('DATABASE_URL');
  }

  get jwtSecret(): string {
    const secret = this.getString('JWT_SECRET');
    if (this.isProduction && (secret === EXAMPLE_JWT_SECRET || secret.length < 32)) {
      throw new Error('JWT_SECRET must be a random string of 32 characters or more in production');
    }
    return secret;
  }

  get allowedOrigins(): string[] {
    return this.getString('ALLOWED_ORIGINS').split(',');
  }

  /** Relative to the working folder, which is `apps/server` in development. */
  get mapsFolder(): string {
    return this.configService.get<string>('MAPS_FOLDER') ?? '../web/public/assets/maps';
  }

  /** Relative like `mapsFolder`. */
  get outfitsFile(): string {
    return (
      this.configService.get<string>('OUTFITS_FILE') ?? '../web/public/assets/outfits/index.json'
    );
  }

  private getNumber(key: string): number {
    const value = Number(this.getString(key));
    if (Number.isNaN(value)) throw new Error(`${key} environment variable is not a number`);
    return value;
  }

  private getBoolean(key: string): boolean {
    const value = this.getString(key);
    if (value !== 'true' && value !== 'false') {
      throw new Error(`${key} environment variable is not true or false`);
    }
    return value === 'true';
  }

  private getString(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) throw new Error(`${key} environment variable is not set`);
    return value;
  }
}
