import type { Profile } from '@/data/planApi';

import { personalValues, readPersonal } from '../personal.logic';

const TODAY = '2026-12-17';
const EMPTY = { name: '', birthYear: '', sex: null, weightKg: '', heightCm: '' };
const full: Profile = { displayName: 'Minh', birthYear: 1990, sex: 'male', weightKg: 70.5, heightCm: 172 };

describe('personal fields', () => {
  it('saved data as typed text, and back unchanged', () => {
    const typed = { name: 'Minh', birthYear: '1990', sex: 'male', weightKg: '70,5', heightCm: '172' };
    expect(personalValues(full)).toEqual(typed);
    expect(readPersonal(personalValues(full), TODAY)).toEqual({ personal: full, errors: {} });
  });

  it('nothing saved is empty text, and empty text reads as null without an error', () => {
    expect(personalValues(null)).toEqual(EMPTY);
    expect(readPersonal(EMPTY, TODAY)).toEqual({
      personal: { displayName: null, birthYear: null, sex: null, weightKg: null, heightCm: null },
      errors: {},
    });
  });

  it('a long name is cut at 100 characters as the database counts them, never inside an emoji (A51)', () => {
    const name = (text: string) => readPersonal({ ...EMPTY, name: text }, TODAY).personal.displayName;
    expect(name('😀'.repeat(100))).toBe('😀'.repeat(100));
    expect(name('a' + '😀'.repeat(100))).toBe('a' + '😀'.repeat(99));
    expect(name('a'.repeat(101))).toBe('a'.repeat(100));
  });

  it.each([
    ['birthYear', '1920', '1919', 'birthYear'],
    ['birthYear', '2016', '2017', 'birthYear'],
    ['weightKg', '30', '29,9', 'weight'],
    ['weightKg', '200', '200,1', 'weight'],
    ['heightCm', '120', '119', 'height'],
    ['heightCm', '220', '221', 'height'],
  ] as const)('%s: %s is in, %s is out', (key, good, bad, code) => {
    expect(readPersonal({ ...EMPTY, [key]: good }, TODAY).errors).toEqual({});
    expect(readPersonal({ ...EMPTY, [key]: bad }, TODAY).errors).toEqual({ [key]: code });
  });
});
