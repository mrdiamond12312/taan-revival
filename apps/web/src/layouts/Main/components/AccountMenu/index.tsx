import { t } from '@/helpers/translate';
import { useLogout, useProfile } from '@/services/auth/services';

const AccountMenu: React.FC = () => {
  const { data: profile } = useProfile();
  const logout = useLogout();
  if (!profile) return null;

  return (
    <div className="ml-auto flex items-center gap-4 text-neutral-1">
      <span>{profile.name ?? profile.userName}</span>
      <button
        type="button"
        className="word-button"
        disabled={logout.isPending}
        onClick={() => {
          logout.mutate();
        }}
      >
        {t('Log out')}
      </button>
    </div>
  );
};

export default AccountMenu;
