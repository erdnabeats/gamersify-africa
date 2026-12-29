import { readRuleset, RULES_MAX, STARTER_RULES, type TournamentKind } from '../../backend/features/ruleset';
import { confirm } from './confirm';
import { TextArea } from './controls';
import { SectionHead } from './ui';

// Hosts write the rules in their own language, so the words are never translated.
function Rules({ text }: { text: string }) {
  const { intro, sections } = readRuleset(text);
  return (
    <div dir='auto' className='max-w-[75ch]'>
      {intro && <p translate='no' className='mb-8 whitespace-pre-line text-muted wrap-anywhere last:mb-0'>{intro}</p>}
      {sections.length > 0 && <ol className='divide-y divide-line border-y border-line'>{sections.map((section, i) => (
        <li key={i} className='py-6'>
          <h3 className='flex gap-4 font-display text-lg font-bold text-fg sm:text-xl'><span className='w-9 shrink-0 tabular-nums text-accent'>{i + 1}</span><span translate='no' className='min-w-0 wrap-anywhere'>{section.title}</span></h3>
          {section.rules.length > 0 && <ol className='mt-3 space-y-2'>{section.rules.map((rule, at) => (
            <li key={at} className='flex gap-4'><span className='w-9 shrink-0 font-semibold tabular-nums text-muted'>{i + 1}.{at + 1}</span><span translate='no' className='min-w-0 text-fg wrap-anywhere'>{rule}</span></li>
          ))}</ol>}
        </li>
      ))}</ol>}
    </div>
  );
}

export function RulesetSection({ text }: { text?: string | null }) {
  if (!text?.trim()) return null;
  return <section id='ruleset' className='scroll-mt-28'><SectionHead title='Ruleset' /><Rules text={text} /></section>;
}

// Goes near the top of a tournament page, because the rules themselves are far down it.
export function RulesetLink({ text }: { text?: string | null }) {
  if (!text?.trim()) return null;
  return <a href='#ruleset' className='button-quiet'>Read the ruleset</a>;
}

export function RulesetField({ kind, value, onChange }: { kind: TournamentKind; value: string; onChange: (value: string) => void }) {
  const insertDraft = async () => {
    if (value.trim() && !await confirm('Replace the rules you have written with the draft?')) return;
    onChange(STARTER_RULES[kind]);
  };
  return (
    <div className='space-y-3'>
      <TextArea label='Ruleset' rows={12} maxLength={RULES_MAX} value={value} onChange={onChange} placeholder={'# Match day\nBe online 15 minutes before your match starts.'}
        hint='Start a line with # to name a section. Every other line is one rule. The numbers are added for you.' />
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <button type='button' onClick={insertDraft} className='button-quiet'>Start from a draft</button>
        <p className='min-w-0 flex-1 basis-56 text-sm text-muted'>The draft is only a starting point. Check every line before you save.</p>
      </div>
      {value.trim() && <details className='bg-raised/50 p-4'><summary className='cursor-pointer font-semibold text-fg'>See how players will read it</summary><div className='mt-4'><Rules text={value} /></div></details>}
    </div>
  );
}
