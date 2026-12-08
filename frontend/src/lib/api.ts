/**
 * Reserved base URL for a future backend.
 * Mock services do not call it, and this frontend does not invent endpoint paths.
 */
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.trim() ?? ""

export function usesMockData() {
  return import.meta.env.VITE_USE_MOCK !== "false"
}
