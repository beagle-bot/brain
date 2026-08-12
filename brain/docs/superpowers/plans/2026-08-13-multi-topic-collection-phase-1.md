# Multi-Topic Collection Phase 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the required single-topic collection flow with optional many-to-many topics, safe legacy migration, inline topic creation, and URL-persistent AND/OR filtering.

**Architecture:** Keep each saved item as the single source of content and store topic membership in `SavedItemTopic[]`. Put deterministic topic normalization, relation replacement, filter parsing, and filter matching in a pure `lib/topics.ts` module; keep browser persistence and schema migration in `lib/storage.ts`; expose mutations through `BrainProvider`; render the feature through the existing collection sheet and saved page.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript 5.7, Tailwind CSS 3, localStorage, Vitest.

## Global Constraints

- Do not call an online LLM, embedding API, or external vector database.
- Do not change Feed density, relevance scoring, or remember/skip gestures.
- Topic selection, deselection, and creation remain explicit user actions.
- A collection can be saved with zero topics, no rating, no emotion, and no note.
- Normalize names with Unicode NFKC, trim surrounding whitespace, and deduplicate case-insensitively.
- Migration must be idempotent and must not overwrite the original localStorage payload on failure.
- Preserve the user's existing uncommitted graph, AIHOT, storage, and mock-data changes.

---

### Task 1: Test Harness and Topic Domain

**Files:**
- Modify: `package.json`
- Modify: `pnpm-lock.yaml`
- Create: `lib/topics.ts`
- Create: `lib/topics.test.ts`
- Modify: `lib/types.ts`

**Interfaces:**
- Produces: `Topic`, `SavedItemTopic`, `TopicFilterMode`, and schema fields `schemaVersion`, `topicRecords`, `savedItemTopics`.
- Produces: `normalizeTopicName(name: string): string`, `upsertTopic(topics: Topic[], name: string, timestamp?: string): { topics: Topic[]; topic?: Topic }`, `replaceSavedItemTopics(relations: SavedItemTopic[], savedItemId: string, topicIds: string[], timestamp?: string): SavedItemTopic[]`, `filterSavedItemIds(savedItemIds: string[], relations: SavedItemTopic[], selectedTopicIds: string[], mode: TopicFilterMode): string[]`, `parseTopicFilter(params: URLSearchParams, validTopicIds: Set<string>): { topicIds: string[]; mode: TopicFilterMode }`, and `buildTopicFilterQuery(topicIds: string[], mode: TopicFilterMode): string`.

- [ ] **Step 1: Install Vitest and add the test script**

Run: `pnpm add -D vitest`

Add to `package.json`:

```json
"test": "vitest run"
```

- [ ] **Step 2: Write failing domain tests**

Cover these exact behaviors in `lib/topics.test.ts`:

```ts
expect(normalizeTopicName("  ＡI 产品  ")).toBe("ai 产品");
expect(upsertTopic(existing, " ai 产品 ").topics).toHaveLength(1);
expect(replaceSavedItemTopics(relations, "memory-1", ["topic-a", "topic-a"])).toHaveLength(1);
expect(filterSavedItemIds(["m1", "m2"], relations, ["a", "b"], "and")).toEqual(["m1"]);
expect(filterSavedItemIds(["m1", "m2"], relations, ["a", "b"], "or")).toEqual(["m1", "m2"]);
expect(parseTopicFilter(new URLSearchParams("topic=a&topic=missing&mode=or"), new Set(["a"]))).toEqual({ topicIds: ["a"], mode: "or" });
```

- [ ] **Step 3: Run the tests and verify RED**

Run: `pnpm test lib/topics.test.ts`

Expected: FAIL because `@/lib/topics` and the new types do not exist.

- [ ] **Step 4: Add the types and minimal pure implementations**

Use these model shapes:

```ts
export type Topic = {
  id: string;
  name: string;
  normalizedName: string;
  keywords: string[];
  createdAt: string;
  updatedAt: string;
};

export type SavedItemTopic = {
  savedItemId: string;
  topicId: string;
  source: "user";
  createdAt: string;
};

export type TopicFilterMode = "and" | "or";
```

`upsertTopic` must reuse a normalized-name match and otherwise create `makeId("topic")`. `replaceSavedItemTopics` must remove only the target item's old relations and append deduplicated new relations. `buildTopicFilterQuery` must emit repeated `topic` keys and omit `mode=and`.

- [ ] **Step 5: Run tests and typecheck to verify GREEN**

Run: `pnpm test lib/topics.test.ts && pnpm typecheck`

Expected: all topic tests pass and TypeScript exits 0.

- [ ] **Step 6: Commit the domain slice**

```bash
git add package.json pnpm-lock.yaml lib/types.ts lib/topics.ts lib/topics.test.ts
git commit -m "feat: add multi-topic domain model"
```

### Task 2: Idempotent Local Storage Migration

**Files:**
- Modify: `lib/storage.ts`
- Create: `lib/storage.test.ts`

**Interfaces:**
- Consumes: `normalizeTopicName`, `upsertTopic`, `replaceSavedItemTopics`, and schema types from Task 1.
- Produces: `CURRENT_SCHEMA_VERSION = 2`, `migrateState(state: Partial<BrainState>): BrainState`, and `loadBrainState(): { state: BrainState; migrationError?: string }`.

- [ ] **Step 1: Write failing migration tests**

Create legacy fixtures with a memory and intent containing `topic: "行业趋势"`, note, rating, and emotion. Assert:

```ts
const once = migrateState(legacyState);
const twice = migrateState(once);
expect(once.schemaVersion).toBe(2);
expect(once.topicRecords).toHaveLength(1);
expect(once.savedItemTopics).toHaveLength(1);
expect(twice).toEqual(once);
expect(once.intents[0]).toMatchObject({ user_note: "原备注", user_rating: 4, emotion: "共鸣" });
```

Use a stubbed `window.localStorage` containing invalid JSON and assert `loadBrainState()` returns a `migrationError` while `getItem(STORAGE_KEY)` is still the exact invalid string.

- [ ] **Step 2: Run migration tests and verify RED**

Run: `pnpm test lib/storage.test.ts`

Expected: FAIL because the versioned migration and result shape are absent.

- [ ] **Step 3: Implement versioned migration**

Make `createInitialState()` return version 2 and empty relation arrays. Migrate each legacy memory topic to one normalized `Topic`, then add one relation keyed by `memory.id`. Use the matching intent only as a fallback when the memory lacks a legacy topic. Preserve every existing field and do not call `localStorage.setItem` from the failure path.

- [ ] **Step 4: Run migration tests and all tests**

Run: `pnpm test lib/storage.test.ts && pnpm test`

Expected: migration tests and the full suite pass.

- [ ] **Step 5: Commit migration**

```bash
git add lib/storage.ts lib/storage.test.ts
git commit -m "feat: migrate legacy collections to topics"
```

### Task 3: Optional Intent and Provider Mutations

**Files:**
- Modify: `lib/types.ts`
- Modify: `lib/memory.ts`
- Create: `lib/memory.test.ts`
- Modify: `components/BrainProvider.tsx`

**Interfaces:**
- Produces: `IntentInput = { user_rating?: UserRating; topicIds: string[]; emotion?: MemoryEmotion; user_note?: string }`.
- Produces through `useBrain()`: `createTopic(name: string): Topic | undefined`, `topicsForSavedItem(savedItemId: string): Topic[]`, `rememberItem(itemId: string, input?: IntentInput): void`, `storageError?: string`, and `retryStorageLoad(): void`.
- Consumes: `replaceSavedItemTopics` from Task 1 and `loadBrainState` from Task 2.

- [ ] **Step 1: Write failing optional-intent tests**

Assert that `normalizeIntentInput()` returns `{ topicIds: [] }`, trims notes, preserves an explicit rating, and never supplies a default topic/rating/emotion. Assert that `createMemoryIntent` and `createMemoryCard` accept the empty input and retain `undefined` optional fields.

- [ ] **Step 2: Run the tests and verify RED**

Run: `pnpm test lib/memory.test.ts`

Expected: FAIL because intent normalization currently defaults to rating 3 and topic `行业趋势`.

- [ ] **Step 3: Implement optional intent behavior**

Make the legacy `MemoryIntent.topic`, `MemoryIntent.user_rating`, `MemoryCard.topic`, and `MemoryCard.user_rating` fields optional. Update generated card copy, markdown helpers, export sorting, word-cloud rating colors, and topic-page generation to use neutral text or a display fallback only when legacy optional values are absent; do not write fallback values back as user choices.

- [ ] **Step 4: Update provider mutations**

Load `{ state, migrationError }`, expose a retry action, create/reuse topics through `upsertTopic`, and replace relations only after a memory ID is known. Editing must preserve the memory ID so relations continue targeting the same saved item. Use functional state updates for topic creation so rapid consecutive additions cannot drop state.

- [ ] **Step 5: Run focused and full verification**

Run: `pnpm test lib/memory.test.ts && pnpm test && pnpm typecheck`

Expected: all tests pass and TypeScript exits 0.

- [ ] **Step 6: Commit provider behavior**

```bash
git add lib/types.ts lib/memory.ts lib/memory.test.ts components/BrainProvider.tsx lib/markdown.ts lib/export.ts lib/wordcloud.ts components/MemoryWordSheet.tsx
git commit -m "feat: save optional multi-topic intents"
```

### Task 4: Multi-Select Collection Sheet

**Files:**
- Modify: `components/MemoryIntentSheet.tsx`
- Modify: `app/page.tsx`

**Interfaces:**
- Consumes: `IntentInput`, `createTopic`, `topicsForSavedItem`, `state.topicRecords`.
- Produces: collection and edit submissions with explicit `topicIds: string[]` and optional rating/emotion/note.

- [ ] **Step 1: Add a failing component-level behavior test or extract a pure sheet-state helper**

If no DOM environment is introduced, create `lib/topic-picker.test.ts` for a pure `sortTopicsForPicker(topics, relations, selectedIds)` helper. Assert selected topics appear first, followed by topics ordered by latest relation use and total relation count.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `pnpm test lib/topic-picker.test.ts`

Expected: FAIL because the picker ordering helper is absent.

- [ ] **Step 3: Implement the picker UI**

Order fields as note → topic chips → optional rating → optional emotion. Clicking a chip toggles membership. Add a compact inline input with “新建” action; call `createTopic`, clear the input, and add the returned ID to selection. Rating buttons toggle off when the active star is clicked. Submit with `Cmd/Ctrl + Enter` from the dialog and keep the button action available.

- [ ] **Step 4: Wire create and edit modes**

Feed create mode starts with no selected fields. Saved edit mode passes topic IDs derived from the saved item's relation rows. Both paths use the same sheet and call `rememberItem`.

- [ ] **Step 5: Verify UI compilation and behavior tests**

Run: `pnpm test lib/topic-picker.test.ts && pnpm typecheck`

Expected: picker test passes and TypeScript exits 0.

- [ ] **Step 6: Commit the sheet slice**

```bash
git add components/MemoryIntentSheet.tsx app/page.tsx lib/topics.ts lib/topic-picker.test.ts
git commit -m "feat: add multi-select collection sheet"
```

### Task 5: URL-Persistent Saved Filters and Topic Tags

**Files:**
- Modify: `app/saved/page.tsx`
- Modify: `components/AppFrame.tsx`

**Interfaces:**
- Consumes: `parseTopicFilter`, `buildTopicFilterQuery`, `filterSavedItemIds`, `topicsForSavedItem`, and topic records.
- Produces: `/saved?topic=<id>&topic=<id>&mode=or` navigation; `and` remains the default when `mode` is absent.

- [ ] **Step 1: Extend filter tests with URL round trips**

Assert `parseTopicFilter(new URLSearchParams(buildTopicFilterQuery(["b", "a"], "or")), validIds)` returns `{ topicIds: ["b", "a"], mode: "or" }`, duplicate IDs collapse, and `and` output omits the mode parameter.

- [ ] **Step 2: Run the focused test and verify RED**

Run: `pnpm test lib/topics.test.ts`

Expected: FAIL on any missing round-trip or deduplication behavior.

- [ ] **Step 3: Build the filter bar**

Read `useSearchParams()`, validate IDs, and update the URL with `router.replace`. Show “全部”, up to five recently used topic chips, and a “更多主题” disclosure. When two or more topics are active, show the explicit “同时满足 / 满足任一” toggle.

- [ ] **Step 4: Filter and render cards**

Filter memory IDs with the pure helper before sorting/grouping/exporting. Render all topic tags on each card; each tag links to a single-topic AND query and stops selection-mode clicks. Render rating only when present, preserve note and original-link behavior, and pass current topic IDs to edit mode.

- [ ] **Step 5: Add recoverable storage error UI**

Render a compact banner near the app header when `storageError` exists. Explain that original browser data was not overwritten and provide a “重新读取” button wired to `retryStorageLoad`.

- [ ] **Step 6: Run all automated verification**

Run: `pnpm test && pnpm typecheck && pnpm build`

Expected: all tests pass, TypeScript exits 0, and the production build exits 0.

- [ ] **Step 7: Commit the saved-page slice**

```bash
git add app/saved/page.tsx components/AppFrame.tsx lib/topics.ts lib/topics.test.ts
git commit -m "feat: filter collections by multiple topics"
```

### Task 6: Browser Acceptance and Documentation

**Files:**
- Modify: `README.md`
- Modify only if acceptance exposes defects: files from Tasks 1–5 plus matching tests.

**Interfaces:**
- Consumes: the complete Phase 1 feature.
- Produces: verified user flow and current documentation.

- [ ] **Step 1: Start the app and test the empty-field path**

Run: `pnpm dev`

In the browser, open a Feed item, leave every field empty, save, and verify the item appears in Saved with no fabricated topic/rating/emotion.

- [ ] **Step 2: Test create, multi-select, and edit**

Create a topic with surrounding whitespace and mixed/full-width casing, select at least two topics, save, edit the item, remove one topic, and verify the card and counts update immediately without duplicates.

- [ ] **Step 3: Test URL persistence and boolean filters**

Create enough sample associations for one AND and one OR result. Refresh the page and copy/open the URL; verify selected topics and mode persist and results stay correct.

- [ ] **Step 4: Test migration recovery**

Load a legacy v1 localStorage fixture and verify the original note/rating/emotion and single topic remain visible after migration. Load malformed JSON and verify the recovery banner appears while the exact raw payload remains in storage.

- [ ] **Step 5: Update documentation**

Change README descriptions from required four-field/single-topic behavior to optional multi-topic collection, document the schema migration, and describe URL filter parameters.

- [ ] **Step 6: Run fresh final verification**

Run: `pnpm test && pnpm typecheck && pnpm build && git diff --check`

Expected: all commands exit 0 with no test failures, type errors, build errors, or whitespace errors.

- [ ] **Step 7: Commit documentation and acceptance fixes**

```bash
git add README.md
git commit -m "docs: document multi-topic collections"
```

