import type { TProposal } from '@taan/game';

import { t } from '@/helpers/translate';
import Prompt from '@/layouts/Game/components/Prompt';
import { useAnswerProposal } from '@/services/session/services';

const ProposalPrompt: React.FC<{ proposal: TProposal }> = ({ proposal }) => {
  const { mutate: answer, isPending } = useAnswerProposal();
  const { kind, id, from } = proposal;
  return (
    <Prompt
      isLower
      text={
        kind === 'mate'
          ? t('{name} wants to be your soul mate. Accept?', { name: from })
          : t('{name} invites you to the guild [{guild}]. Accept?', {
              name: from,
              guild: proposal.guild,
            })
      }
      acceptLabel={t('Accept')}
      isPending={isPending}
      onAccept={() => {
        answer({ kind, id, isAccepted: true });
      }}
      onRefuse={() => {
        answer({ kind, id, isAccepted: false });
      }}
    />
  );
};

export default ProposalPrompt;
