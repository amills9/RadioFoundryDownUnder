// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors

import { register } from "./extensions.js";
import { h, button } from "../flasher/dom.js";
import { AGENCY_GROUP_NAME_MAX, agencyGroupContacts, agencyGroupCounts, createAgencyGroup, deleteAgencyGroup, findAgencyGroup, renameAgencyGroup } from "../codeplug/agencygroups.js";
import { createRxListFromAgency } from "../codeplug/model.js";

const DROP = "application/x-rfoundry-contact-numbers";

function errorText(api, error) {
	return api.t(`editor.agency.err.${error.code}`, error.params || {});
}

function selectedGroup(api) {
	const id = api.agencyGroup;
	return id === "all" || id === "unassigned" ? null : findAgencyGroup(api.model, id);
}

function nameDialog(api, title, value, save, after = null) {
	const input = h("input", { type: "text", value, maxlength: String(AGENCY_GROUP_NAME_MAX) });
	const error = h("p", { class: "notice bad", hidden: true });
	api.dialog(title, [h("label", {}, api.t("editor.col.name"), " ", input), error], api.t("editor.save_record"), (close) => {
		let failure = null;
		api.changeMetadata(api.t("editor.undo.edit"), () => {
			try {
				save(input.value);
			} catch (e) {
				failure = e;
				return false;
			}
		});
		if (failure) {
			error.textContent = errorText(api, failure);
			error.hidden = false;
			return;
		}
		close();
		after?.();
	});
	input.select();
}

function createList(api) {
	const group = selectedGroup(api);
	if (!group) return;
	let list = null, failure = null;
	api.change(api.t("editor.undo.add"), () => {
		try {
			list = createRxListFromAgency(api.model, group);
		} catch (e) {
			failure = e;
			return false;
		}
	});
	if (failure) return api.say(errorText(api, failure), "bad");
	api.say(api.t("editor.agency.list_created", { name: list.name, n: list.contacts.length }), "ok");
}

function droppedNumbers(event) {
	try {
		const text = event.dataTransfer?.getData(DROP) || event.dataTransfer?.getData("text/plain") || "";
		const value = JSON.parse(text);
		return Array.isArray(value) ? value.map(Number).filter(Number.isInteger) : [];
	} catch {
		return [];
	}
}

function groupButton(api, id, label, count) {
	const selected = api.agencyGroup === id;
	const drop = id !== "all";
	const b = h("button", {
		type: "button", class: "ed-agency-group", "aria-pressed": String(selected),
		onclick: () => api.selectAgencyGroup(id),
		ondragover: drop ? (e) => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "move"; } : null,
		ondrop: drop ? (e) => {
			e.preventDefault();
			const numbers = droppedNumbers(e);
			if (numbers.length) api.assignContacts(numbers, id === "unassigned" ? null : id);
		} : null,
	}, h("span", {}, label), h("span", { class: "ed-count" }, String(count)));
	return b;
}

function groupRow(api, group, count, index, afterToggle) {
	const id = String(group.id), expanded = api.agencyGroupExpanded(id);
	const membersId = `ed-agency-members-${index}`;
	const contacts = agencyGroupContacts(api.model, group);
	const toggle = h("button", {
		type: "button", class: "ed-agency-toggle", "aria-expanded": String(expanded),
		"aria-controls": membersId, "aria-label": api.t(expanded ? "editor.agency.hide_contacts" : "editor.agency.show_contacts", { name: group.name }),
		"data-group-index": String(index),
		onclick: () => {
			api.toggleAgencyGroup(id);
			afterToggle(index);
		},
	}, expanded ? "▾" : "▸");
	const members = h("ul", { class: "ed-agency-members", id: membersId, hidden: !expanded },
		expanded ? (contacts.length ? contacts.map((c) => h("li", {}, c.name)) : h("li", { class: "ed-agency-empty small muted" }, api.t("editor.agency.empty"))) : []);
	return h("div", { class: "ed-agency-group-item" },
		h("div", { class: "ed-agency-group-line" }, groupButton(api, id, group.name, count), toggle), members);
}

export function agencyGroupsSidebar(api) {
	const list = h("div", { class: "ed-agency-list" });
	const rename = button(api.t("editor.agency.rename"), () => {
		const group = selectedGroup(api);
		if (group) nameDialog(api, api.t("editor.agency.rename_title"), group.name, (name) => renameAgencyGroup(api.model, group, name));
	}, { quiet: true });
	const remove = button(api.t("editor.delete"), () => {
		const group = selectedGroup(api);
		if (!group) return;
		api.confirmDialog(api.t("editor.agency.delete_confirm", { name: group.name }), api.t("editor.delete"), () => {
			api.changeMetadata(api.t("editor.undo.delete"), () => deleteAgencyGroup(api.model, group));
			api.selectAgencyGroup("all");
		});
	}, { quiet: true, danger: true });
	const create = button(api.t("editor.agency.add"), () => {
		let made = null;
		nameDialog(api, api.t("editor.agency.add_title"), "", (name) => {
			made = createAgencyGroup(api.model, name);
		}, () => {
			if (made) api.selectAgencyGroup(String(made.id));
		});
	}, { quiet: true });
	const makeList = button(api.t("editor.agency.create_list"), () => createList(api), { quiet: true });
	const update = () => {
		const counts = agencyGroupCounts(api.model);
		const focusToggle = (index) => list.querySelector(`[data-group-index="${index}"]`)?.focus();
		const rows = [
			groupButton(api, "all", api.t("editor.agency.all"), counts.all),
			groupButton(api, "unassigned", api.t("editor.agency.unassigned"), counts.unassigned),
			...api.model.agencyGroups.map((g, index) => groupRow(api, g, counts.groups.get(String(g.id)) || 0, index, focusToggle)),
		];
		list.replaceChildren(...rows);
		const selected = selectedGroup(api);
		rename.disabled = !selected;
		remove.disabled = !selected;
		makeList.disabled = !selected;
	};
	const el = h("aside", { class: "ed-agency-sidebar", "aria-label": api.t("editor.agency.title") },
		h("h3", {}, api.t("editor.agency.title")), list,
		h("div", { class: "ed-agency-actions" }, create, rename, remove, makeList),
		h("p", { class: "small muted" }, api.t("editor.agency.help")));
	update();
	return { el, update };
}

register({
	contactsSidebar(api) {
		return agencyGroupsSidebar(api);
	},
});
