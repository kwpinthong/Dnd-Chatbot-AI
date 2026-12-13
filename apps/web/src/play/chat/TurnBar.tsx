import { TURNS_PER_PERIOD, type RoomState } from '@isekai/protocol';
import { playText } from '../../ui/index.ts';
import { StageIcon } from './StageIcon.tsx';

/**
 * The head of the story on the stage (mockup UI-P1 `.chat-head`, ISK-250): "ตา 2/2" and, at the right, "ส่งแล้ว x/y".
 * The server tells how many sent, never who (Q-195), so there is no face, no name and no countdown. A single game has no count.
 */
export function TurnBar({ room }: { room: RoomState }) {
  const players = room.members.filter((m) => m.role === 'player');
  return (
    <div className="stage-head" data-design="turn-bar" aria-live="polite">
      <h2 className="stage-head__turn">
        <StageIcon name="chat" />
        {playText.chat.turnBar.turn(room.turn, TURNS_PER_PERIOD)}
      </h2>
      {room.mode !== 'single' && <span className="stage-head__sent num">{playText.submitted(room.submittedCount, players.length)}</span>}
    </div>
  );
}
