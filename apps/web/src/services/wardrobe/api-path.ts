const API = '/api/v1';

export const API_ENDPOINTS = {
  SHOP: `${API}/shop`,
  PURCHASES: `${API}/shop/purchases`,
  GIFTS: `${API}/shop/gifts`,
  SILVER: `${API}/shop/silver`,
  JEWELRY_PURCHASES: `${API}/shop/jewelry`,
  WARDROBE: `${API}/wardrobe`,
  WEAR: `${API}/wardrobe/wear`,
  WEAR_JEWELRY: `${API}/wardrobe/jewelry/:id/wear`,
} as const;
