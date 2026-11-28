/** Birth data as typed into a form; every field starts empty. */
export interface BirthDraft {
  birthDate: string;
  birthTime: string;
  latitude: string;
  longitude: string;
  timeZone: string;
  utcOffset: string;
}

export const EMPTY_BIRTH: BirthDraft = {
  birthDate: '', birthTime: '', latitude: '', longitude: '', timeZone: '', utcOffset: '',
};

/** The request fields for one person; blanks are left out. */
export function birthPayload(draft: BirthDraft) {
  const number = (value: string) => (value ? Number(value) : undefined);
  return {
    birthDate: draft.birthDate,
    birthTime: draft.birthTime || undefined,
    latitude: number(draft.latitude),
    longitude: number(draft.longitude),
    timeZone: draft.timeZone.trim() || undefined,
    timezoneOffsetMinutes: number(draft.utcOffset),
  };
}
