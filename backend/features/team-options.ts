// The choices for teams and players, shared by the server and the pages.

export const REGIONS = ['South Africa', 'Nigeria', 'West Africa', 'North Africa', 'East Africa', 'Central Africa', 'Southern Africa'];
export const WEAPON_ROLES = ['Sniper', 'AR', 'SMG', 'Marksman', 'LMG', 'Shotgun'];

// Managers and coaches do not play, so they have no weapon roles.
export const playsMatches = (role: string) => ['Captain', 'Player', 'Substitute'].includes(role);

const COUNTRIES_IN: Record<string, string[]> = {
  'South Africa': ['South Africa'],
  Nigeria: ['Nigeria'],
  'West Africa': ['Benin', 'Burkina Faso', 'Cape Verde', 'Gambia', 'Ghana', 'Guinea', 'Guinea-Bissau', 'Ivory Coast', 'Liberia', 'Mali', 'Mauritania', 'Niger', 'Senegal', 'Sierra Leone', 'Togo'],
  'North Africa': ['Algeria', 'Egypt', 'Libya', 'Morocco', 'Sudan', 'Tunisia'],
  'East Africa': ['Burundi', 'Comoros', 'Djibouti', 'Eritrea', 'Ethiopia', 'Kenya', 'Madagascar', 'Mauritius', 'Rwanda', 'Seychelles', 'Somalia', 'South Sudan', 'Tanzania', 'Uganda'],
  'Central Africa': ['Angola', 'Cameroon', 'Central African Republic', 'Chad', 'DR Congo', 'Equatorial Guinea', 'Gabon', 'Republic of the Congo', 'São Tomé and Príncipe'],
  'Southern Africa': ['Botswana', 'Eswatini', 'Lesotho', 'Malawi', 'Mozambique', 'Namibia', 'Zambia', 'Zimbabwe'],
};

export const regionOf = (country: string) => Object.keys(COUNTRIES_IN).find(region => COUNTRIES_IN[region].includes(country)) ?? '';

export const AFRICAN_COUNTRIES = Object.values(COUNTRIES_IN).flat().sort((a, b) => a.localeCompare(b, 'en'));

const OTHER_COUNTRIES = `Afghanistan|Albania|Andorra|Antigua and Barbuda|Argentina|Armenia|Australia|Austria|Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Bhutan|Bolivia|Bosnia and Herzegovina|Brazil|Brunei|Bulgaria|Cambodia|Canada|Chile|China|Colombia|Costa Rica|Croatia|Cuba|Cyprus|Czechia|Denmark|Dominica|Dominican Republic|Ecuador|El Salvador|Estonia|Fiji|Finland|France|Georgia|Germany|Greece|Grenada|Guatemala|Guyana|Haiti|Honduras|Hong Kong|Hungary|Iceland|India|Indonesia|Iran|Iraq|Ireland|Israel|Italy|Jamaica|Japan|Jordan|Kazakhstan|Kiribati|Kosovo|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Liechtenstein|Lithuania|Luxembourg|Malaysia|Maldives|Malta|Marshall Islands|Mexico|Micronesia|Moldova|Monaco|Mongolia|Montenegro|Myanmar|Nauru|Nepal|Netherlands|New Zealand|Nicaragua|North Korea|North Macedonia|Norway|Oman|Pakistan|Palau|Palestine|Panama|Papua New Guinea|Paraguay|Peru|Philippines|Poland|Portugal|Qatar|Romania|Russia|Saint Kitts and Nevis|Saint Lucia|Saint Vincent and the Grenadines|Samoa|San Marino|Saudi Arabia|Serbia|Singapore|Slovakia|Slovenia|Solomon Islands|South Korea|Spain|Sri Lanka|Suriname|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Thailand|Timor-Leste|Tonga|Trinidad and Tobago|Turkey|Turkmenistan|Tuvalu|Ukraine|United Arab Emirates|United Kingdom|United States|Uruguay|Uzbekistan|Vanuatu|Vatican City|Venezuela|Vietnam|Yemen`.split('|');

// African countries first, because most teams and players are from one.
export const COUNTRIES = [...AFRICAN_COUNTRIES, ...OTHER_COUNTRIES];

// Each gives back the checked value, or throws a message for the person saving.
export function readChoice(value: unknown, allowed: string[], what: string): string {
  const text = String(value ?? '').trim();
  if (text && !allowed.includes(text)) throw new Error(`“${text.slice(0, 60)}” is not a ${what} on the list.`);
  return text;
}

export function readWeaponRoles(value: unknown, role: string): string[] | undefined {
  if (!playsMatches(role)) return [];
  // Left out means unchanged.
  if (!Array.isArray(value)) return undefined;
  const chosen = value.map(x => readChoice(x, WEAPON_ROLES, 'weapon role'));
  return WEAPON_ROLES.filter(x => chosen.includes(x));
}
