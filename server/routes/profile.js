'use strict';

const express = require('express');
const { getDb, saveDb } = require('../lib/store');

const router = express.Router();

const LANGUAGES = ['hi-IN', 'kn-IN', 'en-IN'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_MEDICINES = 8;
const NAME_MAX = 40;
const SHORT_TEXT_MAX = 60;

function fail(res, message) {
  return res.status(400).json({ error: { code: 'BAD_REQUEST', message } });
}

function isValidText(value, max) {
  return typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= max;
}

function publicView() {
  const db = getDb();
  return { profile: db.profile, medicines: db.medicines, settings: db.settings };
}

router.get('/', (req, res) => {
  res.json(publicView());
});

/**
 * Validate + normalise one medicine. Ids are kept when supplied so existing
 * dose events keep pointing at the right medicine.
 */
function normaliseMedicine(item, index, existingById) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    return { error: `medicines[${index}] must be an object` };
  }
  if (!isValidText(item.name, NAME_MAX)) {
    return { error: `medicines[${index}].name must be 1-${NAME_MAX} characters` };
  }
  if (typeof item.time !== 'string' || !TIME_RE.test(item.time)) {
    return { error: `medicines[${index}].time must be HH:mm (24h)` };
  }
  if (item.instructions !== undefined && (typeof item.instructions !== 'string' || item.instructions.trim().length > SHORT_TEXT_MAX)) {
    return { error: `medicines[${index}].instructions must be 0-${SHORT_TEXT_MAX} characters` };
  }
  if (item.colour !== undefined && !isValidText(item.colour, SHORT_TEXT_MAX)) {
    return { error: `medicines[${index}].colour must be 1-${SHORT_TEXT_MAX} characters` };
  }
  if (item.shape !== undefined && !isValidText(item.shape, SHORT_TEXT_MAX)) {
    return { error: `medicines[${index}].shape must be 1-${SHORT_TEXT_MAX} characters` };
  }

  let id = item.id;
  if (id !== undefined) {
    if (typeof id !== 'string' || id.trim().length < 1 || id.trim().length > NAME_MAX) {
      return { error: `medicines[${index}].id must be a non-empty string` };
    }
    id = id.trim();
  } else {
    // New medicine: same `med_<ms>` convention the seed ids follow.
    id = `med_${Date.now()}_${index}`;
  }

  const previous = existingById[id];
  const keep = (field, fallback) => {
    if (item[field] !== undefined) return item[field].trim();
    return previous ? previous[field] : fallback;
  };

  return {
    medicine: {
      id,
      name: item.name.trim(),
      time: item.time,
      instructions: keep('instructions', ''),
      colour: keep('colour', 'white'),
      shape: keep('shape', 'round'),
      stockLow: previous ? Boolean(previous.stockLow) : false
    }
  };
}

router.put('/', (req, res) => {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return fail(res, 'Body must be a JSON object');
  }

  const db = getDb();
  const elder = { ...db.profile.elder };
  const family = { ...db.profile.family };
  const settings = { ...db.settings };

  if (body.profile !== undefined) {
    if (!body.profile || typeof body.profile !== 'object' || Array.isArray(body.profile)) {
      return fail(res, 'profile must be an object');
    }

    if (body.profile.elder !== undefined) {
      const patch = body.profile.elder;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        return fail(res, 'profile.elder must be an object');
      }
      if (patch.name !== undefined) {
        if (!isValidText(patch.name, NAME_MAX)) {
          return fail(res, `profile.elder.name must be 1-${NAME_MAX} characters`);
        }
        elder.name = patch.name.trim();
      }
      if (patch.language !== undefined) {
        if (!LANGUAGES.includes(patch.language)) {
          return fail(res, `profile.elder.language must be one of ${LANGUAGES.join(', ')}`);
        }
        elder.language = patch.language;
      }
    }

    if (body.profile.family !== undefined) {
      const patch = body.profile.family;
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        return fail(res, 'profile.family must be an object');
      }
      if (patch.name !== undefined) {
        if (!isValidText(patch.name, NAME_MAX)) {
          return fail(res, `profile.family.name must be 1-${NAME_MAX} characters`);
        }
        family.name = patch.name.trim();
      }
      if (patch.relation !== undefined) {
        if (!isValidText(patch.relation, NAME_MAX)) {
          return fail(res, `profile.family.relation must be 1-${NAME_MAX} characters`);
        }
        family.relation = patch.relation.trim();
      }
    }
  }

  let medicines = db.medicines;
  if (body.medicines !== undefined) {
    if (!Array.isArray(body.medicines)) return fail(res, 'medicines must be an array');
    if (body.medicines.length > MAX_MEDICINES) {
      return fail(res, `At most ${MAX_MEDICINES} medicines are allowed`);
    }

    const existingById = {};
    for (const med of db.medicines) existingById[med.id] = med;

    medicines = [];
    for (let i = 0; i < body.medicines.length; i += 1) {
      const result = normaliseMedicine(body.medicines[i], i, existingById);
      if (result.error) return fail(res, result.error);
      medicines.push(result.medicine);
    }
  }

  if (body.settings !== undefined) {
    if (!body.settings || typeof body.settings !== 'object' || Array.isArray(body.settings)) {
      return fail(res, 'settings must be an object');
    }
    if (body.settings.demoMode !== undefined) {
      if (typeof body.settings.demoMode !== 'boolean') {
        return fail(res, 'settings.demoMode must be a boolean');
      }
      settings.demoMode = body.settings.demoMode;
    }
  }

  db.profile = { elder, family };
  db.medicines = medicines;
  db.settings = settings;
  saveDb();

  return res.json(publicView());
});

module.exports = router;
