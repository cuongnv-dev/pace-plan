import type { Profile } from './planApi';

export const NO_PROFILE: Profile = { displayName: null, birthYear: null, sex: null, weightKg: null, heightCm: null };

/** What the server has, as far as the phone knows. `undefined`: a save of that field had no clear answer. */
export type KnownProfile = { [K in keyof Profile]: Profile[K] | undefined };

/** The fields to send: those that differ from what is known. An unknown one always differs, so it is sent again. */
export const profileChanges = (personal: Profile, known: KnownProfile): Partial<Profile> =>
  Object.fromEntries(Object.entries(personal).filter(([key, value]) => value !== known[key as keyof Profile]));

/** After a try to save `changes`: they may be stored or not. */
export const notKnown = (known: KnownProfile, changes: Partial<Profile>): KnownProfile => ({
  ...known,
  ...Object.fromEntries(Object.keys(changes).map((key) => [key, undefined])),
});
