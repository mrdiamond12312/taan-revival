const AUTH = '/api/v1/auth';

export const API_ENDPOINTS = {
  LOGIN: `${AUTH}/login`,
  LOGOUT: `${AUTH}/logout`,
  PROFILE: `${AUTH}/profile`,
  CHARACTER: '/api/v1/character',
} as const;

export const PROFILE_KEY = [API_ENDPOINTS.PROFILE];
