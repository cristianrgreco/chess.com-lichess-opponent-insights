const PROFILE = /(?:chess\.com\/(?:[a-z]{2}\/)?member|lichess\.org\/@)\/([\w-]+)/i;

export const toUsername = (typed) => typed.match(PROFILE)?.[1] ?? typed.trim().replace(/^@/, "");
