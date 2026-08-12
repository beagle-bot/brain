import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CURRENT_SCHEMA_VERSION, migrateState, parseStoredBrainState, persistMigratedState } from "./state-migration.ts";
import type { BrainState } from "./types.ts";

function initialState(): BrainState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profile: {
      id: "profile-1",
      role: "",
      level: "",
      current_projects: [],
      goals: [],
      preferred_topics: [],
      disliked_topics: [],
      preferred_content_types: [],
      output_goals: [],
      custom_description: ""
    },
    decisions: [],
    intents: [],
    memories: [],
    manuals: [],
    topics: [],
    topicRecords: [],
    savedItemTopics: []
  };
}

const legacyState = {
  ...initialState(),
  schemaVersion: 1,
  intents: [
    {
      id: "intent-1",
      item_id: "item-1",
      decision_id: "decision-1",
      memory_id: "memory-1",
      user_rating: 4 as const,
      topic: "行业趋势" as const,
      emotion: "共鸣" as const,
      user_note: "原备注",
      created_at: "2026-08-01T00:00:00.000Z",
      updated_at: "2026-08-01T00:00:00.000Z"
    }
  ],
  memories: [
    {
      id: "memory-1",
      item_id: "item-1",
      intent_id: "intent-1",
      title: "旧收藏",
      user_rating: 4 as const,
      topic: "行业趋势" as const,
      emotion: "共鸣" as const,
      user_note: "原备注",
      one_sentence_value: "value",
      why_i_saved_it: "why",
      core_insights: [],
      memory_type: "观点" as const,
      emotion_tags: ["共鸣"],
      value_tags: ["行业趋势"],
      use_case_tags: [],
      reusable_scenarios: [],
      related_projects: [],
      related_topics: [],
      confidence: 80,
      markdown_content: "",
      created_at: "2026-08-01T00:00:00.000Z"
    }
  ],
  topicRecords: [],
  savedItemTopics: []
};

describe("state migration", () => {
  it("turns a legacy single topic into one topic and one saved-item relation", () => {
    const migrated = migrateState(legacyState, initialState());

    assert.equal(migrated.schemaVersion, 2);
    assert.equal(migrated.topicRecords.length, 1);
    assert.equal(migrated.topicRecords[0].name, "行业趋势");
    assert.deepEqual(migrated.savedItemTopics.map(({ savedItemId, topicId }) => ({ savedItemId, topicId })), [
      { savedItemId: "memory-1", topicId: migrated.topicRecords[0].id }
    ]);
    assert.deepEqual(migrated.intents[0], legacyState.intents[0]);
  });

  it("is idempotent", () => {
    const once = migrateState(legacyState, initialState());
    const twice = migrateState(once, initialState());

    assert.deepEqual(twice, once);
  });

  it("reports malformed storage without changing the raw payload", () => {
    const raw = "{broken-json";
    const result = parseStoredBrainState(raw, initialState());

    assert.deepEqual(result.state, initialState());
    assert.match(result.migrationError ?? "", /无法读取/);
    assert.equal(raw, "{broken-json");
  });

  it("reports a recoverable error when migrated state cannot be persisted", () => {
    const storage = { setItem() { throw new Error("quota"); } };

    assert.match(persistMigratedState(storage, "key", "legacy", initialState()) ?? "", /无法保存迁移/);
  });
});
