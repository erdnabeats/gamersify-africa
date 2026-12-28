import { chooseLanguage, chosenLanguage, LANGUAGES, type Language } from '.';

export function LanguageSelect({ className = '' }: { className?: string }) {
  return (
    <select aria-label='Language' value={chosenLanguage()} onChange={event => chooseLanguage(event.target.value as Language)} className={`language-select ${className}`}>
      {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
    </select>
  );
}
