export type UrlOwner =
  { type: 'user'; userId: string } | { type: 'guest'; anonymousSessionId: string };
