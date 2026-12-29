import type { DialogueOption, DialogueTurn } from '../../data/dialogue/chapter1';
import type { CharacterRig } from './CharacterRig';
import type { PoseName } from './poses';

export type DialogueBeat =
  | { kind: 'turn'; treeId: string; turn: DialogueTurn }
  | { kind: 'reaction'; treeId: string; option: DialogueOption; suspicion: number };

type Cue = { npc?: PoseName; player?: PoseName; hold?: number };

/** Encenação dos momentos marcantes da história. */
const CUES: Record<string, Cue> = {
  'rivke-ch1/intro': { npc: 'suspicious', player: 'surprise', hold: 1.6 },
  'rivke-ch1/lodging': { npc: 'nod', player: 'joy', hold: 1.8 },
  'yankev-ch2/intro': { npc: 'gesture', player: 'listen' },
  'yankev-ch2/end': { npc: 'give', player: 'interact' },
  'tsipe-ch2/end': { npc: 'joy', player: 'nod', hold: 1.8 },
  'tsipe-ch3/intro': { npc: 'sad', player: 'listen' },
  'tsipe-ch3/end': { npc: 'nod', player: 'nod' },
  'shloyme-ch3/intro': { npc: 'read', player: 'listen', hold: 1.5 },
  'shloyme-ch3/end': { npc: 'handsBehind', player: 'think' },
  'photo-ch4/intro': { player: 'pickUp', hold: 1.6 },
  'photo-ch4/q1': { player: 'surprise', hold: 1.8 },
  'photo-ch4/end': { player: 'think' },
  'rivke-ch4/intro': { npc: 'fear', player: 'give' },
  'rivke-ch4/q2': { npc: 'give', player: 'interact' },
  'rivke-ch4/end': { npc: 'sad', player: 'think' },
  'shloyme-ch4/intro': { npc: 'read', player: 'listen' },
  'shloyme-ch4/end': { npc: 'handsBehind', player: 'surprise', hold: 1.8 },
  'shloyme-ch5/intro': { npc: 'read', player: 'listen' },
  'shloyme-ch5/q1': { npc: 'talk', player: 'surprise', hold: 2.2 },
  'shloyme-ch5/end': { npc: 'nod', player: 'think' },
};

function act(rig: CharacterRig, pose: PoseName, hold: number | undefined, then: PoseName): void {
  rig.play(pose, 0.35, hold ?? 0, hold ? then : null);
}

/** Traduz cada fala ou reação do diálogo em poses para os dois personagens. */
export function performBeat(beat: DialogueBeat, player: CharacterRig, npc: CharacterRig | null): void {
  const npcRest: PoseName = npc ? (npc.look.stern ? 'armsCrossed' : 'listen') : 'idle';
  if (beat.kind === 'turn') {
    const { turn } = beat;
    const cue = CUES[`${beat.treeId}/${turn.id}`];
    const narrated = turn.speaker === 'Narrador';
    if (npc) {
      npc.speaking = !narrated;
      if (cue?.npc) act(npc, cue.npc, cue.hold, npcRest);
      else if (narrated) npc.play(npcRest, 0.45);
      else npc.play(npc.talkPose, 0.35, 3, npc.look.prop === 'torah' ? 'holdTorah' : npcRest);
    }
    player.speaking = false;
    if (cue?.player) act(player, cue.player, cue.hold, npc ? 'listen' : 'read');
    else player.play(!npc ? 'read' : turn.options ? 'think' : 'listen', 0.45);
    return;
  }

  const { option } = beat;
  const good = option.correct || option.suspicionDelta < 0;
  const bad = !good && option.suspicionDelta > 0;
  player.speaking = false;
  if (npc) npc.speaking = false;
  if (good) {
    player.play(option.learn ? 'joy' : 'nod', 0.3, 1.4, npc ? 'listen' : 'read');
    npc?.play(npc.pleasedPose, 0.3, 1.6, 'listen');
  } else if (bad) {
    player.play(beat.suspicion >= 90 ? 'fear' : 'sad', 0.3, 2, npc ? 'listen' : 'think');
    if (npc) {
      const startled = /pisca|\?!|arregal|assust/i.test(option.reaction);
      npc.play(startled ? 'surprise' : 'shake', 0.25, 1.3, 'suspicious');
    }
  } else {
    player.play('talk', 0.3, 1.2, 'listen');
    npc?.play(option.partial ? 'think' : 'nod', 0.35, 1.6, 'listen');
  }
}
