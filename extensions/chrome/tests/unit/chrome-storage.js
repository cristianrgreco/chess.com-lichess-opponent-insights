export function createStorageArea(items = {}) {
  return {
    items,
    get: async (key) => (key in items ? { [key]: items[key] } : {}),
    set: async (changes) => void Object.assign(items, changes),
    remove: async (key) => void delete items[key],
  };
}
