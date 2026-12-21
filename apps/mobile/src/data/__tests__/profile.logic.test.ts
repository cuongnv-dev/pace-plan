import type { Profile } from '../planApi';
import { NO_PROFILE, notKnown, profileChanges } from '../profile.logic';

const an: Profile = { displayName: 'An', birthYear: 1990, sex: 'female', weightKg: 58.5, heightCm: 165 };

describe('profileChanges', () => {
  it('names only what differs from what is stored, an emptied field as null', () => {
    expect(profileChanges({ ...an, weightKg: 60, displayName: null }, an)).toEqual({ weightKg: 60, displayName: null });
    expect(profileChanges(an, an)).toEqual({});
    expect(profileChanges(an, NO_PROFILE)).toEqual(an);
    expect(profileChanges(NO_PROFILE, NO_PROFILE)).toEqual({});
  });

  it('after a try without an answer its fields are sent again, whatever they are now', () => {
    const known = notKnown(an, { weightKg: 60, sex: null });
    expect(profileChanges(an, known)).toEqual({ weightKg: 58.5, sex: 'female' });
    expect(profileChanges({ ...an, sex: null }, known)).toEqual({ weightKg: 58.5, sex: null });
  });
});
