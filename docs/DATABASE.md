# DATABASE.md — Data model (JSON file store)

Storage: single file `data/db.json`, read into memory at boot, written atomically (`write tmp → rename`). If missing/corrupt → reseed from `server/data/seed.json`. No external DB.

## Top-level shape
```json
{
  "profile": { "elder": {}, "family": {} },
  "medicines": [],
  "doseEvents": [],
  "alerts": [],
  "settings": {}
}
```

## Collections / fields
### profile.elder
| Field | Type | Notes |
|---|---|---|
| id | string | `elder_1` |
| name | string | "Papa" (display + spoken) |
| language | enum | `hi-IN` \| `kn-IN` \| `en-IN` |
| phone | string | placeholder, not used in prototype |

### profile.family
| Field | Type | Notes |
|---|---|---|
| name | string | "Rahul" |
| relation | string | "son" (display only) |
| phone | string | placeholder |

### medicines[]
| Field | Type | Notes |
|---|---|---|
| id | string | `med_bp` |
| name | string | "BP tablet" |
| time | string | `HH:mm` 24h, IST |
| instructions | string | "after breakfast" |
| colour | string | "white" (used in CONFUSED_WHICH reply) |
| shape | string | "round" |
| stockLow | boolean | set true by STOCK_LOW intent |

### doseEvents[]
| Field | Type | Notes |
|---|---|---|
| id | string | `dose_<ms>` |
| medicineId | string | FK → medicines.id |
| scheduledFor | string | ISO 8601 |
| status | enum | `pending` \| `taken` \| `missed` \| `unconfirmed` |
| attempts | integer | 0–3 |
| repromptUsed | boolean | noise/silence reprompt used in current attempt |
| awaitingConfirm | boolean | true while asking "sahi?" |
| lastTranscript | string | latest raw transcript |
| lastConfidence | number | 0–1 |
| lang | enum | language used |
| confirmedAt | string\|null | ISO when `taken` |
| createdAt | string | ISO |

### alerts[]
| Field | Type | Notes |
|---|---|---|
| id | string | `alert_<ms>` |
| type | enum | `MISSED_DOSE` \| `EMERGENCY` \| `STOCK_LOW` \| `STOP_REQUESTED` \| `UNCONFIRMED` \| `FAMILY_MESSAGE` \| `CALL_REQUEST` |
| severity | enum | `high` \| `medium` \| `low` |
| message | string | English text for family |
| doseId | string\|null | FK → doseEvents.id |
| createdAt | string | ISO |
| acknowledged | boolean | |

### settings
| Field | Type | Default |
|---|---|---|
| demoMode | boolean | true |
| retrySeconds | integer | 15 (demo) |
| realRetrySeconds | integer | 900 |

## Relationships
`medicines.id ← doseEvents.medicineId` · `doseEvents.id ← alerts.doseId` · one elder + one family contact (prototype).

## Severity mapping
EMERGENCY→high · MISSED_DOSE→high · UNCONFIRMED→medium · STOCK_LOW→medium · CALL_REQUEST→medium · STOP_REQUESTED→low · FAMILY_MESSAGE→low.

## Sample data (seed.json)
```json
{
  "profile": {
    "elder":  { "id": "elder_1", "name": "Papa", "language": "hi-IN", "phone": "+910000000000" },
    "family": { "name": "Rahul", "relation": "son", "phone": "+910000000001" }
  },
  "medicines": [
    { "id": "med_bp", "name": "BP tablet", "time": "08:00", "instructions": "after breakfast", "colour": "white", "shape": "round", "stockLow": false },
    { "id": "med_sugar", "name": "Sugar tablet", "time": "21:00", "instructions": "after dinner", "colour": "pink", "shape": "oval", "stockLow": false }
  ],
  "doseEvents": [
    { "id": "dose_seed_1", "medicineId": "med_bp", "scheduledFor": "<today 08:00 IST ISO>", "status": "taken", "attempts": 1, "repromptUsed": false, "awaitingConfirm": false, "lastTranscript": "haan le li", "lastConfidence": 0.92, "lang": "hi-IN", "confirmedAt": "<today 08:02 IST ISO>", "createdAt": "<today 08:00 IST ISO>" },
    { "id": "dose_seed_2", "medicineId": "med_sugar", "scheduledFor": "<yesterday 21:00 IST ISO>", "status": "missed", "attempts": 3, "repromptUsed": false, "awaitingConfirm": false, "lastTranscript": "nahi", "lastConfidence": 0.88, "lang": "hi-IN", "confirmedAt": null, "createdAt": "<yesterday 21:00 IST ISO>" },
    { "id": "dose_seed_3", "medicineId": "med_bp", "scheduledFor": "<yesterday 08:00 IST ISO>", "status": "taken", "attempts": 2, "repromptUsed": false, "awaitingConfirm": false, "lastTranscript": "ho gaya", "lastConfidence": 0.9, "lang": "hi-IN", "confirmedAt": "<yesterday 08:20 IST ISO>", "createdAt": "<yesterday 08:00 IST ISO>" }
  ],
  "alerts": [
    { "id": "alert_seed_1", "type": "MISSED_DOSE", "severity": "high", "message": "Papa missed the 9:00 pm Sugar tablet after 3 calls.", "doseId": "dose_seed_2", "createdAt": "<yesterday 21:45 IST ISO>", "acknowledged": false }
  ],
  "settings": { "demoMode": true, "retrySeconds": 15, "realRetrySeconds": 900 }
}
```
Note: `store.js` replaces the `<today …>`/`<yesterday …>` placeholders with real ISO times at seed time.
