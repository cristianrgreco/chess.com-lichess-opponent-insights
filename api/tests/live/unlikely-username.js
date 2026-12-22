export function unlikelyUsername() {
  return `no_such_user_${Math.random().toString(36).slice(2, 10)}`;
}
