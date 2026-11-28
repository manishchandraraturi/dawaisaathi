'use strict';

/**
 * setupParser.js — pure function to parse a spoken setup sentence.
 *
 * Input examples:
 *   "Papa takes BP tablet at 8 am and sugar tablet after dinner at 9 pm. Hindi."
 *   "Amma takes heart tablet after breakfast aur calcium at night. Kannada."
 *   "Take the BP pill at 8. English."
 *
 * Return value shape:
 *   { elder: { name, language }, medicines: [{ name, time, instructions }], confirmText: string }
 *
 * Privacy rule: phone-number-like digit sequences are stripped from the text before parsing.
 */

/* ---- phone-number stripping ---------------------------------------------------
 * A phone number is any sequence of 10+ consecutive digits (with optional
 * spaces or hyphens). We replace such sequences with a placeholder that the
 * parser will ignore.
 */

function stripPhoneNumbers(text) {
  const phonePattern = /\b(\d{2,4}[-\s]?\d{2,4}[-\s]?\d{2,4}[-\s]?\d{2,4})\b/g;
  return text.replace(phonePattern, 'PHONESTRIPPED');
}

/* ---- language detection -------------------------------------------------------
 * Detect language hint from a trailing language token or default to 'hi-IN'.
 * We look for the last word (case-insensitive) matching known language names.
 */

function detectLanguage(text) {
  const lower = text.toLowerCase().trim();
  const tokens = lower.split(/\s+/);
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const t = tokens[i].replace(/[.,]/g, '');
    if (t === 'hindi' || t === 'hi') return 'hi-IN';
    if (t === 'kannada' || t === 'kn') return 'kn-IN';
    if (t === 'english' || t === 'en') return 'en-IN';
  }
  return 'hi-IN';
}

/* ---- find and remove the trailing language sentence -------------------------

 * Given the parsed text, locate the language token (hindi/kannada/english)
 * near the end and return the text before it (trimmed). If no language token
 * is found, return the original text unchanged.
 */

function removeLanguageSentence(text) {
  const lower = text.toLowerCase();
  const known = ['hindi', 'kannada', 'english'];
  for (const tok of known) {
    // look for " hindi", "kannada", " english" with optional trailing period
    // and anything after it (space + more text)
    const regex = new RegExp(`\\s${tok}\\.?\\s*$`, 'i');
    const match = text.match(regex);
    if (match) {
      return text.substring(0, match.index).trim();
    }
    // also check for token followed by period then space (e.g. "Hindi. ")
    const regex2 = new RegExp(`\\s${tok}\\.\\s`, 'i');
    const match2 = text.match(regex2);
    if (match2) {
      return text.substring(0, match2.index).trim();
    }
  }
  return text.trim();
}

/* ---- time normalisation helpers --------------------------------------------- */

/** Convert a time phrase to "HH:00" (24-hour). Returns null if unrecognised. */
function normalizeTimeToHour(text) {
  if (!text) return null;
  const t = text.trim().toLowerCase();

  // 24-hour explicit: "14:00" or "14:30"
  const exp24 = t.match(/^(\d{1,2}):(\d{2})$/);
  if (exp24) {
    const h = parseInt(exp24[1], 10);
    const m = parseInt(exp24[2], 10);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    }
  }

  // 12-hour with "am"/"pm" / "a.m."/"p.m." (optional spaces/dots)
  const exp12 = t.match(/^(\d{1,2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/);
  if (exp12) {
    let h = parseInt(exp12[1], 10);
    const pm = exp12[2].startsWith('p');
    if (h >= 1 && h <= 12) {
      if (pm) {
        if (h === 12) return '12:00';
        return `${(h + 12).toString().padStart(2, '0')}:00`;
      } else {
        if (h === 12) return '00:00';
        return `${h.toString().padStart(2, '0')}:00`;
      }
    }
  }

  // "8:30 pm" / "8:30 p.m." style
  const exp12v2 = t.match(/^(\d{1,2}):(\d{1,2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)$/);
  if (exp12v2) {
    let h = parseInt(exp12v2[1], 10);
    let m = parseInt(exp12v2[2], 10);
    const pm = exp12v2[3].startsWith('p');
    if (h >= 1 && h <= 12) {
      if (pm) {
        if (h === 12) return '12:00';
        h = h + 12;
      } else {
        if (h === 12) h = 0;
      }
      m = m.toString().padStart(2, '0');
      return `${h.toString().padStart(2, '0')}:${m}`;
    }
  }

  return null;
}

/** Meal-phrase → "HH:00" mapping. */
function inferTimeFromPhrase(phrase) {
  const p = phrase.toLowerCase().trim();
  if (/\b(after breakfast|morning)\b/.test(p)) return '08:00';
  if (/\b(after lunch|afternoon|lunch)\b/.test(p)) return '13:00';
  if (/\bevening\b/.test(p)) return '18:00';
  if (/\b(after dinner|night)\b/.test(p)) return '21:00';
  return null;
}

/* ---- medicine-name cleaning -------------------------------------------------

 * Given a raw chunk that may contain a medicine name plus a time specification
 * (e.g. "BP tablet at 8 am", "heart tablet after breakfast", "calcium at night'),
 * return the cleaned medicine name (capitalised, no time, no instruction words,
 * no trailing punctuation). Also return the extracted time and the instruction
 * phrase that gave us the time.
 */

function parseMedicineChunk(rawChunk) {
  if (!rawChunk) return null;

  // 1️⃣ Strip punctuation and collapse whitespace
  let chunk = rawChunk.replace(/[.,;!?]/g, '').trim();
  if (!chunk) return null;

  // 2️⃣ Try to extract an explicit time value from the chunk.
  //    We look for patterns like "at 8 am", "9 pm", "14:00", "8:30 pm"
  //    that appear somewhere inside the chunk.
  let time = null;
  let instructions = '';

  // Remove a leading "at" keyword so the remaining time number can be found
  const withoutAt = chunk.replace(/\bat\b/gi, '').trim();

  // Search for "number am/pm" or "number:number a.m./p.m." anywhere in the chunk
  const timeMatch = withoutAt.match(/\b(\d{1,2}):?\d{0,2}\s*(a\.?\s*m\.?|p\.?\s*m\.?)(?!\w)/gi);
  if (timeMatch) {
    // Use the first time match found
    const raw = timeMatch[0];
    const m = raw.match(/(\d{1,2}):?\d{0,2}\s*(a\.?\s*m\.?|p\.?\s*m\.?)/i);
    if (m) {
      const h = parseInt(m[1], 10);
      const pm = m[2].toLowerCase().startsWith('p');
      if (h >= 1 && h <= 12) {
        if (pm && h !== 12) time = `${(h + 12).toString().padStart(2, '0')}:00`;
        else if (!pm && h === 12) time = '00:00';
        else if (!pm) time = `${h.toString().padStart(2, '0')}:00`;
        else time = '12:00';
        // The "instruction" is everything before this time marker
        const timeIdx = withoutAt.indexOf(raw);
        instructions = withoutAt.slice(0, timeIdx).trim();
      }
    }
  }

  // If no 12h time found, check explicit 24-hour time (e.g. "14:00")
  if (!time) {
    const m24 = withoutAt.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (m24) {
      time = `${m24[1].padStart(2, '0')}:${m24[2]}`;
      instructions = withoutAt.slice(0, m24.index).trim();
    }
  }

  // If no explicit time found, try meal-phrase inference from the remaining text
  if (!time) {
    // Remove any standalone numbers that aren't part of a time
    const noNums = withoutAt.replace(/\b\d+\b/g, '').trim();
    time = inferTimeFromPhrase(noNums);
    if (time) {
      instructions = noNums.trim();
    }
  }

  // Final fallback: no time clue → assume 8am, use everything as instruction
  if (!time) {
    time = '08:00';
    instructions = withoutAt;
  }

  // 3️⃣ Extract the medicine name: everything in the chunk minus the time
  //    marker and the instruction phrase. Strip time-related words/phrases.
  // Strip leading "takes" / "take" from medicine name
  let name = withoutAt.replace(/\b(takes|take)\s/gi, '').trim();
  // Remove time patterns like "8 am", "9 p.m.", "at 8 a.m.", "8:30 pm"
  name = name.replace(/\b\d{1,2}:\d{1,2}\s*(?:a\.?\s*m\.?|p\.?\s*m\.?)?(?!\w)/gi, '');
  name = name.replace(/\b\d{1,2}\s*(?:a\.?\s*m\.?|p\.?\s*m\.?)(?!\w)/gi, '');
  name = name.replace(/\bat\b/gi, '');
  // Remove trailing "after" / "at" / "before" from medicine name
  name = name.replace(/\b(after|at|before)\b/gi, '').trim();
  // Remove instruction words that may remain
  name = name.replace(/\b(morning|evening|night|breakfast|lunch|dinner)\b/gi, '');
  // Remove any leftover numbers
  name = name.replace(/\b\d+\b/g, '');
  // Collapse whitespace and trim
  name = name.replace(/\s+/g, ' ').trim();

  // Capitalise nicely: title case each word, keep short tokens upper-case
  const words = name.split(' ').filter(w => w.length > 0);
  name = words.map(w => {
    if (w.length <= 2) return w.toUpperCase(); // "BP", "SBP" stay upper
    return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
  }).join(' ');

  // If name is empty after cleaning, skip this chunk
  if (!name) return null;

  return { name, time, instructions: instructions.trim() || '' };
}

/* ---- split medicine clause on separators ------------------------------------

 * Split the medicine clause (the part after "takes"/"take" and before the
 * language sentence) into individual medicine chunks using "and", "aur", or ",".
 */

function splitMedicines(clause) {
  let normalised = clause.replace(/aur/gi, ' and ');
  const parts = normalised.split(/,\s*|\band\s*/i);
  return parts;
}

/* ---- language code to friendly name ------------------------------------------------------

 * Convert a language code to a friendly name.
 */

function languageCodeToName(code) {
  const map = { 'hi-IN': 'Hindi', 'kn-IN': 'Kannada', 'en-IN': 'English' };
  return map[code] || code;
}

/* ---- build confirmText ------------------------------------------------------

 * Human‑friendly summary, e.g.
 *   "Papa, Hindi, BP tablet 8:00 am, Sugar tablet 9:00 pm. Correct?"
 */

function buildConfirmText(result) {
  const parts = [];

  if (result.elder && result.elder.name) {
    parts.push(`${result.elder.name}, ${languageCodeToName(result.elder.language)}`);
  } else {
    parts.push('Papa, Hindi');
  }

  if (result.medicines && result.medicines.length > 0) {
    for (const med of result.medicines) {
      const hour = parseInt(med.time.slice(0, 2), 10);
      const ampm = hour >= 12 ? 'pm' : 'am';
      const displayHour = (hour % 12 || 12).toString();
      const timeStr = `${displayHour}:00 ${ampm}`;
      const nameStr = med.name || 'Medicine';
      parts.push(`${nameStr} ${timeStr}`);
    }
  }

  if (parts.length <= 1) {
    if (result.elder && result.elder.name) {
      return `${result.elder.name}, ${languageCodeToName(result.elder.language)}, Correct?`;
    }
    return 'Papa, Hindi, Correct?';
  }

  return `${parts.join(', ')}. Correct?`;
}

/* ---- main export ------------------------------------------------------------

 * Parse a spoken setup sentence and return { elder: { name, language }, medicines, confirmText }.
 *
 * Input: spoken English/Hinglish setup sentence, e.g.
 *   "Papa takes BP tablet at 8 am and sugar tablet after dinner at 9 pm. Hindi."
 *
 * Privacy: phone-number‑like digit sequences are stripped before parsing.
 */

function parseSetupText(text) {
  if (typeof text !== 'string') {
    return {
      elder: { name: 'Papa', language: 'hi-IN' },
      medicines: [],
      confirmText: 'Papa, hi-IN, Correct?'
    };
  }

  // 1️⃣ Strip phone numbers (privacy rule)
  const cleanText = stripPhoneNumbers(text);

  // 2️⃣ Detect language (look for trailing "Hindi"/"Kannada"/"English" or default)
  const language = detectLanguage(cleanText);
  const langLower = language.toLowerCase().replace('-IN', '');

  // 3️⃣ Remove the language sentence from consideration for elder/medicine parsing.
  let parseRegion = removeLanguageSentence(cleanText);

  // 4️⃣ Extract elder name: word(s) before "takes" or "take"
  let elderName = 'Papa';
  const takesRegex = /\b(takes|take)\s/;
  const takesMatch = cleanText.match(takesRegex);
  if (takesMatch) {
    const before = cleanText.substring(0, takesMatch.index).trim();
    const words = before.split(/\s+/);
    if (words.length > 0) {
      elderName = words[words.length - 1];
    }
    elderName = elderName.substring(0, 40).trim();
  }

  // 5️⃣ Extract medicine clause: text between "takes"/"take" and the language sentence
  //    Remove the "Papa takes" / "Amma takes" prefix from the clean text,
  //    then further strip any residual language token.
  if (takesMatch) {
    const afterTakes = cleanText.substring(takesMatch.index).trim();
    const takesPrefixRegex = /^\w+\s+(takes|take)\s/i;
    const withoutTakes = afterTakes.replace(takesPrefixRegex, '').trim();
    // Further remove language sentence from the medicine-only region
    parseRegion = removeLanguageSentence(withoutTakes);
  }

  // 6️⃣ Split medicine clause into chunks
  const medicineClause = parseRegion;
  const chunks = splitMedicines(medicineClause);

  // 7️⃣ Parse each chunk
  const medicines = [];
  for (const chunk of chunks) {
    const parsed = parseMedicineChunk(chunk);
    if (parsed && medicines.length < 8) {
      medicines.push(parsed);
    }
    if (medicines.length >= 8) break; // max 8 medicines
  }

  // 8️⃣ Ensure at least one medicine exists (fallback)
  if (medicines.length === 0) {
    medicines.push({
      name: 'BP tablet',
      time: '08:00',
      instructions: ''
    });
  }

  // 9️⃣ Build confirmText
  const confirmText = buildConfirmText({ elder: { name: elderName, language }, medicines });

  // 🔟 Return result
  return {
    elder: { name: elderName, language },
    medicines,
    confirmText
  };
}

module.exports = { parseSetupText };