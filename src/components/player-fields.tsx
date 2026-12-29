import { AFRICAN_COUNTRIES, COUNTRIES, WEAPON_ROLES } from '../../backend/features/team-options';
import { Select, type Option } from './controls';

const options = (names: string[]): Option[] => [['', 'Choose a country'], ...names.map(x => [x, x] as Option)];
const african = options(AFRICAN_COUNTRIES);
const all = options(COUNTRIES);

type Field = { value: string; onChange: (value: string) => void };

// Teams are from Africa; a player can be from anywhere.
export const CountrySelect = ({ label = 'Country', anywhere, required, ...field }: Field & { label?: string; anywhere?: boolean; required?: boolean }) =>
  <Select label={label} required={required} options={anywhere ? all : african} {...field} />;

export function WeaponRoles({ who, value, onChange }: { who: string; value: string[]; onChange: (value: string[]) => void }) {
  return (
    <fieldset aria-label={`Weapon roles, ${who}`} className='min-w-0'>
      <legend className='mb-1.5 text-sm font-semibold'>Weapon roles</legend>
      <div className='flex flex-wrap gap-2'>{WEAPON_ROLES.map(x => {
        const on = value.includes(x);
        return <button key={x} type='button' aria-pressed={on} onClick={() => onChange(WEAPON_ROLES.filter(w => (w === x ? !on : value.includes(w))))} className='toggle'>{x}</button>;
      })}</div>
    </fieldset>
  );
}
