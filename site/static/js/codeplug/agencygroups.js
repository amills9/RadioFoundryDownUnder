// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors

export const AGENCY_GROUPS_VERSION = 1;
export const AGENCY_GROUP_NAME_MAX = 64;

export class AgencyGroupError extends Error {
	constructor(code, params = {}) {
		super(code);
		this.code = code;
		this.params = params;
	}
}

const idOf = (group) => group && typeof group === "object" ? group.id : group;
const cleanName = (name) => String(name ?? "").trim();

export function ensureAgencyGroups(m) {
	if (!Array.isArray(m.agencyGroups)) m.agencyGroups = [];
	if (!Number.isInteger(m.agencyGroupNext) || m.agencyGroupNext < 1) {
		let next = 1;
		for (const g of m.agencyGroups) {
			const match = /^agency-(\d+)$/.exec(String(g?.id ?? ""));
			if (match) next = Math.max(next, Number(match[1]) + 1);
		}
		m.agencyGroupNext = next;
	}
	return m;
}

export function findAgencyGroup(m, group) {
	const id = idOf(group);
	return id == null ? null : (m.agencyGroups ?? []).find((g) => String(g.id) === String(id)) || null;
}

export function agencyGroupId(contact) {
	const value = contact?.agencyGroup;
	return value && typeof value === "object" ? value.id ?? null : value ?? null;
}

export function agencyGroupName(m, contact) {
	return findAgencyGroup(m, agencyGroupId(contact))?.name ?? "";
}

function checkName(m, name, except = null) {
	name = cleanName(name);
	if (!name) throw new AgencyGroupError("no_name");
	if (name.length > AGENCY_GROUP_NAME_MAX) throw new AgencyGroupError("too_long", { max: AGENCY_GROUP_NAME_MAX });
	if (m.agencyGroups.some((g) => g !== except && String(g.name).toLowerCase() === name.toLowerCase()))
		throw new AgencyGroupError("duplicate_group", { name });
	return name;
}

export function createAgencyGroup(m, name) {
	ensureAgencyGroups(m);
	name = checkName(m, name);
	const used = new Set(m.agencyGroups.map((g) => String(g.id)));
	let id;
	do id = `agency-${m.agencyGroupNext++}`; while (used.has(id));
	const group = { id, name };
	m.agencyGroups.push(group);
	return group;
}

export function renameAgencyGroup(m, group, name) {
	const found = findAgencyGroup(m, group);
	if (!found) throw new AgencyGroupError("unknown_group");
	found.name = checkName(m, name, found);
	return found;
}

export function deleteAgencyGroup(m, group) {
	const found = findAgencyGroup(m, group);
	if (!found) return false;
	m.agencyGroups = m.agencyGroups.filter((g) => g !== found);
	const id = String(found.id);
	for (const c of m.contacts ?? []) if (String(agencyGroupId(c)) === id) delete c.agencyGroup;
	return true;
}

export function assignAgencyGroup(m, contacts, group) {
	ensureAgencyGroups(m);
	const found = group == null || group === "" ? null : findAgencyGroup(m, group);
	if (group != null && group !== "" && !found) throw new AgencyGroupError("unknown_group");
	const id = found ? String(found.id) : null;
	let changed = 0;
	for (const c of Array.isArray(contacts) ? contacts : [contacts]) {
		if (!c || !m.contacts.includes(c)) continue;
		const old = agencyGroupId(c);
		if (id == null ? old == null : String(old) === id) continue;
		if (id == null) delete c.agencyGroup;
		else c.agencyGroup = id;
		changed++;
	}
	return changed;
}

export function clearAgencyGroups(m) {
	ensureAgencyGroups(m);
	m.agencyGroups = [];
	m.agencyGroupNext = 1;
	for (const c of m.contacts ?? []) delete c.agencyGroup;
}

export function cleanupAgencyGroups(m) {
	ensureAgencyGroups(m);
	const ids = new Set(m.agencyGroups.map((g) => String(g.id)));
	for (const c of m.contacts ?? []) if (agencyGroupId(c) != null && !ids.has(String(agencyGroupId(c)))) delete c.agencyGroup;
}

export function agencyGroupContacts(m, group) {
	const all = group == null || group === "all";
	const found = all || group === "unassigned" ? null : findAgencyGroup(m, group);
	if (!all && group !== "unassigned" && !found) return [];
	return (m.contacts ?? []).filter((c) => {
		const id = agencyGroupId(c);
		return group === "unassigned" ? id == null : found ? String(id) === String(found.id) : true;
	});
}

export function agencyGroupCounts(m) {
	const counts = new Map();
	for (const g of m.agencyGroups ?? []) counts.set(String(g.id), 0);
	let unassigned = 0;
	for (const c of m.contacts ?? []) {
		const id = agencyGroupId(c);
		if (id == null || !counts.has(String(id))) unassigned++;
		else counts.set(String(id), counts.get(String(id)) + 1);
	}
	return { all: m.contacts?.length ?? 0, unassigned, groups: counts };
}

export function hasAgencyGroups(m) {
	return !!(m.agencyGroups?.length || (m.contacts ?? []).some((c) => agencyGroupId(c) != null));
}

export function hasAgencyGroupMetadata(m) {
	return hasAgencyGroups(m) || (Number.isInteger(m.agencyGroupNext) && m.agencyGroupNext > 1);
}

export function agencyGroupsMetadata(m, contactRef = (c, i) => String(c.number ?? i + 1)) {
	ensureAgencyGroups(m);
	return {
		version: AGENCY_GROUPS_VERSION,
		nextId: m.agencyGroupNext,
		groups: m.agencyGroups.map((g) => ({
			id: g.id,
			name: g.name,
			contacts: (m.contacts ?? []).filter((c) => String(agencyGroupId(c)) === String(g.id)).map((c) => contactRef(c, m.contacts.indexOf(c))),
		})),
	};
}

function byName(contacts, name) {
	const exact = contacts.filter((c) => c.name === name);
	if (exact.length === 1) return exact[0];
	const loose = exact.length ? exact : contacts.filter((c) => String(c.name).toLowerCase() === name.toLowerCase());
	return loose.length === 1 ? loose[0] : null;
}

function byNumber(contacts, number) {
	return contacts.find((c) => String(c.number) === String(number)) || null;
}

function defaultContact(m, ref) {
	const contacts = m.contacts ?? [];
	if (ref && typeof ref === "object") {
		if (contacts.includes(ref)) return ref;
		if (ref.id != null) {
			const hit = contacts.find((c) => String(c.id) === String(ref.id));
			if (hit) return hit;
		}
		if (ref.number != null) {
			const hit = byNumber(contacts, ref.number);
			if (hit) return hit;
		}
		if (ref.name != null) return byName(contacts, String(ref.name));
		if (ref.ref != null) return defaultContact(m, ref.ref);
		if (ref.contact != null) return defaultContact(m, ref.contact);
	}
	const s = String(ref ?? "").trim();
	if (!s) return null;
	const number = /^#?(\d+)$/.exec(s);
	if (number) {
		const hit = byNumber(contacts, number[1]);
		if (hit) return hit;
		if (contacts.every((c) => c.number == null)) return contacts[Number(number[1]) - 1] || null;
		return null;
	}
	return byName(contacts, s);
}

function acceptedGroups(data, note, validate) {
	const accepted = [], ids = new Set(), names = new Set();
	if (!Array.isArray(data.groups)) {
		if (validate) note("agency_group_invalid");
		return accepted;
	}
	for (const raw of data.groups) {
		const id = cleanName(raw?.id), name = cleanName(raw?.name);
		const invalid = !id || !name || ["all", "unassigned"].includes(id.toLowerCase()) || name.length > AGENCY_GROUP_NAME_MAX || ids.has(id) || names.has(name.toLowerCase()) ||
			(raw?.contacts != null && !Array.isArray(raw.contacts));
		if (invalid) {
			if (validate) note("agency_group_invalid", { name: name || id });
			continue;
		}
		ids.add(id);
		names.add(name.toLowerCase());
		accepted.push({ raw, id, name });
	}
	return accepted;
}

export function importAgencyGroups(m, data, { contactById = null, contactRef = null, note = () => {}, groups = true, assignments = true, clearAssignments = true, validate = true } = {}) {
	ensureAgencyGroups(m);
	const reject = (code, params = {}) => {
		note(code, params);
		return { groups: 0, assignments: 0 };
	};
	if (!data || typeof data !== "object" || Array.isArray(data)) return reject("agency_group_invalid");
	if (Number(data.version) !== AGENCY_GROUPS_VERSION) return reject("agency_groups_unsupported", { version: data.version });
	if (!Array.isArray(data.groups)) return reject("agency_group_invalid");
	const accepted = acceptedGroups(data, note, validate);
	if (clearAssignments) for (const c of m.contacts ?? []) delete c.agencyGroup;
	let next = Number(data.nextId);
	if (!Number.isInteger(next) || next < 1) next = 1;
	if (groups) {
		m.agencyGroups = accepted.map(({ id, name }) => ({ id, name }));
		m.agencyGroupNext = next;
		for (const g of m.agencyGroups) {
			const match = /^agency-(\d+)$/.exec(g.id);
			if (match) m.agencyGroupNext = Math.max(m.agencyGroupNext, Number(match[1]) + 1);
		}
	}
	if (!assignments) return { groups: m.agencyGroups.length, assignments: 0 };
	const resolve = (ref) => {
		let contact = ref && typeof ref === "object" && m.contacts.includes(ref) ? ref : null;
		if (!contact && contactById) {
			const ids = ref && typeof ref === "object"
				? [ref.id, ref.ref, ref.contact]
				: [ref];
			for (const id of ids) {
				if (id == null || typeof id === "object") continue;
				contact = contactById.get(String(id)) || null;
				if (contact) break;
			}
		}
		if (!contact && contactRef) contact = contactRef(ref);
		if (!contact && !contactRef) contact = defaultContact(m, ref);
		return contact && m.contacts.includes(contact) ? contact : null;
	};
	let assigned = 0;
	const seen = new Set();
	for (const { raw } of accepted) {
		const group = findAgencyGroup(m, raw.id);
		if (!group || !Array.isArray(raw.contacts)) continue;
		for (const ref of raw.contacts) {
			const contact = resolve(ref);
			if (!contact) {
				note("agency_group_unknown", { name: String(ref ?? "") });
				continue;
			}
			const old = agencyGroupId(contact);
			if (seen.has(contact) || (old != null && String(old) !== String(group.id))) {
				note("agency_group_multiple", { name: contact.name });
				continue;
			}
			seen.add(contact);
			if (old == null) {
				contact.agencyGroup = String(group.id);
				assigned++;
			}
		}
	}
	return { groups: m.agencyGroups.length, assignments: assigned };
}
