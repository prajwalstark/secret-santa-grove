export const ORGANIZER_EMAIL = "prajwalstark777@gmail.com";
export const isOrganizerEmail = (e: string | null | undefined) =>
  (e ?? "").trim().toLowerCase() === ORGANIZER_EMAIL;
