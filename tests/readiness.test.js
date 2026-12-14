const {test} = require('node:test');
const assert = require('node:assert/strict');
require('../docs/readiness.js');

test('current study readiness and first-person motivation can start a transition', () => {
  for (const phrase of [
    "I'm motivated", 'I am ready', 'I feel motivated to study', 'I’m ready to focus now',
    'I’ve started studying', 'I feel more motivated now', 'I am feeling motivated now.',
    'I feel ready to start studying', "I'm motivated and ready to study!",
    'Now, I am ready to get started.', 'Ready to study!', "I’m studying now.",
    '  YES,  I’m finally READY   to focus!  ', 'I have just begun studying.'
  ]) assert.equal(Readiness.detect(phrase), 'ready', phrase);
});

test('explicit requests for more time or the same song keep the current stage', () => {
  for (const phrase of [
    'Not yet', 'I’m still not ready to study.', "I don't feel motivated yet",
    'I am not ready to focus', 'Please keep this track playing.',
    'Keep playing this song', 'Keep this track', 'Don’t change the music please.',
    'Do not switch yet', 'Give me a minute.'
  ]) assert.equal(Readiness.detect(phrase), 'wait', phrase);
});

test('no transition on mixed, negative, hypothetical, quoted or unrelated statements', () => {
  for (const phrase of [
    'I feel demotivated, I want to study but keep feeling dull', 'I’m unmotivated',
    'I am not sure I’m ready', 'I wish I was ready', 'I want to feel motivated to study',
    'I might be ready', 'I think I’m ready', 'I was ready', "I'll be ready in a minute",
    'I’m ready to study tomorrow', 'If I’m motivated, I’ll study', 'I’m ready?',
    'She is ready to study', 'We are ready to study', 'My friend said I’m motivated',
    '“I’m ready to study”', '"I feel motivated"', "'I'm ready'", 'Try saying I am ready',
    'I feel motivated to run', 'I’m ready for bed', 'I’m ready to start cooking',
    'I’m motivated but exhausted', "I’m ready. Don't switch.", 'Keep playing, I’m ready',
    'I’m ready to study but keep this track', 'I am ready, no music please',
    'Not now. I’m ready to focus', 'ready', 'motivated', 'yes', '', null, undefined, 0
  ]) assert.equal(Readiness.detect(phrase), '', String(phrase));
});
