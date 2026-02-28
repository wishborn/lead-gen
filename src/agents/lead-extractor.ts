// TODO: Replace CSV parsing logic with Anthropic Agent SDK integration
// The agent should accept file content + type, use tool calls to extract
// structured Lead records, deduplicate, and enrich with geocoding.

import type { Lead, CreateLeadInput } from '@/types/lead';

function generateId(): string {
  return `lead_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function now(): string {
  return new Date().toISOString();
}

// --- US state lookup ---

const STATE_ABBREVS: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA',
  colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA',
  hawaii: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA',
  kansas: 'KS', kentucky: 'KY', louisiana: 'LA', maine: 'ME', maryland: 'MD',
  massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', missouri: 'MO',
  montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND',
  ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI',
  'south carolina': 'SC', 'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT',
  vermont: 'VT', virginia: 'VA', washington: 'WA', 'west virginia': 'WV',
  wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC',
};
const VALID_ABBREVS = new Set(Object.values(STATE_ABBREVS));

function normalizeState(raw: string): string {
  const trimmed = raw.trim();
  if (VALID_ABBREVS.has(trimmed.toUpperCase())) return trimmed.toUpperCase();
  return STATE_ABBREVS[trimmed.toLowerCase()] ?? trimmed;
}

// --- Smart parsers ---

/** Extract a 5-digit or 5+4 US zip code from a string. */
function extractZip(text: string): string {
  const match = text.match(/\b(\d{5})(?:-\d{4})?\b/);
  return match ? match[0] : '';
}

/** Try to find a US state abbreviation or full name in a string. */
function extractState(text: string): string {
  // Check for 2-letter abbreviation (preceded by space/comma, followed by space/zip/end)
  const abbrMatch = text.match(/(?:^|[\s,])([A-Z]{2})(?=\s+\d{5}|\s*$|\s*,)/);
  if (abbrMatch && VALID_ABBREVS.has(abbrMatch[1])) return abbrMatch[1];

  // Check for full state names
  const lower = text.toLowerCase();
  for (const [name, abbr] of Object.entries(STATE_ABBREVS)) {
    if (lower.includes(name)) return abbr;
  }
  return '';
}

/**
 * Parse a combined address string into components.
 * Handles formats like:
 *   "123 Main St, Denver, CO 80202"
 *   "123 Main St, Suite 200, Denver, CO 80202"
 *   "123 Main St Denver CO 80202"
 */
function parseAddress(raw: string): {
  address: string;
  city: string;
  state: string;
  zip: string;
} {
  const text = raw.trim();
  if (!text) return { address: '', city: '', state: '', zip: '' };

  const zip = extractZip(text);
  const state = extractState(text);

  // Remove the zip and state from the string to isolate street and city
  let remainder = text;
  if (zip) remainder = remainder.replace(zip, '');
  if (state) {
    // Remove the state abbreviation or full name
    const statePattern = new RegExp(`\\b${state}\\b`, 'i');
    remainder = remainder.replace(statePattern, '');
    // Also try removing full state name if we matched an abbreviation
    for (const [name, abbr] of Object.entries(STATE_ABBREVS)) {
      if (abbr === state) {
        const fullPattern = new RegExp(`\\b${name}\\b`, 'i');
        remainder = remainder.replace(fullPattern, '');
      }
    }
  }

  // Clean up separators and whitespace
  remainder = remainder.replace(/[,\s]+$/g, '').replace(/^[,\s]+/g, '').trim();

  // Split remaining by comma — last part is city, rest is street address
  const parts = remainder.split(',').map((p) => p.trim()).filter(Boolean);

  let address = '';
  let city = '';

  if (parts.length >= 2) {
    city = parts.pop()!;
    address = parts.join(', ');
  } else if (parts.length === 1) {
    // No comma separation — try to detect city as last word group before state/zip
    // Heuristic: if it starts with a number, everything is probably just an address
    address = parts[0];
  }

  return { address, city, state, zip };
}

/**
 * Split a combined name into first and last.
 * Handles "John Smith", "Smith, John", "Dr. John Smith Jr."
 */
function parseName(raw: string): { firstName: string; lastName: string } {
  const text = raw.trim();
  if (!text) return { firstName: '', lastName: '' };

  // Handle "Last, First" format
  if (text.includes(',')) {
    const [last, first] = text.split(',', 2).map((s) => s.trim());
    return { firstName: first || '', lastName: last || '' };
  }

  // Strip common prefixes and suffixes
  const cleaned = text
    .replace(/^(Mr\.?|Mrs\.?|Ms\.?|Dr\.?|Prof\.?)\s+/i, '')
    .replace(/\s+(Jr\.?|Sr\.?|II|III|IV|MD|PhD|DDS|Esq\.?)$/i, '')
    .trim();

  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  if (parts.length === 2) return { firstName: parts[0], lastName: parts[1] };
  // 3+ words: first word is first name, rest is last name
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

/** Extract and normalize a phone number. */
function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  if (digits.length === 11 && digits[0] === '1') {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }
  return raw.trim();
}

// --- Address validation ---

/**
 * Detect garbled address extractions and fix them.
 *
 * The most common pattern from real CSV imports:
 *   address="ALICO CENTER RD"  city="5"  state="FORT MYERS FL 33967"  zip="17433"
 *
 * The "state" field actually has city+state+zip combined.
 * The "city" field has a suite/unit number.
 * The "zip" field has the street number.
 *
 * We detect this by checking: does the "state" field contain BOTH a real state
 * abbreviation AND a 5-digit zip? If yes, the columns are shifted and we re-parse.
 */
function validateAndFixAddress(lead: Lead): Lead {
  const { address, city, state, zip } = lead;

  // --- Pattern 1: "state" field has combined city/state/zip ---
  // e.g. state="FORT MYERS FL 33967" → we can extract all components from it
  const stateFieldAbbrev = state ? extractState(state) : '';
  const stateFieldZip = state ? extractZip(state) : '';
  const stateFieldIsCombined =
    !!stateFieldAbbrev && !!stateFieldZip && state!.trim().length > 2;

  if (stateFieldIsCombined) {
    // Extract real city from the state field by stripping state+zip
    let realCity = state!;
    realCity = realCity.replace(new RegExp(`\\b${stateFieldAbbrev}\\b`), '');
    realCity = realCity.replace(new RegExp(`\\b${stateFieldZip}\\b`), '');
    realCity = realCity.replace(/[,\s]+/g, ' ').trim();

    // Build the fixed address
    let fixedAddress = address || '';

    // The current "zip" field is NOT a real zip (state field already had the zip).
    // It's likely the street number — prepend it if the address doesn't start with one.
    if (zip && /^\d+$/.test(zip.trim()) && fixedAddress && !/^\d/.test(fixedAddress.trim())) {
      fixedAddress = `${zip.trim()} ${fixedAddress}`;
    }

    // The current "city" field might be a suite/unit number
    if (city && /^\d+$/.test(city.trim())) {
      fixedAddress = fixedAddress ? `${fixedAddress} Ste ${city.trim()}` : city.trim();
    } else if (city && !realCity) {
      // City field has a real city name and we couldn't parse one from state
      realCity = city;
    }

    return {
      ...lead,
      address: fixedAddress,
      city: realCity,
      state: stateFieldAbbrev,
      zip: stateFieldZip,
    };
  }

  // --- Pattern 2: General validation ---
  const cityIsNumeric = !!city && /^\d+$/.test(city.trim());
  const stateIsInvalid =
    !!state && state.trim().length > 2 && !VALID_ABBREVS.has(state.trim().toUpperCase());
  const zipIsInvalid =
    !!zip && zip.trim().length > 0 && !/^\d{5}(-\d{4})?$/.test(zip.trim());

  // If everything looks fine, return as-is
  if (!cityIsNumeric && !stateIsInvalid && !zipIsInvalid) return lead;

  // Combine all parts and re-parse
  const combined = [address, city, state, zip].filter(Boolean).join(' ');
  const fixed = smartParseAddress(combined);

  return {
    ...lead,
    address: fixed.address || address,
    city: fixed.city || (cityIsNumeric ? '' : city),
    state: fixed.state || (stateIsInvalid ? '' : state),
    zip: fixed.zip || (zipIsInvalid ? '' : zip),
  };
}

/**
 * Fallback parser that uses the state abbreviation as an anchor.
 * Strategy: find state → split text before it into address + city.
 */
function smartParseAddress(text: string): {
  address: string;
  city: string;
  state: string;
  zip: string;
} {
  const normalized = text.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();

  const zip = extractZip(normalized);
  const state = extractState(normalized);

  if (!state) {
    return { address: normalized, city: '', state: '', zip };
  }

  // Find where the state abbreviation sits
  const stateRegex = new RegExp(`\\b${state}\\b`);
  const stateMatch = normalized.match(stateRegex);
  if (!stateMatch || stateMatch.index === undefined) {
    return { address: normalized, city: '', state, zip };
  }

  // Everything before the state is address + city
  let before = normalized.slice(0, stateMatch.index).trim();
  if (zip) {
    before = before.replace(new RegExp(`\\b${zip.replace(/[-]/g, '\\$&')}\\b`), '').trim();
  }
  before = before.replace(/[,\s]+$/g, '').trim();

  // Check for trailing numbers after state+zip (likely street numbers)
  let after = normalized.slice(stateMatch.index! + state.length).trim();
  if (zip) {
    after = after.replace(new RegExp(`\\b${zip.replace(/[-]/g, '\\$&')}\\b`), '').trim();
  }
  // If there's a leftover number, prepend it to the address as potential street number
  const trailingNum = after.match(/^\d+$/);

  if (!before) {
    const addr = trailingNum ? trailingNum[0] : '';
    return { address: addr, city: '', state, zip };
  }

  // Split into words. Walk backwards: city = consecutive non-numeric words (max 3).
  const words = before.split(/\s+/).filter(Boolean);
  let cityStartIdx = words.length;

  for (let i = words.length - 1; i >= 0; i--) {
    if (/^\d+$/.test(words[i])) break;
    cityStartIdx = i;
    if (words.length - i >= 3) break;
  }

  if (cityStartIdx === 0) {
    const addr = trailingNum ? `${trailingNum[0]} ${before}` : before;
    return { address: addr, city: '', state, zip };
  }

  let addr = words.slice(0, cityStartIdx).join(' ');
  if (trailingNum && !/^\d/.test(addr)) {
    addr = `${trailingNum[0]} ${addr}`;
  }

  return {
    address: addr,
    city: words.slice(cityStartIdx).join(' '),
    state,
    zip,
  };
}

// --- Column mapping ---

/**
 * Maps a header row + value row into a Lead object.
 * Handles smart parsing: combined names, combined addresses, phone normalization.
 */
function mapRowToLead(headers: string[], values: string[], sourceFile: string): Lead {
  const get = (aliases: string[]): string => {
    for (const alias of aliases) {
      const idx = headers.findIndex((h) => h.toLowerCase().trim() === alias.toLowerCase());
      if (idx !== -1) return (values[idx] ?? '').trim();
    }
    return '';
  };

  // --- Name ---
  let firstName = get(['firstname', 'first_name', 'first name', 'fname', 'given name']);
  let lastName = get(['lastname', 'last_name', 'last name', 'lname', 'surname', 'family name']);

  if (!firstName && !lastName) {
    const fullName = get(['name', 'full name', 'fullname', 'contact', 'contact name']);
    if (fullName) {
      const parsed = parseName(fullName);
      firstName = parsed.firstName;
      lastName = parsed.lastName;
    }
  }

  // --- Address ---
  let address = get(['address', 'street', 'street address', 'addr', 'address1', 'address 1', 'street1', 'street name', 'str', 'addr1', 'mailing address 1', 'physical address']);
  const address2 = get(['address2', 'address 2', 'street2', 'suite', 'unit', 'apt', 'ste', 'suite #', 'unit #', 'apt #', 'address line 2']);
  let city = get(['city', 'town', 'municipality']);
  let state = get(['state', 'province', 'region', 'st']);
  let zip = get(['zip', 'zipcode', 'zip code', 'postal', 'postal code', 'postalcode', 'zip/postal code']);

  // Check for a street number in a separate column
  const streetNum = get(['street number', 'street #', 'str #', 'number', 'house number', 'house #', 'lot', 'lot #']);
  if (streetNum && address && !/^\d/.test(address.trim())) {
    address = `${streetNum} ${address}`;
  } else if (streetNum && !address) {
    address = streetNum;
  }

  // If we have an address but no city/state/zip, try parsing the address field
  if (address && !city && !state && !zip) {
    const parsed = parseAddress(address);
    if (parsed.city || parsed.state || parsed.zip) {
      address = parsed.address;
      city = parsed.city;
      state = parsed.state;
      zip = parsed.zip;
    }
  }

  // Check for combined city/state/zip in a single column
  if (!city && !state && !zip) {
    const csz = get(['city/state/zip', 'csz', 'citystatezip', 'city state zip', 'city, state zip']);
    if (csz) {
      const parsed = parseAddress(csz);
      city = parsed.city || csz.split(/[,\s]+/)[0] || '';
      state = parsed.state;
      zip = parsed.zip;
    }
  }

  // If there's no separate address fields at all, check for a combined field
  if (!address && !city && !state && !zip) {
    const fullAddress = get(['full address', 'fulladdress', 'full_address', 'location', 'mailing address']);
    if (fullAddress) {
      const parsed = parseAddress(fullAddress);
      address = parsed.address;
      city = parsed.city;
      state = parsed.state;
      zip = parsed.zip;
    }
  }

  // Append address2 to address if present
  if (address2 && address) {
    address = `${address}, ${address2}`;
  } else if (address2) {
    address = address2;
  }

  // Normalize state
  if (state) state = normalizeState(state);

  // --- Phone ---
  const rawPhone = get(['phone', 'phone number', 'mobile', 'cell', 'telephone', 'work phone', 'home phone']);
  const phone = rawPhone ? normalizePhone(rawPhone) : '';

  // --- Construct lead ---
  const input: CreateLeadInput = {
    firstName,
    lastName,
    company: get(['company', 'organization', 'business', 'account', 'company name']),
    email: get(['email', 'email address', 'e-mail', 'e_mail', 'work email']),
    phone,
    address,
    city,
    state,
    zip,
    lat: null,
    lng: null,
    status: 'new',
    score: 50,
    sourceFile,
    notes: get(['notes', 'note', 'comments', 'comment', 'description']),
  };

  const lead: Lead = {
    ...input,
    id: generateId(),
    createdAt: now(),
    updatedAt: now(),
  };

  // Validate and fix garbled address fields
  return validateAndFixAddress(lead);
}

/**
 * Parses CSV text into rows, handling quoted fields with embedded commas/newlines.
 */
function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * Extracts Lead records from raw file content.
 * Currently supports CSV. Returns leads and a human-readable summary.
 */
export function extractLeadsFromFile(
  content: string,
  fileName: string,
  mimeType: string,
): { leads: Lead[]; summary: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? '';

  if (ext === 'csv' || mimeType === 'text/csv' || mimeType === 'text/plain') {
    return extractFromCSV(content, fileName);
  }

  return {
    leads: [],
    summary: `Unsupported file type: ${ext}. Currently only CSV files are supported.`,
  };
}

function extractFromCSV(content: string, fileName: string): { leads: Lead[]; summary: string } {
  const rows = parseCSV(content);

  if (rows.length < 2) {
    return { leads: [], summary: 'CSV file appears to be empty or has no data rows.' };
  }

  const headers = rows[0];
  const dataRows = rows.slice(1);
  const leads: Lead[] = [];
  const skipped: number[] = [];
  const parseNotes: string[] = [];

  // Detect what kind of parsing happened
  const hasFirstName = headers.some((h) =>
    ['firstname', 'first_name', 'first name', 'fname'].includes(h.toLowerCase().trim()),
  );
  const hasSeparateAddress = headers.some((h) =>
    ['city', 'town', 'state', 'province', 'zip', 'zipcode', 'postal code'].includes(h.toLowerCase().trim()),
  );

  if (!hasFirstName) {
    parseNotes.push('Split combined name fields into first/last name.');
  }
  if (!hasSeparateAddress) {
    parseNotes.push('Parsed composite address fields into street, city, state, and ZIP.');
  }

  for (let i = 0; i < dataRows.length; i++) {
    const values = dataRows[i];
    if (values.every((v) => !v.trim())) {
      skipped.push(i + 2);
      continue;
    }
    leads.push(mapRowToLead(headers, values, fileName));
  }

  // Count how many leads got address components extracted
  const withZip = leads.filter((l) => l.zip).length;
  const withCity = leads.filter((l) => l.city).length;
  const withState = leads.filter((l) => l.state && VALID_ABBREVS.has(l.state)).length;
  const withAddress = leads.filter((l) => l.address).length;

  // Count leads with potential address issues
  const missingAddress = leads.filter((l) => !l.address && !l.city).length;

  const summary = [
    `Extracted **${leads.length}** lead${leads.length !== 1 ? 's' : ''} from "${fileName}".`,
    headers.length > 0
      ? `Detected columns: ${headers.slice(0, 8).join(', ')}${headers.length > 8 ? ` +${headers.length - 8} more` : ''}.`
      : '',
    ...parseNotes,
    `Address validation: ${withAddress} with street, ${withCity} with city, ${withState} with state, ${withZip} with ZIP.`,
    missingAddress > 0
      ? `**${missingAddress} lead(s) have no address data** — enrichment may be limited for these.`
      : '',
    skipped.length > 0 ? `Skipped ${skipped.length} empty row(s).` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return { leads, summary };
}
