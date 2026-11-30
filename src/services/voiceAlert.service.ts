import { useUIStore, type VoiceAlertPersona } from '@/store/ui.store';

export interface SmartVoiceAlertParams {
  chatTitle: string;
  messageText?: string;
  mediaKind?: 'photo' | 'voice' | 'video' | 'sticker' | 'document' | 'geo' | 'contact' | 'poll' | 'webpage' | string;
  isGroup?: boolean;
  persona?: VoiceAlertPersona;
  readContent?: boolean;
  date?: Date;
}

// Track recently generated alerts to avoid repetitive speech
const recentAlerts: string[] = [];

function getCleanSenderName(rawName: string): string {
  if (!rawName || !rawName.trim()) return 'មិត្តភក្តិ';
  const clean = rawName
    .replace(/\(.*?\)/g, '')
    .replace(/\[.*?\]/g, '')
    .replace(/[#@]/g, '')
    .trim();
  // If clean name is too long (> 16 chars), truncate smartly to first 2 words
  const words = clean.split(/\s+/);
  if (words.length > 2) {
    return words.slice(0, 2).join(' ');
  }
  return clean || rawName.trim();
}

function cleanShortTextForSpeech(text: string): string {
  if (!text) return '';
  return text
    .replace(/https?:\/\/\S+/gi, 'តំណភ្ជាប់') // replace urls
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // strip emojis for cleaner pronunciation
    .replace(/[~`^_*<>{}[\]\\]/g, '')
    .trim();
}

function pickRandomNonRepeating(candidates: string[]): string {
  if (!candidates.length) return '';
  // Try to find a candidate not recently used
  const filtered = candidates.filter((c) => !recentAlerts.includes(c));
  const pool = filtered.length > 0 ? filtered : candidates;
  const picked = pool[Math.floor(Math.random() * pool.length)];

  recentAlerts.push(picked);
  if (recentAlerts.length > 8) {
    recentAlerts.shift();
  }
  return picked;
}

/**
 * Main Smart & Dynamic Fun Voice Notification Generator
 */
export function generateDynamicVoiceAlert({
  chatTitle,
  messageText = '',
  mediaKind,
  isGroup = false,
  persona,
  readContent,
  date = new Date(),
}: SmartVoiceAlertParams): string {
  const uiState = useUIStore.getState();
  const activePersona: VoiceAlertPersona = persona || uiState.voiceAlertPersona || 'slang';
  const shouldReadContent = readContent ?? (uiState.voiceReadContent ?? true);

  const name = getCleanSenderName(chatTitle);
  const textLower = messageText.toLowerCase();
  const cleanedText = cleanShortTextForSpeech(messageText);
  const hours = date.getHours();

  // 1. Detect Semantic Category
  const isVoice = mediaKind === 'voice';
  const isPhoto = mediaKind === 'photo';
  const isVideo = mediaKind === 'video';
  const isSticker = mediaKind === 'sticker';
  const isLocation = mediaKind === 'geo';
  const isDocument = mediaKind === 'document';
  const isPoll = mediaKind === 'poll';

  const isMoney =
    /លុយ|aba|wing|acleda|ដុល្លារ|\$|riel|រៀល|បាញ់លុយ|កុង|ទូទាត់|pay|transfer|ថ្លៃ|សង|ខ្ចី/.test(
      textLower
    );
  const isLove =
    /ស្រលាញ់|នឹក|សម្លាញ់|love|miss|sweet|❤️|😘|🥰|💕|my love|darling|អូន|បងសម្លាញ់/.test(
      textLower
    );
  const isUrgent =
    /ប្រញាប់|បន្ទាន់|urgent|asap|help|ជួយ|លឿនៗ|អាសន្ន|គ្រោះថ្នាក់|emergency|meeting|ប្រជុំ/.test(
      textLower
    );
  const isQuestion =
    /\?|ទេ|អត់|នៅ|ណា|ម៉េច|មែន|តើ|where|what|why|how|when|who|តាសួរបន្តិច/.test(
      textLower
    );
  const isFood =
    /បាយ|ញ៉ាំ|ឃ្លាន|កាហ្វេ|ហាង|food|eat|coffee|pizza|beer|ផឹក|ជួបជុំ/.test(
      textLower
    );
  const isLaughing =
    /555|hahaha|ហាៗ|lol|🤣|😂|កំប្លែង|សើច/.test(textLower);
  const isGreeting =
    /សួស្តី|ជំរាបសួរ|hello|hi|hey|morning|good morning|អរុណសួស្តី|good night|យប់សួស្តី/.test(
      textLower
    );

  const isLateNight = hours >= 22 || hours < 5;
  const isEarlyMorning = hours >= 5 && hours < 9;
  const isLunchTime = hours >= 11 && hours <= 13;

  // 2. Persona: MINIMAL
  if (activePersona === 'minimal') {
    if (isVoice) return `${name} ផ្ញើសំឡេង`;
    if (isPhoto) return `${name} ផ្ញើរូបភាព`;
    if (isVideo) return `${name} ផ្ញើវីដេអូ`;
    if (isLocation) return `${name} ផ្ញើទីតាំង`;
    if (isDocument) return `${name} ផ្ញើឯកសារ`;
    if (shouldReadContent && cleanedText && cleanedText.length <= 40) {
      return `${name}: ${cleanedText}`;
    }
    return `សារពី ${name}`;
  }

  // 3. Persona: SMART ASSISTANT
  if (activePersona === 'assistant') {
    if (isVoice) return `${name} បានផ្ញើសារជាសំឡេង`;
    if (isPhoto) return `${name} បានផ្ញើរូបភាពមួយសន្លឹក`;
    if (isVideo) return `${name} បានផ្ញើវីដេអូ`;
    if (isLocation) return `${name} បានចែករំលែកទីតាំង`;
    if (isDocument) return `${name} បានផ្ញើឯកសារការងារ`;
    if (isPoll) return `${name} បានបង្កើតការបោះឆ្នោតថ្មី`;

    if (isMoney) return `សារទាក់ទងនឹងការទូទាត់ប្រាក់ពី ${name}`;
    if (isUrgent) return `សារបន្ទាន់ពី ${name}`;
    if (isQuestion) {
      if (shouldReadContent && cleanedText && cleanedText.length <= 35) {
        return `${name} បានសួរថា: ${cleanedText}`;
      }
      return `${name} មានសំណួរមួយសួរអ្នក`;
    }

    if (shouldReadContent && cleanedText && cleanedText.length <= 40) {
      return `សារពី ${name}: ${cleanedText}`;
    }
    return `អ្នកមានសារថ្មីពី ${name}`;
  }

  // 4. Persona: CUTE & SWEET
  if (activePersona === 'cute') {
    if (isVoice) {
      return pickRandomNonRepeating([
        `បងអើយ! ${name} ផ្ញើសំឡេងផ្អែមៗមកហើយ ស្តាប់តិចទៅ!`,
        `${name} ផ្ញើសារសំឡេងមកហើយបង ចុចស្តាប់ទៅណា!`,
      ]);
    }
    if (isPhoto) {
      return pickRandomNonRepeating([
        `បង! ${name} ផ្ញើរូបភាពស្អាតៗមកហើយ បើកមើលទៅ!`,
        `អីយ៉ា! ${name} ផ្ញើរូបមកហើយ ចូលមើលតិចទៅបង!`,
      ]);
    }
    if (isLove) {
      return pickRandomNonRepeating([
        `បងអើយ! ${name} ឆាតមកនឹកបងណាស់!`,
        `អូយផ្អែមល្ហែមណាស់! ${name} ឆាតមកប្រាប់ថាស្រលាញ់បងហើយ!`,
        `${name} ឆាតមកផ្ញើក្ដីស្រលាញ់មកបងហើយ!`,
      ]);
    }
    if (isMoney) {
      return pickRandomNonRepeating([
        `បងអើយ! ${name} ឆាតមករឿងលុយកាក់ហើយ ចូលមើលទៅ!`,
        `អីយ៉ា! ${name} ឆាតមករឿងលុយ ក្រែងលោគេបាញ់លុយឱ្យបង!`,
      ]);
    }
    if (isLateNight) {
      return pickRandomNonRepeating([
        `យប់ហើយនៅមិនទាន់គេងទៀត ${name} ឆាតមករកបងហើយ!`,
        `យប់ជ្រៅហើយ ${name} នៅឆាតមករកបងទៀត!`,
      ]);
    }
    if (isEarlyMorning) {
      return pickRandomNonRepeating([
        `ព្រឹកហើយបង! ${name} ឆាតមកសួស្តីពេលព្រឹក!`,
        `អរុណសួស្តីបង! ${name} ឆាតមកសួរសុខទុក្ខហើយ!`,
      ]);
    }

    // Short text reading
    if (shouldReadContent && cleanedText && cleanedText.length <= 35) {
      return `${name} ប្រាប់ថា: ${cleanedText}`;
    }

    return pickRandomNonRepeating([
      `បងអើយ! ${name} ឆាតមកហើយ ឆ្លើយគេតិចទៅណា!`,
      `${name} ឆាតមករកបងហើយ! មើលតិចទៅ!`,
      `បងៗ! ${name} ឆាតមក! ឆ្លើយគេមួយម៉ាត់ទៅ!`,
      `អីយ៉ា! ${name} ឆាតមកទៀតហើយបង!`,
    ]);
  }

  // 5. Persona: SLANG (Authentic Cambodian youth slang & humor - hilarious, punchy)
  // Media Specific Alerts
  if (isVoice) {
    return pickRandomNonRepeating([
      `ចុម! ${name} ផ្ញើសំឡេងមកប្រូ! ស្តាប់មើលតិចទៅគេនិយាយអី!`,
      `សម្លេងពី ${name} មកដល់ហើយប្រូ! ចុចស្តាប់លឿនទៅ!`,
      `អីយ៉ា! ${name} ផ្ញើសារសំឡេងមក មិនដឹងជេរឬសរសើរទេប្រូ!`,
      `ប្រូៗ! ${name} ផ្ញើសំឡេងមកមួយខ្សែ! ស្តាប់តិចទៅ!`,
    ]);
  }

  if (isPhoto) {
    return pickRandomNonRepeating([
      `អីយ៉ា! ${name} ផ្ញើរូបមកប្រូ! បើកមើលតិចទៅក្រែងលោរូបស្អាត!`,
      `ចុម! ${name} បាញ់រូបភាពមកហើយប្រូ! មើលឱ្យច្បាស់តិចទៅ!`,
      `ប្រូៗ! ${name} ផ្ញើរូបមក! កុំភ្លេចបើកមើលផង!`,
    ]);
  }

  if (isVideo) {
    return pickRandomNonRepeating([
      `ចុមប្រូ! ${name} ផ្ញើវីដេអូមក! កុំភ្លេចបើកមើលផង!`,
      `អីយ៉ា! ${name} បាញ់វីដេអូមកប្រូហើយ!`,
      `${name} ផ្ញើវីដេអូកក្រើកមកហើយប្រូ! ចុចមើលទៅ!`,
    ]);
  }

  if (isSticker) {
    return pickRandomNonRepeating([
      `ហាសហា! ${name} បាញ់ស្ទីកឃ័រមកឌឺប្រូហើយ!`,
      `ចុម! ${name} ផ្ញើស្ទីកឃ័រមកញោះប្រូទៀត!`,
      `អីយ៉ា! ${name} បាញ់ស្ទីកឃ័រមកឌឺមួយទំហឹង!`,
    ]);
  }

  if (isLocation) {
    return pickRandomNonRepeating([
      `ចុម! ${name} ទម្លាក់ទីតាំងមកហើយប្រូ! ប្រហែលណាត់ជួបហើយមើលទៅ!`,
      `អីយ៉ា! ${name} ផ្ញើទីតាំងមក! រត់ទៅជួបគេលឿនទៅប្រូ!`,
    ]);
  }

  if (isDocument) {
    return pickRandomNonRepeating([
      `${name} ផ្ញើឯកសារមកប្រូ! ប្រហែលការងារបន្ទាន់ហើយ!`,
      `ចុម! ${name} បាញ់ហ្វាលឯកសារមកប្រូហើយ!`,
    ]);
  }

  if (isPoll) {
    return pickRandomNonRepeating([
      `${name} បង្កើតការបោះឆ្នោតមួយ ចូលជួយបោះឆ្នោតគេតិចទៅប្រូ!`,
    ]);
  }

  // Sentiment & Context Specific Alerts
  if (isMoney) {
    return pickRandomNonRepeating([
      `ចុមប្រូ! ${name} ឆាតមករឿងលុយកាក់! មើលឱ្យលឿនទៅក្រែងគេបាញ់លុយឱ្យ!`,
      `អីយ៉ា! ${name} ឆាតមករឿងលុយ! ចូលមើលឱ្យលឿនប្រូ!`,
      `ហេងហើយប្រូ! ${name} ឆាតមកនិយាយរឿងលុយ! ឆ្លើយគេលឿនទៅ!`,
    ]);
  }

  if (isLove) {
    return pickRandomNonRepeating([
      `អូយផ្អែមល្ហែមណាស់! ${name} ឆាតមកនឹកប្រូហើយ!`,
      `អីយ៉ាប្រូ! ${name} ឆាតមកផ្អែមចាក់ក ឆ្លើយគេលឿនទៅប្រយ័ត្នគេង៉ក់!`,
      `ចុម! ${name} ឆាតមកប្រាប់ថាស្រលាញ់ប្រូហើយ! ញញឹមបិទមាត់មិនជិតទេមើលទៅ!`,
    ]);
  }

  if (isUrgent) {
    return pickRandomNonRepeating([
      `ប្រញាប់ហើយប្រូ! ${name} ឆាតមកដូចបន្ទាន់ខ្លាំងណាស់!`,
      `ប្រូៗ! ${name} ឆាតមករឿងបន្ទាន់ ចូលមើលភ្លាមទៅ!`,
      `អាសន្នហើយប្រូ! ${name} ឆាតមកហៅបន្ទាន់!`,
    ]);
  }

  if (isFood) {
    return pickRandomNonRepeating([
      `ចុម! ${name} ឆាតមករកញ៉ាំអីហើយប្រូ! មានអ្នកប៉ាវហើយមើលទៅ!`,
      `ឃ្លានបាយទេប្រូ? ${name} ឆាតមករឿងម្ហូបចំណីហើយ!`,
      `អីយ៉ា! ${name} ឆាតមករកបបួលញ៉ាំអីហើយ!`,
    ]);
  }

  if (isLaughing) {
    return pickRandomNonRepeating([
      `ហាសហា! ${name} ឆាតមកសើចកក្អឹក មានរឿងអីអស់សំណើចហើយប្រូ!`,
      `អីយ៉ា! ${name} ឆាតមកសើចសប្បាយចិត្តណាស់!`,
    ]);
  }

  if (isQuestion) {
    if (shouldReadContent && cleanedText && cleanedText.length <= 35) {
      return pickRandomNonRepeating([
        `ប្រូៗ! ${name} សួរថា: ${cleanedText}`,
        `ចុម! ${name} ឆាតមកសួរថា: ${cleanedText}`,
      ]);
    }
    return pickRandomNonRepeating([
      `ប្រូៗ! ${name} ឆាតមកសួរនាំ! ឆ្លើយគេមួយម៉ាត់ទៅ!`,
      `ចុម! ${name} ឆាតមកសួរប្រូហើយ ឆ្លើយឱ្យលឿនទៅ!`,
      `នែប្រូ! ${name} កំពុងសួរនាំ ចូលឆ្លើយគេតិចទៅ!`,
    ]);
  }

  if (isGreeting) {
    return pickRandomNonRepeating([
      `នែប្រូ! ${name} ឆាតមកសួរសុខទុក្ខ! សួស្តីគេវិញតិចទៅ!`,
      `អីយ៉ា! ${name} ឆាតមកសួស្តីប្រូឯងហើយ!`,
    ]);
  }

  // Time of Day Special Slang
  if (isLateNight) {
    return pickRandomNonRepeating([
      `យប់ជ្រៅហើយនៅមាន ${name} ឆាតមករំខានដំណេកទៀតប្រូ!`,
      `ចុម! ម៉ោងនេះហើយ ${name} នៅមិនទាន់ដេក ឆាតមករកប្រូទៀត!`,
      `អីយ៉ា! ${name} ឆាតមកកណ្តាលអធ្រាត្រហើយប្រូ! ក្រោកមើលតិចទៅ!`,
    ]);
  }

  if (isEarlyMorning) {
    return pickRandomNonRepeating([
      `អរុណសួស្តីប្រូ! ${name} ភ្ញាក់ពីព្រលឹមឆាតមកហើយ!`,
      `ព្រឹកព្រលឹមស្រាងៗ ${name} ឆាតមករកប្រូឯងហើយ!`,
    ]);
  }

  if (isLunchTime) {
    return pickRandomNonRepeating([
      `ម៉ោងបាយហើយប្រូ! ${name} ឆាតមករកបាយញ៉ាំជាមួយឬអី?`,
      `ចុម! ម៉ោងបាយហើយ ${name} ឆាតមក! ឆ្លើយគេតិចទៅប្រូ!`,
    ]);
  }

  // Short Message Dynamic Reading (if enabled and text is punchy)
  if (shouldReadContent && cleanedText && cleanedText.length <= 35) {
    return pickRandomNonRepeating([
      `${name} ឆាតមកថា: "${cleanedText}"`,
      `ចុម! ${name} ឆាតមកថា: ${cleanedText}`,
      `ប្រូ! ${name} ផ្ញើសារថា: ${cleanedText}`,
    ]);
  }

  // General Dynamic Fun Slang Pool
  return pickRandomNonRepeating([
    `ចុម! ${name} ឆាតមកប្រូ!`,
    `អីយ៉ា! ${name} រកប្រូឯងហើយ!`,
    `ប្រូៗ! ${name} ឆាតមក! មើលតិចទៅ!`,
    `ហាសហា! ${name} ឆាតមកទៀតហើយ!`,
    `នែប្រូ! ${name} ឆាតមក ឆ្លើយគេលឿនទៅ!`,
    `តិចៗប្រូ! ${name} កំពុងឆាតមក!`,
    `ប្រូ! ${name} ឆាតមក ឆ្លើយគេផងប្រយ័ត្នគេខឹង!`,
    `អូហូ! ${name} ឆាតមកទៀតហើយប្រូ!`,
    `ចុមប្រូ! ${name} ឆាតមក ឆ្លើយគេមួយម៉ាត់ទៅ!`,
    `រត់ទៅឆ្លើយ ${name} ឱ្យលឿនប្រូ! គេឆាតមកហើយ!`,
  ]);
}
