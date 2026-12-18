import assert from "node:assert/strict";
import { clockWarning, historyTime } from "../lib/history-time";

assert.match(historyTime(1797562857), /18-12-2026.*00:00:57/);
assert.match(historyTime(Date.parse("2026-07-01T03:30:00Z") / 1000), /30-06-2026.*23:30:00/);
assert.equal(clockWarning(1000, 2000), "");
assert.match(clockWarning(111 * 60000, 0), /atrasado unos 111 min/);
assert.match(clockWarning(0, 600000), /adelantado unos 10 min/);
