import { defaultScenario, GameView, OriginResponse, isVotableEntry, RoomEntry, RoomState, SurroundingsResponse, type CharacterView, type LobbyReadyEvent, type LobbyStartBlockedEvent, type RoomDeletedEvent } from '@isekai/protocol';
import { CONTRACT_FIXTURES as F, CONTRACT_SCREENS, type ScreenId } from '@isekai/protocol/contract';
import type { AppearanceTraits, LootOption } from '@isekai/protocol';
import type { CreateDraft } from '../CreateGameForm.tsx';
import type { KnownSession } from '../session.ts';
import type { StageNotes } from '../play/chat/Stage.tsx';

/**
 * isekai-mock-layer (GEN-100): the states the web can be put in without a server, all built from the GEN-099
 * fixtures (`@isekai/protocol/contract`). A scenario only picks fixtures or derives a state from one
 * (another lock, another turn); it never makes up a payload shape, and test/mock.test.tsx (C4) parses
 * every answer it gives against the contract schema. Dev only: main.tsx loads this with VITE_MOCK=1.
 */

/** What the mock room server can do, from a script step or a gallery button. */
export type MockOp = 'nextTurn' | 'hit' | 'othersSubmit' | 'closeTurn' | 'drop' | 'closeGame';
/** One scripted room event, `afterMs` after the first `hello` (the steps play in order). */
export interface MockStep {
  afterMs: number;
  op: MockOp;
}

/** An HTTP answer: a status + body, a network failure (server unreachable), or one that never comes (loading). */
export type MockReply = { status: number; body: unknown } | { fail: 'network' } | { pending: true };

export interface MockScenario {
  /** Also a host label of the mock base URL: lower case, digits and `-` only. */
  id: string;
  title: string;
  note: string;
  /** Who the main app is signed in as (boot.tsx): `guest` = no session. */
  session: 'guest' | 'player' | 'gm';
  /** Where the gallery shows it. */
  screens: readonly ScreenId[];
  /** Answers by contract route, `METHOD /path/:param` as in the registry; the rest use the default fixture. */
  http: Readonly<Record<string, MockReply>>;
  /**
   * Answers that change with time (GEN-090), by contract route: from `afterMs` after the first request to the
   * mock server the route answers with that step's reply (the latest due step wins), before it with `http`.
   */
  httpScript?: Readonly<Record<string, readonly { afterMs: number; reply: MockReply }[]>>;
  room: {
    state: RoomState;
    entries: readonly RoomEntry[];
    script: readonly MockStep[];
    /** ISK-019: what a lobby socket (`hello` + `lobby: true`) hears right after its hello. */
    lobby?: readonly (LobbyReadyEvent | LobbyStartBlockedEvent | RoomDeletedEvent)[];
  };
  /** ISK-019: the create form's half-filled state (the gallery's `create-game` frame). */
  createDraft?: CreateDraft;
  /** ISK-022: answers for one bearer token, over `http` (each row of เกมของฉัน is its own session). */
  byToken?: Readonly<Record<string, Readonly<Record<string, MockReply>>>>;
  /** ISK-022: the rows of เกมของฉัน (boot.tsx stores them; the gallery's home frame lists them). */
  myGames?: readonly KnownSession[];
  /** ISK-206: the rows the home page (App, task #2) lists as the player's games; the gallery's home frame hands them over as `sessions`. */
  homeRows?: readonly KnownSession[];
  /** ISK-213: where the gallery's character frame opens (step, avatar, chips, typed fields, the card picked on step 2). */
  characterDraft?: {
    step: 0 | 1 | 2;
    avatarId: string;
    traits: AppearanceTraits;
    name: string;
    personality: string;
    extra: string;
    pick?: { skillId?: string; itemId?: string };
  };
  /** ISK-248: the NPC the play room starts talking with (`ref`); only the gallery's play frame reads it. */
  talkingTo?: string;
  /** ISK-248: what the play room's text box starts with; only the gallery's play frame reads it. */
  draft?: string;
  /** ISK-250: what the stage shows that the server does not send yet (short names, a line under the name, the news and clue counts). */
  scene?: StageNotes;
}

const ok = (body: unknown): MockReply => ({ status: 200, body });

const ROOM_STATES = F.RoomState.map((s) => RoomState.parse(s));

/** ISK-277: the 'stuck' room, with the message the server sends when the AI answers HTTP 400. */
const REJECTED_MESSAGE = 'AI GM ติดขัด: AI ปฏิเสธคำขอของเทิร์นนี้ (400) กดลองใหม่ซ้ำจะได้ผลเดิม ให้ผู้ดูแลเว็บดูเหตุผลที่หน้า admin › การใช้ AI ของเกมนี้ action ทุกอันยังอยู่';
function rejectedState(): RoomState {
  const stuck = ROOM_STATES.find((s) => s.gmStatus)!;
  return { ...stuck, gmStatus: { ...stuck.gmStatus!, message: REJECTED_MESSAGE } };
}
const ENTRIES = F.RoomEntry.map((e) => RoomEntry.parse(e));
// The fixture says 3 sent while nobody has (GEN-131): the counter must start from the real number.
const BASE_ROOM: RoomState = { ...ROOM_STATES[0]!, submittedCount: 0 };
const lockState = (code: string) => ROOM_STATES.find((s) => s.you.lock?.code === code)!;

/**
 * The entries a player has at the start: everything but the hit (it arrives live) and the omen (Astral only).
 * An AI-written entry the fixtures give no vote state gets "not voted" (GEN-107: the server sends `myVote` for each of them).
 */
const START_ENTRIES = ENTRIES.filter((e) => e.kind !== 'hit' && e.kind !== 'omen').map((e) => (isVotableEntry({ kind: e.kind, ...(e.fallback ? { fallback: true as const } : {}) }) && !e.clue && e.myVote === undefined ? { ...e, myVote: null } : e));
/** GEN-107 C6: the Human GM never gets `myVote`, so no vote buttons. */
const GM_ENTRIES = START_ENTRIES.map(({ myVote: _myVote, ...entry }) => entry);
/** The pinned hit of the fixtures, sent by the `hit` op. */
export const HIT_ENTRY = ENTRIES.find((e) => e.kind === 'hit')!;
/** The whisper of the fixtures: the sender's name for a Whisper the player sends. */
export const WHISPER_ENTRY = ENTRIES.find((e) => e.kind === 'whisper')!;

const LOBBY_GAME = GameView.parse(F.GameView[0]);
const STARTED_GAME = GameView.parse(F.GameView[1]);
const ME = BASE_ROOM.you.memberId;
const LONG_NAME = 'อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน';
// ISK-235: a style with per-item lines ("จาก n เกม", on/off).
const MY_STYLE = {
  verbs: [{ verb: 'OBSERVE', count: 14 }, { verb: 'PERSUADE', count: 6 }, { verb: 'SNEAK', count: 4 }],
  summary: 'ชอบสังเกตก่อนลงมือ',
  items: [
    { verb: 'observe', label: 'ชอบสังเกต', games: 3, enabled: true },
    { verb: 'persuade', label: 'ชอบโน้มน้าว', games: 2, enabled: true },
    { verb: 'stealth', label: 'ชอบซ่อนตัว', games: 1, enabled: false },
  ],
};

const waitingRoom: RoomState = {
  ...BASE_ROOM,
  members: BASE_ROOM.members.map((m) => (m.memberId === ME ? { ...m, submitted: true } : m)),
  submittedCount: 2,
  you: { ...BASE_ROOM.you, action: { text: 'ตามนักบวชไปดูว่าเอาขนมปังมาจากไหน', visibility: 'public', rest: false } },
};

const endedRoom: RoomState = {
  ...BASE_ROOM,
  status: 'game_over',
  you: { ...BASE_ROOM.you, lock: { code: 'game_ended', message: 'เกมจบแล้ว ดูสรุปได้ที่รายการเกม' } },
};

const GM_ID = 'm-gm';
const gmRoom: RoomState = {
  ...BASE_ROOM,
  members: [
    ...BASE_ROOM.members.map((m) => ({ ...m, submitted: m.memberId === ME })),
    { memberId: GM_ID, name: 'จีเอ็ม', role: 'gm', online: true },
  ],
  submittedCount: 1,
  you: { memberId: GM_ID, role: 'gm', place: null, lock: { code: 'not_a_player', message: 'GM ไม่มีตัวละคร' }, secretUsed: false, drowsy: false, drowsyStatus: null, action: null, allies: [] },
  gmStatus: { code: 'awaiting_gm', message: 'เทิร์นนี้สรุปแล้ว รอ GM อนุมัติ', canRetry: false },
};
const gmGame: GameView = {
  ...STARTED_GAME,
  humanGm: true,
  you: { memberId: GM_ID, role: 'gm' },
  members: [...STARTED_GAME.members, { id: GM_ID, name: 'จีเอ็ม', role: 'gm', ready: false, hasCharacter: false }],
};
const noCharacterGame: GameView = {
  ...LOBBY_GAME,
  members: LOBBY_GAME.members.map((m) => (m.id === ME ? { ...m, hasCharacter: false } : m)),
  startBlockers: ['ยังไม่สร้างตัวละคร: นก, ต้น'],
};

// --- ISK-024: GET /api/game of an ended round: who pressed เล่นรอบใหม่, which round this is ---
const rematchGame = ({ ready = [], round }: { ready?: string[]; round?: NonNullable<GameView['round']> }): GameView => ({
  ...STARTED_GAME,
  members: STARTED_GAME.members.map((m) => ({ ...m, rematchReady: ready.includes(m.id) })),
  round: round ?? { roundNo: 1, previousGameId: null, latestGameId: null },
});

// --- ISK-019: the lobby with no host ---
const readyAs = (game: GameView, ready: Record<string, boolean>): GameView => ({ ...game, members: game.members.map((m) => ({ ...m, ready: ready[m.id] ?? m.ready })) });
const aloneGame: GameView = { ...LOBBY_GAME, members: [{ ...LOBBY_GAME.members[0]!, ready: false }], players: { ...LOBBY_GAME.players, count: 1 }, startBlockers: ['ขาดผู้เล่นอีก 1 คน (Online ต้องมีผู้เล่นอย่างน้อย 2 คน)'] };
// ISK-232: every lobby is ours (LOBBY_GAME: we made it) except this one, where เบล is the room's owner.
const waitingGame: GameView = { ...readyAs(LOBBY_GAME, { [ME]: false, 'm-bell': true }), ownerMemberId: 'm-bell', youAreOwner: false };
const LOBBY_GAME_TWO_READY = readyAs(waitingGame, { [ME]: true });
const allReadyGame: GameView = {
  ...readyAs(LOBBY_GAME, Object.fromEntries(LOBBY_GAME.members.map((m) => [m.id, true]))),
  // ISK-210: the owner's [เริ่มผจญภัย] is on only when every player also has a character
  members: LOBBY_GAME.members.map((m) => ({ ...m, ready: true, hasCharacter: true })),
  startBlockers: [],
};
const singleGame: GameView = { ...aloneGame, mode: 'single', players: { count: 1, min: 1, max: 1 }, startBlockers: [] };
const START_BLOCKED = F.LobbyStartBlockedEvent[0]!.reason;
/** ISK-232: the owner's start while a player has no character yet (409, as the server answers). */
const START_NOT_READY: MockReply = { status: 409, body: { code: 'not_ready', message: 'ยังเริ่มไม่ได้ รอทุกคนสร้างตัวละครและกดพร้อมก่อน' } };
/** ISK-232: the UI-E4 waiting room: ไค (us) owns it, มิน is ready, ต้น has not made a character yet. */
const E4_GAME: GameView = {
  ...LOBBY_GAME,
  name: 'หุบเขาเถ้าถ่าน',
  inviteCode: '7K2Q',
  tone: 'A',
  npcDialogue: 'normal',
  startedAt: null,
  ownerMemberId: ME,
  youAreOwner: true,
  members: [
    { id: ME, name: 'ไค', role: 'player', ready: true, hasCharacter: true },
    { id: 'm-min', name: 'มิน', role: 'player', ready: true, hasCharacter: true },
    { id: 'm-ton', name: 'ต้น', role: 'player', ready: false, hasCharacter: false },
    { id: 'm-may', name: 'เมย์', role: 'player', ready: true, hasCharacter: true },
  ],
  players: { count: 4, min: LOBBY_GAME.players.min, max: 6 },
  startBlockers: ['ยังไม่สร้างตัวละคร: ต้น'],
};
/** ISK-210: the UI-E4 room with ต้น ready too: the owner's [เริ่มผจญภัย] is on (`lobby-ready`). */
const E4_READY: GameView = { ...E4_GAME, members: E4_GAME.members.map((m) => ({ ...m, ready: true, hasCharacter: true })), startBlockers: [] };
/** ISK-210: our own face on the board (avatar-01); the others have none (GameView does not send it). */
const E4_CHARACTER = { character: { ...F.CharacterResponse[2]!.character!, editable: true, avatarId: 'avatar-01' } };
/** ISK-210 (C14): the longest real names: 6 players, names of 24 characters, the game name of 50, one not ready yet. */
const LONG_GAME_NAME = 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด';
const LONG_NAMES = ['อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน', 'นักเวทย์ผู้เฝ้าหอคอยน้ำแข็ง', 'เจ้าหญิงแห่งหุบเขาดอกไม้ไฟ', 'พ่อค้าเร่ผู้ล่องเรือสายหมอก', 'หมอผีแห่งป่าโบราณเงียบงัน', 'นักล่าสมบัติใต้ทะเลทรายแดง'];
const LONG_GAME: GameView = {
  ...E4_GAME,
  name: LONG_GAME_NAME,
  members: LONG_NAMES.map((name, i) => ({ id: i === 0 ? ME : `m-long-${i}`, name, role: 'player' as const, ready: i !== 5, hasCharacter: true })),
  players: { count: 6, min: LOBBY_GAME.players.min, max: 6 },
  startBlockers: [],
};
const FILLED_DRAFT: CreateDraft = {
  values: { gameName: 'เมืองก่อนอุกกาบาต', mode: 'online', humanGm: true, npcDialogue: 'high', tone: 'C', name: 'ต้น' },
};

// --- ISK-195: the room of the design boards UI-P1 / UI-M1 / UI-P2 / UI-M2 (same content, so a screenshot can be compared with the design) ---
/** The skills of the boards, from apps/server/assets/ability.json (rank B, the full description); Passive ones have no limit. */
const DESIGN_SKILLS = [
  { name: 'Blessing of Hearth', alignment: 'Good', category: 'Buff', triggerType: 'Passive', dailyLimit: 0, description: 'ฟื้นฟู HP +8 และลดการใช้ Stamina ลง 2 หน่วยในการกระทำช่วยเหลือผู้อื่น' },
  { name: 'Luminous Strike', alignment: 'Good', category: 'Offensive', triggerType: 'Active', dailyLimit: 3, description: 'อัดพลังแสงลงในอาวุธหรือการโจมตี สร้างความเสียหายเพิ่มเติม' },
  { name: 'Ward of Light', alignment: 'Good', category: 'Defensive', triggerType: 'Passive', dailyLimit: 0, description: 'สร้างม่านแสงบาง ๆ ลดความเสียหายกายภาพและเวทมนตร์ 1 ครั้ง' },
  { name: 'Glare of Truth', alignment: 'Good', category: 'Debuff', triggerType: 'Active', dailyLimit: 1, usesLeft: 0, description: 'เปิดโปงเจตนาร้าย เป้าหมายใช้ Secret Action ไม่ได้ในช่วงเวลานี้' },
  { name: 'Clear Horizon', alignment: 'Neutral', category: 'Buff', triggerType: 'Passive', dailyLimit: 0, description: 'รักษาสมดุลร่างกาย ฟื้นฟู Stamina +4 เมื่อจบช่วงเวลา' },
  { name: 'Calculated Blow', alignment: 'Neutral', category: 'Offensive', triggerType: 'Active', dailyLimit: 3, description: 'โจมตีจุดอ่อนทางกายภาพอย่างแม่นยำ สร้างความเสียหายคงที่' },
] as const;
export const DESIGN_INVENTORY = {
  inventory: {
    skills: DESIGN_SKILLS.map((k, i) => ({
      id: `own-s${i + 1}`,
      name: k.name,
      rank: 'B' as const,
      alignment: k.alignment,
      category: k.category,
      triggerType: k.triggerType,
      dailyLimit: k.dailyLimit,
      usesLeftToday: k.dailyLimit === 0 ? null : 'usesLeft' in k ? k.usesLeft : k.dailyLimit,
      description: k.description,
      icon: { kind: 'builtin' as const, name: k.triggerType === 'Active' ? ('fx-active' as const) : ('fx-passive' as const) },
    })),
    items: [],
    discoveries: [],
  },
};
const DESIGN_ME = { kind: 'builtin', name: 'fx-fear' } as const;
export const DESIGN_CHARACTER: CharacterView = {
  ...F.CharacterResponse[0]!.character!,
  name: 'ไค',
  avatarId: 'avatar-01',
  hp: { current: 28, max: 40 },
  stamina: { current: 14, max: 30 },
  coins: 18,
  conduct: 'ใจดี',
  statuses: [{ label: 'หวาดกลัว', kind: 'debuff', description: 'ใช้สกิลฝ่ายดีไม่ได้ และทอยทุกครั้งแย่ลง', icon: DESIGN_ME }],
};
const DESIGN_AT = { day: 3, phase: 'NOCTHERION', turn: 2 } as const;
const DESIGN_PLACE = { id: 'dawn-church', name: 'โบสถ์แห่งรุ่งอรุณ', zone: { id: 'north-plain', name: 'โซนที่ราบทิศเหนือ' } };
export const DESIGN_ROOM: RoomState = {
  ...BASE_ROOM,
  ...DESIGN_AT,
  weather: { weather: 'Rain', disaster: false },
  members: [
    { memberId: ME, name: 'ไค', role: 'player', online: true, submitted: false },
    { memberId: 'm-bell', name: 'มิน', role: 'player', online: true },
    { memberId: 'm-ton', name: 'ต้น', role: 'player', online: true },
    { memberId: 'm-may', name: 'เมย์', role: 'player', online: true },
  ],
  submittedCount: 3,
  you: { ...BASE_ROOM.you, drowsy: false, place: DESIGN_PLACE },
};
const SERENA = { ref: 'n-serena', name: 'เลดี้เซเรน่า' } as const;
export const DESIGN_ENTRIES: RoomEntry[] = [
  { seq: 1, kind: 'time', ...DESIGN_AT, turn: 1, place: null, text: 'วันที่ 3 · ยามดึก' },
  { seq: 2, kind: 'narration', ...DESIGN_AT, place: null, text: 'ประตูหินเปิดออกช้าๆ ฝุ่นละอองลอยวนในแสงคบเพลิง กลิ่นกำมะถันโชยขึ้นมาจากโถงเบื้องล่าง' },
  { seq: 3, kind: 'npc', ...DESIGN_AT, place: null, text: 'อย่าเพิ่งเข้าไป ข้าได้ยินเสียงบางอย่างขยับอยู่ในความมืด', npc: { ...SERENA, art: 'npc-09', kind: 'dialogue' } },
  { seq: 4, kind: 'npc', ...DESIGN_AT, place: null, text: 'เซเรน่ายกตะเกียงขึ้นขวางทาง', npc: { ...SERENA, art: 'npc-09', kind: 'reaction' } },
  // our own action, in feed order (the real server sends it as the turn's record; the boards show it here)
  { seq: 5, kind: 'player', ...DESIGN_AT, place: null, text: 'ข้าจะใช้ Luminous Strike ส่องทาง แล้วค่อยๆ เดินลงไป', actor: { name: 'ไค', avatarId: 'avatar-01' } },
  {
    seq: 6,
    kind: 'narration',
    ...DESIGN_AT,
    place: null,
    text: 'แสงจากดาบสว่างวาบ เผยให้เห็นงูยักษ์ขดตัวอยู่บนกองกระดูก มันพ่นไอดำใส่เจ้า',
    roll: { d20: 15, difficulty: 'ปานกลาง', outcome: 'success', factors: [{ label: 'Luminous Strike', kind: 'skill', dir: 'up' }] },
  },
  // protocol sends our own changes only: the boards' "ตาพร่า · งูยักษ์" chip (someone else's status) cannot be shown
  { seq: 7, kind: 'changes', ...DESIGN_AT, place: null, text: 'ไค', changes: [{ stat: 'status_gained', name: 'หวาดกลัว', reason: 'งูยักษ์พ่นไอดำใส่' }] },
];
const DESIGN_GAME = ok({ ...STARTED_GAME, name: 'เงาใต้โบสถ์' });
const designSurroundings = (npcs: { ref: string; name: string; nameRevealed: boolean; art: string }[]) =>
  ok({ ...SurroundingsResponse.parse(F.SurroundingsResponse[0]), you: DESIGN_CHARACTER, place: DESIGN_PLACE, people: [], npcs });
const DESIGN_HTTP = (npcs: Parameters<typeof designSurroundings>[0]): Record<string, MockReply> => ({
  'GET /api/game': DESIGN_GAME,
  'GET /api/game/surroundings': designSurroundings(npcs),
  'GET /api/game/character': ok({ character: DESIGN_CHARACTER }),
  'GET /api/game/inventory': ok(DESIGN_INVENTORY),
  // Serena keeps her guard up (a low bond, so her guarded face and the board's "ระวังตัว" under her name)
  'GET /api/game/companions': ok({ companions: [{ ref: 'n-serena', name: 'เลดี้เซเรน่า', nameRevealed: true, role: 'secondary', bond: { word: 'ไม่ไว้ใจ', step: 2 }, art: 'npc-09' }] }),
});
const SERENA_PRESENT =[{ ref: 'n-serena', name: 'เลดี้เซเรน่า', nameRevealed: true, art: 'npc-09' }];
/** ISK-250: board UI-P1's short name + line for Serena and the two counts; the protocol has no field for them yet (web only). */
const DESIGN_SCENE: StageNotes = { news: 1, clues: 2, npcs: { 'n-serena': { short: 'เซเรน่า', note: 'ผู้ดูแลหอคอยนักปราชญ์' } } };

// --- GEN-090: the pages before the game starts ---
/** A newcomer for the lobby's member list (`lobby-join`). */
const NEWCOMER = { id: 'm-pla', name: 'ปลา', role: 'player', ready: false, hasCharacter: false } as const;
const joinedGame: GameView = {
  ...LOBBY_GAME,
  members: [...LOBBY_GAME.members, NEWCOMER],
  players: { ...LOBBY_GAME.players, count: LOBBY_GAME.players.count + 1 },
  startBlockers: ['ยังไม่สร้างตัวละคร: ต้น, ปลา'],
};
/** The fixture character before the start (with its ISK-006 avatar + chips): still editable. */
const DRAFT_CHARACTER = { character: { ...F.CharacterResponse[2]!.character!, editable: true } };
/** ISK-007: the server refusing the looks, each at the part it names. */
const refused = (body: unknown): MockReply => ({ status: 400, body });
const LOOT_OFFER = F.LootResponse[0]!;
const LOOT_EMPTY = { loot: { ...LOOT_OFFER.loot, offer: null } };
const LOOT_KEPT = { loot: { ...F.LootResponse[1]!.loot, canReroll: true } };
const ORIGIN = OriginResponse.parse(F.OriginResponse[0]);
/** A rare start whose crossing story the AI is still writing. */
const RARE_ORIGIN = ORIGIN.view === 'player' && ORIGIN.origin ? { ...ORIGIN.origin, kind: 'special', tierLabel: 'จุดเกิดพิเศษ', rarity: { label: 'จุดเกิดหายาก', oneIn: 3 }, narration: null } : null;
/** ISK-264: a crossing story of three long paragraphs plus an illness row: the tallest origin card there is. */
const LONG_NARRATION = [
  'คุณลืมตาขึ้นท่ามกลางแสงสีเงินที่ไหลวนรอบตัว เสียงระฆังจากที่ไกลลิบดังก้องอยู่ในอก ราวกับมีใครกำลังเรียกชื่อที่คุณจำไม่ได้ ความทรงจำของโลกเก่าค่อยๆ หลุดลอยไปเหมือนหมอกยามเช้า เหลือเพียงกลิ่นกาแฟอุ่นๆ กับเสียงรถไฟฟ้าที่ไม่มีวันกลับมาอีก',
  'เมื่อแสงจางลง ใต้ฝ่าเท้าคือพื้นหินเย็นเฉียบของลานเล็กๆ กลางหมู่บ้านที่ไม่เคยรู้จัก ชาวบ้านที่ผ่านไปมาหยุดมองคุณด้วยสายตาแปลกๆ บางคนกระซิบกันว่าคนแปลกหน้าคนนี้ตกลงมาจากท้องฟ้า ร่างกายของคุณอ่อนแรงและเจ็บแปลบในที่ที่ไม่เคยเจ็บมาก่อน เหมือนโลกใบนี้กำลังทดสอบว่าคุณจะอยู่ได้นานแค่ไหน',
  'ในกระเป๋าเสื้อมีเหรียญเพียงไม่กี่เหรียญและกระดาษแผ่นหนึ่งที่เขียนด้วยลายมือที่คุ้นตาอย่างประหลาด ข้อความบอกเพียงว่าให้หาหมอยาแห่งตลาดเช้าก่อนที่อาการจะกำเริบ คุณยังไม่รู้ว่าใครเขียน และไม่รู้ว่าทำไมโชคชะตาถึงเลือกให้คุณมาเริ่มต้นใหม่ในสภาพเช่นนี้ แต่ลมหายใจแรกของโลกใบใหม่ก็ทำให้คุณตัดสินใจก้าวเดินต่อไป',
].join('\n\n');
const LONG_ORIGIN = ORIGIN.view === 'player' && ORIGIN.origin ? { ...ORIGIN.origin, narration: LONG_NARRATION, illness: { treatmentsLeft: 2 } } : null;
/** Saving in the character steps answers like before the start (the default fixture is a started game's). */
const DRAFT_SAVES = {
  'POST /api/game/character': ok(DRAFT_CHARACTER),
  'PUT /api/game/character': ok(DRAFT_CHARACTER),
  'POST /api/game/character/loot/choose': ok(LOOT_KEPT),
} as const;

// --- ISK-213: the boards UI-E5..E9 (character steps, origin card, my-style) with the same content as the design ---
const KAI_TRAITS: AppearanceTraits = { sex: 'male', age: 'teen', hairColor: 'brown', hairStyle: 'short', eyes: 'blue', outfit: 'traveler', feature: 'none', build: 'average' };
const KAI_EXTRA = 'ชอบพกสมุดบันทึกเล่มเล็ก';
const KAI_PERSONALITY = 'เด็กหนุ่มนักเดินทางผมน้ำตาลตาฟ้า สวมผ้าคลุมสีเขียว ชอบพกสมุดบันทึกเล่มเล็ก';
const KAI_DRAFT = { avatarId: 'avatar-01', traits: KAI_TRAITS, name: 'ไค', personality: KAI_PERSONALITY, extra: KAI_EXTRA } as const;
/** ไค before the start (HP 40/40, Stamina 30/30, karma 0 = a word, no number); the looks are the chips of KAI_TRAITS. */
const KAI_CHARACTER: CharacterView = {
  ...F.CharacterResponse[0]!.character!,
  name: 'ไค',
  personality: KAI_PERSONALITY,
  avatarId: 'avatar-01',
  appearance: 'ชายวัยรุ่น ผมสั้นสีน้ำตาล ดวงตาสีฟ้า รูปร่างสมส่วน สวมชุดเดินทาง ชอบพกสมุดบันทึกเล่มเล็ก',
  appearanceTraits: { ...KAI_TRAITS, extra: KAI_EXTRA },
  hp: { current: 40, max: 40 },
  stamina: { current: 30, max: 30 },
  conduct: 'เป็นกลาง',
  statuses: [],
  editable: true,
};
/** A Rank B option of the sheet (apps/server/assets ability.json / item.json): the item's name is the sheet's `name` ("English (ไทย)"). */
const sheetOption = (id: string, kind: 'skill' | 'item', name: string, triggerType: string, dailyLimit: number, description: string): LootOption => ({
  id,
  kind,
  name,
  description,
  rank: 'B',
  triggerType,
  dailyLimit,
  verbTags: [],
  targetTags: [],
  effects: [],
  icon: { kind: 'builtin', name: triggerType === 'Active' ? 'fx-active' : 'fx-passive' },
});
const E6_SKILLS = [
  sheetOption('e6-s1', 'skill', 'Blessing of Hearth', 'Passive', 0, 'ฟื้นฟู HP +8 และลดการใช้ Stamina ลง 2 หน่วยในการกระทำช่วยเหลือผู้อื่น'),
  sheetOption('e6-s2', 'skill', 'Glare of Truth', 'Active', 3, 'เปิดโปงเจตนาร้าย ทำให้เป้าหมายไม่สามารถใช้ Secret Action ในช่วงเวลาถัดไปได้ (d20)'),
  sheetOption('e6-s3', 'skill', 'Shadow Suggestion', 'Active', 3, 'สะกดจิตอ่อน ๆ ให้เป้าหมายเผลอคายความลับหรือทำของติดตัวหล่น 1 ชิ้น (d20)'),
];
const E6_ITEMS = [
  sheetOption('e6-i1', 'item', 'Silver Rosary of Hearth (ลูกประคำเงินแห่งเตาผิง)', 'Passive', 0, 'ฟื้น HP +8 ช่วยคนอื่นใช้ Stamina น้อยลง'),
  sheetOption('e6-i2', 'item', 'Prism of Truth (ปริซึมส่องสัจจะ)', 'Active', 3, 'เปิดโปงเจตนาร้าย ศัตรูใช้ Secret Action ไม่ได้'),
  sheetOption('e6-i3', 'item', 'Shadow-Silk Lockpick (ชุดสะเดาะกลอนไหมเงา)', 'Passive', 0, 'สะกดจิตเบาๆ ให้เป้าหมายหลุดความลับ'),
];
const E6_TRAITS = F.LootResponse[0]!.loot.offer!;
const E6_LOOT = { loot: { offer: { strength: E6_TRAITS.strength, weakness: E6_TRAITS.weakness, skills: E6_SKILLS, items: E6_ITEMS }, chosen: null, rerollsUsed: 1, rerollLimit: 2, canReroll: true, needsNewChoice: false } };
const E7_LOOT = { loot: { ...E6_LOOT.loot, offer: null, chosen: { strength: E6_TRAITS.strength, weakness: E6_TRAITS.weakness, skill: E6_SKILLS[0]!, item: E6_ITEMS[0]! } } };
const E5_HTTP: Record<string, MockReply> = { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok({ character: null }), 'GET /api/game/character/loot': ok(E6_LOOT) };
/** ISK-215: the one reroll left is used up (2 of 2) and the pick is cleared; [ถัดไป: ตรวจทาน] saves the pick and the page goes on. */
const E6_REROLLED = { loot: { ...E6_LOOT.loot, rerollsUsed: 2, canReroll: false } };
const E6_HTTP: Record<string, MockReply> = {
  'GET /api/game': ok(noCharacterGame),
  'GET /api/game/character': ok({ character: KAI_CHARACTER }),
  'GET /api/game/character/loot': ok(E6_LOOT),
  'POST /api/game/character/loot': ok(E6_REROLLED),
  'POST /api/game/character/loot/choose': ok(E7_LOOT),
};
/** ISK-215 (loot-long): the E6 offer where the rosary has a 40-letter Thai name and a 400-letter description (the longest card there is). */
const LONG_THAI_NAME = 'ลูกประคำเงินแห่งเตาผิงที่ไม่เคยดับสนิทตลอดกาลนานแสนนาน'.slice(0, 40);
const LONG_ITEM_TEXT = 'ลูกประคำเงินเก่าแก่ที่ส่งต่อกันมาหลายชั่วอายุคน ให้ความอบอุ่นแก่ผู้ถือและคนรอบข้างในยามค่ำคืนอันหนาวเหน็บ '.repeat(8).slice(0, 400);
const LONG_ITEM: LootOption = { ...E6_ITEMS[0]!, name: `Silver Rosary of Hearth (${LONG_THAI_NAME})`, description: LONG_ITEM_TEXT };
const LONG_LOOT = { loot: { ...E6_LOOT.loot, offer: { ...E6_LOOT.loot.offer, items: [LONG_ITEM, E6_ITEMS[1]!, E6_ITEMS[2]!] } } };
/** ISK-216 (review-long): the E7 review with a 40-letter name, a 400-letter personality and the item with the 40-letter Thai name (LONG_ITEM). */
const REVIEW_LONG_NAME = [...'ไคลันผู้เดินทางข้ามโลกแห่งเงาจันทร์อำพันนิรันดร์กาลนานแสนนาน'].slice(0, 40).join('');
const REVIEW_LONG_TEXT = [...'เด็กหนุ่มนักเดินทางผมน้ำตาลตาฟ้า สวมผ้าคลุมสีเขียว ชอบพกสมุดบันทึกเล่มเล็กและเดินทางไปทุกที่โดยไม่เคยหยุดพัก '.repeat(6)].slice(0, 400).join('');
const REVIEW_LONG_LOOT = { loot: { ...E7_LOOT.loot, chosen: { ...E7_LOOT.loot.chosen, item: LONG_ITEM } } };
/** UI-E8: a rare start at the library; ไค with the Blessing status, 40/40, nobody with them, day 1. */
const E8_ORIGIN = ORIGIN.view === 'player' && ORIGIN.origin ? {
  ...ORIGIN.origin,
  kind: 'special' as const,
  // the card prints the tier label (and not the odds), so the board's "จุดเกิดหายาก" is the tier label too
  tierLabel: 'จุดเกิดหายาก',
  rarity: { label: 'จุดเกิดหายาก', oneIn: 3 },
  spawnLabel: 'ซากหอคอยใต้จันทร์อำพัน',
  location: { id: 'library', name: 'หอสมุดหลวง' },
  passive: 'Blessing of Hearth · ติดตัว · ฟื้น HP +8',
  illness: null,
  narration: 'เจ้าลืมตาขึ้นบนหน้าผาเหนือหุบเขา แสงจันทร์สีอำพันส่องลงบนมือที่มีรูนเรืองแสง',
} : null;
const E8_CHARACTER: CharacterView = { ...KAI_CHARACTER, editable: false, statuses: [{ label: 'อวยพร', kind: 'buff', description: 'โชคเข้าข้างเล็กน้อย', icon: { kind: 'builtin', name: 'fx-buff' } }] };
/** UI-E9: three items of the style (games 3 / 2 / 1; the last one off). */
const E9_STYLE = {
  verbs: [{ verb: 'describe', count: 3 }, { verb: 'formal-speech', count: 2 }],
  summary: 'ชอบฉากยาว ๆ และบทพูดแบบโบราณ',
  items: [
    { verb: 'describe', label: 'ชอบบรรยายฉากยาว', games: 3, enabled: true },
    { verb: 'formal-speech', label: 'NPC พูดสุภาพแบบโบราณ', games: 2, enabled: true },
    { verb: 'joke', label: 'ไม่ชอบมุกตลกตอนต่อสู้', games: 1, enabled: false },
  ],
};
/** ISK-218 (real use): 10 items, the first one a tag the label table does not know (the page shows the verb itself), 12 games. */
const LONG_STYLE = {
  verbs: E9_STYLE.verbs,
  summary: E9_STYLE.summary,
  items: Array.from({ length: 10 }, (_, i) => {
    if (i === 0) return { verb: 'very-long-unknown-style-tag-from-old-save', label: 'very-long-unknown-style-tag-from-old-save', games: 12, enabled: true };
    const base = E9_STYLE.items[(i - 1) % 3]!;
    return { verb: `${base.verb}-${i + 1}`, label: base.label, games: Math.max(1, 12 - i), enabled: base.enabled };
  }),
};

/** GET /api/game/surroundings with your own gauges changed, so the status column agrees with the lock (GEN-088). */
function surroundingsWith(you: Partial<CharacterView>): Readonly<Record<string, MockReply>> {
  const base = SurroundingsResponse.parse(F.SurroundingsResponse[0]);
  if (base.view !== 'player' || !base.you) throw new Error('the first SurroundingsResponse fixture is the player view');
  return { 'GET /api/game/surroundings': ok({ ...base, you: { ...base.you, ...you } }) };
}
/** GET /api/game/inventory with these Active skills (and no items), for the skill grid scenarios (ISK-175). */
function inventoryWith(names: readonly string[]) {
  const base = F.InventoryResponse[0]!.inventory.skills[0]!;
  return { inventory: { skills: names.map((name, i) => ({ ...base, id: `own-s${i + 1}`, name, usesLeftToday: 1 })), items: [], discoveries: [] } };
}
const SPENT = surroundingsWith({ stamina: { current: 0, max: 30 } });
const DOWN = surroundingsWith({ hp: { current: 0, max: 30 } });

/** GEN-091: the held finale (Q-215) and a rated game with a low average (shown only, GEN-079), both from the fixtures. */
const FINALE_TURN = F.GmPendingTurn.find((t) => t.finale)!;
const LOW_RATING = { rating: { ...F.GameRatingResponse[0]!.rating, mine: { score: 6, comment: 'ช่วงกลางเกมช้าไปหน่อย' }, average: 7.4 } };

/** An ended game whose secrets span days 1, 2, 3 and 4 and two players, so the end page's day filter shows (Q-270). */
const ENDED_LOG = F.GameLogResponse[1]!;
const LIN = ENDED_LOG.reveal!.players[0]!;
const ENDED_DAYS_LOG = {
  ...ENDED_LOG,
  reveal: {
    ...ENDED_LOG.reveal!,
    players: [
      {
        ...LIN,
        secretActions: [
          { day: 1, phase: 'EOSORIA', turn: 1, text: 'แอบฟังข่าวลือที่ตลาด', sourceRef: '1-EOSORIA-1-3' },
          ...LIN.secretActions,
          { day: 4, phase: 'SOLARION', turn: 2, text: 'ซ่อนกุญแจไว้ใต้บันไดโบสถ์', sourceRef: '4-SOLARION-2-9' },
        ],
      },
      {
        ...LIN,
        memberId: 'm-bel',
        lobbyName: 'เบล',
        characterName: 'ไรเดน',
        secretActions: [{ day: 3, phase: 'EOSORIA', turn: 1, text: 'ลอบตามนักบวชไปที่ห้องใต้ดิน', sourceRef: '3-EOSORIA-1-5' }],
      },
    ],
  },
};

/** GEN-116: turn 1's NPC line is published after turn 2's first entry (later seq, same day / phase / turn as its own narration). */
const LATE_NPC_ENTRIES: readonly RoomEntry[] = (() => {
  const first = START_ENTRIES.find((e) => e.kind === 'feed')!;
  return [
    first,
    { ...first, seq: 30, turn: first.turn === 1 ? 2 : 1, text: 'เทิร์นถัดมา: ฝนเริ่มซา', myVote: null },
    { ...ENTRIES.find((e) => e.kind === 'npc' && !e.npc?.private)!, seq: 31, day: first.day, phase: first.phase, turn: first.turn, myVote: null },
  ];
})();

// --- ISK-002: the admin game list, and games the server owner closed ---
const ADMIN_ROW = F.AdminGameRow[0]!;
/** Every status the เกม tab words (C1), one row each, plus one already closed. */
const ADMIN_GAMES = {
  games: [
    { ...ADMIN_ROW, id: 'g-lobby', name: 'ห้องรอวันหยุด', phase: 'lobby', day: null, period: null, playerCount: 2, lastActionAt: null, aiUsd: 0 },
    { ...ADMIN_ROW, id: 'g-setup', name: 'ตั้งตัวละครกันอยู่', phase: 'setup', day: null, period: null, aiUsd: 0.03 },
    ADMIN_ROW,
    { ...ADMIN_ROW, id: 'g-end', name: 'คืนจันทราโลหิต', phase: 'ended', endedReason: 'finale', day: 12, period: 'NOCTHERION', aiUsd: 1.8 },
    { ...ADMIN_ROW, id: 'g-closed', name: 'ทดลองระบบ', phase: 'ended', endedReason: 'closed', day: 2, period: 'SOLARION', aiUsd: 0.1 },
  ],
};
/** ISK-020: a GM, a player with a character, a kicked one and one ready (every state of the player panel). */
const ADMIN_MEMBERS = {
  members: [...F.AdminMembersResponse[0]!.members, { id: 'm-3', name: 'ลิน', role: 'player' as const, hasCharacter: true, ready: true, kickedAt: null }],
};
/** ISK-099: two players' memory: one with topics (a token the names read, a script as text), one with none yet. */
const MEMORY = {
  ...F.AdminPlayerMemory[0]!,
  players: [
    {
      memberId: 'm-1',
      name: 'ลิน',
      charCount: 143,
      topics: [
        { topicId: 'a1', title: 'พ่อค้า', summary: 'ต่อราคาผ้าไหมกับ {{n:merchant}} ไม่สำเร็จ แล้วรับปากว่าจะกลับมา', firstDay: 1, lastDay: 2 },
        { topicId: 'a2', title: 'ข้อความแปลก', summary: 'มีคนทิ้งโน้ต <script>alert(1)</script> ไว้หน้าร้าน', firstDay: 2, lastDay: 2 },
      ],
    },
    { memberId: 'm-2', name: 'ดาริน', charCount: 0, topics: [] },
  ],
};
const MEMORY_SET = {
  set: { name: 'Player_Memory', file: 'player-memory.json', records: 1, updatedAt: '2026-11-22T12:00:00.000Z', canUndo: false },
  value: { maxChars: 10_000, maxTopics: 6, promptTokens: 2_500 },
};
// ISK-150: one set's rows for the game-data gallery (the mock answers every set name with these rows; click the named set).
const dataSet = (name: string, value: unknown[]) => ok({ set: { name, file: `${name.toLowerCase()}.json`, records: value.length, updatedAt: '2026-11-22T12:00:00.000Z', canUndo: false }, value });
const ABILITY_BASE = { rank: 'F', alignment: 'Neutral', triggerType: 'Active', dailyLimit: 0, matchVerbTags: [], matchTargetTags: [], effects: [], note: '' };
const CLOSED_LOG =F.GameLogResponse.find((l) => l.game.closedEarly)!;

// --- ISK-016: joining a game that already started ---
/** A newcomer of a started game on day 4: their character is saved, the loot kept, not spawned yet. */
const lateGame: GameView = { ...STARTED_GAME, members: STARTED_GAME.members.map((m) => (m.id === ME ? { ...m, hasCharacter: false } : m)) };
const dayOf = (day: number) => ok({ view: 'player', at: { day, phase: 'SOLARION' }, ended: false, events: [] });
const LATE_ORIGIN =
  ORIGIN.view === 'player' && ORIGIN.origin
    ? { view: 'player', origin: { ...ORIGIN.origin, narration: `${ORIGIN.origin.narration}\n\nเรื่องราวก่อนคุณมาถึง: สามวันก่อน หอนาฬิกากลางเมืองหยุดเดิน ชาวเมืองลือกันว่ามีคนแอบเข้าไปข้างใน` } }
    : ORIGIN;
const LATE_SETUP = {
  'GET /api/game': ok(lateGame),
  'GET /api/game/timeline': dayOf(4),
  'GET /api/game/character': ok(DRAFT_CHARACTER),
  'GET /api/game/character/loot': ok(LOOT_KEPT),
  'POST /api/game/spawn': ok(LATE_ORIGIN),
  'GET /api/game/origin': ok(LATE_ORIGIN),
  ...DRAFT_SAVES,
} as const;
const SESSION_GONE: MockReply = { status: 401, body: { code: 'session_expired', message: 'session หมดอายุ เข้าเกมใหม่ด้วยโค้ดห้องและชื่อเดิม' } };
/** What an old player sees once the newcomer arrived: the arrival line in the feed and their look in the people list. */
const ARRIVAL = 'มีผู้มาใหม่ปรากฏตัวในเมือง: คนแปลกหน้า หญิงผมสั้นสีเงิน เสื้อคลุมเดินทางสีเขียว';
const ARRIVAL_ENTRIES: readonly RoomEntry[] = [...START_ENTRIES, { seq: 40, kind: 'time', day: BASE_ROOM.day, phase: BASE_ROOM.phase, turn: BASE_ROOM.turn, place: null, text: ARRIVAL }];
const ARRIVAL_PEOPLE = (() => {
  const base = SurroundingsResponse.parse(F.SurroundingsResponse[0]);
  if (base.view !== 'player') throw new Error('the first SurroundingsResponse fixture is the player view');
  const newcomer = { ref: 'p-new', avatarId: 'avatar-02', appearance: 'หญิงผมสั้นสีเงิน เสื้อคลุมเดินทางสีเขียว', injury: 'ปกติ', socialTitle: 'คนแปลกหน้า', name: null };
  return { 'GET /api/game/surroundings': ok({ ...base, people: [...base.people, newcomer] }) };
})();

// --- ISK-022: เกมของฉัน, one row per kept session, each answered by its own token (`byToken`) ---
const PLAYING_LOG = F.GameLogResponse[0]!;
const row = (key: string, gameName: string, hoursAgo: number): KnownSession => ({
  token: `mg-${key}`,
  gameId: `g-${key}`,
  gameName,
  inviteCode: 'K7Q2MX',
  playerName: 'นก',
  lastSeen: new Date(Date.UTC(2026, 10, 27, 12 - hoursAgo)).toISOString(),
});
/** Every row state of the home page's เกมของฉัน, newest first (as stored). */
export const MY_GAMES = {
  playing: row('playing', 'เมืองก่อนอุกกาบาต', 1),
  lobby: row('lobby', 'ห้องรอวันหยุด', 2),
  setup: row('setup', 'ตั้งตัวละครกันอยู่', 3),
  ended: row('ended', 'คืนจันทราโลหิต', 4),
  closed: row('closed', 'ทดลองระบบ', 5),
  expired: row('expired', 'เกมเมื่อเดือนก่อน', 6),
  kicked: row('kicked', 'ห้องที่โดนเชิญออก', 7),
  gone: row('gone', 'เกมที่ถูกลบ', 8),
  offline: row('offline', 'เกมที่เน็ตหลุด', 9),
} as const;
const asGame = (r: KnownSession, game: GameView): GameView => ({ ...game, id: r.gameId!, name: r.gameName! });
const SESSION_EXPIRED: MockReply = { status: 401, body: { code: 'session_expired', message: 'session หมดอายุ เข้าเกมใหม่ด้วยโค้ดห้องและชื่อเดิม' } };
const MY_GAME_REPLIES: Readonly<Record<string, Readonly<Record<string, MockReply>>>> = {
  [MY_GAMES.playing.token]: {
    'GET /api/game': ok(asGame(MY_GAMES.playing, STARTED_GAME)),
    'GET /api/game/log': ok({ ...PLAYING_LOG, game: { ...PLAYING_LOG.game, id: MY_GAMES.playing.gameId, at: { day: 3, phase: 'SOLARION', turn: 1 } } }),
  },
  [MY_GAMES.lobby.token]: { 'GET /api/game': ok(asGame(MY_GAMES.lobby, LOBBY_GAME)) },
  [MY_GAMES.setup.token]: {
    'GET /api/game': ok({ ...asGame(MY_GAMES.setup, STARTED_GAME), members: STARTED_GAME.members.map((m) => (m.id === ME ? { ...m, hasCharacter: false } : m)) }),
    'GET /api/game/character': ok({ character: null }),
  },
  [MY_GAMES.ended.token]: { 'GET /api/game': ok(asGame(MY_GAMES.ended, STARTED_GAME)), 'GET /api/game/log': ok(ENDED_LOG), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
  [MY_GAMES.closed.token]: {
    'GET /api/game': ok({ ...asGame(MY_GAMES.closed, STARTED_GAME), closed: { reason: 'ทดสอบระบบ', hasSummary: true } }),
    'GET /api/game/log': ok(CLOSED_LOG),
    'GET /api/game/rating': ok(F.GameRatingResponse[1]),
  },
  [MY_GAMES.expired.token]: { 'GET /api/game': SESSION_EXPIRED },
  [MY_GAMES.kicked.token]: { 'GET /api/game': { status: 403, body: { code: 'kicked', message: 'ชื่อนี้ถูกเชิญออกจากเกมแล้ว เข้าเกมนี้อีกไม่ได้' } } },
  [MY_GAMES.gone.token]: { 'GET /api/game': { status: 404, body: { code: 'game_not_found', message: 'ไม่พบเกมนี้' } } },
  [MY_GAMES.offline.token]: { 'GET /api/game': { fail: 'network' } },
  // the expired row after [เข้าใหม่] (`my-games-expired`): the same game, a new token
  'mg-renewed': { 'GET /api/game': ok(asGame(MY_GAMES.expired, STARTED_GAME)), 'GET /api/game/log': ok(PLAYING_LOG) },
};
const RENEWED_JOIN = ok({ token: 'mg-renewed', expiresAt: '2026-12-27T12:00:00.000Z', created: false, member: { id: ME, gameId: MY_GAMES.expired.gameId, name: 'นก' } });

// --- ISK-206: the rows of the boards UI-E1 / UI-E3 (same games and ages, so a screenshot can be compared with the design) ---
/** lastSeen is counted back from the moment this module loads (the mock has no fixed "now"). */
const AGO = (ms: number): string => new Date(Date.now() - ms).toISOString();
const E_HOUR = 3_600_000;
const E_DAY = 24 * E_HOUR;
const e3Row = (key: string, gameName: string, inviteCode: string, ageMs: number): KnownSession & { gameId: string; gameName: string } => ({
  token: `e3-${key}`,
  gameId: `g-e3-${key}`,
  gameName,
  inviteCode,
  playerName: 'ไค',
  lastSeen: AGO(ageMs),
});
const E3_ROWS = [
  e3Row('valley', 'หุบเขาเถ้าถ่าน', 'H4PM9X', 2 * E_HOUR),
  e3Row('bell', 'หอระฆังเงียบ', 'B8WQ3N', 26 * E_HOUR),
  e3Row('lake', 'ทะเลสาบกระจก', 'L5TR6C', 3 * E_DAY),
  e3Row('mine', 'เหมืองต้องสาป', 'M2DZ7V', 8 * E_DAY),
  e3Row('fog', 'ป่าหมอกคราม', 'F9KJ4S', 9 * E_DAY),
] as const;
/** The room of a row has `n` players: ไค (us, the first) and then the others of the boards. */
const withPlayers = (game: GameView, n: number): GameView => ({
  ...game,
  members: ['ไค', 'มิน', 'ต้น', 'เมย์', 'พลอย'].slice(0, n).map((name, i) => ({ id: i === 0 ? ME : `m-e3-${i}`, name, role: 'player' as const, ready: true, hasCharacter: true })),
  players: { ...game.players, count: n, max: 6 },
});
const atDay = (log: typeof PLAYING_LOG, id: string, day: number) => ({ ...log, game: { ...log.game, id, at: { day, phase: 'SOLARION', turn: 1 } } });
const E3_REPLIES: Readonly<Record<string, Readonly<Record<string, MockReply>>>> = {
  [E3_ROWS[0].token]: { 'GET /api/game': ok(asGame(E3_ROWS[0], withPlayers(STARTED_GAME, 4))), 'GET /api/game/log': ok(atDay(PLAYING_LOG, E3_ROWS[0].gameId, 3)) },
  [E3_ROWS[1].token]: { 'GET /api/game': ok(asGame(E3_ROWS[1], withPlayers(LOBBY_GAME, 2))) },
  [E3_ROWS[2].token]: {
    'GET /api/game': ok(asGame(E3_ROWS[2], withPlayers(STARTED_GAME, 5))),
    'GET /api/game/log': ok(atDay(ENDED_LOG, E3_ROWS[2].gameId, 12)),
    'GET /api/game/rating': ok(F.GameRatingResponse[1]),
  },
  [E3_ROWS[3].token]: {
    'GET /api/game': ok({ ...asGame(E3_ROWS[3], withPlayers(STARTED_GAME, 3)), closed: { reason: 'ทดสอบระบบ', hasSummary: true } }),
    'GET /api/game/log': ok(atDay(CLOSED_LOG, E3_ROWS[3].gameId, 2)),
    'GET /api/game/rating': ok(F.GameRatingResponse[1]),
  },
  [E3_ROWS[4].token]: { 'GET /api/game': { fail: 'network' } },
};
/** UI-E1: the home of a player who has two games. */
const E1_ROWS: readonly KnownSession[] = [E3_ROWS[0], E3_ROWS[1]];
/** ISK-207 (home-long): the longest game name a player can make, on both rows of 'เล่นต่อ' (one playing, one in the room). */
const HOME_LONG_GAME_NAME = 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด';
const LONG_ROWS = [e3Row('long-a', HOME_LONG_GAME_NAME, 'H4PM9X', 2 * E_HOUR), e3Row('long-b', HOME_LONG_GAME_NAME, 'B8WQ3N', 26 * E_HOUR)] as const;
const LONG_REPLIES: Readonly<Record<string, Readonly<Record<string, MockReply>>>> = {
  [LONG_ROWS[0].token]: { 'GET /api/game': ok(asGame(LONG_ROWS[0], withPlayers(STARTED_GAME, 4))), 'GET /api/game/log': ok(atDay(PLAYING_LOG, LONG_ROWS[0].gameId, 3)) },
  [LONG_ROWS[1].token]: { 'GET /api/game': ok(asGame(LONG_ROWS[1], withPlayers(LOBBY_GAME, 2))) },
};
/**
 * ISK-208 (my-games-long): the rows of design-e3 with the longest game name on the first one, and 15 more copies of 'หอระฆังเงียบ'
 * (each its own game id + token) = 20 rows, so the real-use run can scroll to the last row and open its ⋯ menu.
 */
const MG_LONG_FIRST = e3Row('mg-long-0', HOME_LONG_GAME_NAME, 'H4PM9X', 2 * E_HOUR);
const MG_LONG_COPIES = Array.from({ length: 15 }, (_, i) => e3Row(`mg-long-${i + 1}`, E3_ROWS[1].gameName, 'B8WQ3N', 26 * E_HOUR));
const MY_GAMES_LONG_ROWS: readonly KnownSession[] = [MG_LONG_FIRST, ...E3_ROWS.slice(1), ...MG_LONG_COPIES];
const MY_GAMES_LONG_REPLIES: Readonly<Record<string, Readonly<Record<string, MockReply>>>> = {
  ...E3_REPLIES,
  [MG_LONG_FIRST.token]: { 'GET /api/game': ok(asGame(MG_LONG_FIRST, withPlayers(STARTED_GAME, 4))), 'GET /api/game/log': ok(atDay(PLAYING_LOG, MG_LONG_FIRST.gameId, 3)) },
  ...Object.fromEntries(MG_LONG_COPIES.map((row) => [row.token, { 'GET /api/game': ok(asGame(row, withPlayers(LOBBY_GAME, 2))) }])),
};
/** ISK-244: the 6th room of the day from one IP. */
const CREATE_LIMIT: MockReply = {
  status: 429,
  body: { code: 'create_limit', message: 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้', retryAt: '2026-12-14T17:00:00.000Z' },
};

const ALL_SCREENS =CONTRACT_SCREENS.map((s) => s.id);
const room = (state: RoomState, script: readonly MockStep[] = [], entries: readonly RoomEntry[] = START_ENTRIES) => ({ state, entries, script });

export const SCENARIOS: readonly MockScenario[] = [
  {
    id: 'normal',
    title: 'ปกติ',
    note: 'เกมเริ่มแล้ว เทิร์นเปิดรับ action อยู่ที่น้ำพุ',
    session: 'player',
    screens: ALL_SCREENS,
    http: {},
    room: room(BASE_ROOM),
  },
  // ISK-118: one buff and two debuffs (one with an uploaded icon); the screens show the words only for now.
  {
    id: 'statuses',
    title: 'มีสถานะ buff 1 debuff 2',
    note: 'ตัวละครมีสถานะ 3 อย่าง: บัฟ 1 ดีบัฟ 2 (ดีบัฟตัวหนึ่งใช้ไอคอนที่อัปโหลด)',
    session: 'player',
    screens: ['character', 'play-self'],
    http: {
      'GET /api/game/character': ok({
        character: {
          ...F.CharacterResponse[0]!.character!,
          statuses: [
            { label: 'ได้รับพร', kind: 'buff', description: 'โชคเข้าข้างเล็กน้อย', icon: { kind: 'builtin', name: 'fx-blessing' } },
            { label: 'หวาดกลัว', kind: 'debuff', description: 'ใจสั่น ทำอะไรก็พลาดง่ายขึ้น', icon: { kind: 'builtin', name: 'fx-fear' } },
            { label: 'ถูกสาป', kind: 'debuff', description: 'มีบางอย่างตามติดตัว', icon: { kind: 'upload', id: 'b'.repeat(64) } },
          ],
        },
      }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'guest',
    title: 'ยังไม่เข้าเกม',
    note: 'ไม่มี session: หน้าแรกเปิดฟอร์ม join',
    session: 'guest',
    screens: ['home', 'join', 'create-game'],
    http: { 'GET /api/me': { status: 401, body: { code: 'unauthorized', message: 'กรุณาเข้าเกมใหม่' } } },
    room: room(BASE_ROOM),
  },
  // ISK-137: the home while the server's /health is still loading, and when it does not answer.
  { id: 'home-checking', title: 'หน้าแรก กำลังตรวจ server', note: 'ยังไม่ได้คำตอบจาก /health: แถบโหลด', session: 'guest', screens: ['home'], http: { 'GET /health': { pending: true } }, room: room(BASE_ROOM) },
  { id: 'home-server-down', title: 'หน้าแรก ต่อ server ไม่ได้', note: '/health ล้ม: ข้อความ + ปุ่ม [ลองใหม่] (ฟอร์มเข้าร่วมยังอยู่ กดเข้าร่วมแล้วต่อไม่ได้เหมือนกัน)', session: 'guest', screens: ['home'], http: { 'GET /health': { fail: 'network' }, 'POST /api/join': { fail: 'network' } }, room: room(BASE_ROOM) },
  // ISK-140: my-style (type any code, then [ดูสไตล์]): with data, nothing stored yet, server error.
  {
    id: 'my-style-data',
    title: 'สไตล์ของฉัน มีข้อมูล',
    note: 'ใส่รหัสอะไรก็ได้ แล้วกด [ดูสไตล์]: เห็น 3 ข้อ พร้อมสวิตช์ จำนวนเกม และปุ่มลบ',
    session: 'player',
    screens: ['my-style'],
    http: { 'POST /api/style': ok({ style: MY_STYLE, optOut: false }), 'PUT /api/style/item': ok({ style: MY_STYLE, optOut: false }), 'POST /api/style/item/delete': ok({ style: MY_STYLE, optOut: false }) },
    room: room(BASE_ROOM),
  },
  {
    id: 'my-style-long',
    title: 'สไตล์ของฉัน ยาวที่สุด',
    note: 'ใส่รหัสอะไรก็ได้ แล้วกด [ดูสไตล์]: 10 ข้อ ข้อแรกเป็นแท็กที่ไม่รู้จัก (แสดง verb) จาก 12 เกม',
    session: 'player',
    screens: ['my-style'],
    http: {
      'POST /api/style': ok({ style: LONG_STYLE, optOut: false }),
      'PUT /api/style/item': ok({ style: LONG_STYLE, optOut: false }),
      'POST /api/style/item/delete': ok({ style: LONG_STYLE, optOut: false }),
      'POST /api/style/delete': ok({ style: null, optOut: false }),
    },
    room: room(BASE_ROOM),
  },
  { id: 'my-style-empty', title: 'สไตล์ของฉัน ยังไม่มี', note: 'ใส่รหัสอะไรก็ได้ แล้วกด [ดูสไตล์]: ขึ้นสถานะว่าง', session: 'player', screens: ['my-style'], http: { 'POST /api/style': ok({ style: null, optOut: false }) }, room: room(BASE_ROOM) },
  { id: 'my-style-error', title: 'สไตล์ของฉัน ล้ม', note: 'ใส่รหัสอะไรก็ได้ แล้วกด [ดูสไตล์]: ขึ้นข้อความผิดพลาด', session: 'player', screens: ['my-style'], http: { 'POST /api/style': { fail: 'network' } }, room: room(BASE_ROOM) },
  {
    id: 'lobby',
    title: 'ห้องรอ ก่อนเริ่ม',
    note: 'เรากด [พร้อม] แล้ว (1/3) ยังมีคนไม่สร้างตัวละคร',
    session: 'player',
    screens: ['home', 'lobby'],
    http: { 'GET /api/game': ok(LOBBY_GAME), 'GET /api/game/character': ok(DRAFT_CHARACTER), 'POST /api/game/start': START_NOT_READY },
    room: room(BASE_ROOM),
  },
  // ISK-206: the boards UI-E1 (home with two games), UI-E2 (create form, 6th room of the day) and UI-E3 (เกมของฉัน, five rows).
  {
    id: 'design-e1',
    title: 'ดีไซน์ UI-E1 หน้าแรก มี 2 เกม',
    note: 'หน้าแรกของคนที่มีเกม 2 เกม: หุบเขาเถ้าถ่าน (กำลังเล่น วันที่ 3) และ หอระฆังเงียบ (ห้องรอ)',
    session: 'guest',
    screens: ['home'],
    http: {},
    homeRows: E1_ROWS,
    // ISK-207: each row of 'เล่นต่อ' is asked with its own token (the same replies as the rows of design-e3)
    byToken: E3_REPLIES,
    room: room(BASE_ROOM),
  },
  // ISK-207: the same page with the longest game name on both rows (the real-use run measures that nothing overflows)
  {
    id: 'home-long',
    title: 'หน้าแรก ชื่อเกมยาวมาก 2 เกม',
    note: 'หน้าแรกเหมือน UI-E1 แต่ทั้ง 2 เกมชื่อ "ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด": ชื่อถูกตัดด้วย … ป้ายสถานะยังอยู่ในแถว',
    session: 'guest',
    screens: ['home'],
    http: {},
    homeRows: LONG_ROWS,
    byToken: LONG_REPLIES,
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e2',
    title: 'ดีไซน์ UI-E2 สร้างห้อง ครบ 5 ห้อง',
    note: 'กด [สร้างเกม]: 429 create_limit (ISK-244) สร้างได้โดยไม่ต้องมีโค้ดสร้างห้อง และไม่มีรหัสผู้เล่น',
    session: 'guest',
    screens: ['create-game'],
    http: { 'POST /api/games': CREATE_LIMIT },
    createDraft: { values: { gameName: 'หุบเขาเถ้าถ่าน', tone: 'A', npcDialogue: 'normal', name: 'ไค' } },
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e3',
    title: 'ดีไซน์ UI-E3 เกมของฉัน 5 เกม',
    note: 'กำลังเล่น (วันที่ 3, 4 คน) / ห้องรอ (2 คน) / จบแล้ว (วันที่ 12, 5 คน) / ปิดแล้ว (วันที่ 2, 3 คน) / เน็ตหลุด',
    session: 'guest',
    screens: ['home'],
    http: {},
    byToken: E3_REPLIES,
    myGames: E3_ROWS,
    room: room(BASE_ROOM),
  },
  // ISK-208: the real-use run of เกมของฉัน: 20 rows, the first with the longest game name (names cut with …, the ⋯ menu of the last row stays on screen)
  {
    id: 'my-games-long',
    title: 'เกมของฉัน 20 เกม ชื่อยาวมาก',
    note: 'เหมือน design-e3 แต่แถวแรกชื่อ "ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด" และมี "หอระฆังเงียบ" เพิ่มอีก 15 เกม (รวม 20 แถว)',
    session: 'guest',
    screens: ['home'],
    http: {},
    byToken: MY_GAMES_LONG_REPLIES,
    myGames: MY_GAMES_LONG_ROWS,
    room: room(BASE_ROOM),
  },
  // ISK-232: the UI-E4 board's waiting room: ป้าย 'เจ้าของห้อง', [เริ่มผจญภัย] and "รอต้นสร้างตัวละครอีก 1 คน" (ISK-210 draws it).
  {
    id: 'design-e4',
    title: 'ดีไซน์ UI-E4 ห้องรอ (เจ้าของห้อง)',
    note: 'หุบเขาเถ้าถ่าน โค้ด 7K2Q 4/6 คน: ไค (เรา เจ้าของห้อง) มิน เมย์ พร้อมแล้ว ต้นยังไม่สร้างตัวละคร; เริ่มเกม = 200, ลบเกม = 204',
    session: 'player',
    screens: ['lobby'],
    http: {
      'GET /api/me': ok({ member: { ...F.MeResponse[0]!.member, name: 'ไค' } }),
      'GET /api/game': ok(E4_GAME),
      'GET /api/game/character': ok(E4_CHARACTER),
      'POST /api/game/ready': ok(E4_GAME),
      // ISK-206: the owner's [เริ่มผจญภัย]: 200 with the started game (ISK-232 C3).
      'POST /api/game/start': ok({ ...STARTED_GAME, name: E4_GAME.name, inviteCode: E4_GAME.inviteCode }),
      // ISK-233: the owner's [ลบเกม] (ISK-210 draws it): 204, everyone leaves the room.
      'DELETE /api/game': { status: 204, body: null },
    },
    room: room(BASE_ROOM),
  },
  // ISK-213: the boards UI-E5 / E6 / E7 (character steps 1-3), UI-E8 (origin card) and UI-E9 (my-style after a code).
  {
    id: 'design-e5',
    title: 'ดีไซน์ UI-E5 สร้างตัวละคร ขั้น 1',
    note: 'ไค: ชาย วัยรุ่น ผมน้ำตาลสั้น ตาฟ้า ชุดเดินทาง ไม่มีลักษณะเด่น สมส่วน กรอกชื่อ บุคลิก และรายละเอียดแล้ว',
    session: 'player',
    screens: ['character'],
    http: E5_HTTP,
    characterDraft: { step: 0, ...KAI_DRAFT },
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e6',
    title: 'ดีไซน์ UI-E6 สร้างตัวละคร ขั้น 2',
    note: 'AI เสนอ 3 สกิล + 3 ไอเท็ม เลือกลูกประคำเงินแห่งเตาผิงแล้ว สุ่มใหม่ไปแล้ว 1 จาก 2 ครั้ง',
    session: 'player',
    screens: ['character'],
    http: E6_HTTP,
    characterDraft: { step: 1, ...KAI_DRAFT, pick: { itemId: E6_ITEMS[0]!.id } },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-long',
    title: 'ขั้น 2 ข้อความยาวที่สุด',
    note: 'เหมือน design-e6 แต่ไอเท็มชิ้นแรกชื่อไทย 40 ตัวอักษรและคำอธิบาย 400 ตัวอักษร (การ์ดต้องไม่ล้น ปุ่มไม่ถูกทับ)',
    session: 'player',
    screens: ['character'],
    http: { ...E6_HTTP, 'GET /api/game/character/loot': ok(LONG_LOOT) },
    characterDraft: { step: 1, ...KAI_DRAFT, pick: { itemId: LONG_ITEM.id } },
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e7',
    title: 'ดีไซน์ UI-E7 สร้างตัวละคร ขั้น 3 ตรวจทาน',
    note: 'ไค HP 40/40 Stamina 30/30 ความประพฤติเป็นกลาง (ไม่มีตัวเลขกรรม) ของติดตัว: ลูกประคำเงินแห่งเตาผิง (มอบ Blessing of Hearth)',
    session: 'player',
    screens: ['character'],
    http: { ...E6_HTTP, 'GET /api/game/character/loot': ok(E7_LOOT) },
    characterDraft: { step: 2, ...KAI_DRAFT },
    room: room(BASE_ROOM),
  },
  {
    id: 'review-long',
    title: 'ขั้น 3 ข้อความยาวที่สุด',
    note: 'เหมือน design-e7 แต่ชื่อตัวละคร 40 ตัวอักษร คำบรรยายตัวตน 400 ตัวอักษร และชื่อของติดตัว 40 ตัวอักษร (การ์ดและ panel ต้องไม่ล้น ปุ่มไม่ถูกทับ)',
    session: 'player',
    screens: ['character'],
    http: { ...E6_HTTP, 'GET /api/game/character': ok({ character: { ...KAI_CHARACTER, name: REVIEW_LONG_NAME, personality: REVIEW_LONG_TEXT } }), 'GET /api/game/character/loot': ok(REVIEW_LONG_LOOT) },
    characterDraft: { step: 2, ...KAI_DRAFT, name: REVIEW_LONG_NAME, personality: REVIEW_LONG_TEXT },
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e8',
    title: 'ดีไซน์ UI-E8 การ์ดจุดเกิด',
    note: 'ซากหอคอยใต้จันทร์อำพัน (หอสมุดหลวง) จุดเกิดหายาก 1 ใน 3 ติดตัว Blessing of Hearth สถานะอวยพร ไม่มีเพื่อนร่วมทาง เริ่มวันที่ 1',
    session: 'player',
    screens: ['origin-card'],
    http: {
      'GET /api/game/origin': ok({ view: 'player', origin: E8_ORIGIN }),
      'GET /api/game/character': ok({ character: E8_CHARACTER }),
      'GET /api/game/companions': ok({ companions: [] }),
      'GET /api/game/timeline': ok({ view: 'player', at: { day: 1, phase: 'EOSORIA' }, ended: false, events: [] }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'design-e9',
    title: 'ดีไซน์ UI-E9 สไตล์ของฉัน',
    note: 'ใส่รหัสอะไรก็ได้ แล้วกด [ดูสไตล์]: 3 ข้อ (3 / 2 / 1 เกม ข้อที่ 3 ปิดอยู่) เปิด/ปิด/ลบรายข้อและลบทั้งหมดได้',
    session: 'player',
    screens: ['my-style'],
    http: {
      'POST /api/style': ok({ style: E9_STYLE, optOut: false }),
      'PUT /api/style/item': ok({ style: E9_STYLE, optOut: false }),
      'POST /api/style/item/delete': ok({ style: E9_STYLE, optOut: false }),
      'POST /api/style/delete': ok({ style: null, optOut: false }),
    },
    room: room(BASE_ROOM),
  },
  // ISK-210: the same room with ต้น ready too: [เริ่มผจญภัย] is on; a double click on it sends one POST.
  {
    id: 'lobby-ready',
    title: 'ห้องรอ ทุกคนพร้อม (เจ้าของห้อง)',
    note: 'เหมือน design-e4 แต่ต้นสร้างตัวละครและพร้อมแล้ว: [เริ่มผจญภัย] กดได้ → 200 เข้าห้องเล่น',
    session: 'player',
    screens: ['lobby'],
    http: {
      'GET /api/me': ok({ member: { ...F.MeResponse[0]!.member, name: 'ไค' } }),
      'GET /api/game': ok(E4_READY),
      'GET /api/game/character': ok(E4_CHARACTER),
      'POST /api/game/ready': ok(E4_READY),
      'POST /api/game/start': ok({ ...STARTED_GAME, name: E4_GAME.name, inviteCode: E4_GAME.inviteCode }),
      'DELETE /api/game': { status: 204, body: null },
    },
    room: room(BASE_ROOM),
  },
  // ISK-210 (C14): the real long case: 6 players with 24-character names, a 50-character game name, one not ready.
  {
    id: 'lobby-long',
    title: 'ห้องรอ ชื่อยาว 6 คน (เจ้าของห้อง)',
    note: 'ชื่อเกมยาว 50 ตัว ผู้เล่น 6 คน ชื่อละ 24 ตัว เจ้าของห้องคือคนแรก มี 1 คนยังไม่พร้อม: ชื่อต้องไม่ล้น ปุ่มต้องไม่ถูกทับ',
    session: 'player',
    screens: ['lobby'],
    http: {
      'GET /api/me': ok({ member: { ...F.MeResponse[0]!.member, name: LONG_NAMES[0]! } }),
      'GET /api/game': ok(LONG_GAME),
      'GET /api/game/character': ok(E4_CHARACTER),
      'POST /api/game/ready': ok(LONG_GAME),
      'POST /api/game/start': START_NOT_READY,
      'DELETE /api/game': { status: 204, body: null },
    },
    room: room(BASE_ROOM),
  },
  // ISK-260 (C12): the same lobby with a very long player name (the header keeps its height; the name is cut with …).
  {
    id: 'lobby-long-name',
    title: 'ห้องรอ ชื่อผู้เล่นยาว',
    note: 'เหมือนห้องรอ แต่ชื่อเราคือ "อัศวินผู้พเนจรแห่งทุ่งหญ้าเงิน": หัวเว็บไม่สูงขึ้น ไม่ล้น',
    session: 'player',
    screens: ['lobby'],
    http: {
      'GET /api/me': ok({ member: { ...F.MeResponse[0]!.member, name: LONG_NAME } }),
      'GET /api/game': ok({ ...LOBBY_GAME, members: LOBBY_GAME.members.map((m) => (m.id === ME ? { ...m, name: LONG_NAME } : m)) }),
      'GET /api/game/character': ok(DRAFT_CHARACTER),
    },
    room: room(BASE_ROOM),
  },
  // ISK-019: the lobby with no host, one frame per state.
  {
    id: 'lobby-alone',
    title: 'ห้องรอ ยังมีผู้เล่นคนเดียว',
    note: 'Online ต้องมีผู้เล่นอย่างน้อย 2 คน: รอผู้เล่นอีกอย่างน้อย 1 คน',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok(aloneGame), 'POST /api/game/ready': ok(aloneGame) },
    room: room(BASE_ROOM),
  },
  {
    id: 'lobby-waiting',
    title: 'ห้องรอ รอทุกคนพร้อม',
    note: 'เรายังไม่กด [พร้อม]; อีกคนพร้อมแล้ว (1/3) กดแล้วได้ (2/3)',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok(waitingGame), 'POST /api/game/ready': ok(LOBBY_GAME_TWO_READY) },
    room: room(BASE_ROOM),
  },
  {
    id: 'lobby-start-blocked',
    title: 'ทุกคนพร้อมแต่ AI GM ยังไม่พร้อม',
    note: 'lobby_start_blocked: แถบเหตุผล + [ลองเริ่มอีกครั้ง]; ISK-232: เจ้าของกดเริ่ม (POST /api/game/start) ตอบ 503, กดพร้อมไม่เริ่มเกมแล้ว',
    session: 'player',
    screens: ['lobby'],
    http: {
      'GET /api/game': ok(allReadyGame),
      'POST /api/game/ready': ok(allReadyGame),
      'POST /api/game/start': { status: 503, body: { code: 'ai_not_ready', message: START_BLOCKED } },
    },
    room: { ...room(BASE_ROOM), lobby: [{ type: 'lobby_start_blocked', reason: START_BLOCKED }] },
  },
  {
    id: 'lobby-single',
    title: 'ห้องรอ เล่นคนเดียว',
    note: 'กดพร้อมเพื่อเริ่มเกม',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok(singleGame), 'POST /api/game/ready': ok(singleGame) },
    room: room(BASE_ROOM),
  },
  {
    id: 'lobby-load-failed',
    title: 'ห้องรอ โหลดไม่ได้',
    note: 'GET /api/game ล้ม: ข้อความ error + ปุ่ม [ลองใหม่]',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': { fail: 'network' } },
    room: room(BASE_ROOM),
  },
  // ISK-019: the create form filled from a draft; `create-error` refuses the memory (409, Q-400) when you press สร้าง.
  {
    id: 'create-filled',
    title: 'สร้างเกม กรอกแล้ว',
    note: 'ฟอร์มที่กรอกครบ GM คน (ISK-244: ไม่มีช่อง create code และขั้นแก้ scenario)',
    session: 'guest',
    screens: ['create-game'],
    http: {},
    room: room(BASE_ROOM),
    createDraft: FILLED_DRAFT,
  },
  {
    id: 'create-error',
    title: 'สร้างเกมไม่สำเร็จ',
    note: 'กด [สร้างเกม]: 409 ความทรงจำใช้ไม่ได้ ข้อความ error ค่าที่กรอกยังอยู่',
    session: 'guest',
    screens: ['create-game'],
    http: { 'POST /api/games': { status: 409, body: { code: 'not_allowed', message: 'เลือกเกมนี้เป็นความทรงจำไม่ได้' } } },
    room: room(BASE_ROOM),
    createDraft: FILLED_DRAFT,
  },
  // ISK-244: the 6th room of the day from one IP.
  {
    id: 'create-limit',
    title: 'สร้างห้องครบ 5 ห้องของวันนี้',
    note: 'กด [สร้างเกม]: 429 create_limit ข้อความใต้ปุ่มสร้าง ค่าที่กรอกยังอยู่',
    session: 'guest',
    screens: ['create-game'],
    http: {
      'POST /api/games': {
        status: 429,
        body: { code: 'create_limit', message: 'สร้างห้องครบ 5 ห้องของวันนี้แล้ว ลองใหม่พรุ่งนี้', retryAt: '2026-12-14T17:00:00.000Z' },
      },
    },
    room: room(BASE_ROOM),
    createDraft: FILLED_DRAFT,
  },
  {
    id: 'no-character',
    title: 'ยังไม่มีตัวละคร',
    note: 'สร้างตัวละครใหม่ + ของติดตัวที่ AI เสนอ',
    session: 'player',
    screens: ['lobby', 'character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(F.CharacterResponse[1]),
      'GET /api/game/character/loot': ok(LOOT_OFFER),
      ...DRAFT_SAVES,
    },
    room: room(BASE_ROOM),
  },
  // ISK-007: the looks part of the identity step
  {
    id: 'looks-loading',
    title: 'ตัวเลือกหน้าตากำลังโหลด',
    note: 'รูป avatar 12 แบบขึ้นแล้ว ชิปยังไม่มา',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(F.CharacterResponse[1]), 'GET /api/appearance-options': { pending: true } },
    room: room(BASE_ROOM),
  },
  // ISK-191: the personality library
  {
    id: 'personality-loading',
    title: 'คลังบุคลิกกำลังโหลด',
    note: 'ปุ่มสุ่มบุคลิกปิดอยู่ ช่องพิมพ์ใช้ได้',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(F.CharacterResponse[1]), 'GET /api/personality-options': { pending: true } },
    room: room(BASE_ROOM),
  },
  {
    id: 'personality-error',
    title: 'คลังบุคลิกโหลดไม่ได้',
    note: 'ปุ่มสุ่มบุคลิกปิดพร้อมเหตุผล ช่องพิมพ์ใช้ได้',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(F.CharacterResponse[1]), 'GET /api/personality-options': { fail: 'network' } },
    room: room(BASE_ROOM),
  },
  {
    id: 'looks-error',
    title: 'ตัวเลือกหน้าตาโหลดไม่ได้',
    note: 'ติดต่อ server ไม่ได้: ข้อความ + ลองใหม่',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(F.CharacterResponse[1]), 'GET /api/appearance-options': { fail: 'network' } },
    room: room(BASE_ROOM),
  },
  {
    id: 'looks-extra-forbidden',
    title: 'รายละเอียดเพิ่มเติมมีชื่อ NPC',
    note: 'กดถัดไปแล้ว server ตอบ 400 extra_forbidden: ข้อความใต้ช่องรายละเอียดเพิ่มเติม',
    session: 'player',
    screens: ['character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(F.CharacterResponse[1]),
      'POST /api/game/character': refused({ code: 'extra_forbidden', message: 'รายละเอียดเพิ่มเติมใส่ชื่อ NPC หรือ {{ }} ไม่ได้' }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'looks-invalid-trait',
    title: 'ชิปที่เลือกถูกซ่อนไปแล้ว',
    note: 'กดถัดไปแล้ว server ตอบ 400 invalid_trait (build): ข้อความที่หมวดรูปร่าง',
    session: 'player',
    screens: ['character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(F.CharacterResponse[1]),
      'POST /api/game/character': refused({ code: 'invalid_trait', message: 'กรุณาเลือกลักษณะภายนอกให้ครบทุกหมวด', field: 'build' }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'avatars',
    title: 'รูป avatar ในห้องเล่น',
    note: 'ตัวเรามี avatar-03 (HUD + กล่องของเรา) ผู้เล่นอื่นที่ไม่รู้จักมี avatar-05; ตัวละครเก่าไม่มี avatar = ตัวอักษรแรก (ดู "ปกติ")',
    session: 'player',
    screens: ['play-top-bar', 'play-feed'],
    http: surroundingsWith({ avatarId: 'avatar-03', appearance: F.CharacterResponse[2]!.character!.appearance }),
    room: room(waitingRoom),
  },
  {
    id: 'lobby-join',
    title: 'ห้องรอ มีคนเข้าเพิ่ม',
    note: 'สมาชิกใหม่ (ปลา) เข้าห้องหลังเปิดหน้าไม่กี่วินาที',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok(LOBBY_GAME) },
    httpScript: { 'GET /api/game': [{ afterMs: 4000, reply: ok(joinedGame) }] },
    room: room(BASE_ROOM),
  },
  {
    id: 'start-while-creating',
    title: 'เกมเริ่มระหว่างสร้างตัวละคร',
    note: 'ทุกคนพร้อมแล้วเกมเริ่มเองตอนหน้าสร้างตัวละครยังเปิดอยู่: พาไปหน้าเล่น แก้ไม่ได้แล้ว',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok({ ...LOBBY_GAME, startBlockers: [] }), 'GET /api/game/character': ok(DRAFT_CHARACTER), 'GET /api/game/character/loot': ok(LOOT_KEPT), ...DRAFT_SAVES },
    httpScript: { 'GET /api/game': [{ afterMs: 12_000, reply: ok(STARTED_GAME) }] },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-loading',
    title: 'รอ AI เสนอของติดตัว',
    note: 'กดให้ AI วิเคราะห์แล้วคำตอบยังไม่มา',
    session: 'player',
    screens: ['character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(DRAFT_CHARACTER),
      'GET /api/game/character/loot': ok(LOOT_EMPTY),
      'POST /api/game/character/loot': { pending: true },
      ...DRAFT_SAVES,
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-error',
    title: 'AI วิเคราะห์บุคลิกล้ม',
    note: 'AI ไม่ตอบ (503): ขึ้นข้อความ + ปุ่มลองใหม่ ไม่นับเป็นการสุ่ม',
    session: 'player',
    screens: ['character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(DRAFT_CHARACTER),
      'GET /api/game/character/loot': ok(LOOT_EMPTY),
      'POST /api/game/character/loot': { status: 503, body: { code: 'ai_unavailable', message: 'วิเคราะห์ไม่สำเร็จ ลองอีกครั้ง' } },
      ...DRAFT_SAVES,
    },
    room: room(BASE_ROOM),
  },
  // ISK-139: the rest of the states of step 2 (E6): the AI's offer, a kept set (and step 3 from it), a set to choose again, a failed load
  {
    id: 'loot-offer',
    title: 'AI เสนอของติดตัวแล้ว',
    note: 'ขั้น 2: การ์ด skill และไอเท็ม ยังไม่ได้เลือก (กดเลือก = ขึ้นกรอบ, กดยืนยันโดยไม่ครบ = ข้อความใต้กลุ่ม)',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(DRAFT_CHARACTER), 'GET /api/game/character/loot': ok(LOOT_OFFER), ...DRAFT_SAVES },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-kept',
    title: 'เลือกของติดตัวแล้ว',
    note: 'ขั้น 2 มีชุดที่เลือกไว้ และกดไปขั้น 3 ตรวจทานได้ (ปุ่มขั้นที่ 3 บนแถบขั้นตอน)',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(DRAFT_CHARACTER), 'GET /api/game/character/loot': ok(LOOT_KEPT), ...DRAFT_SAVES },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-need-new',
    title: 'ของติดตัวชุดเก่า ต้องเลือกใหม่',
    note: 'ชุด Common จากก่อนมีชีตใช้ไม่ได้แล้ว: ข้อความเตือน + ปุ่มให้ AI วิเคราะห์ใหม่',
    session: 'player',
    screens: ['character'],
    http: {
      'GET /api/game': ok(noCharacterGame),
      'GET /api/game/character': ok(DRAFT_CHARACTER),
      'GET /api/game/character/loot': ok({ loot: { ...LOOT_OFFER.loot, offer: null, chosen: null, needsNewChoice: true } }),
      ...DRAFT_SAVES,
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'loot-load-failed',
    title: 'โหลดของติดตัวไม่ได้',
    note: 'ต่อ server ไม่ได้ตอนเปิดขั้น 2: ErrorState + ปุ่มลองใหม่',
    session: 'player',
    screens: ['character'],
    http: { 'GET /api/game': ok(noCharacterGame), 'GET /api/game/character': ok(DRAFT_CHARACTER), 'GET /api/game/character/loot': { fail: 'network' }, ...DRAFT_SAVES },
    room: room(BASE_ROOM),
  },
  {
    id: 'origin-rare',
    title: 'จุดเกิดหายาก เรื่องยังเขียนไม่เสร็จ',
    note: 'การ์ดจุดเกิดติดป้าย "หายาก" และ AI ยังเขียน narration อยู่',
    session: 'player',
    screens: ['origin-card'],
    http: {
      'GET /api/game/origin': ok({ view: 'player', origin: RARE_ORIGIN }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'origin-long',
    title: 'การ์ดจุดเกิดยาว (ISK-264)',
    note: 'เรื่องข้ามโลก 3 ย่อหน้า + โรคประจำตัว: การ์ดสูงกว่าจอ หัวการ์ดและปุ่มเริ่มเล่นต้องอยู่ในจอ เนื้อหากลางเลื่อนได้',
    session: 'player',
    screens: ['origin-card'],
    http: {
      'GET /api/game/origin': ok({ view: 'player', origin: LONG_ORIGIN }),
      'GET /api/game/character': ok(F.CharacterResponse[0]),
      // ISK-217: the start button says the day it starts on
      'GET /api/game/timeline': ok({ view: 'player', at: { day: 1, phase: 'EOSORIA' }, ended: false, events: [] }),
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'waiting',
    title: 'รอคนอื่นส่ง',
    note: 'ส่ง action แล้ว รออีกคน แล้วเทิร์นปิด สรุปผล และเปิดเทิร์นใหม่ตามลำดับ',
    session: 'player',
    screens: ['play-top-bar', 'play-action', 'play-lock'],
    http: {},
    room: room(waitingRoom, [
      { afterMs: 2000, op: 'othersSubmit' },
      { afterMs: 3500, op: 'closeTurn' },
      { afterMs: 6000, op: 'nextTurn' },
    ]),
  },
  // ISK-175: the skill grid of the desktop Play page (mockup P1): six Active skills fill two rows; none shows the empty card.
  {
    id: 'many-skills',
    title: 'มีสกิล 6 อย่าง',
    note: 'ตัวละครมีสกิล Active 6 อย่าง ตารางสกิลวางหลายแถว',
    session: 'player',
    screens: ['play-self'],
    http: { 'GET /api/game/inventory': ok(inventoryWith(['Glare of Truth', 'Blessing of Hearth', 'Luminous Blade', 'Shadow Step', 'Iron Will', 'Healing Hymn'])) },
    room: room(BASE_ROOM),
  },
  // ISK-195: the play room with the content of the design boards (UI-P1 / UI-M1 / UI-P2 / UI-M2), for the [design] comparisons.
  {
    id: 'design-play',
    title: 'ห้องเล่นตามดีไซน์',
    note: 'เนื้อหาเดียวกับบอร์ด UI-P1/M1/P2/M2: โบสถ์แห่งรุ่งอรุณ วันที่ 3 ยามดึก ไค HP 28/40 คุยกับเลดี้เซเรน่า มีสกิล 6 อย่าง',
    session: 'player',
    screens: ['play-action'],
    http: DESIGN_HTTP(SERENA_PRESENT),
    room: room(DESIGN_ROOM, [], DESIGN_ENTRIES),
    talkingTo: 'n-serena',
    draft: 'ข้าจะยืนบังมินไว้ แล้วฟัน Luminous Strike',
    scene: DESIGN_SCENE,
  },
  // ISK-266: our action is sent (the floating "ส่งแล้ว…[แก้ไข]" bar shows) and the feed is long, to check the last bubble clears the bar.
  {
    id: 'play-sent-long',
    title: 'ส่ง action แล้ว ห้องเล่นยาว',
    note: 'ไคส่งแล้ว (เปิดเผย) รอผู้เล่นอื่น 1/3 แถบ "ส่งแล้ว…[แก้ไข]" ลอยเหนือแถวคำสั่ง ฟีดยาวต้องเลื่อนถึง bubble ล่างสุดได้',
    session: 'player',
    screens: ['play-action'],
    http: DESIGN_HTTP(SERENA_PRESENT),
    room: room(
      {
        ...DESIGN_ROOM,
        status: 'collecting',
        members: DESIGN_ROOM.members.filter((m) => m.memberId !== 'm-may').map((m) => (m.memberId === ME ? { ...m, submitted: true } : m)),
        submittedCount: 1,
        you: { ...DESIGN_ROOM.you, action: { text: 'เดินทางไปยังป่านอกเมือง', visibility: 'public', rest: false } },
      },
      [],
      [
        ...DESIGN_ENTRIES,
        ...[
          'ลมเย็นพัดผ่านซากปรักหักพัง เสียงน้ำหยดดังก้องไปทั่วโถง',
          'เงาของงูยักษ์เลื้อยหายเข้าไปในรอยแยกของผนังหิน ทิ้งรอยเมือกเงาวาวไว้บนพื้น',
          'ตะเกียงของเซเรน่าสั่นไหว แสงสีเหลืองอ่อนเผยให้เห็นอักขระโบราณบนเสาต้นใหญ่',
          'จากชั้นล่างมีเสียงโซ่ลากเบาๆ ราวกับมีใครบางคนยังตื่นอยู่ในความมืด',
          'กลิ่นกำมะถันจางลง แทนที่ด้วยกลิ่นดินชื้นและควันธูปเก่าแก่จากแท่นบูชา',
          'ประตูบานเล็กด้านหลังแท่นเปิดแง้มอยู่ ลมหนาวไหลผ่านช่องนั้นออกไปนอกโบสถ์',
        ].map((text, i): RoomEntry => ({ seq: 8 + i, kind: 'narration', ...DESIGN_AT, place: null, text })),
      ],
    ),
    scene: DESIGN_SCENE,
  },
  {
    id: 'design-play-no-npc',
    title: 'ห้องเล่นตามดีไซน์: ไม่มี NPC',
    note: 'เหมือน design-play แต่ในฉากไม่มี NPC และไม่มีบรรทัดของ NPC',
    session: 'player',
    screens: ['play-action'],
    http: DESIGN_HTTP([]),
    room: room(DESIGN_ROOM, [], DESIGN_ENTRIES.filter((e) => e.kind !== 'npc')),
    scene: DESIGN_SCENE,
  },
  {
    id: 'design-play-npc-swap',
    title: 'ห้องเล่นตามดีไซน์: NPC เปลี่ยนคน',
    note: 'เหมือน design-play แต่ไม่ได้คุยกับใคร และบรรทัดสุดท้ายเป็นคำพูดของโนอา',
    session: 'player',
    screens: ['play-action'],
    http: DESIGN_HTTP([...SERENA_PRESENT, { ref: 'n-npc01', name: 'โนอา', nameRevealed: true, art: 'npc-01' }]),
    room: room(DESIGN_ROOM, [], [...DESIGN_ENTRIES, { seq: 8, kind: 'npc', ...DESIGN_AT, place: null, text: 'ข้าก็ได้ยินเหมือนกัน ระวังตัวด้วย', npc: { ref: 'n-npc01', name: 'โนอา', art: 'npc-01', kind: 'dialogue' } }]),
    scene: DESIGN_SCENE,
  },
  {
    id: 'no-skills',
    title: 'ไม่มีสกิล',
    note: 'ตัวละครไม่มีสกิลเลย การ์ดสกิลบอกว่ายังไม่มี',
    session: 'player',
    screens: ['play-self'],
    http: { 'GET /api/game/inventory': ok(inventoryWith([])) },
    room: room(BASE_ROOM),
  },
  { id: 'exhausted', title: 'หมดแรง', note: 'Stamina หมด ต้องพักเทิร์นนี้', session: 'player', screens: ['play-lock', 'play-action', 'play-self'], http: SPENT, room: room(lockState('exhausted')) },
  { id: 'unconscious', title: 'สลบ', note: 'HP 0 สลบ 1 เทิร์น', session: 'player', screens: ['play-lock', 'play-action', 'play-self'], http: DOWN, room: room(lockState('unconscious')) },
  { id: 'resolving', title: 'กำลังสรุปผล', note: 'เทิร์นปิดแล้ว AI GM กำลังสรุป', session: 'player', screens: ['play-lock', 'play-action'], http: {}, room: room(lockState('resolving')) },
  { id: 'traveling', title: 'กำลังเดินทางข้ามโซน', note: 'เทิร์นนี้คือการเดินทาง (lock ที่ server ยังไม่ส่ง)', session: 'player', screens: ['play-lock', 'play-place'], http: {}, room: room(lockState('traveling')) },
  { id: 'recovering', title: 'พักฟื้น', note: 'พักที่สถานพยาบาล (GEN-070)', session: 'player', screens: ['play-lock'], http: {}, room: room(lockState('recovering')) },
  {
    id: 'astral',
    title: 'Astral Spirit',
    note: 'ตายถาวร ส่งลางสังหรณ์ได้คืนละครั้ง (GEN-070)',
    session: 'player',
    screens: ['play-lock', 'play-astral', 'play-private'],
    http: {},
    room: room(lockState('astral_spirit'), [], ENTRIES.filter((e) => e.kind !== 'hit')),
  },
  {
    id: 'secret-used',
    title: 'quota ลับหมด',
    note: 'ใช้ Secret ของวันนี้แล้ว ส่ง Secret อีกจะถูกปฏิเสธ',
    session: 'player',
    screens: ['play-action'],
    http: {},
    room: room(ROOM_STATES.find((s) => s.you.secretUsed)!),
  },
  {
    id: 'vote',
    title: 'ให้คะแนน AI GM',
    note: 'ข้อความ AI GM 3 สถานะ: ยังไม่โหวต (seq 10) / ถูกใจ (11) / ไม่ถูกใจ (12); entry ที่ไม่ใช่ AI ไม่มี myVote',
    session: 'player',
    screens: ['play-action'],
    http: {},
    room: room(BASE_ROOM),
  },
  {
    id: 'hit',
    title: 'โดนผลจากคนอื่น',
    note: 'ผู้เล่นอื่นขโมยของ: การ์ด "เกิดกับคุณ" มาหลังเปิดห้อง',
    session: 'player',
    screens: ['play-hit', 'play-private', 'play-self'],
    http: {},
    room: room(BASE_ROOM, [{ afterMs: 1500, op: 'hit' }]),
  },
  {
    id: 'reconnect',
    title: 'socket หลุดแล้วต่อใหม่',
    note: 'หลุดหลังเปิดห้อง ต่อใหม่เองแล้วได้เรื่องที่พลาด',
    session: 'player',
    screens: ['play-feed', 'play-top-bar'],
    http: {},
    room: room(BASE_ROOM, [{ afterMs: 1500, op: 'drop' }]),
  },
  {
    id: 'period-change',
    title: 'เปลี่ยนช่วงเวลา / อากาศ',
    note: 'เทิร์น 2 แล้วข้ามไปช่วงถัดไป อากาศเปลี่ยน',
    session: 'player',
    screens: ['play-top-bar', 'play-feed'],
    http: {},
    room: room(BASE_ROOM, [
      { afterMs: 1500, op: 'nextTurn' },
      { afterMs: 3000, op: 'nextTurn' },
    ]),
  },
  { id: 'stuck-rejected', title: 'AI GM ติดขัด (AI ปฏิเสธ 400)', note: 'ข้อความบอกว่าซ้ำแล้วได้ผลเดิม ปุ่มลองใหม่ยังอยู่', session: 'player', screens: ['play-lock'], http: {}, room: room(rejectedState()) },
  { id: 'stuck', title: 'AI GM ติดขัด', note: 'กดลองใหม่ได้', session: 'player', screens: ['play-lock'], http: {}, room: room(ROOM_STATES.find((s) => s.gmStatus)!) },
  {
    id: 'late-npc',
    title: 'NPC พูดมาทีหลัง',
    note: 'บทพูด NPC ของเทิร์นก่อนมาถึงหลัง entry แรกของเทิร์นถัดไป ต้องอยู่ใต้เทิร์นของมันเอง (GEN-116)',
    session: 'player',
    screens: ['play-feed', 'play-npc'],
    http: {},
    room: room(BASE_ROOM, [], LATE_NPC_ENTRIES),
  },
  {
    id: 'budget-reached',
    title: 'AI GM หยุดเพราะงบ',
    note: 'งบ AI ของเดือนหมด เทิร์นค้างอยู่ ส่ง action ไม่ได้จนกว่างบกลับมา (GEN-122)',
    session: 'player',
    screens: ['play-lock', 'play-action'],
    http: {},
    room: room({ ...lockState('resolving'), status: 'resolving', gmStatus: { code: 'budget_reached', message: 'ใช้ครบงบ AI ของเดือนนี้แล้ว AI GM จะกลับมาเมื่อขึ้นเดือนใหม่', canRetry: false } }),
  },
  { id: 'single', title: 'เล่นคนเดียว', note: 'Single mode ไม่มีตัวนับคนส่ง', session: 'player', screens: ['play-top-bar'], http: {}, room: room(ROOM_STATES.find((s) => s.mode === 'single')!) },
  {
    id: 'gm',
    title: 'Human GM',
    note: 'GM ดูห้อง เทิร์นรออนุมัติ',
    session: 'gm',
    screens: ['gm-console', 'scenario-editor', 'play-top-bar'],
    http: { 'GET /api/game': ok(gmGame) },
    room: room(gmRoom, [], GM_ENTRIES),
  },
  // ISK-146: the editable scenario editor (G2); the gallery frame builds the state from the id (dev/screens.tsx).
  ...(['edit', 'edit-invalid', 'edit-saving', 'edit-saved'] as const).map((state) => ({
    id: `scenario-${state}`,
    title: { edit: 'แก้ฉาก (แก้ได้)', 'edit-invalid': 'แก้ฉาก: ช่วงผิด', 'edit-saving': 'แก้ฉาก: กำลังบันทึก', 'edit-saved': 'แก้ฉาก: บันทึกแล้ว' }[state],
    note: 'GM แก้ scenario ได้ (ปุ่มบันทึกติดล่างจอ)',
    session: 'gm' as const,
    screens: ['scenario-editor'] as ScreenId[],
    http: { 'GET /api/game': ok(gmGame) },
    room: room(gmRoom, [], GM_ENTRIES),
  })),
  {
    id: 'gm-finale',
    title: 'Human GM: ตอนจบรออนุมัติ',
    note: 'เทิร์นที่ค้างคือฉากจบ แก้ได้เฉพาะข้อความ (Q-215)',
    session: 'gm',
    screens: ['gm-console'],
    http: { 'GET /api/game': ok(gmGame), 'GET /api/game/gm/console': ok({ ...F.GmConsoleResponse[0], at: FINALE_TURN.at, status: 'finale', pending: FINALE_TURN }) },
    room: room(gmRoom, [], GM_ENTRIES),
  },
  {
    id: 'gm-budget',
    title: 'Human GM: ถึงเพดานงบ AI',
    note: 'AI GM หยุดเพราะใช้ครบงบของเดือน (Q-221)',
    session: 'gm',
    screens: ['gm-console'],
    http: { 'GET /api/game': ok(gmGame), 'GET /api/game/gm/console': ok({ ...F.GmConsoleResponse[0], status: 'resolving', pending: null }) },
    room: room({ ...gmRoom, status: 'resolving', gmStatus: { code: 'budget_reached', message: 'ใช้ครบงบ AI ของเดือนนี้แล้ว AI GM จะกลับมาเมื่อขึ้นเดือนใหม่หรือเมื่อปรับเพดาน', canRetry: false } }, [], GM_ENTRIES),
  },
  {
    id: 'ended',
    title: 'จบเกม ยังไม่ให้คะแนน',
    note: 'ฉากจบ เปิดความลับของทุกคน ส่งคะแนนแล้วฟอร์มเปลี่ยนเป็น "ส่งแล้ว"',
    session: 'player',
    screens: ['ending', 'ending-rating', 'home', 'play-lock'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-days',
    title: 'จบเกม ความลับหลายวัน',
    note: 'ความลับกระจายหลายวัน หลายคน: มีตัวกรองตามวัน',
    session: 'player',
    screens: ['ending'],
    http: { 'GET /api/game/log': ok(ENDED_DAYS_LOG), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-rated',
    title: 'จบเกม ให้คะแนนแล้ว ผ่านเกณฑ์',
    note: 'คะแนนเฉลี่ยเกิน 8 และคนให้คะแนนครบครึ่ง',
    session: 'player',
    screens: ['ending-rating'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-down',
    title: 'จบเกม โหวต 👎 การตัดสิน',
    note: 'GEN-171: ชุด 👍/👎 แบบ GEN-107 บนรายการ action → ผล; เห็นแค่โหวตของตัวเอง ไม่มียอดรวม',
    session: 'player',
    screens: ['ending', 'ending-rating'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game/rating': ok(F.GameRatingResponse[2]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-gm',
    title: 'จบเกม มุม Human GM',
    note: 'GEN-171: GM คนให้คะแนนได้ แต่ไม่มีปุ่มโหวตการตัดสิน (`canVote: false`)',
    session: 'player',
    screens: ['ending', 'ending-rating'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game/rating': ok(F.GameRatingResponse[3]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-low',
    title: 'จบเกม คะแนนไม่ผ่านเกณฑ์',
    note: 'คะแนนเฉลี่ยไม่เกิน 8: ไม่ถูกใช้เป็นความทรงจำ',
    session: 'player',
    screens: ['ending-rating'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game/rating': ok(LOW_RATING), 'PUT /api/game/rating': ok(LOW_RATING) },
    room: room(endedRoom),
  },
  {
    id: 'ended-learning-failed',
    title: 'จบเกม สกัดความรู้ไม่สำเร็จ',
    note: 'Q-363: ผู้สร้างเกมเห็น "สกัดไม่สำเร็จ" พร้อมปุ่มลองใหม่ (คนอื่นได้ 403 ไม่เห็นกล่องนี้)',
    session: 'player',
    screens: ['ending'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game/learning': ok(F.GameLearningResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'chat-colours',
    title: 'สีของแชต (เทียบ mockup)',
    note: 'มี badge ได้เหรียญ ปุ่มโหวต และกล่องผู้เล่นอื่น (entry kind `player`, GEN-129)',
    session: 'player',
    screens: ['play-feed', 'play-changes'],
    http: {},
    room: room(BASE_ROOM, [], [...START_ENTRIES, { seq: 22, kind: 'changes', day: BASE_ROOM.day, phase: BASE_ROOM.phase, turn: BASE_ROOM.turn, place: null, text: 'ลิน', changes: [{ stat: 'coins', delta: 1, reason: 'ได้ทิป' }] }]),
  },
  {
    id: 'game-data-voice',
    title: 'ชุด Voice (แบบฟอร์ม)',
    note: 'กดชุด Voice: คำต้องห้าม + โปรไฟล์พูด NPC (GEN-192)',
    session: 'guest',
    screens: ['game-data'],
    http: { 'GET /api/admin/game-data/:name': ok(F.GameDataSetResponse[1]) },
    room: room(BASE_ROOM),
  },
  ...[
    ['game-data-ability', 'ISK-150 ชุด Ability (A4)', 'กดชุด Ability: รูปตั้งต้น gen-v1 / ไอคอนที่เลือก / ไอคอนตามประเภท (แถวสกิลทดสอบ) กดแถวดูป้ายที่มาของรูป; 390 = วิ่งด้วย viewport 390 (การ์ด + ฟอร์มเต็มจอ)', 'Ability', [
      { ...ABILITY_BASE, name: 'The First Light', category: 'แสง' },
      { ...ABILITY_BASE, name: 'สกิลทดสอบ', category: 'ทดสอบ' },
      { ...ABILITY_BASE, name: 'พรเล็ก', category: 'พร', icon: { kind: 'builtin', name: 'fx-blessing' } },
    ]],
    ['game-data-status', 'ISK-150 ชุด Status (A5)', 'กดชุด Status: รูปตั้งต้นตามชื่อ + ป้าย buff/debuff; กดแถวดูป้ายที่มาของรูป', 'Status', [
      { name: 'พิษ', kind: 'debuff', description: 'เสียเลือดทุกเทิร์น', sources: ['ยาพิษ'] },
      { name: 'พรคุ้มครอง', kind: 'buff', description: 'ลดดาเมจ', sources: [] },
    ]],
    ['game-data-npc', 'ISK-150 ชุด NPC (ชุดอื่น)', 'กดชุด NPC: ตาราง + ฟอร์มเดียวกัน (ไม่มีช่องรูป)', 'NPC', [{ name: 'โนอา', grade: 'F', alignments: ['Good'], aliases: [], publicAlias: '' }]],
  ].map(([id, title, note, setName, rows]) => ({
    id: id as string,
    title: title as string,
    note: note as string,
    session: 'guest' as const,
    screens: ['game-data'] as ScreenId[],
    http: {
      // ISK-166: the list names the set (the editor picks its table by the set's name), so the click below finds it
      'GET /api/admin/game-data': ok({ sets: [{ ...F.GameDataListResponse[0]!.sets[0]!, name: setName as string, file: `${(setName as string).toLowerCase()}.json`, records: (rows as unknown[]).length }] }),
      'GET /api/admin/game-data/:name': dataSet(setName as string, rows as unknown[]),
    },
    room: room(BASE_ROOM),
  })),
  {
    id: 'library-empty',
    title: 'library ว่าง',
    note: 'ยังไม่มีเกมที่ให้ความรู้',
    session: 'guest',
    screens: ['learning-library'],
    http: { 'GET /api/admin/learning': ok(F.LearningLibraryResponse[1]) },
    room: room(BASE_ROOM),
  },
  {
    id: 'library-loading',
    title: 'library กำลังโหลด',
    note: 'คำตอบไม่มาเลย',
    session: 'guest',
    screens: ['learning-library'],
    http: { 'GET /api/admin/learning': { pending: true } },
    room: room(BASE_ROOM),
  },
  {
    id: 'library-error',
    title: 'library โหลดไม่ได้',
    note: 'ติดต่อ server ไม่ได้',
    session: 'guest',
    screens: ['learning-library'],
    http: { 'GET /api/admin/learning': { fail: 'network' } },
    room: room(BASE_ROOM),
  },
  {
    id: 'library-delete-error',
    title: 'library ลบไม่สำเร็จ',
    note: 'กดลบแล้วยืนยัน: server ตอบ 404 กล่องยังเปิดพร้อมข้อความ แถวยังอยู่',
    session: 'guest',
    screens: ['learning-library'],
    http: { 'GET /api/admin/learning': ok(F.LearningLibraryResponse[0]), 'DELETE /api/admin/learning/:id': { status: 404, body: { code: 'response_not_found', message: 'ลบไม่สำเร็จ ไม่พบความรู้นี้' } } },
    room: room(BASE_ROOM),
  },
  { id: 'npc-library', title: 'คลังบทพูด NPC', note: 'ตัวอย่างต่อ NPC + บทที่ได้ 👍', session: 'guest', screens: ['learning-library'], http: { 'GET /api/admin/npc-library': ok(F.NpcLibraryResponse[0]) }, room: room(BASE_ROOM) },
  // ISK-151: ทบทวนสำนวน (StyleReview) on the vote-review screen
  { id: 'style-review', title: 'ทบทวนสำนวน', note: 'ข้อเสนอเป็นการ์ดพับ กดหัวเพื่อกาง', session: 'guest', screens: ['vote-review'], http: { 'GET /api/admin/style-review': ok(F.StyleReviewResponse[0]) }, room: room(BASE_ROOM) },
  { id: 'style-review-running', title: 'ทบทวนสำนวน กำลังรัน', note: 'รอ AI ตอบ ปุ่มรันกดไม่ได้', session: 'guest', screens: ['vote-review'], http: { 'GET /api/admin/style-review': ok(F.StyleReviewResponse[1]) }, room: room(BASE_ROOM) },
  {
    id: 'style-review-empty',
    title: 'ทบทวนสำนวน ว่าง',
    note: 'ยังไม่มีข้อเสนอ ไม่มีรอบ',
    session: 'guest',
    screens: ['vote-review'],
    http: { 'GET /api/admin/style-review': ok({ ...F.StyleReviewResponse[1], running: false }) },
    room: room(BASE_ROOM),
  },
  { id: 'style-review-error', title: 'ทบทวนสำนวน โหลดไม่ได้', note: 'ติดต่อ server ไม่ได้ มีปุ่มลองใหม่', session: 'guest', screens: ['vote-review'], http: { 'GET /api/admin/style-review': { fail: 'network' } }, room: room(BASE_ROOM) },
  {
    id: 'style-review-bad-json',
    title: 'ทบทวนสำนวน JSON ผิด',
    note: 'กางข้อเสนอแรก แก้ JSON ให้ผิดแล้วกดอนุมัติ: ขึ้น ErrorState',
    session: 'guest',
    screens: ['vote-review'],
    http: { 'GET /api/admin/style-review': ok(F.StyleReviewResponse[0]) },
    room: room(BASE_ROOM),
  },
  // ISK-002 C1-C3: the admin เกม tab
  {
    id: 'admin-games',
    title: 'รายการเกมทุกสถานะ',
    note: 'รอเริ่ม / กำลังเตรียมตัว / กำลังเล่น / จบแล้ว / ปิดโดยผู้ดูแล; [ปิดเกม] เฉพาะที่ยังไม่จบ กดแล้วพิมพ์ชื่อเกมเพื่อยืนยัน',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES) },
    room: room(BASE_ROOM),
  },
  // ISK-166: the gallery frame presses the buttons itself (dev/screens.tsx AdminGamesFrame)
  {
    id: 'admin-games-closing',
    title: 'กล่องปิดเกมเปิดอยู่',
    note: 'กดปิดเกมแล้ว พิมพ์ชื่อเกมถูกแล้ว: กรอบทอง ปุ่ม [ยืนยันปิดเกม] แดงทึบ (A3)',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES) },
    room: room(BASE_ROOM),
  },
  {
    id: 'admin-games-members',
    title: 'รายชื่อสมาชิกของเกม',
    note: 'กดชื่อเกมที่กำลังเล่นแล้ว: เห็นรายชื่อสมาชิก 3 คน',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': ok(ADMIN_MEMBERS) },
    room: room(BASE_ROOM),
  },
  { id: 'admin-games-loading', title: 'รายการเกมกำลังโหลด', note: 'คำตอบไม่มาเลย', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': { pending: true } }, room: room(BASE_ROOM) },
  { id: 'admin-games-error', title: 'รายการเกมโหลดไม่ได้', note: 'ติดต่อ server ไม่ได้ มีปุ่มลองใหม่', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': { fail: 'network' } }, room: room(BASE_ROOM) },
  { id: 'admin-games-empty', title: 'ยังไม่มีเกม', note: 'server ยังไม่มีเกมเลย', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': ok(F.AdminGamesResponse[1]) }, room: room(BASE_ROOM) },
  {
    id: 'admin-close-error',
    title: 'ปิดเกมไม่สำเร็จ',
    note: 'กดยืนยันแล้ว server ตอบ 409 (มีคนปิดไปก่อน): กล่องยังเปิดอยู่พร้อมข้อความ',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'POST /api/admin/games/:id/close': { status: 409, body: { code: 'already_ended', message: 'เกมนี้จบหรือถูกปิดไปแล้ว' } } },
    room: room(BASE_ROOM),
  },
  {
    id: 'admin-close-pending',
    title: 'กำลังปิดเกม',
    note: 'กดยืนยันแล้วคำตอบยังไม่มา: ปุ่มหมุนและกดซ้ำไม่ได้',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'POST /api/admin/games/:id/close': { pending: true } },
    room: room(BASE_ROOM),
  },
  // ISK-020 C1-C6: a game's players, the kick and a new invite code (press a game's name)
  {
    id: 'admin-members',
    title: 'ผู้เล่นในเกม',
    note: 'กดชื่อเกม: GM / มีตัวละคร / พร้อม / ถูกเตะแล้ว; [เตะ] แล้วแถวเป็น ถูกเตะแล้ว; [ออกรหัสเชิญใหม่] แสดงรหัสครั้งเดียว; เกมที่จบแล้วไม่มีทั้งสองปุ่ม',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': ok(ADMIN_MEMBERS) },
    room: room(BASE_ROOM),
  },
  { id: 'admin-members-loading', title: 'ผู้เล่นกำลังโหลด', note: 'กดชื่อเกม: คำตอบไม่มาเลย', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': { pending: true } }, room: room(BASE_ROOM) },
  { id: 'admin-members-error', title: 'ผู้เล่นโหลดไม่ได้', note: 'กดชื่อเกม: ติดต่อ server ไม่ได้ มีปุ่มลองใหม่', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': { fail: 'network' } }, room: room(BASE_ROOM) },
  { id: 'admin-members-empty', title: 'เกมยังไม่มีผู้เล่น', note: 'กดชื่อเกม: รายชื่อว่าง', session: 'guest', screens: ['admin-games'], http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': ok(F.AdminMembersResponse[1]) }, room: room(BASE_ROOM) },
  {
    id: 'admin-kick-error',
    title: 'เตะไม่สำเร็จ',
    note: 'กดชื่อเกม → [เตะ] → ยืนยัน: server ตอบ 409 already_kicked ข้อความอยู่ในกล่อง แถวไม่เปลี่ยน',
    session: 'guest',
    screens: ['admin-games'],
    http: {
      'GET /api/admin/games': ok(ADMIN_GAMES),
      'GET /api/admin/games/:id/members': ok(ADMIN_MEMBERS),
      'POST /api/admin/games/:id/members/:memberId/kick': { status: 409, body: { code: 'already_kicked', message: 'ผู้เล่นคนนี้ถูกเชิญออกไปแล้ว' } },
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'admin-invite-error',
    title: 'ออกรหัสใหม่ไม่สำเร็จ',
    note: 'กดชื่อเกม → [ออกรหัสเชิญใหม่] → ยืนยัน: server ตอบ 409 already_ended ข้อความอยู่ในกล่อง',
    session: 'guest',
    screens: ['admin-games'],
    http: {
      'GET /api/admin/games': ok(ADMIN_GAMES),
      'GET /api/admin/games/:id/members': ok(ADMIN_MEMBERS),
      'POST /api/admin/games/:id/invite-code': { status: 409, body: { code: 'already_ended', message: 'เกมนี้จบหรือถูกปิดไปแล้ว' } },
    },
    room: room(BASE_ROOM),
  },
  {
    id: 'admin-members-unauthorized',
    title: 'admin token หมดอายุ',
    note: 'กดชื่อเกม: server ตอบ 401 กลับไปหน้าใส่รหัส admin',
    session: 'guest',
    screens: ['admin-games'],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/members': { status: 401, body: { code: 'unauthorized', message: 'หน้านี้สำหรับเจ้าของ server เท่านั้น เข้าด้วย admin code ก่อน' } } },
    room: room(BASE_ROOM),
  },
  // ISK-099: what the AI remembers of each player (click [ดูความจำผู้เล่น] on a game), and the ceilings in the game data editor
  ...[
    ['admin-memory', 'ความจำผู้เล่น (2 คน)', 'กด [ดูความจำผู้เล่น] ที่เกมไหนก็ได้: ผู้เล่นคนแรกมีหัวข้อ (กดหัวข้อดูข้อความเต็ม; ชื่อ NPC แทน token; <script> เป็นตัวอักษร) คนที่สองยังไม่มีความจำ', ok(MEMORY)],
    ['admin-memory-loading', 'ความจำผู้เล่นกำลังโหลด', 'กด [ดูความจำผู้เล่น] แล้วคำตอบไม่มาเลย', { pending: true } as MockReply],
    ['admin-memory-error', 'ความจำผู้เล่นโหลดไม่ได้', 'กด [ดูความจำผู้เล่น] แล้วขึ้นข้อความ + ปุ่มลองอีกครั้ง', { fail: 'network' } as MockReply],
    ['admin-memory-empty', 'ยังไม่มีความจำ', 'ยังไม่จบวันแรก: ไม่มีผู้เล่นที่มีความจำ', ok(F.AdminPlayerMemory[1])],
  ].map(([id, title, note, reply]) => ({
    id: id as string,
    title: title as string,
    note: note as string,
    session: 'guest' as const,
    screens: ['admin-games'] as ScreenId[],
    http: { 'GET /api/admin/games': ok(ADMIN_GAMES), 'GET /api/admin/games/:id/memory': reply as MockReply },
    room: room(BASE_ROOM),
  })),
  // ISK-148 (mockup A1/A2): the admin code page and the AI usage page (a table on a desktop, cards on a phone)
  { id: 'admin-login', title: 'หน้าเข้าสู่ระบบผู้ดูแล', note: 'ฟอร์มกลางจอใน Panel: ช่อง admin code + ปุ่มเข้า', session: 'guest', screens: ['ai-usage'], http: {}, room: room(BASE_ROOM) },
  { id: 'admin-login-error', title: 'เข้าสู่ระบบผู้ดูแล: session หมดอายุ', note: 'กลับมาหน้ารหัสพร้อมข้อความ forbidden', session: 'guest', screens: ['ai-usage'], http: {}, room: room(BASE_ROOM) },
  { id: 'admin-usage', title: 'การใช้ AI', note: 'แถบ 7 แท็บ + ตารางรายเกม (กดชื่อเกมดูรายละเอียด + ตาราง AI ตอบที่ถูกตีกลับ)', session: 'guest', screens: ['ai-usage'], http: { 'GET /api/admin/ai-usage': ok(F.AiUsageOverviewResponse[0]), 'GET /api/admin/ai-usage/:id': ok(F.AiUsageGameResponse[0]) }, room: room(BASE_ROOM) },
  { id: 'admin-usage-mobile', title: 'การใช้ AI บนมือถือ', note: 'เปิดที่ 390px: ตารางเป็นรายการการ์ด', session: 'guest', screens: ['ai-usage'], http: { 'GET /api/admin/ai-usage': ok(F.AiUsageOverviewResponse[0]), 'GET /api/admin/ai-usage/:id': ok(F.AiUsageGameResponse[0]) }, room: room(BASE_ROOM) },
  { id: 'admin-usage-failures', title: 'การใช้ AI: เรียก AI ไม่สำเร็จล่าสุด', note: 'หน้ารายละเอียดเกม: ตารางเรียก AI ไม่สำเร็จล่าสุดพร้อมเหตุผล (ISK-276)', session: 'guest', screens: ['ai-usage'], http: { 'GET /api/admin/ai-usage': ok(F.AiUsageOverviewResponse[0]), 'GET /api/admin/ai-usage/:gameId': ok(F.AiUsageGameResponse[1]) }, room: room(BASE_ROOM) },
  { id: 'admin-usage-empty', title: 'การใช้ AI: ยังไม่มีการเรียก', note: 'server ยังไม่เคยเรียก AI', session: 'guest', screens: ['ai-usage'], http: { 'GET /api/admin/ai-usage': ok({ ...F.AiUsageOverviewResponse[0], games: [], byPurpose: [], failures: [], totals: { calls: 0, okCalls: 0, failedCalls: 0, inputTokens: 0, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 0, costUsdMicros: 0, unpricedCalls: 0 } }) }, room: room(BASE_ROOM) },
  { id: 'admin-usage-error', title: 'การใช้ AI: โหลดไม่ได้', note: 'ติดต่อ server ไม่ได้ มีปุ่มลองใหม่', session: 'guest', screens: ['ai-usage'], http: { 'GET /api/admin/ai-usage': { fail: 'network' } }, room: room(BASE_ROOM) },
  {
    id: 'admin-memory-401',
    title: 'ความจำผู้เล่น: session หมดอายุ',
    note: 'server ตอบ 401 ตอนโหลดความจำ: กลับไปหน้าใส่ admin code (หน้านี้คือหน้าที่เห็น)',
    session: 'guest',
    screens: ['ai-usage'],
    http: { 'GET /api/admin/games/:id/memory': { status: 401, body: { code: 'unauthorized', message: 'เข้าด้วย admin code ก่อน' } } },
    room: room(BASE_ROOM),
  },
  ...[
    ['memory-settings', 'ตั้งค่าความจำผู้เล่น', 'กดชุด Player_Memory: ค่าเริ่ม 10,000 / 6 / 2,500 แก้แล้วบันทึกได้ ค่านอกช่วงขึ้น error ที่ช่อง', ok(MEMORY_SET)],
    ['memory-settings-saving', 'กำลังบันทึกความจำผู้เล่น', 'กดบันทึกแล้วคำตอบยังไม่มา', { pending: true } as MockReply],
    ['memory-settings-error', 'บันทึกความจำผู้เล่นไม่สำเร็จ', 'กดบันทึกแล้ว server ตอบผิดพลาด: ข้อความขึ้น ค่าที่แก้ยังอยู่', { status: 400, body: { code: 'invalid_input', message: 'บันทึกไม่ได้ ลองอีกครั้ง', fields: {} } } as MockReply],
  ].map(([id, title, note, put]) => ({
    id: id as string,
    title: title as string,
    note: note as string,
    session: 'guest' as const,
    screens: ['game-data'] as ScreenId[],
    http: {
      'GET /api/admin/game-data': ok({ sets: [...F.GameDataListResponse[0]!.sets, MEMORY_SET.set] }),
      'GET /api/admin/game-data/:name': ok(MEMORY_SET),
      'PUT /api/admin/game-data/:name': id === 'memory-settings' ? ok(MEMORY_SET) : (put as MockReply),
    },
    room: room(BASE_ROOM),
  })),
  // ISK-002 C4-C7: the players' side of a close
  {
    id: 'closed-play',
    title: 'ผู้ดูแลปิดเกมระหว่างเล่น',
    note: 'game_closed มาหลังเปิดห้อง 1.5 วิ: ป้ายปิดไม่ได้ + เหตุผล + [ไปหน้าสรุป] (กดปุ่ม "ผู้ดูแลปิดเกม" ซ้ำได้)',
    session: 'player',
    screens: ['play-lock'],
    http: {},
    room: room(BASE_ROOM, [{ afterMs: 1500, op: 'closeGame' }]),
  },
  {
    id: 'closed-lobby',
    title: 'ผู้ดูแลปิดเกมตอนรอเริ่ม',
    note: 'ไม่มีเหตุผล ไม่มีหน้าสรุป: [กลับหน้าแรก]',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok({ ...LOBBY_GAME, closed: { reason: null, hasSummary: false } }) },
    room: room(BASE_ROOM),
  },
  {
    id: 'closed-reopen',
    title: 'เปิดเกมที่ถูกปิดไปแล้ว',
    note: 'พลาด event ไปแล้วเปิดหน้าใหม่: ป้ายเดิม [ไปหน้าสรุป] พาไปหน้าจบเกมแบบปิดก่อนกำหนด',
    session: 'player',
    screens: ['lobby'],
    http: { 'GET /api/game': ok({ ...STARTED_GAME, closed: { reason: 'ทดสอบระบบ', hasSummary: true } }), 'GET /api/game/log': ok(CLOSED_LOG), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-closed',
    title: 'จบเกม ปิดก่อนกำหนด',
    note: 'ป้าย "ปิดก่อนกำหนด" + เหตุผลแทนฉากจบ ชะตา (กรรม) และความลับเหมือนจบปกติ; รายการเกมขึ้น "ปิดโดยผู้ดูแล"',
    session: 'player',
    screens: ['ending', 'home'],
    http: { 'GET /api/game/log': ok(CLOSED_LOG), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  // ISK-024: เล่นรอบใหม่ on the end page (GET /api/game of the ended round: marks, round number, latest round)
  {
    id: 'ended-rematch',
    title: 'จบเกม พร้อมเล่นรอบใหม่ 2/3',
    note: 'ISK-024: ปุ่ม [เล่นรอบใหม่] / [ยกเลิก] (aria-pressed), "พร้อมเล่นรอบใหม่ x/y" และรายชื่อเครื่องหมายพร้อม (ตามรอบที่ server ส่งหลัง reload)',
    session: 'player',
    screens: ['ending'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game': ok(rematchGame({ ready: [ME, 'm-bell'] })), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-rematch-round2',
    title: 'จบเกม รอบที่ 2',
    note: 'ISK-024: "รอบที่ 2" และปุ่มดูรอบที่ 1 (เมื่อเครื่องนี้ยังเก็บ token ของรอบ 1)',
    session: 'player',
    screens: ['ending'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game': ok(rematchGame({ round: { roundNo: 2, previousGameId: 'g-round-1', latestGameId: null } })), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-old-round',
    title: 'จบเกม รอบเก่า มีรอบใหม่แล้ว',
    note: 'ISK-024: ไม่มีปุ่มเล่นรอบใหม่ มีแค่ [ไปรอบล่าสุด] (กดแล้วขอ token รอบล่าสุด)',
    session: 'player',
    screens: ['ending'],
    http: { 'GET /api/game/log': ok(F.GameLogResponse[1]), 'GET /api/game': ok(rematchGame({ round: { roundNo: 1, previousGameId: null, latestGameId: 'g-round-2' } })), 'GET /api/game/rating': ok(F.GameRatingResponse[1]) },
    room: room(endedRoom),
  },
  {
    id: 'ended-rematch-ai-down',
    title: 'จบเกม กดเล่นรอบใหม่ AI ไม่พร้อม',
    note: 'ISK-024: กดแล้ว 503 → แถบเหตุผล AI GM ไม่พร้อม ปุ่มกลับมากดได้',
    session: 'player',
    screens: ['ending'],
    http: {
      'GET /api/game/log': ok(F.GameLogResponse[1]),
      'GET /api/game': ok(rematchGame({})),
      'GET /api/game/rating': ok(F.GameRatingResponse[1]),
      'POST /api/game/rematch-ready': { status: 503, body: { code: 'ai_not_ready', message: START_BLOCKED } },
    },
    room: room(endedRoom),
  },
  {
    id: 'ended-rematch-failed',
    title: 'จบเกม เข้ารอบใหม่ไม่สำเร็จ',
    note: 'ISK-024: กด [ไปรอบล่าสุด] แล้วขอ token ล้ม → ข้อความ + [ลองอีกครั้ง]',
    session: 'player',
    screens: ['ending'],
    http: {
      'GET /api/game/log': ok(F.GameLogResponse[1]),
      'GET /api/game': ok(rematchGame({ round: { roundNo: 1, previousGameId: null, latestGameId: 'g-round-2' } })),
      'GET /api/game/rating': ok(F.GameRatingResponse[1]),
      'POST /api/game/rematch/session': { status: 404, body: { code: 'member_not_found', message: 'ไม่พบชื่อของคุณในรอบล่าสุดของห้องนี้' } },
    },
    room: room(endedRoom),
  },
  // ISK-022: เกมของฉัน on the home page (`/?scenario=my-games` stores the rows; the gallery lists them)
  {
    id: 'my-games',
    title: 'เกมของฉัน หลายเกม',
    note: 'ทุกสถานะ: รอเริ่ม / กำลังเตรียมตัว / กำลังเล่น วันที่ 3 / จบแล้ว / ปิดโดยผู้ดูแล / session หมดอายุ / ถูกเชิญออก / หาเกมไม่พบ / เน็ตหลุด',
    session: 'guest',
    screens: ['home'],
    http: {},
    byToken: MY_GAME_REPLIES,
    myGames: Object.values(MY_GAMES),
    room: room(BASE_ROOM),
  },
  { id: 'my-games-empty', title: 'เกมของฉัน ยังว่าง', note: 'เครื่องนี้ยังไม่เคยเข้าเกม', session: 'guest', screens: ['home'], http: {}, myGames: [], room: room(BASE_ROOM) },
  {
    id: 'my-games-one-down',
    title: 'เกมของฉัน เกมเดียวต่อไม่ได้',
    note: 'ISK-137: การ์ดเดียวขึ้นข้อความต่อไม่ได้ + [ลองใหม่] การ์ดอื่นขึ้นปกติ',
    session: 'guest',
    screens: ['home'],
    http: {},
    byToken: MY_GAME_REPLIES,
    myGames: [MY_GAMES.playing, MY_GAMES.offline, MY_GAMES.ended, MY_GAMES.lobby],
    room: room(BASE_ROOM),
  },
  {
    id: 'my-games-expired',
    title: 'เกมของฉัน session หมดอายุ',
    note: 'กดเข้าใหม่: เข้าร่วมด้วยโค้ดเกมกับชื่อของแถวทันที (ไม่ต้องกรอกฟอร์ม) แล้วกลับเข้าเกมเดิม',
    session: 'guest',
    screens: ['home'],
    http: { 'POST /api/join': RENEWED_JOIN },
    byToken: MY_GAME_REPLIES,
    myGames: [MY_GAMES.expired],
    room: room(BASE_ROOM),
  },
  {
    id: 'my-games-error',
    title: 'เกมของฉัน ต่อ server ไม่ได้',
    note: 'ทุกแถว: ต่อไม่ได้ + [ลองใหม่]',
    session: 'guest',
    screens: ['home'],
    http: { 'GET /api/game': { fail: 'network' } },
    myGames: [MY_GAMES.playing, MY_GAMES.lobby],
    room: room(BASE_ROOM),
  },
  // ISK-016: joining a game that already started (the join errors: `join-*`; the newcomer's setup: `late-join*`).
  ...(['game_full', 'join_closed_day', 'single_mode', 'game_ended'] as const).map((code) => ({
    id: `join-${code.replaceAll('_', '-')}`,
    title: `join ไม่ได้: ${code}`,
    note: 'กดเข้าร่วม: server ตอบ 409 ข้อความใต้ฟอร์มบอกเหตุผล',
    session: 'guest' as const,
    screens: ['join'] as const,
    http: { 'POST /api/join': { status: 409, body: { code, message: code === 'game_full' ? 'เกมเต็ม (เกมนี้เล่นคนเดียว)' : code } } },
    room: room(BASE_ROOM),
  })),
  {
    id: 'late-join',
    title: 'เข้าร่วมกลางเกม: เตรียมตัว',
    note: 'เกมเริ่มแล้ว (วันที่ 4): แถบบอกวันที่เข้าร่วม สร้างตัว → ของติดตัว → จุดเกิด แล้วการ์ดบรรยายข้ามโลก + เรื่องที่ผ่านมา',
    session: 'player',
    screens: ['lobby', 'origin-card'],
    http: LATE_SETUP,
    room: room(BASE_ROOM),
  },
  {
    id: 'late-join-next-day',
    title: 'เข้าร่วมกลางเกม: เปิดใหม่วันถัดไป',
    note: 'เกมเลยไปวันที่ 5 ระหว่างเตรียมตัว: แถบยังบอกวันที่ตอนเข้าร่วม',
    session: 'player',
    screens: ['lobby'],
    http: { ...LATE_SETUP, 'GET /api/game/timeline': dayOf(5) },
    room: room(BASE_ROOM),
  },
  {
    id: 'late-join-expired',
    title: 'เข้าร่วมกลางเกม: หมดเวลาเตรียมตัว',
    note: 'ไม่เกิดภายใน 1 ช่วงเวลา: ที่นั่งถูกคืน (session หาย) กลับหน้า join พร้อมข้อความ (ดูทั้งแอปที่ /?scenario=late-join-expired)',
    session: 'player',
    screens: ['lobby'],
    http: LATE_SETUP,
    // ISK-219: the setup page alone finds out when it asks for the spawn (the lobby's poll of GET /api/game is what finds out in the app)
    httpScript: { 'GET /api/game': [{ afterMs: 1000, reply: SESSION_GONE }], 'POST /api/game/spawn': [{ afterMs: 1000, reply: SESSION_GONE }] },
    room: room(BASE_ROOM),
  },
  {
    id: 'late-join-long',
    title: 'เข้าร่วมกลางเกม: ชื่อเกมยาวมาก',
    note: 'เหมือน late-join แต่ชื่อเกมยาวที่สุด: หัวข้อ ชื่อเกมใต้หัวข้อ และกล่องเวลาต้องไม่ล้นกรอบ (ISK-219)',
    session: 'player',
    screens: ['lobby'],
    http: { ...LATE_SETUP, 'GET /api/game': ok({ ...lateGame, name: 'ตำนานหุบเขาเถ้าถ่านแห่งราตรีอำพันที่ไม่มีวันสิ้นสุด' }) },
    room: room(BASE_ROOM),
  },
  {
    id: 'late-join-arrival',
    title: 'มีผู้มาใหม่ (มุมผู้เล่นเดิม)',
    note: 'feed บอกมีผู้มาใหม่ด้วยลักษณะ และรายชื่อคนที่นี่มีคนใหม่',
    session: 'player',
    screens: ['play-feed', 'play-place'],
    http: ARRIVAL_PEOPLE,
    room: room(BASE_ROOM, [], ARRIVAL_ENTRIES),
  },
  // ISK-011: the report box (กด ส่ง to see each answer; `normal` = sent) and the owner's ฟีดแบ็ก tab.
  { id: 'feedback-sending', title: 'กำลังส่งรายงาน', note: 'กดส่งแล้วคำตอบยังไม่มา: ปุ่มส่งกดซ้ำไม่ได้', session: 'player', screens: ['feedback'], http: { 'POST /api/feedback': { pending: true } }, room: room(BASE_ROOM) },
  {
    id: 'feedback-rate-limited',
    title: 'ส่งรายงานบ่อยเกินไป',
    note: '429: เกิน 5 ครั้งใน 10 นาที ข้อความที่พิมพ์ยังอยู่',
    session: 'player',
    screens: ['feedback'],
    http: { 'POST /api/feedback': { status: 429, body: { code: 'rate_limited', message: 'ส่งได้ 5 ครั้งใน 10 นาที ลองใหม่อีกสักครู่' } } },
    room: room(BASE_ROOM),
  },
  {
    id: 'feedback-session-lost',
    title: 'session หมดอายุตอนส่งรายงาน',
    note: '401: บอกให้เข้าเกมใหม่ ข้อความยังอยู่',
    session: 'player',
    screens: ['feedback'],
    http: { 'POST /api/feedback': { status: 401, body: { code: 'unauthorized', message: 'ยังไม่ได้เข้าเกม หรือ session หมดอายุ' } } },
    room: room(BASE_ROOM),
  },
  { id: 'feedback-error', title: 'ส่งรายงานไม่ถึง server', note: 'เน็ตหลุด: ข้อความ error ข้อความที่พิมพ์ยังอยู่', session: 'player', screens: ['feedback'], http: { 'POST /api/feedback': { fail: 'network' } }, room: room(BASE_ROOM) },
  { id: 'feedback-empty', title: 'ยังไม่มีรายงาน', note: 'ไม่มีผู้เล่นส่งรายงาน', session: 'guest', screens: ['admin-feedback'], http: { 'GET /api/admin/feedback': ok(F.AdminFeedbackResponse[1]) }, room: room(BASE_ROOM) },
  { id: 'feedback-loading', title: 'รายงานกำลังโหลด', note: 'คำตอบไม่มาเลย', session: 'guest', screens: ['admin-feedback'], http: { 'GET /api/admin/feedback': { pending: true } }, room: room(BASE_ROOM) },
  { id: 'feedback-list-error', title: 'รายงานโหลดไม่ได้', note: 'ติดต่อ server ไม่ได้', session: 'guest', screens: ['admin-feedback'], http: { 'GET /api/admin/feedback': { fail: 'network' } }, room: room(BASE_ROOM) },
  // ISK-155: the map (GET /api/game/map, answered by mapReply in http.ts) in every state.
  { id: 'map-player-day', title: 'แมพ ผู้เล่น กลางวัน', note: 'หมุดชัด + จาง + หมอก; ส่ง ?as = 403', session: 'player', screens: ['play-map'], http: {}, room: room(BASE_ROOM) },
  { id: 'map-player-night', title: 'แมพ ผู้เล่น กลางคืน', note: 'ยังไม่รู้ว่าอยู่ที่ไหน: หมอกทั้งแมพ', session: 'player', screens: ['play-map'], http: { 'GET /api/game/map': ok(F.MapView[1]) }, room: room(BASE_ROOM) },
  {
    id: 'map-player-new',
    title: 'แมพ ผู้เล่นใหม่',
    note: 'รู้จักที่เดียว: ที่ชัด 1 แถว นอกนั้นหมอก',
    session: 'player',
    screens: ['play-map'],
    http: { 'GET /api/game/map': ok({ ...F.MapView[0]!, places: F.MapView[0]!.places.filter((p) => p.id === 'fountain' || p.tier === 'fog'), lastSeen: [] }) },
    room: room(BASE_ROOM),
  },
  { id: 'map-gm', title: 'แมพ GM', note: 'เห็นทุกที่ + คนที่ถูกวาง; ?as=<memberId> = ดูแบบผู้เล่น', session: 'gm', screens: ['gm-map'], http: {}, room: room(BASE_ROOM) },
  { id: 'map-loading', title: 'แมพ กำลังโหลด', note: 'คำตอบไม่มา', session: 'player', screens: ['play-map'], http: { 'GET /api/game/map': { pending: true } }, room: room(BASE_ROOM) },
  { id: 'map-error', title: 'แมพ โหลดไม่ได้', note: 'server 500', session: 'player', screens: ['play-map'], http: { 'GET /api/game/map': { status: 500, body: { code: 'ai_unavailable', message: 'โหลดแมพไม่สำเร็จ' } } }, room: room(BASE_ROOM) },
];

/** Unknown ids fall back to `normal`, so a typo in ?scenario= still opens a page. */
export const scenarioById = (id: string): MockScenario => SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0]!;
