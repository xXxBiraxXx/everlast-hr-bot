import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import {
  DEFAULT_SYSTEM_PROMPT,
  DEFAULT_END_CALL_MESSAGE,
  DEFAULT_COMPANY,
  DEFAULT_LOCATION,
  DEFAULT_MAX_DURATION_SECONDS,
  DEFAULT_REALTIME_VOICE,
  REALTIME_VOICES,
  INTERVIEWER_NAMES,
  REALTIME_STACK_HINT,
} from "../config/agent-defaults.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const browserJs = `// Auto-generated — npm run generate-defaults (source: config/agent-defaults.js)
window.AGENT_DEFAULTS = {
  SYSTEM_PROMPT: ${JSON.stringify(DEFAULT_SYSTEM_PROMPT)},
  END_CALL_MESSAGE: ${JSON.stringify(DEFAULT_END_CALL_MESSAGE)},
  DEFAULT_COMPANY: ${JSON.stringify(DEFAULT_COMPANY)},
  DEFAULT_LOCATION: ${JSON.stringify(DEFAULT_LOCATION)},
  MAX_DURATION_SECONDS: ${DEFAULT_MAX_DURATION_SECONDS},
  DEFAULT_REALTIME_VOICE: ${JSON.stringify(DEFAULT_REALTIME_VOICE)},
  INTERVIEWER_NAMES: ${JSON.stringify(INTERVIEWER_NAMES)},
  REALTIME_VOICES: ${JSON.stringify(REALTIME_VOICES)},
  REALTIME_STACK_HINT: ${JSON.stringify(REALTIME_STACK_HINT)},
};
`;

writeFileSync(join(root, "public/js/agent-defaults.js"), browserJs);
console.log("✅ public/js/agent-defaults.js generated");
