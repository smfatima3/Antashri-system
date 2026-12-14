"""ANTASHri's lightweight English text baseline, adapted from its pattern detector.

Returns one tentative label for the current turn. Confidence is a rule support
score, not a calibrated probability. Intensity describes the strength of the
expression, not the listener's arousal. Fatigue and overload share the original
stressed bucket. Mixed cues can yield a neutral abstention. Rule-based scope
cannot reliably resolve sarcasm, figurative speech, speakers or chronology.
History, listener preferences and intervention decisions belong to the caller.
"""

import re
from collections import defaultdict


# An expression belongs to a single class. Longer matches take precedence.
# Deliberately omit common nouns like "meeting", "exam", "deadline" and "work".
_CUES = {
    "demotivated": (
        "demotivated|unmotivated|discouraged|uninspired|procrastinating|"
        "feel dull|feeling dull|feel flat|feeling flat|feel sluggish|feeling sluggish|"
        "feel bored|feeling bored|low on motivation|no motivation|zero motivation|"
        "lost my motivation|lost motivation|lack motivation|lacking motivation|"
        "not motivated|not feeling motivated|don't feel motivated|don't feel like studying|"
        "can't get started|can't seem to start|can't bring myself to study|"
        "can't find the motivation|can't motivate myself|struggling to get started"
    ),
    "happy": (
        "happy|joyful|joy|excited|thrilled|delighted|cheerful|elated|proud|grateful|"
        "over the moon|on cloud nine|best day|feeling great|feel great|love this|"
        "got promoted|got the job|got accepted|passed my exam|we won|i won|"
        "couldn't be better|can't stop smiling|celebrating|so good|wonderful"
    ),
    "sad": (
        "sad|sadness|unhappy|lonely|downhearted|miserable|heartbroken|devastated|"
        "grief|grieving|depressed|homesick|disappointed|upset|hopeless|melancholy|"
        "i miss|miss my|missing my|lost my dad|lost my mom|lost my mum|lost my job|"
        "passed away|feel down|feeling down|feeling blue|feel empty|feeling empty|"
        "feel alone|feeling alone|feel lost|feeling lost|not okay|heart is heavy|"
        "feel low|feeling low|having a hard time|feel left out|feeling left out|"
        "want to cry|crying|everything hurts|at my lowest|let down|"
        "didn't get the job|didn't get the promotion|they gave the promotion to someone else"
    ),
    "stressed": (
        "stressed|stress|stressful|anxious|anxiety|worried|overwhelmed|overwhelming|"
        "overloaded|under pressure|under a lot of pressure|panic|panicking|tense|"
        "nervous|afraid|scared|on edge|frantic|uneasy|restless|freaking out|breaking point|"
        "burned out|burnt out|burnout|exhausted|tired|drained|worn out|wiped out|"
        "rough day|hard day|tough day|long day|hectic day|bad day|too much going on|"
        "everything is too much|too much to do|so much to do|can't cope|can't handle|"
        "can't focus|can't relax|can't sleep|can't switch off|can't stop worrying|"
        "can't calm down|can't unwind|mind is racing|mind won't stop|racing thoughts|"
        "thoughts are racing|heart is racing|head is spinning|overthinking|"
        "deadline is killing me|deadlines are piling up|swamped|on my last nerve"
    ),
    "calm": (
        "peaceful|relaxed|serene|tranquil|calm|mellow|relieved|relief|at ease|"
        "at peace|taking it easy|chilling out|winding down|feeling better|feel better|"
        "feeling a little better|feel a little better|feel calmer|calmer|"
        "finally over|can breathe again|weight off my shoulders|settled|unwinding"
    ),
    "energetic": (
        "pumped|energized|energised|energetic|motivated|full of energy|feeling strong|"
        "ready for my workout|time for my workout|time for my morning workout|"
        "ready for the gym|ready to go|let's go|bring it on|let's crush it"
    ),
    "romantic": (
        "in love|romantic|falling for|our anniversary|heart skips a beat|my soulmate|"
        "thinking about that special someone|i adore you|i love you"
    ),
    "angry": (
        "angry|furious|mad at|mad about|irritated|annoyed|frustrated|infuriated|"
        "outraged|fed up|boiling with rage|makes me mad|so mad|livid"
    ),
}
_LOOKUP = {phrase: label for label, cues in _CUES.items() for phrase in cues.split("|")}
_MATCH = re.compile(
    r"\b(?:" + "|".join(re.escape(c).replace(r"\ ", r"\s+")
                        for c in sorted(_LOOKUP, key=len, reverse=True)) + r")\b", re.I
)
_QUOTED = re.compile(r'''"[^"]*"|“[^”]*”|‘[^’]*’|(?<!\w)'[^']*'(?!\w)''')
_CONTRAST = re.compile(r"\b(?:but|however|instead|except|now (?=i|we|feel)|actually)\b")
_CLAUSE = re.compile(r"[.,!?;:\n]|\b(?:but|however|now|actually|yet)\b")
_SUBJECT = re.compile(
    r"\b(i|i'm|i've|i'll|we|we're|i'd|you|you're|he|she|he's|she's|they|they're|"
    r"(?:my|our|his|her|their) (?:friend|sister|brother|partner|parent|mom|mum|dad|"
    r"mother|father|husband|wife|boss|colleague|child|son|daughter)|"
    r"everyone|someone|nobody)\b"
)
_NEGATIVE = re.compile(
    r"\b(?:not(?! only\b)|no|never|hardly|without|\w+n't)"
    r"(?:\s+(?:really|that|so|very|feeling|feel|even|at all|quite|too|"
    r"particularly|exactly|especially|longer|as|all|much|any|a|bit|still|seem)){0,4}"
    r"(?:\s+\w+\s+(?:or|nor))?\s*$"
)
_REQUEST = re.compile(
    r"\b(?:play|put on|want|need|prefer|hear|find|help me|make me|wish|trying to|"
    r"would like|i'd like|looking for|give me|want to feel|to feel|something)"
    r"\b[^.!?,;]{0,45}$"
)
_MODIFIER = re.compile(r"\b(?:really|extremely|very|so|totally|completely|deeply|super)\s*$")
_MILD = re.compile(r"\b(?:slightly|somewhat|a little|a bit|kind of|sort of)\s*$")


def _exclude(before: str, after: str) -> bool:
    """Filter terms that likely describe another person, desired music or past state."""
    subjects = _SUBJECT.findall(before)
    if subjects and not subjects[-1].startswith(("i", "we")):
        return True
    if re.search(r"\b(?:is|seems|looks|feels)\s+(?:(?:very|really|so)\s+)?$", before):
        return True
    if _NEGATIVE.search(before) or re.match(r"\s+(?:no more|anymore|no longer)\b", after):
        return True
    if _REQUEST.search(before) or re.match(r"\s+(?:music|songs?|tracks?|playlist|tunes?|movie|story)\b", after):
        return True
    return bool(re.search(r"\b(?:if|would be|used to be|used to feel|said|says|told me)\s*$", before))


class EmotionDetector:
    """Stateless detector. Pass one turn at a time, with no audio or network use."""

    def detect(self, text: str, context: dict | None = None) -> dict:
        # Mask quoted phrases without changing offsets in the original text.
        source = _QUOTED.sub(lambda m: " " * len(m[0]), text).replace("’", "'")
        lower = source.lower()
        cues = defaultdict(list)
        for match in _MATCH.finditer(source):
            before = _CLAUSE.split(lower[max(0, match.start() - 160):match.start()])[-1]
            after = _CLAUSE.split(lower[match.end():match.end() + 160])[0]
            if _exclude(before, after):
                continue
            label = _LOOKUP[" ".join(match[0].lower().split())]
            original = text[match.start():match.end()]
            # Discount earlier context when the listener describes a change.
            contrast = _CONTRAST.search(lower, match.end(), match.end() + 200)
            # "I'm demotivated but want to study" still describes a current feeling.
            past = bool((contrast and (label != "demotivated" or
                                      _MATCH.search(source, contrast.end())))
                        or re.search(r"\b(?:was|were|felt|yesterday|earlier)\b", before)
                        or re.search(r"\b(?:yesterday|last week|earlier)\b", after))
            intensity = .82 if _MODIFIER.search(before) else .4 if _MILD.search(before) else .6
            cues[label].append((original, .35 if past else 1.0, intensity))

        if not cues:
            return self._abstain("I found no clear cue about how you feel right now.")
        scores = {label: max(c[1] for c in group) + .16 * min(2, len(group) - 1)
                  for label, group in cues.items()}
        ranked = sorted(scores, key=scores.get, reverse=True)
        best = ranked[0]
        second = scores[ranked[1]] if len(ranked) > 1 else 0
        if scores[best] - second < .25:
            return self._abstain("I found mixed cues. Which feeling fits best?", .3)
        matches = cues[best]
        direct = [c for c in matches if c[1] == 1]
        words = list(dict.fromkeys(c[0] for c in direct or matches))[:4]
        if not direct:
            return self._abstain("That feeling may be in the past. How do you feel now?", .25)
        support = min(.9, .7 + .09 * (len(words) - 1) - .15 * second)
        return {
            "emotion": best, "confidence": round(support, 2),
            "intensity": max(c[2] for c in direct), "keywords": words,
            "reasoning": f"“{words[0]}” suggests you may be feeling {best}.",
            "method": "rules",
        }

    @staticmethod
    def _abstain(reason: str, confidence: float = 0.0) -> dict:
        return {"emotion": "neutral", "confidence": confidence, "intensity": 0.0,
                "keywords": [], "reasoning": reason, "method": "rules"}
