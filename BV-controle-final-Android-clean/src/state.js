export const state = {
  pages: [],
  folders: [],
  editingFolderId: null,
  openFolderId: null,
  dirty: false
};

export function createId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function markDirty(value = true) {
  state.dirty = value;
}
