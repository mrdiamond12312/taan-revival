import { yupResolver } from '@hookform/resolvers/yup';
import { object, string } from 'yup';

import { t } from '@/helpers/translate';

const schema = object({
  name: string().trim().required(t('Give the room a name')).max(30, t('Use at most 30 characters')),
});

export const useCreateRoomResolver = () => yupResolver(schema);
