import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readRuleset, RULES_MAX, STARTER_RULES } from '../../backend/features/ruleset';

test('splits rules into sections, one rule for each line', () => {
  assert.deepEqual(readRuleset('Read this first.\n\n# Match day\nBe on time.\n\nBring five players.\n#Prizes\nPaid in a week.'), {
    intro: 'Read this first.',
    sections: [{ title: 'Match day', rules: ['Be on time.', 'Bring five players.'] }, { title: 'Prizes', rules: ['Paid in a week.'] }],
  });
});

test('rules written before there were sections stay as they were', () => {
  assert.deepEqual(readRuleset('Best of five.\n\n1. No snipers.\n2. Be on time.'), { intro: 'Best of five.\n\n1. No snipers.\n2. Be on time.', sections: [] });
});

test('drops bullets and numbers that came with pasted text, and keeps numbers that mean something', () => {
  const rules = (text: string) => readRuleset(text).sections;
  assert.deepEqual(rules('# 1. Match day\n1.1 Be on time.\n1.2. No smoking.\n# 2) Maps\n2.1 Best of five.'), [
    { title: 'Match day', rules: ['Be on time.', 'No smoking.'] }, { title: 'Maps', rules: ['Best of five.'] },
  ]);
  assert.deepEqual(rules('# Points\n- One.\n2) Two.\n• Three.\n5 players a side.\n1.5 points for each kill.')[0].rules, ['One.', 'Two.', 'Three.', '5 players a side.', '1.5 points for each kill.']);
});

test('ignores a # with nothing after it', () => assert.deepEqual(readRuleset('#\n# \n'), { intro: '', sections: [] }));

test('every draft is made of sections and fits', () => {
  for (const [kind, text] of Object.entries(STARTER_RULES)) {
    const { intro, sections } = readRuleset(text);
    assert.equal(intro, '', kind);
    assert.ok(sections.length > 3 && sections.every(s => s.rules.length), kind);
    assert.ok(text.length < RULES_MAX, kind);
  }
});
