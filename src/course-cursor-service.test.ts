import { decideLearnerAccess } from "./course-cursor-service.ts";

const result = decideLearnerAccess({ deadline: "2026-10-25T12:00:00.000Z", now: "2026-10-25T11:59:59.000Z" });
if (result.status !== "open") throw new Error(`Expected an open deadline, got ${result.status}`);
console.log("deadline decision: open");
