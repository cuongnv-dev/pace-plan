type Contact = { email: string | null; operator: string | null; serverRegion: string | null };

/** Facts the owner fills in before release (roadmap, Plan 4 gate). A missing one shows as "[chưa điền]" in the pages. */
export const CONTACT: Contact = { email: null, operator: null, serverRegion: null };
