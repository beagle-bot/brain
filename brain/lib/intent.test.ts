import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeIntentInput } from "./intent.ts";

describe("optional collection intent", () => {
  it("does not fabricate a rating, topic, emotion, or note", () => {
    assert.deepEqual(normalizeIntentInput(), { topicIds: [] });
  });

  it("trims notes and deduplicates explicit topic ids", () => {
    assert.deepEqual(
      normalizeIntentInput({ user_rating: 5, topicIds: ["topic-a", "topic-a"], emotion: "惊艳", user_note: "  我的判断  " }),
      { user_rating: 5, topicIds: ["topic-a"], emotion: "惊艳", user_note: "我的判断" }
    );
  });

  it("drops invalid optional values", () => {
    assert.deepEqual(normalizeIntentInput({ user_rating: 8, topicIds: [], emotion: "开心" } as never), { topicIds: [] });
  });
});
