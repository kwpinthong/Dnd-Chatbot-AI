import type { CompanionView, NpcView, Phase, PlaceView, RoomEntry } from '@isekai/protocol';
import { npcArt, npcFeeling } from '../npc-art.ts';
import { placeArt } from '../place-art.ts';
import { PERIOD_WORD } from './chat-model.ts';

/**
 * The scene of the Core UI behind the story: the painting of this place at this period and one NPC who is here, with a gold
 * name plate. Who stands there: the one we talk to, else the last one here who spoke, else the first. A wide play page has
 * it under the whole feed (the words keep to the left of the NPC); a narrow one has it as a band on top (art.css).
 */
export function SceneStage({
  place,
  phase,
  npcs,
  companions,
  entries,
  talkingTo,
}: {
  place: Pick<PlaceView, 'id' | 'name'>;
  phase: Phase;
  npcs: readonly NpcView[];
  companions: readonly CompanionView[] | null | undefined;
  entries: readonly RoomEntry[];
  talkingTo?: string | undefined;
}) {
  const here = npcs.filter((n) => n.art);
  const last = entries.findLast((e) => e.npc && here.some((n) => n.ref === e.npc!.ref))?.npc;
  const npc = here.find((n) => n.ref === talkingTo) ?? here.find((n) => n.ref === last?.ref) ?? here[0];
  const bond = companions?.find((c) => c.ref === npc?.ref)?.bond;
  const sprite = npc?.art ? npcArt(npc.art, npcFeeling(npc.art, bond, last?.ref === npc.ref ? last.kind : undefined)) : null;
  const art = placeArt(place.id, phase);
  if (!art && !sprite) return null;
  return (
    <div className="scene" data-npc={sprite ? '' : undefined}>
      {art && <img key={art} className="scene__place" src={art} alt={`${place.name} · ${PERIOD_WORD[phase]}`} decoding="async" />}
      {npc && sprite && (
        <figure className="scene__npc">
          <img src={sprite} alt="" width={640} height={640} decoding="async" />
          <figcaption className="scene__plate display">{npc.name}</figcaption>
        </figure>
      )}
    </div>
  );
}
