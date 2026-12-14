/* Browser counterpart of models/emotion_detector.py. English text rules only.
   Confidence denotes cue support. Mixed, quoted or past cues may be ambiguous.
   No network, audio, storage, history or playback decisions in this module. */
(() => {
  'use strict';

  // Python treats Unicode letters and numbers as part of words. JavaScript
  // defaults to ASCII boundaries, so translate the shared patterns explicitly.
  const WORD = '[\\p{L}\\p{N}_]';
  const BOUNDARY = '(?:(?<!' + WORD + ')(?=' + WORD + ')|(?<=' + WORD + ')(?!' + WORD + '))';
  const regex = (pattern, flags = '') => new RegExp(
    pattern.replaceAll('\\w', WORD).replaceAll('\\b', BOUNDARY), flags + 'u'
  );

  // START GENERATED RULES — python scripts/sync_detector.py
  const phrases = {
    "demotivated": "demotivated|unmotivated|discouraged|uninspired|procrastinating|feel dull|feeling dull|feel flat|feeling flat|feel sluggish|feeling sluggish|feel bored|feeling bored|low on motivation|no motivation|zero motivation|lost my motivation|lost motivation|lack motivation|lacking motivation|not motivated|not feeling motivated|don't feel motivated|don't feel like studying|can't get started|can't seem to start|can't bring myself to study|can't find the motivation|can't motivate myself|struggling to get started",
    "happy": "happy|joyful|joy|excited|thrilled|delighted|cheerful|elated|proud|grateful|over the moon|on cloud nine|best day|feeling great|feel great|love this|got promoted|got the job|got accepted|passed my exam|we won|i won|couldn't be better|can't stop smiling|celebrating|so good|wonderful",
    "sad": "sad|sadness|unhappy|lonely|downhearted|miserable|heartbroken|devastated|grief|grieving|depressed|homesick|disappointed|upset|hopeless|melancholy|i miss|miss my|missing my|lost my dad|lost my mom|lost my mum|lost my job|passed away|feel down|feeling down|feeling blue|feel empty|feeling empty|feel alone|feeling alone|feel lost|feeling lost|not okay|heart is heavy|feel low|feeling low|having a hard time|feel left out|feeling left out|want to cry|crying|everything hurts|at my lowest|let down|didn't get the job|didn't get the promotion|they gave the promotion to someone else",
    "stressed": "stressed|stress|stressful|anxious|anxiety|worried|overwhelmed|overwhelming|overloaded|under pressure|under a lot of pressure|panic|panicking|tense|nervous|afraid|scared|on edge|frantic|uneasy|restless|freaking out|breaking point|burned out|burnt out|burnout|exhausted|tired|drained|worn out|wiped out|rough day|hard day|tough day|long day|hectic day|bad day|too much going on|everything is too much|too much to do|so much to do|can't cope|can't handle|can't focus|can't relax|can't sleep|can't switch off|can't stop worrying|can't calm down|can't unwind|mind is racing|mind won't stop|racing thoughts|thoughts are racing|heart is racing|head is spinning|overthinking|deadline is killing me|deadlines are piling up|swamped|on my last nerve",
    "calm": "peaceful|relaxed|serene|tranquil|calm|mellow|relieved|relief|at ease|at peace|taking it easy|chilling out|winding down|feeling better|feel better|feeling a little better|feel a little better|feel calmer|calmer|finally over|can breathe again|weight off my shoulders|settled|unwinding",
    "energetic": "pumped|energized|energised|energetic|motivated|full of energy|feeling strong|ready for my workout|time for my workout|time for my morning workout|ready for the gym|ready to go|let's go|bring it on|let's crush it",
    "romantic": "in love|romantic|falling for|our anniversary|heart skips a beat|my soulmate|thinking about that special someone|i adore you|i love you",
    "angry": "angry|furious|mad at|mad about|irritated|annoyed|frustrated|infuriated|outraged|fed up|boiling with rage|makes me mad|so mad|livid"
  };
  const QUOTED = regex("\"[^\"]*\"|“[^”]*”|‘[^’]*’|(?<!\\w)'[^']*'(?!\\w)", 'g');
  const CONTRAST = regex("\\b(?:but|however|instead|except|now (?=i|we|feel)|actually)\\b", '');
  const CLAUSE = regex("[.,!?;:\\n]|\\b(?:but|however|now|actually|yet)\\b", '');
  const SUBJECT = regex("\\b(i|i'm|i've|i'll|we|we're|i'd|you|you're|he|she|he's|she's|they|they're|(?:my|our|his|her|their) (?:friend|sister|brother|partner|parent|mom|mum|dad|mother|father|husband|wife|boss|colleague|child|son|daughter)|everyone|someone|nobody)\\b", 'g');
  const NEGATIVE = regex("\\b(?:not(?! only\\b)|no|never|hardly|without|\\w+n't)(?:\\s+(?:really|that|so|very|feeling|feel|even|at all|quite|too|particularly|exactly|especially|longer|as|all|much|any|a|bit|still|seem)){0,4}(?:\\s+\\w+\\s+(?:or|nor))?\\s*$", '');
  const REQUEST = regex("\\b(?:play|put on|want|need|prefer|hear|find|help me|make me|wish|trying to|would like|i'd like|looking for|give me|want to feel|to feel|something)\\b[^.!?,;]{0,45}$", '');
  const MODIFIER = regex("\\b(?:really|extremely|very|so|totally|completely|deeply|super)\\s*$", '');
  const MILD = regex("\\b(?:slightly|somewhat|a little|a bit|kind of|sort of)\\s*$", '');
  // END GENERATED RULES

  const lookup = new Map();
  for (const [label, cues] of Object.entries(phrases)) {
    for (const cue of cues.split('|')) lookup.set(cue, label);
  }
  const alternatives = [...lookup.keys()].sort((a, b) => b.length - a.length)
    .map(cue => cue.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&').replaceAll(' ', '\\s+'));
  const MATCH = regex('\\b(?:' + alternatives.join('|') + ')\\b', 'ig');
  const OTHER = regex('\\b(?:is|seems|looks|feels)\\s+(?:(?:very|really|so)\\s+)?$');
  const NO_MORE = regex('^\\s+(?:no more|anymore|no longer)\\b');
  const MEDIA = regex('^\\s+(?:music|songs?|tracks?|playlist|tunes?|movie|story)\\b');
  const INDIRECT = regex('\\b(?:if|would be|used to be|used to feel|said|says|told me)\\s*$');
  const PAST = regex('\\b(?:was|were|felt|yesterday|earlier)\\b');
  const EARLIER = regex('\\b(?:yesterday|last week|earlier)\\b');

  function excluded(before, after) {
    const subjects = before.match(SUBJECT);
    if (subjects && !/^(?:i|we)/.test(subjects.at(-1))) return true;
    return OTHER.test(before) || NEGATIVE.test(before) || NO_MORE.test(after)
      || REQUEST.test(before) || MEDIA.test(after) || INDIRECT.test(before);
  }

  function abstain(reasoning, confidence = 0) {
    return {emotion: 'neutral', confidence, intensity: 0, keywords: [], reasoning, method: 'rules'};
  }

  function detect(text) {
    const source = text.replace(QUOTED, m => ' '.repeat(m.length)).replaceAll('’', "'");
    const lower = source.toLowerCase();
    const groups = new Map();
    for (const match of source.matchAll(MATCH)) {
      const start = match.index, end = start + match[0].length;
      const before = lower.slice(Math.max(0, start - 160), start).split(CLAUSE).at(-1);
      const after = lower.slice(end, end + 160).split(CLAUSE)[0];
      if (excluded(before, after)) continue;
      const label = lookup.get(match[0].toLowerCase().replace(/\s+/g, ' '));
      if (!label) continue;
      const contrast = CONTRAST.exec(lower.slice(end, end + 200));
      const changed = contrast && (label !== 'demotivated' ||
        source.slice(end + contrast.index + contrast[0].length).search(MATCH) !== -1);
      const past = changed || PAST.test(before) || EARLIER.test(after);
      const intensity = MODIFIER.test(before) ? .82 : MILD.test(before) ? .4 : .6;
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push({word: text.slice(start, end), past, intensity});
    }
    if (!groups.size) return abstain('I found no clear cue about how you feel right now.');

    const ranked = Array.from(groups, ([label, cues]) => ({
      label, cues,
      score: (cues.some(c => !c.past) ? 1 : .35) + .16 * Math.min(2, cues.length - 1)
    })).sort((a, b) => b.score - a.score);
    const best = ranked[0], second = ranked[1]?.score ?? 0;
    if (best.score - second < .25) {
      return abstain('I found mixed cues. Which feeling fits best?', .3);
    }
    const direct = best.cues.filter(c => !c.past);
    if (!direct.length) return abstain('That feeling may be in the past. How do you feel now?', .25);
    const keywords = [...new Set(direct.map(c => c.word))].slice(0, 4);
    const support = Math.min(.9, .7 + .09 * (keywords.length - 1) - .15 * second);
    return {
      emotion: best.label, confidence: Number(support.toFixed(2)),
      intensity: direct.reduce((peak, c) => Math.max(peak, c.intensity), 0), keywords,
      reasoning: '“' + keywords[0] + '” suggests you may be feeling ' + best.label + '.',
      method: 'rules'
    };
  }

  globalThis.Detector = {detect};
})();
