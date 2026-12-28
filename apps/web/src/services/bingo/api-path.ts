const API = '/api/v1/bingo';

export const API_ENDPOINTS = {
  BINGO: API,
  CARDS: `${API}/cards`,
  CARD: `${API}/cards/:id`,
  CELLS: `${API}/cards/:id/cells`,
  REWARD: `${API}/cards/:id/reward`,
  GEMS: `${API}/gems`,
} as const;
