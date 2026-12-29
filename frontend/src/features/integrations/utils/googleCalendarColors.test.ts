import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  GOOGLE_CALENDAR_COLOR_OPTIONS,
  getContrastIconColor,
  getGoogleCalendarColorLabel,
  normalizeGoogleCalendarColor,
} from './googleCalendarColors.ts';

describe('googleCalendarColors', () => {
  it('expoe exatamente as 24 cores unicas da paleta oficial do Google Calendar', () => {
    assert.equal(GOOGLE_CALENDAR_COLOR_OPTIONS.length, 24);
    const hexes = GOOGLE_CALENDAR_COLOR_OPTIONS.map(option => option.hex);
    assert.equal(new Set(hexes).size, 24);
    for (const option of GOOGLE_CALENDAR_COLOR_OPTIONS) {
      assert.match(option.hex, /^#[0-9A-F]{6}$/);
      assert.ok(option.label.trim().length > 0);
    }
  });

  it('normaliza cores validas e descarta valores fora da paleta', () => {
    assert.equal(normalizeGoogleCalendarColor('#8e24aa'), '#8E24AA');
    assert.equal(normalizeGoogleCalendarColor('  #f6bf26 '), '#F6BF26');
    assert.equal(normalizeGoogleCalendarColor(null), null);
    assert.equal(normalizeGoogleCalendarColor(undefined), null);
    assert.equal(normalizeGoogleCalendarColor('#123456'), null);
  });

  it('retorna o rotulo em portugues para cores conhecidas', () => {
    assert.equal(getGoogleCalendarColorLabel('#8e24aa'), 'Uva');
    assert.equal(getGoogleCalendarColorLabel('#F6BF26'), 'Banana');
    assert.equal(getGoogleCalendarColorLabel('#000000'), null);
    assert.equal(getGoogleCalendarColorLabel(null), null);
  });

  it('calcula cor de icone com contraste adequado para tons claros e escuros', () => {
    assert.equal(getContrastIconColor('#F6BF26'), '#1A1A1A');
    assert.equal(getContrastIconColor('#E4C441'), '#1A1A1A');
    assert.equal(getContrastIconColor('#B39DDB'), '#1A1A1A');
    assert.equal(getContrastIconColor('#8E24AA'), '#FFFFFF');
    assert.equal(getContrastIconColor('#0B8043'), '#FFFFFF');
    assert.equal(getContrastIconColor('#3F51B5'), '#FFFFFF');
  });
});
