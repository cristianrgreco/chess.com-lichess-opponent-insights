export async function readStored(area, key, fallback) {
  try {
    const { [key]: value = fallback } = await chrome.storage[area].get(key);
    return value;
  } catch (err) {
    console.log(`Couldn't read ${key}`, err);
    return fallback;
  }
}

export async function forget(area, key) {
  try {
    await chrome.storage[area].remove(key);
  } catch (err) {
    console.log(`Couldn't forget ${key}`, err);
  }
}

export async function store(area, key, value) {
  try {
    await chrome.storage[area].set({ [key]: value });
  } catch (err) {
    console.log(`Couldn't save ${key}`, err);
  }
}
