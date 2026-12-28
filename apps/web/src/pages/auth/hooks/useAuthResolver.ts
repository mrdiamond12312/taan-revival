import { yupResolver } from '@hookform/resolvers/yup';
import { object, string } from 'yup';

import { t } from '@/helpers/translate';

const MAX_PASSWORD_BYTES = 72;

const schema = object({
  userName: string()
    .required(t('Enter your ID'))
    .matches(/^\w{3,16}$/, t('Use 3 to 16 letters, digits or underscores')),
  password: string()
    .required(t('Enter your password'))
    .min(8, t('Use at least 8 characters'))
    // The server counts bytes, and a letter outside English takes more than one.
    .test(
      'max-bytes',
      t('This password is too long'),
      (value) => new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES,
    ),
});

export const useAuthResolver = () => yupResolver(schema);
