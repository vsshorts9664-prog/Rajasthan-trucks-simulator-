import type { ConvoyMember, HindiVoiceLine } from './types';
import type { TruckId } from '../game/types';

export const AI_DRIVER_ROSTER: Array<{
  id: string;
  name: string;
  truckId: TruckId;
  color: string;
}> = [
  { id: 'ai-ramesh', name: 'Ramesh Singh (AI)', truckId: 'tharline-1618', color: '#c2410c' },
  { id: 'ai-vikram', name: 'Vikram Rathore (AI)', truckId: 'marwar-epro', color: '#1d6f8a' },
  { id: 'ai-suresh', name: 'Suresh Gurjar (AI)', truckId: 'bharatking-2823', color: '#0f766e' },
  { id: 'ai-harish', name: 'Harish Choudhary (AI)', truckId: 'hawahaul-4928', color: '#b91c1c' },
];

export const HINDI_VOICE_LINES: HindiVoiceLine[] = [
  {
    id: 'start-1',
    trigger: 'start',
    hindi: 'राम राम भाई! चलो, काफिला शुरू करते हैं।',
    roman: 'Ram Ram bhai! Chalo, kafila shuru karte hain.',
    english: 'Greetings brother! Let us start the convoy.',
  },
  {
    id: 'start-2',
    trigger: 'start',
    hindi: 'सभी गाड़ियाँ तैयार हैं, बाएँ लेन में चलिए।',
    roman: 'Sabhi gaadiyan taiyaar hain, baayein lane mein chaliye.',
    english: 'All trucks are ready, keep to the left lane.',
  },
  {
    id: 'cruise-1',
    trigger: 'cruise',
    hindi: 'रास्ता बिल्कुल साफ है, बढ़िया चल रही है गाड़ी।',
    roman: 'Raasta bilkul saaf hai, badhiya chal rahi hai gaadi.',
    english: 'The road is clear, smooth driving ahead.',
  },
  {
    id: 'cruise-2',
    trigger: 'cruise',
    hindi: 'मैं तुम्हारे साथ चल रहा हूँ, रफ़्तार बनाए रखो।',
    roman: 'Main tumhare saath chal raha hoon, raftaar banaaye rakho.',
    english: 'I am cruising right beside you, keep the pace.',
  },
  {
    id: 'curve-1',
    trigger: 'curve',
    hindi: 'धीरे चलो भाई, आगे बड़ा मोड़ है।',
    roman: 'Dheere chalo bhai, aage bada mod hai.',
    english: 'Slow down brother, sharp curve ahead.',
  },
  {
    id: 'fuel-1',
    trigger: 'fuel',
    hindi: 'आगे पेट्रोल पंप है, डीज़ल भरवा लेना।',
    roman: 'Aage petrol pump hai, diesel bharwa lena.',
    english: 'Petrol pump ahead, consider refueling diesel.',
  },
  {
    id: 'behind-1',
    trigger: 'behind',
    hindi: 'मैं पीछे आ रहा हूँ, थोड़ी रफ़्तार कम रखो।',
    roman: 'Main peeche aa raha hoon, thodi raftaar kam rakho.',
    english: 'I am catching up behind you, ease off slightly.',
  },
  {
    id: 'ahead-1',
    trigger: 'ahead',
    hindi: 'आगे रास्ता देख कर चल रहा हूँ, पीछे आ जाओ।',
    roman: 'Aage raasta dekh kar chal raha hoon, peeche aa jao.',
    english: 'Scouting the road ahead, follow my lead.',
  },
  {
    id: 'near-1',
    trigger: 'near',
    hindi: 'मंज़िल बस पास ही है, पार्किंग के लिए तैयार रहो!',
    roman: 'Manzil bas paas hi hai, parking ke liye taiyaar raho!',
    english: 'Destination is right ahead, get ready to park!',
  },
  {
    id: 'delivered-1',
    trigger: 'delivered',
    hindi: 'शाबाश भाई! माल सुरक्षित पहुँच गया।',
    roman: 'Shaabaash bhai! Maal surakshit pahunch gaya.',
    english: 'Well done brother! Cargo arrived safely.',
  },
  {
    id: 'collision-1',
    trigger: 'collision',
    hindi: 'अरे संभाल के भाई! हॉर्न बजा कर निकलो।',
    roman: 'Are sambhaal ke bhai! Horn baja kar niklo.',
    english: 'Careful brother! Sound your horn while overtaking.',
  },
];

export function pickHindiLine(trigger: HindiVoiceLine['trigger']): HindiVoiceLine {
  const matches = HINDI_VOICE_LINES.filter((l) => l.trigger === trigger);
  if (matches.length === 0) return HINDI_VOICE_LINES[0];
  return matches[Math.floor(Math.random() * matches.length)];
}

export function createAiMember(rosterIndex: number): ConvoyMember {
  const spec = AI_DRIVER_ROSTER[rosterIndex % AI_DRIVER_ROSTER.length];
  return {
    id: spec.id,
    name: spec.name,
    truckId: spec.truckId,
    color: spec.color,
    isLeader: false,
    isAi: true,
    status: 'lobby',
    speaking: false,
    voiceJoined: true,
    pose: {
      x: -3.1,
      y: 0,
      z: -14 - rosterIndex * 11,
      yaw: 0,
      speedKmh: 0,
      progressRatio: 0,
      distanceRemainingKm: 100,
      gear: 1,
    },
  };
}

// Speaks short Hindi line via native Web Speech API (respects audio mute setting)
export function speakHindiCallout(line: HindiVoiceLine, muted: boolean): void {
  if (muted) return;
  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(line.hindi);
    utter.lang = 'hi-IN';
    utter.rate = 0.96;
    utter.pitch = 0.92;
    utter.volume = 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // Gracefully skip TTS if unavailable in browser
  }
}
