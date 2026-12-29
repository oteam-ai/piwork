/** Fired after the admin skill library changes so the composer picker can reload. */
export const SKILLS_UPDATED_EVENT = 'piwork:skills-updated';

export function notifySkillsUpdated(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(SKILLS_UPDATED_EVENT));
}
