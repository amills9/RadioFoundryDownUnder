// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors

import { test } from "node:test";
import assert from "node:assert/strict";

import { CodeplugImage } from "../static/js/codeplug/image.js";
import { decode, encode, createRxListFromAgency, empty, newContact } from "../static/js/codeplug/model.js";
import { agencyGroupContacts, agencyGroupsMetadata, assignAgencyGroup, createAgencyGroup, deleteAgencyGroup, importAgencyGroups } from "../static/js/codeplug/agencygroups.js";
import { exportAll, importAll } from "../static/js/codeplug/csv.js";
import { exportQdmr, importQdmr } from "../static/js/codeplug/qdmr.js";
import { openFile } from "../static/js/codeplug/open.js";
import { draftWithMetadata, restoreDraftMetadata } from "../static/js/editor/files.js";
import { History } from "../static/js/editor/undo.js";
import { bulkColumns, columns } from "../static/js/editor/views.js";

const t = (key) => key;

function grouped() {
	const m = empty();
	const a = newContact({ number: 1, name: "A", id: 1, type: "group" });
	const b = newContact({ number: 2, name: "B", id: 2, type: "private" });
	m.contacts.push(a, b);
	const group = createAgencyGroup(m, "Field");
	assignAgencyGroup(m, [a, b], group);
	return { m, a, b, group };
}

test("agency groups keep one flat assignment, clean up deletion, and undo as metadata", () => {
	const { m, a, b, group } = grouped();
	assert.equal(a.agencyGroup, group.id);
	assert.equal(b.agencyGroup, group.id);
	assert.deepEqual(agencyGroupContacts(m, group), [a, b]);
	const history = new History();
	history.record(m, "test");
	deleteAgencyGroup(m, group);
	assert.equal(a.agencyGroup, undefined);
	assert.equal(b.agencyGroup, undefined);
	history.undo(m);
	assert.equal(m.agencyGroups.length, 1);
	assert.equal(a.agencyGroup, group.id);
	history.redo(m);
	assert.equal(m.agencyGroups.length, 0);
	assert.equal(a.agencyGroup, undefined);
});

test("CSV and qdmr metadata round-trip groups and assignments", () => {
	const { m } = grouped();
	const csv = empty();
	importAll(csv, exportAll(m).map((f) => ({ name: f.name, text: typeof f.data === "string" ? f.data : new TextDecoder().decode(f.data) })));
	assert.deepEqual(csv.agencyGroups.map((g) => g.name), ["Field"]);
	assert.equal(csv.contacts[0].agencyGroup, csv.agencyGroups[0].id);
	assert.equal(csv.contacts[1].agencyGroup, csv.agencyGroups[0].id);

	const yaml = exportQdmr(m).text;
	const fromYaml = empty();
	assert.deepEqual(importQdmr(fromYaml, yaml).notes, []);
	assert.deepEqual(fromYaml.agencyGroups.map((g) => g.name), ["Field"]);
	assert.equal(fromYaml.contacts[0].agencyGroup, fromYaml.agencyGroups[0].id);
	assert.equal(fromYaml.contacts[1].agencyGroup, fromYaml.agencyGroups[0].id);
});

test("a sidecar follows a renamed contact and drops references to removed contacts", () => {
	const { m } = grouped();
	const metadata = agencyGroupsMetadata(m);
	const target = grouped().m;
	importAll(target, [
		{ name: "contacts.csv", text: "Number,Name,ID,Call Type,Agency Group\n1,Renamed,1,Group,\n" },
		{ name: "agency-groups.json", text: JSON.stringify(metadata) },
	]);
	assert.equal(target.contacts.length, 1);
	assert.equal(target.contacts[0].name, "Renamed");
	assert.equal(target.contacts[0].agencyGroup, target.agencyGroups[0].id);
	assert.equal(target.agencyGroups[0].name, "Field");

	const replaced = grouped().m;
	importAll(replaced, [
		{ name: "contacts.csv", text: "Name,ID\nNew A,1\nNew B,2\n" },
		{ name: "agency-groups.json", text: JSON.stringify(metadata) },
	]);
	assert.equal(replaced.contacts.length, 2);
	assert.ok(replaced.contacts.every((c) => c.agencyGroup == null), "removed contacts must not assign replacement rows");
});

test("an invalid sidecar leaves existing groups and assignments alone", () => {
	for (const text of ["{", JSON.stringify({ version: 2, groups: [] })]) {
		const { m } = grouped();
		const result = importAll(m, [{ name: "agency-groups.json", text }]);
		assert.equal(m.agencyGroups.length, 1);
		assert.equal(m.contacts[0].agencyGroup, m.agencyGroups[0].id);
		assert.equal(m.contacts[1].agencyGroup, m.agencyGroups[0].id);
		assert.equal(result.metadata.problems[0].code, text === "{" ? "agency_group_invalid" : "agency_groups_unsupported");
	}
});

test("import rejects reserved virtual group IDs case-insensitively", () => {
	for (const id of ["all", "ALL", "unassigned", "Unassigned"]) {
		const m = empty();
		const notes = [];
		const result = importAgencyGroups(m, { version: 1, nextId: 1, groups: [{ id, name: "Reserved" }] }, { note: (code) => notes.push(code) });
		assert.deepEqual(m.agencyGroups, []);
		assert.deepEqual(notes, ["agency_group_invalid"]);
		assert.deepEqual(result, { groups: 0, assignments: 0 });
	}
});

test("a direct invalid or unsupported top-level import preserves groups and assignments", () => {
	const cases = [
		[null, "agency_group_invalid"],
		[{ version: 2, groups: [] }, "agency_groups_unsupported"],
		[{ version: 1, groups: null }, "agency_group_invalid"],
	];
	for (const [data, code] of cases) {
		const { m } = grouped();
		const groups = m.agencyGroups.map((g) => ({ ...g }));
		const assignments = m.contacts.map((c) => c.agencyGroup);
		const notes = [];
		assert.deepEqual(importAgencyGroups(m, data, { note: (value) => notes.push(value) }), { groups: 0, assignments: 0 });
		assert.deepEqual(m.agencyGroups, groups);
		assert.deepEqual(m.contacts.map((c) => c.agencyGroup), assignments);
		assert.deepEqual(notes, [code]);
	}
});

test("a standalone sidecar opens as a metadata import", async () => {
	const { m } = grouped();
	const file = await openFile("agency-groups.json", new TextEncoder().encode(JSON.stringify(agencyGroupsMetadata(m))));
	assert.equal(file.kind, "csv-set");
	assert.equal(file.files[0].name, "agency-groups.json");
});

test("draft metadata preserves independent flags and old drafts restore without changing them", () => {
	const { m } = grouped();
	const draft = draftWithMetadata(m, { bytes: encode(m).bytes, dirty: true, imageDirty: false, metadataDirty: true });
	assert.equal(draft.imageDirty, false);
	assert.equal(draft.metadataDirty, true);
	const imageOnly = draftWithMetadata(m, { bytes: draft.bytes, dirty: true, imageDirty: true, metadataDirty: false });
	assert.equal(imageOnly.imageDirty, true);
	assert.equal(imageOnly.metadataDirty, false);
	const legacy = { bytes: draft.bytes, dirty: true };
	const upgraded = draftWithMetadata(m, legacy);
	assert.equal(upgraded.imageDirty, true);
	assert.equal(upgraded.metadataDirty, false);
	const restored = decode(CodeplugImage.from(draft.bytes));
	restoreDraftMetadata(restored, draft);
	assert.deepEqual(restored.agencyGroups.map((g) => g.name), ["Field"]);
	assert.equal(restored.contacts[0].agencyGroup, restored.agencyGroups[0].id);
	const old = decode(CodeplugImage.from(draft.bytes));
	restoreDraftMetadata(old, legacy);
	assert.deepEqual(old.agencyGroups, []);
	assert.ok(old.contacts.every((c) => c.agencyGroup == null));
});

test("RX list creation snapshots group-call contacts and uses existing numbering", () => {
	const { m, a, b, group } = grouped();
	m.rxLists.push({ number: null, name: "Existing", contacts: [] });
	const list = createRxListFromAgency(m, group);
	assert.deepEqual(list.contacts, [a]);
	assert.equal(list.number, 2);
	assert.equal(m.rxLists[0].number, 1);
	assignAgencyGroup(m, a, null);
	assert.deepEqual(list.contacts, [a], "the list is a snapshot");
	assert.equal(b.type, "private");
});

test("RX list creation reports contact, list, and encoded-name limits without partial edits", () => {
	const many = empty();
	const group = createAgencyGroup(many, "Many");
	for (let i = 1; i <= 33; i++) many.contacts.push(newContact({ number: i, name: `C${i}`, id: i, type: "group", agencyGroup: group.id }));
	assert.throws(() => createRxListFromAgency(many, group), (e) => e.code === "rx_list_contacts_too_many");
	assert.equal(many.rxLists.length, 0);

	const full = grouped().m;
	full.rxLists = Array.from({ length: 76 }, (_, i) => ({ number: i + 1, name: `L${i}`, contacts: [] }));
	assert.throws(() => createRxListFromAgency(full, full.agencyGroups[0]), (e) => e.code === "rx_list_limit");
	assert.equal(full.rxLists.length, 76);

	const long = empty();
	const longGroup = createAgencyGroup(long, "12345678901234567");
	long.contacts.push(newContact({ number: 1, name: "A", id: 1, type: "group", agencyGroup: longGroup.id }));
	assert.throws(() => createRxListFromAgency(long, longGroup), (e) => e.code === "rx_list_name_too_long");
	assert.equal(long.rxLists.length, 0);
});

test("the Agency Group column is available for grid and bulk assignment", () => {
	const { m, a, group } = grouped();
	const column = columns("contacts", m, t).find((c) => c.key === "agencyGroup");
	assert.ok(column);
	assert.ok(bulkColumns("contacts", m, t).some((c) => c.key === "agencyGroup"));
	assert.equal(column.format(column.get(a), a), "Field");
	column.set(a, null);
	assert.equal(a.agencyGroup, undefined);
	column.set(a, group.id);
	assert.equal(a.agencyGroup, group.id);
});

test("the all view returns every contact, including unassigned contacts", () => {
	const { m, a, b } = grouped();
	const unassigned = newContact({ number: 3, name: "C", id: 3, type: "private" });
	m.contacts.push(unassigned);
	assert.deepEqual(agencyGroupContacts(m, "all"), [a, b, unassigned]);
});

test("agency assignment alone leaves the encoded codeplug byte-identical", () => {
	const m = empty();
	const contact = newContact({ number: 1, name: "A", id: 1, type: "group" });
	m.contacts.push(contact);
	const group = createAgencyGroup(m, "Field");
	const before = encode(m).bytes.slice();
	assignAgencyGroup(m, contact, group);
	assert.deepEqual(encode(m).bytes, before);
});
