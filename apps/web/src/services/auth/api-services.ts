import type { TSex } from '@taan/game';

import { API_ENDPOINTS } from '@/services/auth/api-path';
import { ApiError, requestApi } from '@/services/request';

export type TCredentials = { userName: string; password: string };
export type TProfile = {
  id: number | string;
  /** What they log in with. */
  userName: string;
  /** What others see. Null until they make their character, as is `sex`. */
  name: string | null;
  sex: TSex | null;
  exp: number;
  gold: number;
  silver: number;
};
export type TCharacterCreation = {
  name: string;
  sex: TSex;
  outfit: number[];
  /** Goes into the bag, not worn. */
  spare: number[];
};

/** A name that nobody has yet gets an account. */
export const login = (credentials: TCredentials) =>
  requestApi<TProfile>(API_ENDPOINTS.LOGIN, 'POST', credentials);

export const logout = () => requestApi<unknown>(API_ENDPOINTS.LOGOUT, 'POST');

/** Once for each account: its clothes, of those in the shop, are free. */
export const createCharacter = (character: TCharacterCreation) =>
  requestApi<TProfile>(API_ENDPOINTS.CHARACTER, 'POST', character);

/** Null when signed out. */
export const getProfile = async () => {
  try {
    return await requestApi<TProfile>(API_ENDPOINTS.PROFILE);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
};
