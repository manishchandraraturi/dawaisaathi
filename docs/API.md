# API.md — Endpoints (all JSON, base `http://localhost:3000`)

Auth: **none** (prototype). Content-Type `application/json`. Errors: `{ "error": { "code": "BAD_REQUEST", "message": "…" } }` with status 400/404/500.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness + integration flags |
| GET | `/api/profile` | Elder, family, medicines, settings |
| PUT | `/api/profile` | Update profile/medicines/settings |
| POST | `/api/call/start` | Start Voice Reminder Call (F1) |
| POST | `/api/call/turn` | Send one spoken reply of a reminder call |
| POST | `/api/call/inbound` | Elder speaks anytime — Voice Check-in (F2) |
| GET | `/api/doses` | List dose events |
| GET | `/api/doses/summary` | Weekly Summary (F7) |
| GET | `/api/alerts` | List alerts |
| POST | `/api/alerts/:id/ack` | Acknowledge alert |
| POST | `/api/demo/reset` | Reset demo data (F12) |

## GET /api/health
`200` → `{ "status":"ok", "time":"ISO", "integrations": { "gemini": false, "twilio": false } }`

**Rate limit:** `GET /api` and all `/api/*` endpoints are in-memory rate-limited to **300 requests per minute per IP**. Headers `X-RateLimit-Limit` and `X-RateLimit-Remaining` are sent on every response. Going over the limit returns **429** `{ error: { code: "RATE_LIMITED" } }` with a `Retry-After` header. The limit is configurable via the `RATE_LIMIT_MAX` environment variable (default 300).

## GET /api/profile
`200` → `{ "profile": {elder,family}, "medicines": [...], "settings": {...} }`

## PUT /api/profile
Body (any subset): `{ "profile":{ "elder":{"name","language"}, "family":{"name","relation"} }, "medicines":[{id?,name,time,instructions,colour,shape}], "settings":{ "demoMode":bool } }`
Validation: name 1–40 chars; language ∈ {hi-IN,kn-IN,en-IN}; time `^([01]\d|2[0-3]):[0-5]\d$`; max 8 medicines. `400` on failure. `200` → updated profile.

## POST /api/call/start
Body: `{ "medicineId": "med_bp" | null, "lang": "hi-IN" }` (null → next due or first medicine)
`200` → `{ "doseId":"dose_…", "medicine":{id,name,colour,shape}, "greeting":{ "text":"…", "lang":"hi-IN" }, "attempt":1, "state":"ASKED" }`

## POST /api/call/turn
Body: `{ "doseId":"dose_…", "text":"haan le li", "sttConfidence":0.91, "lang":"hi-IN", "silence":false }`
`silence:true` means nothing heard for 6 s (text empty).
`200` →
```json
{
  "intent": "DOSE_TAKEN",
  "confidence": 0.91,
  "reply": { "text": "बहुत अच्छा। धन्यवाद।", "lang": "hi-IN" },
  "state": "TAKEN",
  "doseStatus": "taken",
  "attempt": 1,
  "retryInSec": null,
  "alert": null,
  "end": true
}
```
**state values:** `ASKED` (listen again) · `CONFIRMING` (asked "sahi?") · `REPEAT` (asked to repeat) · `RETRY_SCHEDULED` (end now, call again in `retryInSec`) · `TAKEN` · `MISSED` · `UNCONFIRMED` · `EMERGENCY` · `STOPPED`. `end:true` → UI stops listening.
Errors: `404 DOSE_NOT_FOUND`, `400 BAD_REQUEST`.

## POST /api/call/inbound
Body: `{ "text":"tablets khatam ho rahi hain", "sttConfidence":0.85, "lang":"hi-IN" }`
`200` → `{ "intent":"STOCK_LOW", "confidence":0.9, "reply":{text,lang}, "alert":{...}|null }`
Intents handled: `STOCK_LOW`, `UNWELL`, `STOP_CALLS`, else a gentle "I'm listening" line.

## GET /api/doses
Query: `range=today|yesterday|week|all` (default all), `status=taken|pending|missed|unconfirmed`, `q=text` (medicine name).
`200` → `{ "doses":[ {…doseEvent, "medicineName":"BP tablet"} ] }` newest first.

## GET /api/doses/summary
`200` → `{ "taken":19, "total":21, "from":"ISO", "to":"ISO", "text":{ "en-IN":"Papa took 19 of 21 doses this week.", "hi-IN":"…", "kn-IN":"…" } }`

## GET /api/alerts
`200` → `{ "alerts":[…] }` newest first. `POST /api/alerts/:id/ack` → `200 { "alert":{…acknowledged:true} }` / `404`.

## POST /api/demo/reset
`200` → `{ "ok": true }` (reseeds db.json).

## Intent keywords (lib/intent.js — extend, don't remove)
Match on lowercased, trimmed whole-word token sequences; priority order: **UNWELL > STOP_CALLS > MEDICAL_QUESTION > STOCK_LOW > WRONG_PERSON > MESSAGE_FAMILY > CALL_REQUEST > NEXT_TABLET > TODAY_STATUS > WHICH_MEDICINES > WHO_ARE_YOU > YOUR_NAME > TIME_NOW > CONFUSED_WHICH > DOSE_NOT_YET (incl. negations) > DOSE_TAKEN > GREETING > THANKS > HELP > UNKNOWN**. `classifyAll(text)` returns all matched intents in priority order; `classify(text)` returns the top one. Exact phrase match → confidence 0.9; token match → 0.7; none → 0.3.
| Intent | Hindi (Devanagari / Roman) | Kannada (script / Roman) | English |
|---|---|---|---|
| DOSE_TAKEN | हाँ, हां, ले ली, ले लिया, ho gaya, ले ली दवाई / haan, le li, le liya, kha li | ಹೌದು, ಆಯ್ತು, ತಗೊಂಡೆ, ತೆಗೆದುಕೊಂಡೆ / haudu, aytu, tagonde | yes, taken, done, i took it |
| DOSE_NOT_YET | नहीं, अभी नहीं, बाद में, नहीं ली / nahi, abhi nahi, baad mein, nahi li | ಇಲ್ಲ, ಇನ್ನೂ ಇಲ್ಲ, ಆಮೇಲೆ / illa, innu illa, aamele | no, not yet, later |
| CONFUSED_WHICH | कौन सी गोली, कौन सी दवाई / kaunsi goli | ಯಾವ ಮಾತ್ರೆ / yava matre | which tablet, which one |
| STOCK_LOW | खत्म, खत्म हो रही, दवाई ख़त्म / khatam | ಮುಗಿಯುತ್ತಿದೆ, ಖಾಲಿ / mugiyuttide, khaali | finishing, running out, out of tablets |
| UNWELL | चक्कर, सीने में दर्द, सांस, गिर गया / chakkar, seene mein dard, saans, gir gaya | ತಲೆ ಸುತ್ತು, ಎದೆ ನೋವು, ಉಸಿರು / tale suttu, ede novu | dizzy, chest pain, can't breathe, fell, unwell |
| STOP_CALLS |मत करो फोन, बंद करो / mat karo, band karo | ಕರೆ ಮಾಡಬೇಡ / kare maadabeda | stop calling, don't call |
| WRONG_PERSON | सो रहे हैं / so rahe hain | ಮಲಗಿದ್ದಾರೆ / malagiddare | sleeping / not at home |
| MEDICAL_QUESTION | दुगनी, छोड़ दूँ, डॉक्टर / dugni, chhod du, khali pet | — | double, skip, can i take, empty stomach, side effect, before food, doctor |
| MESSAGE_FAMILY | घरवालों को बताओ, बेटे को बोलो / ghar walon ko batao, bete ko bolo | ಮನೆಯವರಿಗೆ ಹೇಳಿ | tell my son, tell them i am fine |
| CALL_REQUEST | बेटे को फोन, फोन लगा दो / bete ko phone, phone laga do | ಮಗನಿಗೆ ಕರೆ | call my son, call my daughter |
| NEXT_TABLET | अगली दवाई, अगली गोली / agli dawai, agli goli | ಮುಂದಿನ ಮಾತ್ರೆ / mundina matre | next tablet, next medicine |
| TODAY_STATUS | आज कितनी, कितनी गोली ली / aaj kitni, kitni goli li | ಇಂದು ಎಷ್ಟು | did i take, have i taken, how many tablets |
| WHICH_MEDICINES | मेरी दवाइयाँ / meri dawai, meri dawaiyan | ನನ್ನ ಮಾತ್ರೆ | what medicines, my medicines |
| WHO_ARE_YOU | तुम कौन हो, आप कौन हो / tum kaun ho, aap kaun ho | ನೀನು ಯಾರು | who are you |
| YOUR_NAME | मेरा नाम क्या / mera naam kya | ನನ್ನ ಹೆಸರೇನು | what is my name |
| TIME_NOW | कितने बजे, समय क्या / kitne baje, time kya | ಎಷ್ಟು ಗಂಟೆ | what time |
| GREETING | नमस्ते / namaste | ನಮಸ್ಕಾರ | hello, hi |
| THANKS | धन्यवाद, शुक्रिया / dhanyavaad, shukriya | ಧನ್ಯವಾದ | thank |
| HELP | मदद / madad, तुम क्या कर सकती, tum kya kar | ಸಹಾಯ | help |
Tamil/Telugu yes-no fallback words: `aamam`/`ஆமாம்` → `DOSE_TAKEN`, `illai`/`இல்லை` → `DOSE_NOT_YET`, `avunu`/`అవును` → `DOSE_TAKEN`, `ledu`/`లేదు` → `DOSE_NOT_YET`.

Negation rule: if text contains a negator (nahi/नहीं/illa/ಇಲ್ಲ/no/not/didn't) **and** a taken-word → `DOSE_NOT_YET`.

## Spoken lines (lib/phrases.js) — `{name}` elder name (capitalised when spoken), `{medicine}`, `{time}` (spoken via `formatSpokenTime`), `{when}`, `{taken}`, `{total}`, `{remaining}`, `{list}`, `{colour}`, `{shape}`
| Key | hi-IN | kn-IN | en-IN |
|---|---|---|---|
| greeting | नमस्ते {name}, मैं आपकी दवाई साथी बोल रही हूँ। अभी {time} है। {medicine} का समय है। आपने ले ली? | ನಮಸ್ಕಾರ {name}, ನಾನು ನಿಮ್ಮ ದವಾಯಿ ಸಾಥಿ. ಈಗ {time}. {medicine} ತೆಗೆದುಕೊಳ್ಳುವ ಸಮಯ. ತೆಗೆದುಕೊಂಡಿರಾ? | Namaste {name}, this is your medicine companion. It is {time}. Time for your {medicine}. Did you take it? |
| taken | बहुत अच्छा। धन्यवाद। | ತುಂಬಾ ಒಳ್ಳೆಯದು. ಧನ್ಯವಾದ. | Very good. Thank you. |
| retry | ठीक है, थोड़ी देर बाद फिर फोन करूँगी। | ಸರಿ, ಸ್ವಲ್ಪ ಹೊತ್ತಿನ ನಂತರ ಮತ್ತೆ ಕರೆ ಮಾಡುತ್ತೇನೆ. | Okay, I will call again in a little while. |
| repeat | आवाज़ साफ़ नहीं आ रही। हाँ या ना में बताइए। | ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ. | I could not hear clearly. Please say yes or no. |
| confirm | आपने दवाई ले ली, सही? | ನೀವು ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿರಿ, ಸರಿಯೇ? | You took the tablet, correct? |
| describe | यह {colour} {shape} गोली है, {medicine}। ले ली? | ಇದು {colour} {shape} ಮಾತ್ರೆ, {medicine}. ತೆಗೆದುಕೊಂಡಿರಾ? | It is the {colour} {shape} tablet, {medicine}. Did you take it? |
| emergency | मैं अभी आपके घरवालों को फोन कर रही हूँ। ज़्यादा खराब लगे तो 108 डायल कीजिए। | ನಾನು ಈಗಲೇ ಮನೆಯವರಿಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ. ತುಂಬಾ ಕೆಟ್ಟದಾಗಿದ್ದರೆ 108 ಗೆ ಕರೆ ಮಾಡಿ. | I am calling your family right now. If it feels serious, dial 108. |
| stock | ठीक है, दवाई खत्म होने की बात घरवालों को बता दूँगी। | ಸರಿ, ಮಾತ್ರೆ ಖಾಲಿಯಾಗುತ್ತಿರುವುದನ್ನು ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ. | Okay, I will tell your family the tablets are finishing. |
| stopped | ठीक है, अब फोन नहीं करूँगी। घरवालों को बता दूँगी। | ಸರಿ, ಇನ್ನು ಕರೆ ಮಾಡುವುದಿಲ್ಲ. ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ. | Okay, I will stop calling and let your family know. |
| unknown | मैं सुन रही हूँ। हाँ या ना बोलिए। | ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎಂದು ಹೇಳಿ. | I am listening. Please say yes or no. |
| unconfirmed | ठीक है, मैं घरवालों को बता दूँगी कि पक्का नहीं हुआ। | ಸರಿ, ಖಚಿತವಾಗಲಿಲ್ಲ ಎಂದು ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ. | Okay, I will let your family know it was not confirmed. |
| wrongPerson | ठीक है, मैं थोड़ी देर बाद फिर फोन करूँगी। | ಸರಿ, ಸ್ವಲ್ಪ ಹೊತ್ತಿನ ನಂತರ ಮತ್ತೆ ಕರೆ ಮಾಡುತ್ತೇನೆ. | Okay, I will call back shortly. |
| nextTablet | अगली दवाई {when} {time}, {medicine}। | ಮುಂದಿನ ಮಾತ್ರೆ {when} {time}, {medicine}. | Your next tablet is {when} at {time}: {medicine}. |
| todayStatus | आज {total} में से {taken} दवाइयाँ ली हैं, {remaining} बाकी हैं। | ಇಂದು {total} ರಲ್ಲಿ {taken} ಮಾತ್ರೆ ತೆಗೆದುಕೊಂಡಿದ್ದೀರಿ, {remaining} ಬಾಕಿ ಇದೆ. | Today you have taken {taken} of {total} tablets, {remaining} left. |
| medicineList | आपकी दवाइयाँ: {list}। | ನಿಮ್ಮ ಮಾತ್ರೆಗಳು: {list}. | Your medicines: {list}. |
| whoAmI | मैं दवाई साथी हूँ। मैं आपको दवाई याद दिलाती हूँ। | ನಾನು ದವಾಯಿ ಸಾಥಿ. ನಾನು ನಿಮಗೆ ಮಾತ್ರೆ ನೆನಪಿಸುತ್ತೇನೆ. | I am DawaiSaathi. I remind you about your medicines. |
| yourName | आप {name} हैं। | ನೀವು {name}. | You are {name}. |
| timeNow | अभी {time} है। | ಈಗ {time}. | It is {time} now. |
| companionGreeting | नमस्ते {name}। मैं सुन रही हूँ। | ನಮಸ್ಕಾರ {name}. ನಾನು ಕೇಳುತ್ತಿದ್ದೇನೆ. | Namaste {name}. I am listening. |
| thanks | कोई बात नहीं। | ಪರವಾಗಿಲ್ಲ. | You are welcome. |
| help | आप पूछ सकते हैं: अगली दवाई कब है, या कहिए तबीयत ठीक नहीं है। | ನೀವು ಕೇಳಬಹುದು: ಮುಂದಿನ ಮಾತ್ರೆ ಯಾವಾಗ, ಅಥವಾ ಆರೋಗ್ಯ ಸರಿಯಿಲ್ಲ ಎಂದು ಹೇಳಿ. | You can ask: when is my next tablet, or say you are not feeling well. |
| notUnderstood | माफ़ कीजिए, समझ नहीं आया। आप पूछ सकते हैं: अगली दवाई कब है। | ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ನೀವು ಕೇಳಬಹುದು: ಮುಂದಿನ ಮಾತ್ರೆ ಯಾವಾಗ. | Sorry, I did not understand. You can ask: when is my next tablet. |
| medicalRefusal | यह डॉक्टर से पूछना ठीक रहेगा। मैं घरवालों को बता दूँ? | ಇದನ್ನು ವೈದ್ಯರನ್ನು ಕೇಳುವುದು ಒಳ್ಳೆಯದು. ಮನೆಯವರಿಗೆ ತಿಳಿಸಲೇ? | Please ask your doctor about this. Shall I tell your family? |
| messageFamily | ठीक है, घरवालों को बता दूँगी। | ಸರಿ, ಮನೆಯವರಿಗೆ ತಿಳಿಸುತ್ತೇನೆ. | Okay, I will tell your family. |
| callRequest | ठीक है, घरवालों से कह दूँगी कि आपको फोन करें। | ಸರಿ, ನಿಮಗೆ ಕರೆ ಮಾಡಲು ಮನೆಯವರಿಗೆ ಹೇಳುತ್ತೇನೆ. | Okay, I will ask your family to call you. |
| askAgain | आपने {medicine} ले ली? | ನೀವು {medicine} ತೆಗೆದುಕೊಂಡಿರಾ? | Did you take your {medicine}? |
Family alert messages (English only): `MISSED_DOSE` "{name} missed the {time} {medicine} after 3 calls." · `EMERGENCY` "{name} said they feel unwell: \"{transcript}\". Please call now." · `STOCK_LOW` "{name} says the {medicine} is finishing." · `STOP_REQUESTED` "{name} asked to stop reminder calls." · `UNCONFIRMED` "Could not confirm if {name} took the {medicine}." · `FAMILY_MESSAGE` "{name} sent a message: \"{transcript}\"." · `CALL_REQUEST` "{name} asked you to call them."
