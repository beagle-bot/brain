import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildTopicFilterQuery,
  filterSavedItemIds,
  normalizeTopicName,
  parseTopicFilter,
  replaceSavedItemTopics,
  sortTopicsForPicker,
  upsertTopic
} from "./topics.ts";
import type { SavedItemTopic, Topic } from "./types.ts";

const existingTopic: Topic = {
  id: "topic-ai",
  name: "AI 产品",
  normalizedName: "ai 产品",
  keywords: [],
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z"
};

const relations: SavedItemTopic[] = [
  { savedItemId: "m1", topicId: "a", source: "user", createdAt: "2026-08-01T00:00:00.000Z" },
  { savedItemId: "m1", topicId: "b", source: "user", createdAt: "2026-08-02T00:00:00.000Z" },
  { savedItemId: "m2", topicId: "b", source: "user", createdAt: "2026-08-03T00:00:00.000Z" }
];

describe("topic names", () => {
  it("normalizes width, casing, and surrounding whitespace for duplicate detection", () => {
    assert.equal(normalizeTopicName("  ＡI 产品  "), "ai 产品");
  });

  it("reuses an existing topic with the same normalized name", () => {
    const result = upsertTopic([existingTopic], " ai 产品 ", "2026-08-13T00:00:00.000Z");

    assert.equal(result.topics.length, 1);
    assert.deepEqual(result.topic, existingTopic);
  });

  it("does not create a topic from an empty name", () => {
    const result = upsertTopic([existingTopic], "　 ");

    assert.deepEqual(result.topics, [existingTopic]);
    assert.equal(result.topic, undefined);
  });
});

describe("saved item topic relations", () => {
  it("places selected topics first, then recent and frequently used topics", () => {
    const topics: Topic[] = [
      { ...existingTopic, id: "a", name: "A", normalizedName: "a" },
      { ...existingTopic, id: "b", name: "B", normalizedName: "b" },
      { ...existingTopic, id: "c", name: "C", normalizedName: "c" }
    ];
    const usage: SavedItemTopic[] = [
      { savedItemId: "m1", topicId: "b", source: "user", createdAt: "2026-08-02T00:00:00.000Z" },
      { savedItemId: "m2", topicId: "b", source: "user", createdAt: "2026-08-03T00:00:00.000Z" },
      { savedItemId: "m3", topicId: "c", source: "user", createdAt: "2026-08-04T00:00:00.000Z" }
    ];

    assert.deepEqual(sortTopicsForPicker(topics, usage, ["a"]).map((topic) => topic.id), ["a", "c", "b"]);
  });

  it("replaces one item's relations and removes duplicate topic ids", () => {
    const result = replaceSavedItemTopics(relations, "m1", ["c", "c"], "2026-08-13T00:00:00.000Z");

    assert.deepEqual(result, [
      relations[2],
      { savedItemId: "m1", topicId: "c", source: "user", createdAt: "2026-08-13T00:00:00.000Z" }
    ]);
  });

  it("matches every selected topic in AND mode", () => {
    assert.deepEqual(filterSavedItemIds(["m1", "m2"], relations, ["a", "b"], "and"), ["m1"]);
  });

  it("matches any selected topic in OR mode", () => {
    assert.deepEqual(filterSavedItemIds(["m1", "m2"], relations, ["a", "b"], "or"), ["m1", "m2"]);
  });

  it("returns every item when no topic is selected", () => {
    assert.deepEqual(filterSavedItemIds(["m1", "m2"], relations, [], "and"), ["m1", "m2"]);
  });
});

describe("topic filter query", () => {
  it("ignores invalid ids and accepts explicit OR mode", () => {
    const params = new URLSearchParams("topic=a&topic=missing&mode=or");

    assert.deepEqual(parseTopicFilter(params, new Set(["a"])), { topicIds: ["a"], mode: "or" });
  });

  it("round-trips repeated topic ids and OR mode", () => {
    const query = buildTopicFilterQuery(["b", "a"], "or");

    assert.equal(query, "topic=b&topic=a&mode=or");
    assert.deepEqual(parseTopicFilter(new URLSearchParams(query), new Set(["a", "b"])), { topicIds: ["b", "a"], mode: "or" });
  });

  it("deduplicates ids and omits the default AND mode", () => {
    assert.equal(buildTopicFilterQuery(["a", "a"], "and"), "topic=a");
  });
});
