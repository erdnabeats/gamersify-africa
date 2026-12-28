import { Select } from '../components/controls';
import { chooseLanguage, chosenLanguage, LANGUAGES, type Language } from '.';

export function LanguageSelect({ className = '' }: { className?: string }) {
  return <Select label='Language' hideLabel plain className={`language-select ${className}`} value={chosenLanguage()} onChange={code => chooseLanguage(code as Language)} options={Object.entries(LANGUAGES)} />;
}
