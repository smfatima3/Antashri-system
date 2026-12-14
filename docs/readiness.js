(() => {
  'use strict';

  // The caller supplies the study context. Only accept a whole check-in so that
  // a quote, condition, different goal or trailing objection can't trigger a change.
  const whole = (...phrases) => new RegExp('^(?:' + phrases.join('|') + ')$');
  const self = "i(?:(?:'m| am)(?: feeling)?| feel)";
  const goal = '(?:to (?:study|focus|concentrate|(?:start|begin)(?: studying)?|get started)|for (?:my )?study session)';
  const motivated = '(?:(?:more|really|very) )?motivated';
  const state = `(?:ready(?: and motivated)?|${motivated}(?:(?: now)? and ready)?)`;
  const ready = whole(
    `${self} (?:(?:finally|now) )?${state}(?: (?:now )?${goal})?(?: now| at last)?`,
    `ready ${goal}(?: now)?`,
    "i(?:'ve| have) (?:just )?(?:started|begun) (?:studying|to study)(?: now)?",
    "i(?:'m| am) studying(?: now)?",
    'i can focus now'
  );
  const wait = whole(
    `(?:(?:${self} )?(?:still )?not |i (?:don't|do not) feel )(?:ready|${motivated})(?: ${goal})?(?: yet)?`,
    'not yet', 'give me (?:a minute|more time)',
    'keep (?:playing )?(?:this|(?:this|the same|the) (?:song|track|music))(?: playing)?(?: for now| please)?',
    "(?:don't|do not) (?:switch|change|skip)(?: it| (?:the |this )?(?:song|track|music|songs))?(?: yet| for now| please)?"
  );

  function detect(text) {
    if (typeof text !== 'string') return '';
    const checkIn = text.toLowerCase().replace(/[’‘]/g, "'").replace(/[, \t\r\n]+/g, ' ').trim()
      .replace(/[.!]+$/, '').replace(/^(?:(?:yes|yeah|okay|ok|now|finally|please|thanks) )+/, '');
    if (wait.test(checkIn)) return 'wait';
    return ready.test(checkIn) ? 'ready' : '';
  }

  globalThis.Readiness = {detect};
})();
