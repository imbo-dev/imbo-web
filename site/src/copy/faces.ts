/** 演示里几个人的头像，和原型用的是同一套图 */
const art = (body: string): string => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`;
export const faces: Record<string, string> = {
  me: art('<rect width="64" height="64" fill="#f2b277"/><circle cx="44" cy="22" r="8" fill="#fff1d6"/><path d="M0 46 18 28l13 12 10-9 23 17v16H0z" fill="#5a7f6b"/><path d="M0 57l17-10 13 7 34-12v22H0z" fill="#35503f"/>'),
  lin: art('<rect width="64" height="64" fill="#bfe0d2"/><path d="M32 42c-11-3-15-14-11-24 9 2 12 13 11 24z" fill="#3e7d5e"/><path d="M32 42c11-3 15-14 11-24-9 2-12 13-11 24z" fill="#5fa985"/><path d="M23 42h18l-3 13H26z" fill="#d6704a"/>'),
  theo: art('<rect width="64" height="64" fill="#33478a"/><path d="M0 64 24 26l14 21 8-11 18 28z" fill="#8fa5e6"/><path d="M24 26l6 9-6 4-6-3z" fill="#fff"/><circle cx="48" cy="16" r="5" fill="#ffe08a"/>'),
  sasha: art('<rect width="64" height="64" fill="#e7c6d8"/><circle cx="32" cy="34" r="17" fill="#c25b86"/><circle cx="32" cy="34" r="9" fill="#f6dfe9"/><circle cx="32" cy="34" r="4" fill="#c25b86"/>'),
};
