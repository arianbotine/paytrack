import { buildCorsOptions, parseCorsOrigins } from './cors.util';

describe('cors.util', () => {
  describe('parseCorsOrigins', () => {
    it('returns empty array when undefined or blank', () => {
      expect(parseCorsOrigins(undefined)).toEqual([]);
      expect(parseCorsOrigins('')).toEqual([]);
      expect(parseCorsOrigins('   ,  , ')).toEqual([]);
    });

    it('splits comma-separated origins and trims whitespace', () => {
      expect(
        parseCorsOrigins(
          ' https://paytrack-five.vercel.app , https://paytrack-six.vercel.app , '
        )
      ).toEqual([
        'https://paytrack-five.vercel.app',
        'https://paytrack-six.vercel.app',
      ]);
    });
  });

  describe('buildCorsOptions', () => {
    it('returns parsed allowlist in production when CORS_ORIGINS is configured', () => {
      const onMissing = vi.fn();
      const options = buildCorsOptions(
        true,
        'https://paytrack-five.vercel.app, https://paytrack-six.vercel.app',
        onMissing
      );

      expect(options.origin).toEqual([
        'https://paytrack-five.vercel.app',
        'https://paytrack-six.vercel.app',
      ]);
      expect(options.credentials).toBe(true);
      expect(onMissing).not.toHaveBeenCalled();
    });

    it('fails closed (origin: false) in production when CORS_ORIGINS is missing or empty', () => {
      const onMissing = vi.fn();
      const options = buildCorsOptions(true, undefined, onMissing);

      expect(options.origin).toBe(false);
      expect(onMissing).toHaveBeenCalledTimes(1);
    });

    it('permits dynamic origin in non-production environments', () => {
      const options = buildCorsOptions(false, undefined);

      expect(options.origin).toBe(true);
      expect(options.credentials).toBe(true);
    });
  });
});
