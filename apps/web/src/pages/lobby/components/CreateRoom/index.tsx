import { Controller } from 'react-hook-form';

import GameButton from '@/components/GameButton';
import GameDialog from '@/components/GameDialog';
import ModePicker from '@/components/ModePicker';
import { getUiUrl } from '@/constants/ui-art';
import { place } from '@/helpers/place';
import { t } from '@/helpers/translate';
import { useCreateRoomForm } from '@/pages/lobby/components/CreateRoom/hooks/useCreateRoomForm';

type TCreateRoomProps = { isMission: boolean; onClose: () => void };

/** The player is taken to the room once it exists, and chooses the map or mission there. */
const CreateRoom: React.FC<TCreateRoomProps> = ({ isMission, onClose }) => {
  const { control, mode, setMode, isPending, onSubmit } = useCreateRoomForm(isMission);
  return (
    <GameDialog
      art="dialog-create-room"
      label={t(isMission ? 'Create a mission room' : 'Create a room')}
      width={344}
      height={337}
      onClose={onClose}
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)}>
        <Controller
          name="name"
          control={control}
          render={({ field, fieldState }) => (
            <>
              <input
                {...field}
                aria-label={t('Room name')}
                aria-invalid={fieldState.invalid}
                aria-describedby="roomProblem"
                className="px-2 outline-none"
                style={place(55, 100, 231, 20)}
              />
              <span
                id="roomProblem"
                role="status"
                className="text-xs text-red-700"
                style={place(135, 128, 160)}
              >
                {fieldState.error?.message}
              </span>
            </>
          )}
        />
        <img
          src={getUiUrl(isMission ? 'title-mission' : 'title-versus')}
          alt=""
          style={place(36, 11)}
        />
        <ModePicker mode={mode} onSelect={setMode} left={47} top={173} />
        <GameButton
          type="submit"
          art="yes"
          label={t('Create')}
          disabled={isPending}
          style={place(225, 259)}
        />
        <GameButton art="no" label={t('Cancel')} style={place(258, 259)} onClick={onClose} />
      </form>
    </GameDialog>
  );
};

export default CreateRoom;
